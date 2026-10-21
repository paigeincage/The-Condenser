import multer from 'multer';
import type { RequestHandler } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// On Railway, attach a volume and set UPLOADS_DIR to its mount path (e.g. /data/uploads)
// so uploaded files survive redeploys. Falls back to a local folder otherwise.
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '../../uploads');

export const MAX_SOURCE_FILE_BYTES = 64 * 1024 * 1024;
export const MAX_SOURCE_FILES = 20;
// Busboy emits its size-limit event when bytes equal the configured value.
// Add one byte so a file exactly at our advertised maximum remains valid.
const SOURCE_FILE_PARSER_LIMIT = MAX_SOURCE_FILE_BYTES + 1;

function sanitizeDirName(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '-').replace(/\s+/g, '_').substring(0, 100) || 'unknown';
}

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    // Organize files into folders by project address (set by the upload route)
    const projectFolder = req.body?.projectFolder || '';
    const dir = projectFolder
      ? path.join(UPLOADS_DIR, sanitizeDirName(projectFolder))
      : UPLOADS_DIR;
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(_req, file, cb) {
    // Keep original name but prefix with short UUID to avoid collisions
    const ext = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext).replace(/[<>:"/\\|?*]/g, '-');
    cb(null, `${base}_${randomUUID().slice(0, 8)}${ext}`);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: SOURCE_FILE_PARSER_LIMIT,
    files: MAX_SOURCE_FILES,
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
        error: 'Each file must be 64 MB or smaller.',
        code: 'FILE_TOO_LARGE',
        maxBytes: MAX_SOURCE_FILE_BYTES,
      },
    };
  }

  if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
    return {
      status: 400,
      body: {
        error: `You can upload up to ${MAX_SOURCE_FILES} files at a time.`,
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
    if (!response) {
      next(error);
      return;
    }

    res.status(response.status).json(response.body);
  });
};

export { UPLOADS_DIR };
