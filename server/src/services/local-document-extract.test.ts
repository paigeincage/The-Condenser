import { describe, expect, it } from 'vitest';
import {
  cleanPunchSentence,
  extractLocalTableCandidates,
  extractLocalTextCandidates,
  sanitizeLocation,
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

  it('extracts Spectora-style numbered findings with custom severity badges and skips informational items', () => {
    const text = `
SUPER INSPECTOR
2025 TREC REI 7-6 SUPER INSPECTOR*
Comment Key:
Significant/Major Concerns
Marginal Concerns
Minor Concerns/Maintenance Items/FYI
I. STRUCTURAL SYSTEMS
A. Foundations
1: Corner Pop
Minor Concerns/Maintenance Items/FYI
Foundation corner fracture(s) existed.
E. Walls (Interior and Exterior)
1: Wall flashing not properly sealed or installed
Marginal Concerns
Improper flashing can allow moisture intrusion.
2: General construction note
Informational
Standard wood stick framing observed.
III. ELECTRICAL SYSTEMS
A. Service Entrance and Panels
1: Double-tapped neutral conductor
Safety Hazard
Immediate correction by a licensed electrician is recommended.
`;

    const result = extractLocalTextCandidates(text, { allowGeneric: false });
    expect(result.strategy).toBe('numbered-deficiencies');
    expect(result.items).toHaveLength(3);
    expect(result.items[0]).toMatchObject({
      text: 'Corner Pop',
      location: 'Foundations',
      severity: 'minor',
    });
    expect(result.items[1]).toMatchObject({
      text: 'Wall flashing not properly sealed or installed',
      location: 'Walls (Interior and Exterior)',
    });
    expect(result.items[2]).toMatchObject({
      text: 'Double-tapped neutral conductor',
      location: 'Service Entrance and Panels',
      severity: 'critical',
    });
  });

  it('extracts hierarchical Spectora/HomeGauge findings with inline badges and Location overrides', () => {
    const text = `
Spectora Inspection Report
1. Roof
1.1.1 Damaged roof shingles - Repair / Replace
Location: Rear Slope
Several shingles are torn and lifted near the valley.
2. Plumbing
2.1.1 Active leak under sink
Safety Hazard
Location: Primary Bathroom
Water dripping from the P-trap onto the cabinet floor.
2.1.2 Shutoff valve location
Informational
Main shutoff is located in the garage.
`;

    const result = extractLocalTextCandidates(text, { allowGeneric: false });
    expect(result.strategy).toBe('numbered-deficiencies');
    expect(result.items).toEqual([
      expect.objectContaining({
        text: 'Damaged roof shingles',
        location: 'Rear Slope',
        severity: 'major',
      }),
      expect.objectContaining({
        text: 'Active leak under sink',
        location: 'Primary Bathroom',
        severity: 'critical',
      }),
    ]);
  });

  it('extracts deficient rows from condition-checklist PDF reports while ignoring Good/N/A rows', () => {
    const text = `
Property Info
Bedrooms 3
Bathrooms 1.5
Home Inspection
Roof
Title Conditions Comments
Chimney/Chimney Cap N/A
Soffits and fascia Repair
Shingles Cracked or Missing
Penetrations Sealed No
Dining Room
Title Conditions Comments
Baseboards Good
Ceiling Good Needs touch up paint on corner
Interior Paint Repair
Bedroom 2
Title Conditions Comments
Baseboards Repair
Bathroom 2
Title Conditions Comments
Baseboards Good This is a half bath
Sink Good
`;

    const result = extractLocalTextCandidates(text, { allowGeneric: false });
    expect(result.strategy).toBe('inspection-checklist');
    expect(result.items.map((item) => [item.location, item.text])).toEqual([
      ['Roof', 'Soffits and fascia — Repair'],
      ['Roof', 'Shingles — Cracked or Missing'],
      ['Roof', 'Penetrations Sealed — No'],
      ['Dining Room', 'Ceiling — Needs touch up paint on corner'],
      ['Dining Room', 'Interior Paint — Repair'],
      ['Bedroom 2', 'Baseboards — Repair'],
    ]);
  });

  it('extracts findings from non-TREC Report Summary sections even with allowGeneric false', () => {
    const text = `
Home Inspection Report
Report Summary
Kitchen
- Under-sink drain line is leaking at the slip joint
- Dishwasher operated as intended
Exterior
- Missing caulk along rear window trim
Full Report
This report is for the benefit of the client and does not warrant future performance.
`;

    const result = extractLocalTextCandidates(text, { allowGeneric: false });
    expect(result.strategy).toBe('report-summary');
    expect(result.items.map((item) => [item.location, item.text])).toEqual([
      ['Kitchen', 'Under-sink drain line is leaking at the slip joint'],
      ['Exterior', 'Missing caulk along rear window trim'],
    ]);
  });

  it('rejects non-location headings and cleans extracted sentences professionally', () => {
    expect(sanitizeLocation('Report Overview')).toBeNull();
    expect(sanitizeLocation('Other')).toBeNull();
    expect(sanitizeLocation('Important Information')).toBeNull();
    expect(sanitizeLocation('Comment Key')).toBeNull();
    expect(sanitizeLocation('1955 Settlers Glen')).toBeNull();
    expect(sanitizeLocation('https://spectora.com/report')).toBeNull();
    expect(sanitizeLocation('Kitchen')).toBe('Kitchen');
    expect(sanitizeLocation('STRUCTURAL SYSTEMS')).toBe('Structural Systems');
    expect(sanitizeLocation('A. Walls (Interior and Exterior)', { explicit: true })).toBe(
      'Walls (Interior and Exterior)',
    );

    expect(
      cleanPunchSentence(
        'missing caulk around kitchen backsplash https://example.com/photo1. Contact a qualified professional.',
      ),
    ).toBe('Missing caulk around kitchen backsplash.');
  });

  it('extracts Spectora split-line 1.1.1 findings with Recommendation blocks and tracks page numbers', () => {
    const text = `
Spectora Report
-- 2 of 10 --
1. Roof
1.1.1
Damaged shingles near rear valley
Location: Rear Roof
Several shingles are torn along the flashing.
Recommendation: Repair or replace damaged shingles.
-- 5 of 10 --
2. Plumbing
2.1.1
Under-sink drain leak
Location: Primary Bathroom
Active moisture noted at the P-trap connection.
Recommendation: Tighten or replace the slip-joint washer.
`;

    const result = extractLocalTextCandidates(text, { allowGeneric: false });
    expect(result.strategy).toBe('numbered-deficiencies');
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      text: 'Damaged shingles near rear valley',
      location: 'Rear Roof',
      pageNumber: 2,
    });
    expect(result.items[1]).toMatchObject({
      text: 'Under-sink drain leak',
      location: 'Primary Bathroom',
      pageNumber: 5,
    });
  });

  it('extracts findings from 3rd-party Recommendation blocks when no numbering is present', () => {
    const text = `
Home Inspection Report
-- 3 of 8 --
Kitchen
Cabinet door under sink is loose and misaligned.
Recommendation: Adjust cabinet hinges so door closes flush.
-- 4 of 8 --
Exterior
Mortar joints along the rear brick veneer are cracked.
Recommendation: Tuckpoint and seal cracked mortar joints.
`;

    const result = extractLocalTextCandidates(text, { allowGeneric: false });
    expect(result.strategy).toBe('recommendation-blocks');
    expect(result.items).toEqual([
      expect.objectContaining({
        text: 'Cabinet door under sink is loose and misaligned.',
        location: 'Kitchen',
        pageNumber: 3,
      }),
      expect.objectContaining({
        text: 'Mortar joints along the rear brick veneer are cracked.',
        location: 'Exterior',
        pageNumber: 4,
      }),
    ]);
  });

  it('can disable partial generic parsing for unknown PDF layouts', () => {
    const result = extractLocalTextCandidates(
      'Kitchen\n- Repair the leaking faucet\n- Replace the broken switch',
      { allowGeneric: false },
    );
    expect(result).toEqual({ items: [], strategy: 'none' });
  });
});
