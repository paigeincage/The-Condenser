import multer from 'multer';
import type { RequestHandler } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// On Railway, attach a volume and set UPLOADS_DIR to its mount path (e.g. /data/uploads)
// so uploaded files survive redeploys. Falls back to a local folder otherwise.
const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR || path.join(__dirname, '../../uploads'),
);

// Single-request multipart fallback limit; files larger than CHUNK_SIZE_BYTES are
// uploaded automatically in 8 MB chunks via /api/files/upload/init|chunk|complete
// so users have no practical file-size or batch-count limit.
export const MAX_SOURCE_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_SOURCE_FILES = 100;
export const CHUNK_UPLOAD_MAX_BYTES = 16 * 1024 * 1024;
const SOURCE_FILE_PARSER_LIMIT = MAX_SOURCE_FILE_BYTES + 1;

export const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.xlsx',
  '.xlsm',
  '.csv',
  '.txt',
  '.html',
  '.htm',
  '.zip',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.heic',
  '.heif',
]);

export function isAllowedExtension(fileName: string): boolean {
  const ext = path.extname(fileName).toLowerCase();
  return !ext || ALLOWED_EXTENSIONS.has(ext);
}

export function sanitizeDirName(name: string): string {
  const cleaned = name
    .replace(/\0/g, '')
    .replace(/\.\./g, '')
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '')
    .substring(0, 100);
  return cleaned || 'unknown';
}

export function resolveSafeUploadDir(folder: string, userId?: string): string {
  const segments = [UPLOADS_DIR];
  if (userId) segments.push(sanitizeDirName(userId));
  if (folder) segments.push(sanitizeDirName(folder));
  const target = path.resolve(...segments);
  const relative = path.relative(UPLOADS_DIR, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return UPLOADS_DIR;
  }
  return target;
}

export function buildSafeFileName(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const base = path
    .basename(originalName, path.extname(originalName))
    .replace(/[<>:"/\\|?*\0]/g, '-')
    .replace(/\.\./g, '')
    .slice(0, 80) || 'upload';
  return `${base}_${randomUUID().slice(0, 8)}${ext}`;
}

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const projectFolder = typeof req.body?.projectFolder === 'string' ? req.body.projectFolder : '';
    const userId = req.user?.userId;
    const dir = resolveSafeUploadDir(projectFolder, userId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(_req, file, cb) {
    cb(null, buildSafeFileName(file.originalname));
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: SOURCE_FILE_PARSER_LIMIT,
    files: MAX_SOURCE_FILES,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error(`Unsupported file type (${ext}). Supported: PDF, DOCX, XLSX, CSV, TXT, HTML, ZIP, and images.`));
      return;
    }
    cb(null, true);
  },
});

export const uploadChunk = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: CHUNK_UPLOAD_MAX_BYTES,
    files: 1,
  },
});

interface UploadErrorResponse {
  status: number;
  body: {
    error: string;
    code: string;
    maxBytes?: number;
    maxFiles?: number;
  };
}

export function mapSourceUploadError(error: unknown): UploadErrorResponse | null {
  if (!(error instanceof multer.MulterError)) return null;

  if (error.code === 'LIMIT_FILE_SIZE') {
    return {
      status: 413,
      body: {
        error: 'Single-request upload limit exceeded. Use chunked upload for large files.',
        code: 'FILE_TOO_LARGE',
        maxBytes: MAX_SOURCE_FILE_BYTES,
      },
    };
  }

  if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
    return {
      status: 400,
      body: {
        error: `You can upload up to ${MAX_SOURCE_FILES} files per single request.`,
        code: 'TOO_MANY_FILES',
        maxFiles: MAX_SOURCE_FILES,
      },
    };
  }

  return {
    status: 400,
    body: {
      error: 'The upload could not be accepted. Please check the files and try again.',
      code: 'INVALID_UPLOAD',
    },
  };
}

const receiveSourceFiles = upload.array('files', MAX_SOURCE_FILES);

export const uploadSourceFiles: RequestHandler = (req, res, next) => {
  receiveSourceFiles(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    const response = mapSourceUploadError(error);
    if (response) {
      res.status(response.status).json(response.body);
      return;
    }

    if (error instanceof Error && error.message.startsWith('Unsupported file type')) {
      res.status(415).json({ error: error.message, code: 'UNSUPPORTED_FILE_TYPE' });
      return;
    }

    next(error);
  });
};

export { UPLOADS_DIR };
