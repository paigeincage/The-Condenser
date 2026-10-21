import { describe, expect, it } from 'vitest';
import { ApiError, responseErrorMessage } from './client';

describe('API error messages', () => {
  it('surfaces actionable extraction details instead of the generic wrapper', () => {
    expect(responseErrorMessage({
      error: 'Extraction failed',
      detail: 'Error: Try splitting this PDF into smaller files.',
    }, 'API error 500')).toBe('Try splitting this PDF into smaller files.');
  });

  it('keeps a structured upload error from the server', () => {
    expect(responseErrorMessage({
      error: 'Each file must be 64 MB or smaller.',
      code: 'FILE_TOO_LARGE',
    }, 'Upload error 413')).toBe('Each file must be 64 MB or smaller.');
  });

  it('renders ApiError as its useful message in existing toast templates', () => {
    expect(String(new ApiError('Each file must be 64 MB or smaller.', 413)))
      .toBe('Each file must be 64 MB or smaller.');
  });
});
