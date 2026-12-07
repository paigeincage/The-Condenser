import { existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PDFParse } from 'pdf-parse';
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';

export const MAX_OCR_PDF_PAGES = 25;
export const OCR_PDF_RENDER_WIDTH = 1_600;

export type LocalOcrErrorCode =
  | 'OCR_ASSETS_MISSING'
  | 'OCR_INVALID_INPUT'
  | 'OCR_INVALID_PAGE_SELECTION'
  | 'OCR_PDF_PAGE_LIMIT'
  | 'OCR_PDF_READ_FAILED'
  | 'OCR_PDF_RENDER_FAILED'
  | 'OCR_RECOGNITION_FAILED';

export class LocalOcrError extends Error {
  readonly code: LocalOcrErrorCode;

  constructor(code: LocalOcrErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'LocalOcrError';
    this.code = code;
  }
}

export interface LocalOcrPageResult {
  /** One-based source page number. Images default to page 1. */
  page: number;
  /** Tesseract confidence on its 0-100 scale. */
  confidence: number;
  text: string;
}

export interface LocalOcrDocumentResult {
  text: string;
  /** Character-weighted mean of the recognized pages, on a 0-100 scale. */
  confidence: number;
  /** Total pages in the source PDF, including pages that were not selected. */
  pageCount: number;
  pages: LocalOcrPageResult[];
}

export interface LocalOcrAssetPaths {
  workerPath: string;
  corePath: string;
  langPath: string;
  trainedDataPath: string;
}

const require = createRequire(import.meta.url);
let cachedAssetPaths: LocalOcrAssetPaths | undefined;

/**
 * Resolve every Tesseract runtime asset from installed packages. Explicit local
 * paths prevent Tesseract from falling back to its public language-data CDN.
 */
export function getLocalOcrAssetPaths(): LocalOcrAssetPaths {
  if (cachedAssetPaths) return cachedAssetPaths;

  try {
    const tesseractRoot = path.dirname(require.resolve('tesseract.js/package.json'));
    const coreRoot = path.dirname(require.resolve('tesseract.js-core/package.json'));
    const languageRoot = path.dirname(require.resolve('@tesseract.js-data/eng/package.json'));
    const assetPaths: LocalOcrAssetPaths = {
      workerPath: path.join(tesseractRoot, 'src', 'worker-script', 'node', 'index.js'),
      corePath: coreRoot,
      // The smaller LSTM-only model is appropriate for OEM.LSTM_ONLY below.
      langPath: path.join(languageRoot, '4.0.0_best_int'),
      trainedDataPath: path.join(languageRoot, '4.0.0_best_int', 'eng.traineddata.gz'),
    };

    const missing = Object.entries(assetPaths)
      .filter(([key, assetPath]) => key !== 'corePath' && !existsSync(assetPath))
      .map(([, assetPath]) => assetPath);
    if (!existsSync(path.join(assetPaths.corePath, 'tesseract-core-lstm.wasm.js'))) {
      missing.push(path.join(assetPaths.corePath, 'tesseract-core-lstm.wasm.js'));
    }

    if (missing.length > 0) {
      throw new Error(`Missing local OCR asset(s): ${missing.join(', ')}`);
    }

    cachedAssetPaths = Object.freeze(assetPaths);
    return cachedAssetPaths;
  } catch (error) {
    if (error instanceof LocalOcrError) throw error;
    throw new LocalOcrError(
      'OCR_ASSETS_MISSING',
      'Offline OCR is not installed correctly. The bundled English OCR assets could not be found.',
      error,
    );
  }
}

// Chaining all work through one settled promise keeps CPU- and memory-intensive
// OCR jobs from running concurrently within this server process.
let ocrJobQueue: Promise<void> = Promise.resolve();

function enqueueOcrJob<T>(job: () => Promise<T>): Promise<T> {
  const result = ocrJobQueue.then(job, job);
  ocrJobQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function withOcrWorker<T>(job: (worker: Worker) => Promise<T>): Promise<T> {
  const assets = getLocalOcrAssetPaths();
  let worker: Worker | undefined;

  try {
    worker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: assets.workerPath,
      corePath: assets.corePath,
      langPath: assets.langPath,
      gzip: true,
      // Always load the packaged model and never write a decompressed cache file
      // into the application's working directory.
      cacheMethod: 'none',
    });
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
      user_defined_dpi: '180',
    });
    return await job(worker);
  } catch (error) {
    if (error instanceof LocalOcrError) throw error;
    throw new LocalOcrError(
      'OCR_RECOGNITION_FAILED',
      'This image could not be read by the offline OCR processor.',
      error,
    );
  } finally {
    if (worker) {
      // Cleanup failure must not hide the useful recognition/rendering error.
      await worker.terminate().catch(() => undefined);
    }
  }
}

async function recognizeWithWorker(
  worker: Worker,
  image: Buffer,
  page: number,
): Promise<LocalOcrPageResult> {
  try {
    const result = await worker.recognize(image);
    return {
      page,
      text: result.data.text.trim(),
      confidence: clampConfidence(result.data.confidence),
    };
  } catch (error) {
    throw new LocalOcrError(
      'OCR_RECOGNITION_FAILED',
      `Page ${page} could not be read by the offline OCR processor.`,
      error,
    );
  }
}

/** Recognize a supported encoded image buffer (PNG, JPEG, WebP, GIF, BMP, or PBM). */
export async function ocrImageBuffer(image: Buffer, page = 1): Promise<LocalOcrPageResult> {
  assertNonEmptyBuffer(image, 'image');
  assertPageNumber(page);

  return await enqueueOcrJob(() => withOcrWorker((worker) => recognizeWithWorker(worker, image, page)));
}

/**
 * Render and recognize PDF pages one at a time so the service never retains all
 * rendered page images in memory. A caller may select up to eight pages from a
 * longer PDF; otherwise PDFs longer than eight pages are rejected before OCR.
 */
export async function ocrPdfBuffer(
  pdf: Buffer,
  selectedPages?: readonly number[],
): Promise<LocalOcrDocumentResult> {
  assertNonEmptyBuffer(pdf, 'PDF');

  return await enqueueOcrJob(async () => {
    // Copy the Node Buffer because PDF.js may transfer ownership of its typed array.
    const parser = new PDFParse({ data: new Uint8Array(pdf) });

    try {
      let pageCount: number;
      try {
        const info = await parser.getInfo();
        pageCount = info.total;
      } catch (error) {
        throw new LocalOcrError(
          'OCR_PDF_READ_FAILED',
          'This PDF could not be opened by the offline OCR processor.',
          error,
        );
      }

      const pagesToRead = resolveSelectedPages(pageCount, selectedPages);
      const pages = await withOcrWorker(async (worker) => {
        const recognized: LocalOcrPageResult[] = [];

        for (const page of pagesToRead) {
          let rendered: Awaited<ReturnType<PDFParse['getScreenshot']>>;
          try {
            rendered = await parser.getScreenshot({
              partial: [page],
              desiredWidth: OCR_PDF_RENDER_WIDTH,
              imageBuffer: true,
              imageDataUrl: false,
            });
          } catch (error) {
            throw new LocalOcrError(
              'OCR_PDF_RENDER_FAILED',
              `Page ${page} could not be rendered for offline OCR.`,
              error,
            );
          }

          const screenshot = rendered.pages[0];
          if (!screenshot?.data?.byteLength) {
            throw new LocalOcrError(
              'OCR_PDF_RENDER_FAILED',
              `Page ${page} did not produce an image for offline OCR.`,
            );
          }

          recognized.push(
            await recognizeWithWorker(worker, Buffer.from(screenshot.data), page),
          );
        }

        return recognized;
      });

      return {
        text: pages.map(({ text }) => text).filter(Boolean).join('\n\n'),
        confidence: documentConfidence(pages),
        pageCount,
        pages,
      };
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  });
}

function assertNonEmptyBuffer(value: Buffer, label: string): void {
  if (!Buffer.isBuffer(value) || value.length === 0) {
    throw new LocalOcrError(
      'OCR_INVALID_INPUT',
      `A non-empty ${label} buffer is required for offline OCR.`,
    );
  }
}

function assertPageNumber(page: number): void {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new LocalOcrError(
      'OCR_INVALID_PAGE_SELECTION',
      'OCR page numbers must be positive whole numbers.',
    );
  }
}

function resolveSelectedPages(
  pageCount: number,
  selectedPages?: readonly number[],
): number[] {
  if (!Number.isSafeInteger(pageCount) || pageCount < 1) {
    throw new LocalOcrError(
      'OCR_PDF_READ_FAILED',
      'The PDF does not contain any readable pages.',
    );
  }

  if (selectedPages === undefined) {
    if (pageCount > MAX_OCR_PDF_PAGES) {
      throw new LocalOcrError(
        'OCR_PDF_PAGE_LIMIT',
        `Scanned PDFs are limited to ${MAX_OCR_PDF_PAGES} OCR pages at a time. Select or split this ${pageCount}-page PDF and try again.`,
      );
    }
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  if (selectedPages.length === 0) {
    throw new LocalOcrError(
      'OCR_INVALID_PAGE_SELECTION',
      'Select at least one PDF page for offline OCR.',
    );
  }
  if (selectedPages.length > MAX_OCR_PDF_PAGES) {
    throw new LocalOcrError(
      'OCR_PDF_PAGE_LIMIT',
      `Select no more than ${MAX_OCR_PDF_PAGES} PDF pages for offline OCR.`,
    );
  }

  const uniquePages: number[] = [];
  const seen = new Set<number>();
  for (const page of selectedPages) {
    assertPageNumber(page);
    if (page > pageCount) {
      throw new LocalOcrError(
        'OCR_INVALID_PAGE_SELECTION',
        `PDF page ${page} is outside this document's 1-${pageCount} page range.`,
      );
    }
    if (!seen.has(page)) {
      seen.add(page);
      uniquePages.push(page);
    }
  }

  return uniquePages;
}

function clampConfidence(confidence: number): number {
  if (!Number.isFinite(confidence)) return 0;
  return Math.min(100, Math.max(0, confidence));
}

function documentConfidence(pages: readonly LocalOcrPageResult[]): number {
  if (pages.length === 0) return 0;

  const weighted = pages.reduce(
    (total, page) => {
      const weight = Math.max(page.text.replace(/\s/g, '').length, 1);
      return {
        confidence: total.confidence + page.confidence * weight,
        weight: total.weight + weight,
      };
    },
    { confidence: 0, weight: 0 },
  );

  return weighted.confidence / weighted.weight;
}
