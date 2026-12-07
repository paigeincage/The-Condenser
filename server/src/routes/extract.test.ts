import { describe, expect, it } from 'vitest';
import {
  shouldAutoFallbackToAi,
  shouldKeepNativeItemsOnOcrError,
  shouldOcrSparsePdfPages,
  stripHtmlToText,
} from './extract';
import { extractLocalTextCandidates } from '../services/local-document-extract';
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

  it('auto-falls back to AI when local extraction finds zero items and an API key is configured', () => {
    expect(shouldAutoFallbackToAi(0, true)).toBe(true);
    expect(shouldAutoFallbackToAi(0, true, 'local')).toBe(true);
    expect(shouldAutoFallbackToAi(0, false)).toBe(false);
    expect(shouldAutoFallbackToAi(5, true)).toBe(false);
    expect(shouldAutoFallbackToAi(0, true, 'local-only')).toBe(false);
  });

  it('keeps native PDF items if sparse-page OCR fails on photo-only pages', () => {
    expect(shouldKeepNativeItemsOnOcrError(12)).toBe(true);
    expect(shouldKeepNativeItemsOnOcrError(0)).toBe(false);
  });

  it('strips saved HTML web reports into extractable inspection findings locally', () => {
    const html = `
      <html><head><style>.x{color:red}</style></head><body>
        <h1>Spectora Inspection Report</h1>
        <h2>Report Summary</h2>
        <h3>Kitchen</h3>
        <ul>
          <li>Under-sink drain trap is leaking</li>
          <li>Dishwasher functioned as intended</li>
        </ul>
      </body></html>
    `;
    const plain = stripHtmlToText(html);
    const extracted = extractLocalTextCandidates(plain);
    expect(extracted.items).toHaveLength(1);
    expect(extracted.items[0]).toMatchObject({
      text: 'Under-sink drain trap is leaking',
      location: 'Kitchen',
    });
  });
});
