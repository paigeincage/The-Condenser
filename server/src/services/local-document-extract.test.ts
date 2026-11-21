import { describe, expect, it } from 'vitest';
import {
  extractLocalTableCandidates,
  extractLocalTextCandidates,
} from './local-document-extract';

describe('local deterministic document extraction', () => {
  it('preserves the strict confirmation report profile', () => {
    const text = `Example Home Complete Confirmation
Total issues: 10
` + Array.from({ length: 10 }, (_, index) => {
      const number = index + 1;
      return `${number}. Room ${number}\nRepair cracked drywall ${number}\n${number === 2 ? 'Major' : 'Minor'} issue`;
    }).join('\n');

    const result = extractLocalTextCandidates(text);
    expect(result.strategy).toBe('structured-confirmation');
    expect(result.items).toHaveLength(10);
    expect(result.items[1]).toMatchObject({
      text: 'Repair cracked drywall 2',
      location: 'Room 2',
      severity: 'major',
    });
  });

  it('extracts individual findings from a TREC General Summary', () => {
    const text = `
General Summary
I. STRUCTURAL SYSTEMS
B. Grading and Drainage
Deficient
(1) Extensions should be added to the downspouts.
(2) Grading retains water and needs adjustment.
E. Walls (Interior and Exterior)
Deficient
(1) Exterior penetrations should be sealed.
-- 2 of 3 --
(2) Mortar joints are separated and need repair.
V. APPLIANCES
D. Ranges, Cooktops and Ovens
Deficient
(1) The oven functioned as designed.
(2) The anti-tip device is missing and should be installed.
Home inspectors are not required to calculate repair costs.
`;

    const result = extractLocalTextCandidates(text);
    expect(result.strategy).toBe('trec-summary');
    expect(result.items.map((item) => item.text)).toEqual([
      'Extensions should be added to the downspouts.',
      'Grading retains water and needs adjustment.',
      'Exterior penetrations should be sealed.',
      'Mortar joints are separated and need repair.',
      'The anti-tip device is missing and should be installed.',
    ]);
    expect(result.items[2]?.location).toBe('Walls (Interior and Exterior)');
  });

  it('extracts numbered deficiency findings and keeps section context', () => {
    const text = `
D. Roof Structure and Attic
1: Missing kick-out flashing observed.
Deficiencies
Kick-out flashing should be installed to prevent moisture intrusion.
Recommendation: Contact a qualified roofer.
2: Damaged fascia boards and trim pieces observed.
Deficiencies
Repair or replacement is recommended.
E. Walls (Interior and Exterior)
1: Butt joints in cement siding need sealant.
Deficiencies
Seal the siding joints.
`;

    const result = extractLocalTextCandidates(text);
    expect(result.strategy).toBe('numbered-deficiencies');
    expect(result.items).toHaveLength(3);
    expect(result.items[0]).toMatchObject({
      text: 'Missing kick-out flashing observed.',
      location: 'Roof Structure and Attic',
    });
    expect(result.items[2]?.location).toBe('Walls (Interior and Exterior)');
  });

  it('parses explicit punch lists and ignores positive-only rows', () => {
    const result = extractLocalTextCandidates(`
Kitchen
- Cabinet door is chipped and needs touch-up
- Sink looks good
Primary Bedroom
1. Patch cracked drywall above the window
2. Door does not latch
`);

    expect(result.strategy).toBe('explicit-list');
    expect(result.items.map((item) => [item.location, item.text])).toEqual([
      ['Kitchen', 'Cabinet door is chipped and needs touch-up'],
      ['Primary Bedroom', 'Patch cracked drywall above the window'],
      ['Primary Bedroom', 'Door does not latch'],
    ]);
  });

  it('maps table columns, completed status, severity, and explicit trade', () => {
    const result = extractLocalTableCandidates([
      ['Item', 'Room', 'Status', 'Priority', 'Trade'],
      ['Replace leaking faucet', 'Kitchen', 'Open', 'Major', 'Plumbing'],
      ['Patch drywall', 'Hall', 'Completed', 'Minor', 'Drywall'],
      ['Looks good', 'Garage', 'Open', '', 'Garage'],
    ]);

    expect(result.strategy).toBe('table');
    expect(result.items).toEqual([
      expect.objectContaining({
        text: 'Replace leaking faucet',
        location: 'Kitchen',
        repaired: false,
        severity: 'major',
        explicitTrade: 'Plumbing',
      }),
      expect.objectContaining({
        text: 'Patch drywall',
        location: 'Hall',
        repaired: true,
        severity: 'minor',
        explicitTrade: 'Drywall',
      }),
    ]);
  });

  it('resets table columns at repeated worksheet headers', () => {
    const result = extractLocalTableCandidates([
      ['Item', 'Room', 'Status'],
      ['Replace leaking faucet', 'Kitchen', 'Open'],
      ['Room', 'Issue', 'Status'],
      ['Bathroom', 'Patch cracked drywall', 'Completed'],
    ]);

    expect(result.items).toEqual([
      expect.objectContaining({
        text: 'Replace leaking faucet',
        location: 'Kitchen',
        repaired: false,
      }),
      expect.objectContaining({
        text: 'Patch cracked drywall',
        location: 'Bathroom',
        repaired: true,
      }),
    ]);
  });

  it('rejects unrelated headerless tables but keeps actionable rows', () => {
    const contacts = extractLocalTableCandidates([
      ['Name', 'Email'],
      ['Pat Painter', 'pat@example.com'],
      ['Sam Smith', 'sam@example.com'],
    ]);
    expect(contacts).toEqual({ items: [], strategy: 'none' });

    const punchList = extractLocalTableCandidates([
      ['Kitchen', 'Replace leaking faucet'],
      ['Hall', 'Patch cracked drywall'],
    ]);
    expect(punchList.items.map((item) => item.text)).toEqual([
      'Kitchen — Replace leaking faucet',
      'Hall — Patch cracked drywall',
    ]);
  });

  it('returns no items for unrelated narrative text', () => {
    const result = extractLocalTextCandidates(
      'This inspection report is for the benefit of the client and does not provide a warranty.',
    );
    expect(result).toEqual({ items: [], strategy: 'none' });
  });

  it('can disable partial generic parsing for unknown PDF layouts', () => {
    const result = extractLocalTextCandidates(
      'Kitchen\n- Repair the leaking faucet\n- Replace the broken switch',
      { allowGeneric: false },
    );
    expect(result).toEqual({ items: [], strategy: 'none' });
  });
});
