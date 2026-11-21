import { TRADES, type Trade } from './classify.js';
import {
  parseStructuredInspectionReport,
  type StructuredIssueSeverity,
} from './structured-report.js';

export type LocalExtractionStrategy =
  | 'structured-confirmation'
  | 'trec-summary'
  | 'numbered-deficiencies'
  | 'explicit-list'
  | 'actionable-text'
  | 'table';

export interface LocalTextCandidate {
  text: string;
  location: string | null;
  repaired: boolean;
  severity?: StructuredIssueSeverity | 'critical';
  explicitTrade?: Trade;
  classificationText?: string;
  strategy: LocalExtractionStrategy;
}

export interface LocalExtractionResult {
  items: LocalTextCandidate[];
  strategy: LocalExtractionStrategy | 'none';
}

export interface LocalTextExtractionOptions {
  /**
   * Generic list/line parsing is useful for user-authored TXT/DOCX notes, but
   * is intentionally disabled for arbitrary long PDFs unless a known report
   * profile matched. Partial PDF extraction is more dangerous than abstaining.
   */
  allowGeneric?: boolean;
}

const PAGE_CHROME = [
  /^--\s*\d+\s+of\s+\d+\s*--$/i,
  /^page\s+\d+\s+of\s+\d+$/i,
  /^report identification:/i,
  /^rei\s+\d/i,
  /^©/,
  /^inspection date:/i,
  /^total issues:/i,
  /promulgated by the texas real estate commission/i,
];

const BOILERPLATE = [
  /\b(?:this|the) (?:inspection|report) (?:is|was|does|shall|may|will)\b/i,
  /\bhome inspectors? (?:are|is) not required\b/i,
  /\bstandards? of practice\b/i,
  /\bfor the (?:benefit|use) of the (?:client|customer)\b/i,
  /\bdoes not (?:obligate|warrant|guarantee)\b/i,
  /\bcommission does not\b/i,
  /\bcontact a qualified professional\.?$/i,
];

const POSITIVE_RESULT = [
  /\blooks? good\b/i,
  /\bfunction(?:ed|s|ing)? as (?:intended|designed)\b/i,
  /\bperform(?:ed|ing|s)? as (?:intended|designed)\b/i,
  /\bsatisfactory\b/i,
  /\bno (?:visible |notable |structural )?(?:defects?|deficiencies|issues?|concerns?|damage|leaks?) (?:found|noted|observed|present)\b/i,
  /\bpassed inspection\b/i,
  /\bacceptable condition\b/i,
];

const ACTIONABLE = /\b(?:adjust|attention|bowed|broken|caulk|chip(?:ped)?|clean|crack(?:ed|ing)?|damage(?:d)?|debris|defect(?:ive|s?)?|deficien(?:cy|cies|t)|does not|doesn't|evaluate|exposed|fail(?:ed|ing|s)?|fix|gap(?:s)?|hole|improper(?:ly)?|incomplete|install|leak(?:ing|s)?|loose|missing|must|need(?:ed|s)?|not (?:close|function|latch|level|operate|secure|sealed|work)|patch|peel(?:ing)?|repair|replace|roll as needed|rust(?:ed|ing)?|scratch(?:ed|es)?|seal(?:ed|ing)?|secure|separat(?:ed|ion)|should|stain(?:ed|ing)?|touch[ -]?up|trip(?:ping|s)?|uneven|unfinished|warped|won't)\b/i;

const LIST_MARKER = /^(?:[-*•▪‣–—]\s+|\[\s*[xX ]?\s*\]\s+|\d{1,4}[.)]\s+)(.+)$/;
const TREC_NUMBERED_ITEM = /^(\d{1,3}):\s+(.+)$/;
const TREC_COMPONENT_HEADING = /^([A-Z])\.\s+(.{2,120})$/;
const TREC_SYSTEM_HEADING = /^[IVX]+\.\s+[A-Z][A-Z\s,&/()'-]+$/;
const SUB_ITEM = /^\((\d{1,3})\)\s*(.*)$/;

const DESCRIPTION_HEADERS = new Set([
  'description', 'item', 'punch item', 'issue', 'deficiency', 'deficiencies',
  'comment', 'comments', 'action', 'scope', 'task', 'work item', 'repair',
]);
const LOCATION_HEADERS = new Set(['location', 'room', 'area', 'unit', 'lot', 'space']);
const STATUS_HEADERS = new Set(['status', 'state', 'complete', 'completed', 'repaired', 'resolved']);
const SEVERITY_HEADERS = new Set(['severity', 'priority', 'level']);
const TRADE_HEADERS = new Set(['trade', 'category', 'contractor', 'responsible trade']);

function cleanLine(value: string): string {
  return value.split('\0').join('').replace(/\s+/g, ' ').trim();
}

function isChrome(line: string): boolean {
  return line === '.' || PAGE_CHROME.some((pattern) => pattern.test(line));
}

function meaningfulLines(text: string): string[] {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((line) => line && !isChrome(line));
}

function normalizeIdentity(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPositiveOnly(text: string): boolean {
  const lower = text.toLowerCase();
  const explicitlyNegative = /\b(?:not|isn't|wasn't|aren't|failed|missing|deficient)\b/.test(lower);
  return !explicitlyNegative && POSITIVE_RESULT.some((pattern) => pattern.test(text));
}

function isBoilerplate(text: string): boolean {
  return BOILERPLATE.some((pattern) => pattern.test(text));
}

function isPotentialIssue(text: string): boolean {
  return text.length >= 6
    && text.length <= 1_200
    && !isPositiveOnly(text)
    && !isBoilerplate(text)
    && ACTIONABLE.test(text);
}

function compactText(parts: string[], maxLength = 700): string {
  const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (joined.length <= maxLength) return joined;
  const clipped = joined.slice(0, maxLength);
  const sentenceEnd = Math.max(clipped.lastIndexOf('. '), clipped.lastIndexOf('; '));
  return `${clipped.slice(0, sentenceEnd > 120 ? sentenceEnd + 1 : maxLength).trim()}…`;
}

function dedupe(items: LocalTextCandidate[]): LocalTextCandidate[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${normalizeIdentity(item.location ?? '')}|${normalizeIdentity(item.text)}`;
    if (!normalizeIdentity(item.text) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseStructured(text: string): LocalTextCandidate[] {
  return parseStructuredInspectionReport(text).map((item) => ({
    text: item.text,
    location: item.location,
    repaired: false,
    severity: item.severity,
    strategy: 'structured-confirmation',
  }));
}

function nextNonSystemLine(lines: string[], start: number): number {
  for (let index = start; index < lines.length; index++) {
    if (!TREC_SYSTEM_HEADING.test(lines[index]!)) return index;
  }
  return -1;
}

function splitSubItems(lines: string[]): string[] {
  const items: string[] = [];
  let current: string[] = [];
  let foundMarkers = false;

  const flush = () => {
    const text = compactText(current);
    if (text) items.push(text);
    current = [];
  };

  for (const line of lines) {
    const marker = line.match(SUB_ITEM);
    if (marker) {
      foundMarkers = true;
      flush();
      if (marker[2]) current.push(marker[2]);
    } else {
      current.push(line);
    }
  }
  flush();

  if (!foundMarkers) return items;
  return items.filter((item) => !/^the following items?.{0,80}(?:attention|repair|deficien)/i.test(item));
}

/** Parse the concise deficient-only appendix used by TREC inspection reports. */
function parseTrecSummary(lines: string[]): LocalTextCandidate[] {
  const summaryIndex = lines.findIndex((line) => /^general summary$/i.test(line));
  if (summaryIndex < 0) return [];

  const items: LocalTextCandidate[] = [];
  for (let index = summaryIndex + 1; index < lines.length; index++) {
    const heading = lines[index]!.match(TREC_COMPONENT_HEADING);
    if (!heading) continue;

    const deficientIndex = nextNonSystemLine(lines, index + 1);
    if (deficientIndex < 0 || !/^deficien(?:t|cies)$/i.test(lines[deficientIndex]!)) continue;

    const location = heading[2]!.trim();
    const body: string[] = [];
    let cursor = deficientIndex + 1;
    for (; cursor < lines.length; cursor++) {
      const line = lines[cursor]!;
      const possibleHeading = line.match(TREC_COMPONENT_HEADING);
      if (possibleHeading) {
        const possibleDeficient = nextNonSystemLine(lines, cursor + 1);
        if (possibleDeficient >= 0 && /^deficien(?:t|cies)$/i.test(lines[possibleDeficient]!)) break;
      }
      if (/^home inspectors? are not required/i.test(line)) break;
      if (TREC_SYSTEM_HEADING.test(line)) continue;
      body.push(line);
    }

    for (const itemText of splitSubItems(body)) {
      if (isPositiveOnly(itemText) || isBoilerplate(itemText)) continue;
      items.push({
        text: itemText,
        location,
        repaired: false,
        strategy: 'trec-summary',
      });
    }
    index = cursor - 1;
  }

  return dedupe(items);
}

/** Parse reports that label each finding as `N: title` then `Deficiencies`. */
function parseNumberedDeficiencies(lines: string[]): LocalTextCandidate[] {
  const items: LocalTextCandidate[] = [];
  let activeSection: string | null = null;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const component = line.match(TREC_COMPONENT_HEADING);
    if (component) activeSection = component[2]!.trim();

    const header = line.match(TREC_NUMBERED_ITEM);
    if (!header) continue;

    const markerIndex = index + 1;
    if (!/^deficien(?:t|cies)$/i.test(lines[markerIndex] ?? '')) continue;

    const body: string[] = [];
    let cursor = markerIndex + 1;
    for (; cursor < lines.length; cursor++) {
      const next = lines[cursor]!;
      if (TREC_NUMBERED_ITEM.test(next) || TREC_COMPONENT_HEADING.test(next) || TREC_SYSTEM_HEADING.test(next)) break;
      if (/^recommendation:/i.test(next)) break;
      body.push(next);
    }

    const title = cleanLine(header[2]!);
    const context = compactText([title, ...body], 600);
    if (!isPositiveOnly(context) && !isBoilerplate(title)) {
      items.push({
        text: title,
        classificationText: context,
        location: activeSection,
        repaired: false,
        strategy: 'numbered-deficiencies',
      });
    }
    index = cursor - 1;
  }

  // A single accidental `1: ... Deficiencies` pair is not enough to identify
  // this report profile reliably.
  return items.length >= 2 ? dedupe(items) : [];
}

function looksLikeHeading(line: string): boolean {
  if (line.length < 2 || line.length > 80 || /[.!?]$/.test(line)) return false;
  if (/^(?:location|room|area)\s*:/i.test(line)) return true;
  const words = line.split(/\s+/);
  const titleWords = words.filter((word) => /^[A-Z][a-z]/.test(word)).length;
  return words.length <= 8 && (line === line.toUpperCase() || titleWords >= Math.ceil(words.length * 0.6));
}

function headingLocation(line: string): string {
  return line.replace(/^(?:location|room|area)\s*:\s*/i, '').replace(/:$/, '').trim();
}

function parseExplicitList(lines: string[]): LocalTextCandidate[] {
  const rawItems: { text: string; location: string | null }[] = [];
  let activeLocation: string | null = null;
  let current: string[] | null = null;
  let currentLocation: string | null = null;

  const flush = () => {
    if (!current) return;
    const text = compactText(current);
    if (text) rawItems.push({ text, location: currentLocation });
    current = null;
  };

  for (const line of lines) {
    const marker = line.match(LIST_MARKER);
    if (marker) {
      flush();
      current = [marker[1]!];
      currentLocation = activeLocation;
      continue;
    }

    if (looksLikeHeading(line)) {
      flush();
      activeLocation = headingLocation(line);
      continue;
    }

    if (current && line.length <= 300) current.push(line);
  }
  flush();

  const issueItems = rawItems.filter((item) => isPotentialIssue(item.text));
  return dedupe(issueItems.map((item) => ({
    ...item,
    repaired: false,
    strategy: 'explicit-list' as const,
  })));
}

function parseActionableText(lines: string[]): LocalTextCandidate[] {
  // This is intentionally conservative. Large narrative reports must match a
  // known profile instead of turning legal/report boilerplate into punch items.
  if (lines.length > 300) return [];

  const items: LocalTextCandidate[] = [];
  let activeLocation: string | null = null;
  for (const line of lines) {
    if (looksLikeHeading(line)) {
      activeLocation = headingLocation(line);
      continue;
    }
    if (!isPotentialIssue(line)) continue;
    items.push({
      text: line,
      location: activeLocation,
      repaired: false,
      strategy: 'actionable-text',
    });
  }
  return dedupe(items);
}

export function extractLocalTextCandidates(
  text: string,
  options: LocalTextExtractionOptions = {},
): LocalExtractionResult {
  const structured = parseStructured(text);
  if (structured.length > 0) return { items: structured, strategy: 'structured-confirmation' };

  const lines = meaningfulLines(text);
  const summary = parseTrecSummary(lines);
  if (summary.length > 0) return { items: summary, strategy: 'trec-summary' };

  const numbered = parseNumberedDeficiencies(lines);
  if (numbered.length > 0) return { items: numbered, strategy: 'numbered-deficiencies' };

  if (options.allowGeneric === false) return { items: [], strategy: 'none' };

  const listed = parseExplicitList(lines);
  if (listed.length > 0) return { items: listed, strategy: 'explicit-list' };

  const actionable = parseActionableText(lines);
  if (actionable.length > 0) return { items: actionable, strategy: 'actionable-text' };

  return { items: [], strategy: 'none' };
}

function normalizedHeader(value: string): string {
  return value.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function findHeaderIndex(headers: string[], aliases: Set<string>): number {
  return headers.findIndex((header) => aliases.has(normalizedHeader(header)));
}

function explicitTrade(value: string): Trade | undefined {
  const normalized = normalizeIdentity(value);
  return TRADES.find((trade) => normalizeIdentity(trade) === normalized);
}

function statusIsRepaired(value: string): boolean {
  return /^(?:yes|true|done|closed|complete(?:d)?|fixed|repaired|resolved|addressed)$/i.test(value.trim());
}

function severityValue(value: string): LocalTextCandidate['severity'] {
  if (/\b(?:critical|urgent|safety|hazard)\b/i.test(value)) return 'critical';
  if (/\bmajor\b/i.test(value)) return 'major';
  if (/\bmissing\b/i.test(value)) return 'missing';
  if (/\bminor\b/i.test(value)) return 'minor';
  return undefined;
}

/** Convert spreadsheet/CSV rows into candidates while honoring common headers. */
export function extractLocalTableCandidates(rows: string[][]): LocalExtractionResult {
  const nonEmpty = rows.filter((row) => row.some((cell) => cleanLine(cell)));
  if (nonEmpty.length === 0) return { items: [], strategy: 'none' };

  const items: LocalTextCandidate[] = [];
  let descriptionColumn = -1;
  let locationColumn = -1;
  let statusColumn = -1;
  let severityColumn = -1;
  let tradeColumn = -1;
  const hasRecognizedHeader = nonEmpty.some((row) =>
    findHeaderIndex(row.map(normalizedHeader), DESCRIPTION_HEADERS) >= 0,
  );

  for (const sourceRow of nonEmpty) {
    const row = sourceRow.map(cleanLine);
    const headers = row.map(normalizedHeader);
    const nextDescriptionColumn = findHeaderIndex(headers, DESCRIPTION_HEADERS);

    // readSpreadsheetRows concatenates worksheets. Treat every recognized
    // header as a new table so a later sheet can use a different column order,
    // and never emit that sheet's header as a punch item.
    if (nextDescriptionColumn >= 0) {
      descriptionColumn = nextDescriptionColumn;
      locationColumn = findHeaderIndex(headers, LOCATION_HEADERS);
      statusColumn = findHeaderIndex(headers, STATUS_HEADERS);
      severityColumn = findHeaderIndex(headers, SEVERITY_HEADERS);
      tradeColumn = findHeaderIndex(headers, TRADE_HEADERS);
      continue;
    }

    // If the workbook contains a recognized table, ignore title/preamble rows
    // before its first header. For a genuinely headerless file, retain only
    // conservative, actionable rows instead of turning arbitrary tabular data
    // (for example a contacts list) into punch items.
    if (hasRecognizedHeader && descriptionColumn < 0) continue;
    const text = descriptionColumn >= 0
      ? row[descriptionColumn] ?? ''
      : row.filter(Boolean).join(' — ');
    if (!text || isPositiveOnly(text) || /^(?:n\/?a|none|pass|passed)$/i.test(text)) continue;
    if (!hasRecognizedHeader && !isPotentialIssue(text)) continue;

    const location = locationColumn >= 0 ? row[locationColumn] || null : null;
    const status = statusColumn >= 0 ? row[statusColumn] ?? '' : '';
    const severity = severityColumn >= 0 ? severityValue(row[severityColumn] ?? '') : undefined;
    const trade = tradeColumn >= 0 ? explicitTrade(row[tradeColumn] ?? '') : undefined;
    items.push({
      text,
      location,
      repaired: statusIsRepaired(status),
      severity,
      explicitTrade: trade,
      strategy: 'table',
    });
  }

  return { items: dedupe(items), strategy: items.length > 0 ? 'table' : 'none' };
}

