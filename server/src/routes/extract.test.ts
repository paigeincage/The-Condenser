import { describe, expect, it } from 'vitest';
import { shouldOcrSparsePdfPages } from './extract';
import type { LocalExtractionResult } from '../services/local-document-extract';

function result(strategy: LocalExtractionResult['strategy']): LocalExtractionResult {
  return { strategy, items: [] };
}

describe('PDF extraction routing', () => {
  it('OCRs sparse pages even when a non-strict native profile found items', () => {
    expect(shouldOcrSparsePdfPages(result('trec-summary'), 1)).toBe(true);
    expect(shouldOcrSparsePdfPages(result('numbered-deficiencies'), 2)).toBe(true);
  });

  it('skips OCR when there are no sparse pages or a strict report is complete', () => {
    expect(shouldOcrSparsePdfPages(result('none'), 0)).toBe(false);
    expect(shouldOcrSparsePdfPages(result('structured-confirmation'), 3)).toBe(false);
  });
});
