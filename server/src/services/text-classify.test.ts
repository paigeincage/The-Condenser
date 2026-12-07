import { describe, expect, it } from 'vitest';
import { classifyTextItems } from './text-classify';

describe('local text classification', () => {
  it('uses exact normalized feedback before keyword rules', async () => {
    const results = await classifyTextItems(
      ['  Fix   GARAGE-door!!! ', 'Fix garage doors'],
      [{ text: 'fix garage door', correctedTrade: 'Painting & Touch-Up' }],
    );

    expect(results[0]).toMatchObject({
      text: 'Fix   GARAGE-door!!!',
      trade: 'Painting & Touch-Up',
      method: 'feedback',
    });
    expect(results[1]).toMatchObject({
      text: 'Fix garage doors',
      trade: 'Garage Door',
      method: 'keyword',
    });
  });

  it('learns from prior user corrections for otherwise-uncategorized items via local phrase similarity', async () => {
    const results = await classifyTextItems(
      ['Pergola ledger brackets loose'],
      [{ text: 'Loose pergola ledger bracket observed', correctedTrade: 'Framing / Siding' }],
    );

    expect(results[0]).toMatchObject({
      trade: 'Framing / Siding',
      method: 'feedback',
    });
  });

  it('uses the first valid exact correction and accepts Uncategorized', async () => {
    const [latest, suppressed] = await classifyTextItems(
      ['Replace faucet', 'Patch drywall'],
      [
        { text: 'Replace faucet', correctedTrade: 'Electrical' },
        { text: 'replace faucet', correctedTrade: 'Plumbing' },
        { text: 'Patch drywall', correctedTrade: 'Uncategorized' },
      ],
    );

    expect(latest).toMatchObject({ trade: 'Electrical', method: 'feedback' });
    expect(suppressed).toMatchObject({ trade: 'Uncategorized', method: 'feedback' });
  });

  it('ignores invalid corrections and keeps unmatched items local', async () => {
    const results = await classifyTextItems(
      ['Repair leaking faucet', 'Owner review required', '   '],
      [{ text: 'Repair leaking faucet', correctedTrade: 'Invented Trade' }],
    );

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ trade: 'Plumbing', method: 'keyword' });
    expect(results[1]).toEqual({
      text: 'Owner review required',
      trade: 'Uncategorized',
      priority: 'normal',
      location: null,
      method: 'unmatched',
    });
  });
});
