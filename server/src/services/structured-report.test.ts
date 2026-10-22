import { describe, expect, it } from 'vitest';
import { parseStructuredInspectionReport } from './structured-report';

describe('structured inspection report parsing', () => {
  it('extracts numbered issues, joined descriptions, locations, and severity', () => {
    const text = `
Example Home Complete Confirmation
Total issues: 10
1. Kitchen
Cabinet door is chipped and needs
touch-up
Minor issue
2. Exterior
Active leak at the hose bib
Major issue
3. Laundry Room
Missing door hardware
Missing issue
${Array.from(
  { length: 7 },
  (_, index) => `${index + 4}. Room ${index + 4}\nGeneric repair ${index + 4}\nMinor issue`,
).join('\n')}`;

    const result = parseStructuredInspectionReport(text);
    expect(result).toHaveLength(10);
    expect(result.slice(0, 3)).toEqual([
      {
        number: 1,
        location: 'Kitchen',
        text: 'Cabinet door is chipped and needs touch-up',
        severity: 'minor',
      },
      {
        number: 2,
        location: 'Exterior',
        text: 'Active leak at the hose bib',
        severity: 'major',
      },
      {
        number: 3,
        location: 'Laundry Room',
        text: 'Missing door hardware',
        severity: 'missing',
      },
    ]);
  });

  it('ignores page furniture and unnumbered Looks Good sections', () => {
    const text = `Example Home Complete Confirmation
Total issues: 10
` + Array.from({ length: 10 }, (_, index) => {
      const number = index + 1;
      if (number !== 4) return `${number}. Room ${number}\nRepair item ${number}\nMinor issue`;
      return `4. Hallway\nDrywall needs touch-up\n-- 2 of 4 --
Example Home Complete Confirmation, Lot 42 10/20/2026
© Example Builder. All rights reserved. 2
Minor issue`;
    }).join('\n') + `
Kitchen
Looks Good
`;

    const result = parseStructuredInspectionReport(text);
    expect(result).toHaveLength(10);
    expect(result[3]).toEqual({
      number: 4,
      location: 'Hallway',
      text: 'Drywall needs touch-up',
      severity: 'minor',
    });
  });

  it('rejects short or incomplete numbered documents to avoid partial extraction', () => {
    expect(parseStructuredInspectionReport('Example Home Complete Confirmation\nTotal issues: 1\n1. Room\nRepair\nMinor issue')).toEqual([]);
    expect(parseStructuredInspectionReport('1. Scope\nGeneral information only')).toEqual([]);
  });

  it('rejects non-contiguous item sequences', () => {
    const text = `Example Home Complete Confirmation
Total issues: 10
` + Array.from(
      { length: 10 },
      (_, index) => `${index + 2}. Room\nRepair\nMinor issue`,
    ).join('\n');
    expect(parseStructuredInspectionReport(text)).toEqual([]);
  });

  it('requires the report signature and a matching declared issue count', () => {
    const body = Array.from(
      { length: 10 },
      (_, index) => `${index + 1}. Room\nRepair\nMinor issue`,
    ).join('\n');
    expect(parseStructuredInspectionReport(body)).toEqual([]);
    expect(parseStructuredInspectionReport(`Example Home Complete Confirmation\nTotal issues: 11\n${body}`)).toEqual([]);
  });
});
