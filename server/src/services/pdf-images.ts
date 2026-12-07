// THE CONDENSER — Local PDF Embedded Photo Extraction
// Pulls real inspection photos from PDF pages using pdf-parse v2 without AI,
// strips tiny icons/banners and repeated header logos, and maps photos to the
// punch items extracted from the same page.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import { UPLOADS_DIR, sanitizeDirName } from '../middleware/upload.js';

export interface ExtractedPdfPhoto {
  name: string;
  filePath: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  pageNumber: number;
}

export interface ExtractedPhotoPreview {
  name: string;
  url: string;
}

const MIN_PHOTO_DIMENSION = 180;
const MAX_ASPECT_RATIO = 4.5;
const MAX_PHOTOS_PER_ITEM = 3;
const MAX_PAGES_TO_EXTRACT_IMAGES = 60;
const PHOTO_NAME_PATTERN = /^p\d+_\d+\.(?:png|jpe?g)$/i;

export function getExtractedPhotosDir(fileId: string): string {
  const safeId = sanitizeDirName(fileId);
  const root = path.resolve(UPLOADS_DIR, 'extracted-photos');
  const dir = path.resolve(root, safeId);
  const rel = path.relative(root, dir);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Invalid fileId for extracted photos');
  }
  return dir;
}

export function resolveExtractedPhotoPath(fileId: string, photoName: string): string | null {
  if (!PHOTO_NAME_PATTERN.test(photoName)) return null;
  const dir = getExtractedPhotosDir(fileId);
  const target = path.resolve(dir, photoName);
  const rel = path.relative(dir, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return target;
}

function detectImageFormat(bytes: Uint8Array): { ext: 'jpg' | 'png'; mimeType: string } {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }
  return { ext: 'png', mimeType: 'image/png' };
}

function isLikelyInspectionPhoto(width: number, height: number): boolean {
  if (width < MIN_PHOTO_DIMENSION || height < MIN_PHOTO_DIMENSION) return false;
  const ratio = Math.max(width, height) / Math.max(1, Math.min(width, height));
  return ratio <= MAX_ASPECT_RATIO;
}

/**
 * Extract embedded photos from specific PDF pages, skipping tiny icons,
 * wide header/footer banners, and identical logos repeated across 3+ pages.
 */
export async function extractPdfPhotosForPages(
  pdfPath: string,
  fileId: string,
  pageNumbers: number[],
): Promise<Map<number, ExtractedPdfPhoto[]>> {
  const uniquePages = [...new Set(pageNumbers.filter((n) => Number.isInteger(n) && n >= 1))]
    .sort((a, b) => a - b)
    .slice(0, MAX_PAGES_TO_EXTRACT_IMAGES);

  const byPage = new Map<number, ExtractedPdfPhoto[]>();
  if (uniquePages.length === 0) return byPage;

  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const parser = new PDFParse({ data });

  try {
    const result = await parser.getImage({
      partial: uniquePages,
      imageThreshold: MIN_PHOTO_DIMENSION,
      imageBuffer: true,
      imageDataUrl: false,
    });

    // Pass 1: collect candidate images & count identical byte hashes across pages
    // so repeated inspector logos/watermarks are filtered out automatically.
    type RawPhoto = {
      pageNumber: number;
      width: number;
      height: number;
      bytes: Uint8Array;
      hash: string;
    };
    const rawByPage = new Map<number, RawPhoto[]>();
    const hashPages = new Map<string, Set<number>>();

    for (const page of result.pages) {
      const pageList: RawPhoto[] = [];
      for (const img of page.images) {
        if (!img.data || img.data.length < 1_500) continue;
        if (!isLikelyInspectionPhoto(img.width, img.height)) continue;
        const hash = createHash('sha256').update(img.data).digest('hex').slice(0, 16);
        const pagesWithHash = hashPages.get(hash) ?? new Set<number>();
        pagesWithHash.add(page.pageNumber);
        hashPages.set(hash, pagesWithHash);
        pageList.push({
          pageNumber: page.pageNumber,
          width: img.width,
          height: img.height,
          bytes: img.data,
          hash,
        });
      }
      if (pageList.length > 0) rawByPage.set(page.pageNumber, pageList);
    }

    const outDir = getExtractedPhotosDir(fileId);
    fs.mkdirSync(outDir, { recursive: true });

    // Pass 2: persist unique non-logo photos per page
    for (const [pageNumber, list] of rawByPage.entries()) {
      const seenOnPage = new Set<string>();
      const saved: ExtractedPdfPhoto[] = [];
      let index = 1;

      for (const photo of list) {
        const repeatCount = hashPages.get(photo.hash)?.size ?? 1;
        if (uniquePages.length >= 3 && repeatCount >= 3) continue; // Repeated logo/watermark
        if (seenOnPage.has(photo.hash)) continue;
        seenOnPage.add(photo.hash);

        const { ext, mimeType } = detectImageFormat(photo.bytes);
        const name = `p${pageNumber}_${index}.${ext}`;
        const filePath = path.join(outDir, name);
        fs.writeFileSync(filePath, photo.bytes);

        saved.push({
          name,
          filePath,
          mimeType,
          sizeBytes: photo.bytes.length,
          width: photo.width,
          height: photo.height,
          pageNumber,
        });
        index += 1;
        if (saved.length >= 8) break;
      }

      if (saved.length > 0) byPage.set(pageNumber, saved);
    }

    return byPage;
  } catch (error) {
    console.warn(
      `[PDF Photos] Could not extract embedded photos for ${fileId}:`,
      error instanceof Error ? error.message : String(error),
    );
    return byPage;
  } finally {
    await parser.destroy();
  }
}

/**
 * Map page-level extracted photos cleanly to the punch items extracted from
 * each page (distributing evenly in reading order when multiple items share a page).
 */
export function assignPhotosToItems<T extends { pageNumber?: number }>(
  items: T[],
  photosByPage: Map<number, ExtractedPdfPhoto[]>,
  fileId: string,
): Array<ExtractedPhotoPreview[]> {
  const result: Array<ExtractedPhotoPreview[]> = items.map(() => []);
  const indicesByPage = new Map<number, number[]>();

  items.forEach((item, idx) => {
    if (!item.pageNumber) return;
    const arr = indicesByPage.get(item.pageNumber) ?? [];
    arr.push(idx);
    indicesByPage.set(item.pageNumber, arr);
  });

  for (const [pageNumber, itemIndices] of indicesByPage.entries()) {
    const photos = photosByPage.get(pageNumber);
    if (!photos || photos.length === 0) continue;

    if (itemIndices.length === 1) {
      result[itemIndices[0]!] = photos.slice(0, MAX_PHOTOS_PER_ITEM).map((p) => ({
        name: p.name,
        url: `/api/files/${fileId}/extracted-photos/${p.name}`,
      }));
      continue;
    }

    const perItem = Math.max(1, Math.floor(photos.length / itemIndices.length));
    let cursor = 0;
    for (let i = 0; i < itemIndices.length && cursor < photos.length; i++) {
      const targetIdx = itemIndices[i]!;
      const remainingItems = itemIndices.length - i;
      const take = i === itemIndices.length - 1
        ? Math.min(MAX_PHOTOS_PER_ITEM, photos.length - cursor)
        : Math.min(MAX_PHOTOS_PER_ITEM, Math.max(1, Math.min(perItem, photos.length - cursor - (remainingItems - 1))));
      result[targetIdx] = photos.slice(cursor, cursor + take).map((p) => ({
        name: p.name,
        url: `/api/files/${fileId}/extracted-photos/${p.name}`,
      }));
      cursor += take;
    }
  }

  return result;
}
