export type StructuredIssueSeverity = 'minor' | 'major' | 'missing';

export interface StructuredInspectionItem {
  number: number;
  location: string;
  text: string;
  severity: StructuredIssueSeverity;
}

const ITEM_HEADER = /^(\d{1,4})\.\s+(.+)$/;
const ITEM_SEVERITY = /^(minor|major|missing)\s+issue$/i;
const MIN_RELIABLE_ITEM_COUNT = 10;

function isReportChrome(line: string): boolean {
  return /^--\s*\d+\s+of\s+\d+\s*--$/i.test(line)
    || /^©/.test(line)
    || /^inspection date:/i.test(line)
    || /^total issues:/i.test(line)
    || /home complete confirmation,/i.test(line);
}

/**
 * Parse inspection exports that use numbered location headings followed by an
 * issue description and a Minor/Major/Missing issue marker. This gives those
 * reports a deterministic path when an AI provider is unavailable.
 */
export function parseStructuredInspectionReport(text: string): StructuredInspectionItem[] {
  const items: StructuredInspectionItem[] = [];
  const headerNumbers: number[] = [];
  const hasReportSignature = /home complete confirmation/i.test(text);
  const declaredTotalMatch = text.match(/total issues:\s*(\d{1,4})/i);
  const declaredTotal = declaredTotalMatch ? Number.parseInt(declaredTotalMatch[1]!, 10) : null;
  let current: { number: number; location: string; description: string[] } | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const header = line.match(ITEM_HEADER);
    if (header) {
      const number = Number.parseInt(header[1]!, 10);
      headerNumbers.push(number);
      current = {
        number,
        location: header[2]!.trim(),
        description: [],
      };
      continue;
    }

    if (!current) continue;

    const severity = line.match(ITEM_SEVERITY);
    if (severity) {
      const description = current.description.join(' ').replace(/\s+/g, ' ').trim();
      if (description) {
        items.push({
          number: current.number,
          location: current.location,
          text: description,
          severity: severity[1]!.toLowerCase() as StructuredIssueSeverity,
        });
      }
      current = null;
      continue;
    }

    if (!isReportChrome(line)) current.description.push(line);
  }

  // Do not silently return a partial list from an unrelated numbered document.
  // The locally supported report format has a complete, contiguous 1..N issue
  // sequence and a severity marker for every header.
  const hasEnoughItems = items.length >= MIN_RELIABLE_ITEM_COUNT;
  const everyHeaderCompleted = items.length === headerNumbers.length;
  const hasContiguousNumbers = headerNumbers.every((number, index) => number === index + 1);
  const matchesDeclaredTotal = declaredTotal !== null && declaredTotal === items.length;

  return hasReportSignature
    && matchesDeclaredTotal
    && hasEnoughItems
    && everyHeaderCompleted
    && hasContiguousNumbers
    ? items
    : [];
}
