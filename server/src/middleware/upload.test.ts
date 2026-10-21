import multer from 'multer';
import { describe, expect, it } from 'vitest';
import {
  MAX_SOURCE_FILE_BYTES,
  MAX_SOURCE_FILES,
  mapSourceUploadError,
} from './upload';

describe('source file upload limits', () => {
  it('returns a structured 413 response when a file exceeds 64 MB', () => {
    const error = new multer.MulterError('LIMIT_FILE_SIZE');

    expect(mapSourceUploadError(error)).toEqual({
      status: 413,
      body: {
        error: 'Each file must be 64 MB or smaller.',
        code: 'FILE_TOO_LARGE',
        maxBytes: MAX_SOURCE_FILE_BYTES,
      },
    });
  });

  it('returns a clear response when a batch exceeds 20 files', () => {
    const error = new multer.MulterError('LIMIT_FILE_COUNT');

    expect(mapSourceUploadError(error)).toEqual({
      status: 400,
      body: {
        error: `You can upload up to ${MAX_SOURCE_FILES} files at a time.`,
        code: 'TOO_MANY_FILES',
        maxFiles: MAX_SOURCE_FILES,
      },
    });
  });

  it('leaves non-Multer failures for the application error handler', () => {
    expect(mapSourceUploadError(new Error('disk unavailable'))).toBeNull();
  });
});
