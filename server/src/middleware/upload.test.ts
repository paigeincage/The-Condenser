import multer from 'multer';
import { describe, expect, it } from 'vitest';
import {
  MAX_SOURCE_FILE_BYTES,
  MAX_SOURCE_FILES,
  isAllowedExtension,
  mapSourceUploadError,
} from './upload';

describe('source file upload limits', () => {
  it('returns a structured 413 response when a single-request upload exceeds the fallback ceiling', () => {
    const error = new multer.MulterError('LIMIT_FILE_SIZE');

    expect(mapSourceUploadError(error)).toEqual({
      status: 413,
      body: {
        error: 'Single-request upload limit exceeded. Use chunked upload for large files.',
        code: 'FILE_TOO_LARGE',
        maxBytes: MAX_SOURCE_FILE_BYTES,
      },
    });
  });

  it('returns a clear response when a single request exceeds the per-request file count', () => {
    const error = new multer.MulterError('LIMIT_FILE_COUNT');

    expect(mapSourceUploadError(error)).toEqual({
      status: 400,
      body: {
        error: `You can upload up to ${MAX_SOURCE_FILES} files per single request.`,
        code: 'TOO_MANY_FILES',
        maxFiles: MAX_SOURCE_FILES,
      },
    });
  });

  it('allows PDF, DOCX, XLSX, ZIP, HTML, and images while rejecting executables', () => {
    expect(isAllowedExtension('report.pdf')).toBe(true);
    expect(isAllowedExtension('web-report.html')).toBe(true);
    expect(isAllowedExtension('bundle.zip')).toBe(true);
    expect(isAllowedExtension('photo.heic')).toBe(true);
    expect(isAllowedExtension('script.exe')).toBe(false);
  });

  it('leaves non-Multer failures for the application error handler', () => {
    expect(mapSourceUploadError(new Error('disk unavailable'))).toBeNull();
  });
});
