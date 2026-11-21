import { describe, expect, it } from 'vitest';
import { ExtractionInputError, mapExtractionError } from './extraction-errors';

describe('extraction error mapping', () => {
  it('preserves safe local input errors', () => {
    expect(mapExtractionError(new ExtractionInputError(
      'No reliable punch items were found.',
      'NO_ITEMS_FOUND',
    ))).toEqual({
      status: 422,
      body: {
        error: 'No reliable punch items were found.',
        code: 'NO_ITEMS_FOUND',
      },
    });
  });
  it.each([
    'Your credit balance is too low to access the provider API.',
    'The API key failed authentication.',
    'The upstream service is overloaded or rate limited.',
  ])('does not surface obsolete provider guidance for unexpected errors: %s', (message) => {
    expect(mapExtractionError(new Error(message))).toEqual({
      status: 500,
      body: {
        error: 'The file was read, but its punch items could not be extracted. Please try again.',
        code: 'EXTRACTION_FAILED',
      },
    });
  });

  it('keeps scanned PDF limits actionable', () => {
    const message = 'This PDF has no readable text layer and is over 30 MB, which is too large to scan. Try splitting it into smaller files.';
    expect(mapExtractionError(new Error(message))).toEqual({
      status: 422,
      body: { error: message, code: 'PDF_SCAN_LIMIT' },
    });
  });

  it('turns encrypted PDF failures into safe, actionable guidance', () => {
    expect(mapExtractionError(new Error('PDF is encrypted and requires a password'))).toEqual({
      status: 422,
      body: {
        error: 'This PDF is password-protected. Save an unlocked copy and upload it again.',
        code: 'PDF_PASSWORD_REQUIRED',
      },
    });
  });

  it('does not expose unexpected internal errors', () => {
    expect(mapExtractionError(new Error('secret provider detail'))).toEqual({
      status: 500,
      body: {
        error: 'The file was read, but its punch items could not be extracted. Please try again.',
        code: 'EXTRACTION_FAILED',
      },
    });
  });
});
