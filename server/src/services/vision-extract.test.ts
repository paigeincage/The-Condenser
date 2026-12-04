import { describe, expect, it } from 'vitest';
import {
  deduplicateExtractedItems,
  safeParseExtractedJson,
  splitIntoChunks,
} from './vision-extract.js';

describe('chunked AI fallback utilities', () => {
  it('strips markdown code fences and recovers truncated JSON arrays safely', () => {
    const fenced = '```json\n[{"text":"Fix leak","trade":"Plumbing","priority":"elevated","location":"Bath","repaired":false}]\n```';
    expect(safeParseExtractedJson(fenced)).toHaveLength(1);

    const truncated = '[{"text":"Item 1","trade":"HVAC","priority":"normal","location":null,"repaired":false},{"text":"Item 2","trade":"Roo';
    const recovered = safeParseExtractedJson(truncated);
    expect(recovered).toHaveLength(1);
    expect(recovered[0]!.text).toBe('Item 1');
  });

  it('splits large reports into <= 15,000 char chunks', () => {
    const big = Array.from({ length: 40 }, (_, i) => `Section ${i}\n${'x'.repeat(1000)}`).join('\n\n');
    const chunks = splitIntoChunks(big, 15_000);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.length <= 15_000)).toBe(true);
  });

  it('deduplicates overlapping items across chunks', () => {
    const deduped = deduplicateExtractedItems([
      { text: 'Missing roof flashing at chimney chase', trade: 'Roofing', priority: 'hot', location: 'Roof', repaired: false },
      { text: 'Missing roof flashing at chimney chase area', trade: 'Roofing', priority: 'hot', location: 'Roof', repaired: false },
      { text: 'Adjust front entry door latch', trade: 'Door Hardware', priority: 'normal', location: 'Entry', repaired: false },
    ]);
    expect(deduped).toHaveLength(2);
  });
});
