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
  it('reports exhausted provider credits without blaming the PDF', () => {
    expect(mapExtractionError(new Error('Your credit balance is too low to access the Anthropic API.')))
      .toEqual({
        status: 503,
        body: {
          error: 'AI extraction is unavailable because the Anthropic API account is out of credits. Add credits or update the API key, then try again.',
          code: 'AI_CREDITS_REQUIRED',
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
