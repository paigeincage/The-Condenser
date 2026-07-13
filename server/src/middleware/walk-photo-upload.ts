import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import multer from 'multer';
import { UPLOADS_DIR } from './upload.js';

export const MAX_WALK_PHOTO_BYTES = 12 * 1024 * 1024;

const PHOTO_UPLOADS_DIR = path.join(UPLOADS_DIR, 'walk-photos');
const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
]);

const extensionByMime: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/avif': '.avif',
};

const storage = multer.diskStorage({
  destination(_req, _file, callback) {
    fs.mkdirSync(PHOTO_UPLOADS_DIR, { recursive: true });
    callback(null, PHOTO_UPLOADS_DIR);
  },
  filename(_req, file, callback) {
    callback(null, `${randomUUID()}${extensionByMime[file.mimetype] || ''}`);
  },
});

export const walkPhotoUpload = multer({
  storage,
  limits: {
    fileSize: MAX_WALK_PHOTO_BYTES,
    files: 1,
    fields: 10,
  },
  fileFilter(_req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
      return;
    }
    callback(null, true);
  },
});

/** Detect the supported image format from its binary header, not its client-supplied MIME type. */
export async function detectImageMime(filePath: string): Promise<string | null> {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(32);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const bytes = buffer.subarray(0, bytesRead);

    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      return 'image/png';
    }
    if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
      return 'image/webp';
    }
    if (bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp') {
      const brand = bytes.toString('ascii', 8, 12);
      if (brand === 'avif' || brand === 'avis') return 'image/avif';
      if (['heic', 'heix', 'hevc', 'hevx'].includes(brand)) return 'image/heic';
      if (brand === 'mif1' || brand === 'msf1') return 'image/heif';
    }
    return null;
  } finally {
    await handle.close();
  }
}

export function declaredMimeMatches(declared: string, detected: string): boolean {
  const heifFamily = new Set(['image/heic', 'image/heif']);
  return declared === detected || (heifFamily.has(declared) && heifFamily.has(detected));
}

export async function removeUploadedFile(filePath?: string): Promise<void> {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
