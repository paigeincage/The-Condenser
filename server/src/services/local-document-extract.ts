import { TRADES, type Trade } from './classify.js';
import {
  parseStructuredInspectionReport,
  type StructuredIssueSeverity,
} from './structured-report.js';

export type LocalExtractionStrategy =
  | 'structured-confirmation'
  | 'trec-summary'
  | 'numbered-deficiencies'
  | 'inspection-checklist'
  | 'report-summary'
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
  /^page\s+\d+(?:\s+of\s+\d+)?$/i,
  /^report identification:/i,
  /^rei\s+\d/i,
  /^©/,
  /^inspection date:/i,
  /^total issues:/i,
  /promulgated by the texas real estate commission/i,
  /^I\s*=\s*Inspected\b/i,
  /^I\s+NI\s+NP\s+D$/i,
  /^\.{5,}$/,
  /^video$/i,
  /^\(click here to view on web\)$/i,
];

const BOILERPLATE = [
  /\b(?:this|the) (?:inspection|report) (?:is|was|does|shall|may|will)\b/i,
  /\bhome inspectors? (?:are|is) not required\b/i,
  /\bstandards? of practice\b/i,
  /\bfor the (?:benefit|use) of the (?:client|customer)\b/i,
  /\bdoes not (?:obligate|warrant|guarantee)\b/i,
  /\bcommission does not\b/i,
  /\bcontact a qualified professional\.?$/i,
  /\bbeyond the scope of this inspection\b/i,
  /\bnot a structural engineer\b/i,
  /\btechnically exhaustive\b/i,
  /\b(?:moisture penetration may have occurred and )?hidden (?:damage|deficiencies) may (?:be present|exist)\b/i,
  /\bcannot predict the future performance\b/i,
  /\bfuture performance of the structure cannot be predicted\b/i,
  /\bitems? identified as deficient\b/i,
  /\bobservations copy-and-paste|repair builder tool|spectora report tools\b/i,
  /\bthese categorizations should not be construed\b/i,
  /\bwithin this report deficiencies will be placed\b/i,
  /\bany items not specifically listed in this report were not inspected\b/i,
  /\bthis inspection covers\b/i,
];

const POSITIVE_RESULT = [
  /\blooks? good\b/i,
  /\bfunction(?:ed|s|ing)? as (?:intended|designed)\b/i,
  /\bperform(?:ed|ing|s)? as (?:intended|designed)\b/i,
  /\boperat(?:ed|ing|es?) as (?:intended|designed)\b/i,
  /\bsatisfactory\b/i,
  /\bno (?:visible |notable |structural )?(?:defects?|deficiencies|issues?|concerns?|damage|leaks?) (?:found|noted|observed|present)\b/i,
  /^no (?:defects?|deficiencies) observed\b/i,
  /\bpassed inspection\b/i,
  /\bacceptable condition\b/i,
  /\bappeared to (?:operate|perform|function) as (?:intended|designed)\b/i,
];

const ACTIONABLE = /\b(?:adjust|attention|bowed|broken|caulk|chip(?:ped)?|clean|crack(?:ed|ing)?|damage(?:d)?|debris|defect(?:ive|s?)?|deficien(?:cy|cies|t)|does not|doesn't|evaluate|exposed|fail(?:ed|ing|s)?|fix|gap(?:s)?|hole|improper(?:ly)?|incomplete|inoperable|install|leak(?:ing|s)?|loose|missing|must|need(?:ed|s)?|not (?:close|function|latch|level|operate|secure|sealed|work|working)|patch|peel(?:ing)?|repair|replace|roll as needed|rust(?:ed|ing)?|scratch(?:ed|es)?|seal(?:ed|ing)?|secure|separat(?:ed|ion)|should|stain(?:ed|ing)?|touch[ -]?up|trip(?:ping|s)?|uneven|unfinished|warped|won't)\b/i;

const LIST_MARKER = /^(?:[-*•▪‣–—]\s+|\[\s*[xX ]?\s*\]\s+|\d{1,4}[.)]\s+)(.+)$/;
const TREC_NUMBERED_ITEM = /^(\d{1,3}):\s+(.+)$/;
const HIERARCHICAL_FINDING_ITEM = /^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)\s*[:–—-]?\s+([A-Za-z].{2,180})$/;
const LABELED_FINDING_ITEM = /^(?:item|defect|issue|finding)\s*#?\s*(\d{1,3})\s*[:.–—-]\s+(.+)$/i;
const TREC_COMPONENT_HEADING = /^([A-Z])\.\s+(.{2,120})$/;
const TREC_SYSTEM_HEADING = /^[IVX]+\.\s+[A-Z][A-Z\s,&/()'-]+$/;
const NUMBERED_SECTION_HEADING = /^(\d{1,2})\.\s+([A-Z][A-Za-z0-9\s,&/()-]{1,55})$/;
const SUB_ITEM = /^\((\d{1,3})\)\s*(.*)$/;
const SUMMARY_SECTION_HEADING = /^(?:general|report|inspection|deficiency|executive|repair|action|punch\s*list)?\s*summary(?:\s+of\s+(?:findings|deficiencies|defects|repairs|items))?$|^(?:action\s+items|deficiency\s+list|items?\s+(?:requiring|needing)\s+attention|punch\s*list(?:\s+summary)?|repair\s+(?:list|summary|items))$/i;
const SUMMARY_END_HEADING = /^(?:full\s+report|table\s+of\s+contents|glossary|standards?\s+of\s+practice|inspection\s+agreement|limitations?\s+and\s+exclusions?|report\s+overview)$/i;
const CHECKLIST_TABLE_HEADER = /^(?:title|item|component|area|element|feature)\s+(?:conditions?|status|rating|result)\s+(?:comments?|notes?|remarks?)$/i;
const INSPECTION_SIGNATURE = /\b(?:trec|rei\s*7-\d|spectora|homegauge|home inspector pro|palm-?tech|internachi|property inspection report|home inspection|comment key)\b/i;
const FINDING_BODY_STOP = /^(?:recommendation|comments?|notes?|photos?\s*[-:]|no\s+(?:deficiencies|defects)\s+observed|overall\s+condition|viewed\s+from|type\s+of\s+|location\s+of\s+|approximate\s+average|energy\s+sources?|capacity|numbers?\s+of\s+|life\s+expectancy|safety\s+features?|bathtub\/sink\s+drain\s+load\s+test|laundry\s+drain\s+tested|shower\s+pans?\s+not\s+loaded|sewer\s+camera|rain\s+sensor|drip\s+lines|tpr\s+test|gas\s+shut\s*off|dryer\s+vents?|anti\s+tip\s+device)\b/i;

const DESCRIPTION_HEADERS = new Set([
  'description', 'item', 'punch item', 'issue', 'deficiency', 'deficiencies',
  'comment', 'comments', 'action', 'scope', 'task', 'work item', 'repair',
]);
const LOCATION_HEADERS = new Set(['location', 'room', 'area', 'unit', 'lot', 'space']);
const STATUS_HEADERS = new Set(['status', 'state', 'complete', 'completed', 'repaired', 'resolved']);
const SEVERITY_HEADERS = new Set(['severity', 'priority', 'level']);
const TRADE_HEADERS = new Set(['trade', 'category', 'contractor', 'responsible trade']);

type BadgeMatch =
  | { kind: 'deficiency'; severity?: LocalTextCandidate['severity'] }
  | { kind: 'skip' };

const SKIP_BADGE = /^(?:info(?:rmational)?|fyi|limitation(?:s)?|not\s+inspected|not\s+present|inspected|satisfactory|acceptable|good|pass(?:ed)?|no\s+(?:defects?|deficiencies)(?:\s+observed)?)$/i;
const CRITICAL_BADGE = /^(?:safety\s+(?:hazard|issue|concern|defect|deficiency|item)|hazardous(?:\s+condition)?|fire\s+hazard|critical(?:\s+(?:defect|issue|concern|deficiency))?|urgent(?:\s+(?:repair|action|issue))?|immediate\s+(?:action|attention|repair|safety))$/i;
const MAJOR_BADGE = /^(?:significant(?:\/major)?\s+concerns?|major\s+(?:concerns?|defects?|issues?|deficienc(?:y|ies)|repairs?)|repair\s*(?:\/|or)\s*replace|replace(?:ment)?(?:\s+needed|\s+recommended)?|action\s+required|immediate\s+repair|defective|unsatisfactory|fail(?:ed)?|significant\s+defects?)$/i;
const NORMAL_DEFICIENCY_BADGE = /^(?:deficien(?:t|cy|cies)|defects?|marginal(?:\s+(?:concerns?|defects?|issues?))?|minor\s+(?:concerns?|defects?|issues?|deficienc(?:y|ies)|repairs?)(?:\s*\/\s*(?:maintenance(?:\s+items?)?|fyi|observations?))*|maintenance(?:\s+items?)?(?:\s*\/\s*fyi)?|action\s+items?|needs?\s+(?:attention|repair|service)|further\s+evaluation|monitor(?:\s*\/\s*maintain)?|deferred\s+cost|repair(?:\s+item|\s+recommended)?|recommended\s+(?:repair|upgrade|action)|recommendation|attention|improvement|correct(?:ion)?)$/i;

function classifyFindingBadge(line: string): BadgeMatch | null {
  const trimmed = cleanLine(line).replace(/[:.-]+$/, '').trim();
  if (!trimmed || trimmed.length > 70) return null;
  if (SKIP_BADGE.test(trimmed)) return { kind: 'skip' };
  if (CRITICAL_BADGE.test(trimmed)) return { kind: 'deficiency', severity: 'critical' };
  if (MAJOR_BADGE.test(trimmed)) return { kind: 'deficiency', severity: 'major' };
  if (NORMAL_DEFICIENCY_BADGE.test(trimmed)) {
    const severity: LocalTextCandidate['severity'] = /\b(?:minor|maintenance)\b/i.test(trimmed)
      ? 'minor'
      : undefined;
    return { kind: 'deficiency', severity };
  }
  return null;
}

function splitInlineBadge(title: string): { title: string; badge: BadgeMatch | null } {
  const match = title.match(/^(.{3,160}?)\s*(?:\s[-–—|]\s|\s*\()([^()|–—-]{3,55})\)?$/);
  if (!match) return { title, badge: null };
  const badge = classifyFindingBadge(match[2]!);
  if (!badge) return { title, badge: null };
  return { title: cleanLine(match[1]!), badge };
}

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
  const summaryIndex = lines.findIndex((line) => SUMMARY_SECTION_HEADING.test(line));
  if (summaryIndex < 0) return [];

  const items: LocalTextCandidate[] = [];
  for (let index = summaryIndex + 1; index < lines.length; index++) {
    if (SUMMARY_END_HEADING.test(lines[index]!)) break;
    const heading = lines[index]!.match(TREC_COMPONENT_HEADING);
    if (!heading) continue;

    const badgeIndex = nextNonSystemLine(lines, index + 1);
    const badge = badgeIndex >= 0 ? classifyFindingBadge(lines[badgeIndex]!) : null;
    if (badgeIndex < 0 || badge?.kind !== 'deficiency') continue;

    const location = heading[2]!.trim();
    const body: string[] = [];
    let cursor = badgeIndex + 1;
    for (; cursor < lines.length; cursor++) {
      const line = lines[cursor]!;
      if (SUMMARY_END_HEADING.test(line)) break;
      const possibleHeading = line.match(TREC_COMPONENT_HEADING);
      if (possibleHeading) {
        const possibleBadgeIndex = nextNonSystemLine(lines, cursor + 1);
        const possibleBadge = possibleBadgeIndex >= 0 ? classifyFindingBadge(lines[possibleBadgeIndex]!) : null;
        if (possibleBadge?.kind === 'deficiency') break;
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
        severity: badge.severity,
        strategy: 'trec-summary',
      });
    }
    index = cursor - 1;
  }

  return dedupe(items);
}

function matchFindingHeader(line: string): { title: string; style: 'colon' | 'hierarchical' | 'labeled' } | null {
  const trec = line.match(TREC_NUMBERED_ITEM);
  if (trec) return { title: cleanLine(trec[2]!), style: 'colon' };

  const labeled = line.match(LABELED_FINDING_ITEM);
  if (labeled) return { title: cleanLine(labeled[2]!), style: 'labeled' };

  const hierarchical = line.match(HIERARCHICAL_FINDING_ITEM);
  if (hierarchical) {
    const title = cleanLine(hierarchical[2]!);
    // Avoid matching table-of-contents lines ending in bare page numbers
    if (!/\.{3,}\s*\d+$/.test(title)) {
      return { title, style: 'hierarchical' };
    }
  }

  return null;
}

/**
 * Parse inspection reports that label each finding as `1: Title`, `1.1.1 Title`,
 * or `Item 1: Title` with a deficiency/severity badge (Spectora, TREC,
 * HomeGauge, Home Inspector Pro, Palm-Tech, etc.).
 */
function parseNumberedDeficiencies(lines: string[], fullText: string): LocalTextCandidate[] {
  const items: LocalTextCandidate[] = [];
  let activeSection: string | null = null;
  const hasSignature = INSPECTION_SIGNATURE.test(fullText);

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;

    const component = line.match(TREC_COMPONENT_HEADING);
    if (component) {
      activeSection = component[2]!.trim();
      continue;
    }

    if (TREC_SYSTEM_HEADING.test(line)) {
      const cleanedSystem = line.replace(/^[IVX]+\.\s+/, '').trim();
      if (!activeSection) activeSection = cleanedSystem;
      continue;
    }

    const numberedSection = line.match(NUMBERED_SECTION_HEADING);
    if (numberedSection && !/[.!?]$/.test(line)) {
      const candidateSection = numberedSection[2]!.trim();
      if (!classifyFindingBadge(candidateSection) && !ACTIONABLE.test(candidateSection)) {
        activeSection = candidateSection;
        continue;
      }
    }

    const header = matchFindingHeader(line);
    if (!header) continue;

    const inline = splitInlineBadge(header.title);
    const nextLineBadge = classifyFindingBadge(lines[index + 1] ?? '');
    const badge = nextLineBadge ?? inline.badge;

    if (!badge || badge.kind === 'skip') continue;

    const bodyStart = nextLineBadge ? index + 2 : index + 1;
    const body: string[] = [];
    let itemLocation = activeSection;
    let cursor = bodyStart;

    for (; cursor < lines.length; cursor++) {
      const next = lines[cursor]!;
      if (
        matchFindingHeader(next)
        || TREC_COMPONENT_HEADING.test(next)
        || TREC_SYSTEM_HEADING.test(next)
      ) {
        break;
      }

      const locMatch = next.match(/^(?:location|room|area)\s*:\s*(.{2,80})$/i);
      if (locMatch) {
        itemLocation = cleanLine(locMatch[1]!);
        continue;
      }

      if (FINDING_BODY_STOP.test(next)) break;
      if (classifyFindingBadge(next)) break;
      body.push(next);
    }

    const title = cleanLine(inline.title);
    if (!title || classifyFindingBadge(title)) {
      index = cursor - 1;
      continue;
    }

    const context = compactText([title, ...body], 600);
    if (!isPositiveOnly(context) && !isBoilerplate(title)) {
      items.push({
        text: title,
        classificationText: context,
        location: itemLocation,
        repaired: false,
        severity: badge.severity,
        strategy: 'numbered-deficiencies',
      });
    }
    index = cursor - 1;
  }

  const minItems = hasSignature ? 1 : 2;
  return items.length >= minItems ? dedupe(items) : [];
}

const CHECKLIST_DEFICIENT_STATUS = /^(?:repair|replace|deficient|deficiency|defect|poor|damaged|cracked(?:\s+or\s+missing)?|missing|broken|fail(?:ed)?|unsatisfactory|needs?\s+(?:repair|attention|replacement)|action\s+required|leaking|inoperable|not\s+working|safety(?:\s+hazard)?|hazard(?:ous)?)$/i;
const CHECKLIST_PASS_STATUS = /^(?:good|fair|ok|okay|pass(?:ed)?|satisfactory|acceptable|yes|none|n\/?a)$/i;
const CHECKLIST_ROW_DEFICIENT = /^(.{2,65}?)\s+(Repair|Replace|Deficient|Defect|Poor|Damaged|Cracked\s+or\s+Missing|Missing|Broken|Failed?|Unsatisfactory|Needs\s+Repair|Action\s+Required|Leaking|Inoperable|Not\s+Working|Safety\s+Hazard)(?:\s+(.+))?$/i;
const CHECKLIST_ROW_PASS_WITH_COMMENT = /^(.{2,65}?)\s+(Good|Fair|Satisfactory|Acceptable|OK)\s+(.{6,300})$/i;
const CHECKLIST_ROW_NEGATIVE_BOOL = /^(.{2,65}?\b(?:sealed|working|functional|operational|present|installed|grounded|GFCI|protected|secure))\s+No(?:\s+(.+))?$/i;
const CHECKLIST_METADATA_PREFIX = /^(?:entity|property|borrower|closing\s+date|loan\s+type|purchase\s+price|down\s+payment|initial\s+funding|lender|total\s+loan|arv|ltv|house\s+size|lot\s+size|adding\s+sqft|bedrooms\s+\d|bathrooms\s+\d|inspected\s+by|inspection\s+(?:date|time|overview)|property\s+overview|home\s+inspection|roof\s+type|.+?\bsqft\b)/i;

/**
 * Parse tabular condition-checklist PDF reports (e.g. lender/servicing and QA
 * reports formatted as `Section` -> `Title Conditions Comments` -> `<Item> <Status> [Notes]`).
 */
function parseInspectionChecklist(lines: string[]): LocalTextCandidate[] {
  const hasChecklistHeader = lines.some((line) => CHECKLIST_TABLE_HEADER.test(line));
  if (!hasChecklistHeader) return [];

  const items: LocalTextCandidate[] = [];
  let activeLocation: string | null = null;
  let inChecklistTable = false;

  for (const line of lines) {
    if (CHECKLIST_TABLE_HEADER.test(line)) {
      inChecklistTable = true;
      continue;
    }

    if (CHECKLIST_METADATA_PREFIX.test(line)) {
      if (/\bsqft\b/i.test(line)) continue;
      inChecklistTable = false;
      continue;
    }

    if (looksLikeHeading(line) && !CHECKLIST_ROW_DEFICIENT.test(line) && !CHECKLIST_ROW_NEGATIVE_BOOL.test(line)) {
      const words = line.split(/\s+/);
      const lastWord = words[words.length - 1] ?? '';
      if (!CHECKLIST_PASS_STATUS.test(lastWord) && !CHECKLIST_DEFICIENT_STATUS.test(lastWord)) {
        activeLocation = headingLocation(line);
        continue;
      }
    }

    if (!inChecklistTable && !activeLocation) continue;

    const deficientMatch = line.match(CHECKLIST_ROW_DEFICIENT);
    if (deficientMatch) {
      const component = cleanLine(deficientMatch[1]!);
      const status = cleanLine(deficientMatch[2]!);
      const comment = cleanLine(deficientMatch[3] ?? '');
      if (component && !isBoilerplate(component)) {
        const text = comment
          ? `${component} — ${status}: ${comment}`
          : `${component} — ${status}`;
        const severity: LocalTextCandidate['severity'] = /safety|hazard/i.test(status)
          ? 'critical'
          : /replace|fail|unsatisfactory|poor|inoperable|leaking/i.test(status)
            ? 'major'
            : undefined;
        items.push({
          text,
          classificationText: [activeLocation, text].filter(Boolean).join(' — '),
          location: activeLocation,
          repaired: false,
          severity,
          strategy: 'inspection-checklist',
        });
      }
      continue;
    }

    const negBoolMatch = line.match(CHECKLIST_ROW_NEGATIVE_BOOL);
    if (negBoolMatch) {
      const component = cleanLine(negBoolMatch[1]!);
      const comment = cleanLine(negBoolMatch[2] ?? '');
      const text = comment ? `${component} — No (${comment})` : `${component} — No`;
      items.push({
        text,
        classificationText: [activeLocation, text].filter(Boolean).join(' — '),
        location: activeLocation,
        repaired: false,
        strategy: 'inspection-checklist',
      });
      continue;
    }

    const passWithComment = line.match(CHECKLIST_ROW_PASS_WITH_COMMENT);
    if (passWithComment) {
      const component = cleanLine(passWithComment[1]!);
      const comment = cleanLine(passWithComment[3]!);
      if (component && comment && isPotentialIssue(comment)) {
        const text = `${component} — ${comment}`;
        items.push({
          text,
          classificationText: [activeLocation, text].filter(Boolean).join(' — '),
          location: activeLocation,
          repaired: false,
          strategy: 'inspection-checklist',
        });
      }
    }
  }

  return dedupe(items);
}

/**
 * Parse general inspection report summary sections (`Report Summary`,
 * `Inspection Summary`, `Deficiency Summary`, `Action Items`, `Punch List`)
 * that do not follow strict TREC `A.` or `1:` syntax.
 */
function parseReportSummarySection(lines: string[]): LocalTextCandidate[] {
  const summaryStart = lines.findIndex((line) => SUMMARY_SECTION_HEADING.test(line));
  if (summaryStart < 0) return [];

  const sectionLines: string[] = [];
  for (let index = summaryStart + 1; index < lines.length; index++) {
    const line = lines[index]!;
    if (SUMMARY_END_HEADING.test(line)) break;
    // If an upfront summary transitions into the full TREC body after collecting
    // findings, stop so we do not duplicate or pull in full-report prose.
    if (sectionLines.length > 0 && /^I\.\s+STRUCTURAL\s+SYSTEMS$/i.test(line) && index - summaryStart > 5) {
      break;
    }
    sectionLines.push(line);
  }

  if (sectionLines.length === 0) return [];

  const items: LocalTextCandidate[] = [];
  let activeLocation: string | null = null;
  let current: string[] | null = null;
  let currentLocation: string | null = null;
  let currentSeverity: LocalTextCandidate['severity'] = undefined;
  let skipCurrent = false;

  const flush = () => {
    if (!current || skipCurrent) {
      current = null;
      currentSeverity = undefined;
      skipCurrent = false;
      return;
    }
    const text = compactText(current, 500);
    if (text && (currentSeverity || isPotentialIssue(text)) && !isPositiveOnly(text) && !isBoilerplate(text)) {
      items.push({
        text,
        classificationText: [activeLocation, text].filter(Boolean).join(' — '),
        location: currentLocation,
        repaired: false,
        severity: currentSeverity,
        strategy: 'report-summary',
      });
    }
    current = null;
    currentSeverity = undefined;
    skipCurrent = false;
  };

  for (const line of sectionLines) {
    if (/\.{3,}\s*\d+$/.test(line)) continue; // Table-of-contents line

    const badge = classifyFindingBadge(line);
    if (badge) {
      if (badge.kind === 'skip') {
        skipCurrent = true;
      } else if (current) {
        currentSeverity = badge.severity ?? currentSeverity;
      }
      continue;
    }

    const locLine = line.match(/^(?:location|room|area)\s*:\s*(.{2,80})$/i);
    if (locLine) {
      const loc = cleanLine(locLine[1]!);
      if (current) currentLocation = loc;
      else activeLocation = loc;
      continue;
    }

    const marker = line.match(LIST_MARKER) ?? line.match(SUB_ITEM);
    const finding = matchFindingHeader(line);
    if (finding || marker) {
      flush();
      const rawText = finding ? finding.title : cleanLine(marker![2] ?? marker![1] ?? '');
      const inline = splitInlineBadge(rawText);
      if (inline.badge?.kind === 'skip') {
        skipCurrent = true;
      } else {
        current = [inline.title];
        currentLocation = activeLocation;
        currentSeverity = inline.badge?.severity;
      }
      continue;
    }

    const trecComp = line.match(TREC_COMPONENT_HEADING);
    if (trecComp) {
      flush();
      activeLocation = trecComp[2]!.trim();
      continue;
    }

    if (looksLikeHeading(line)) {
      flush();
      activeLocation = headingLocation(line);
      continue;
    }

    if (current && line.length <= 300 && !FINDING_BODY_STOP.test(line)) {
      current.push(line);
    } else if (!current && isPotentialIssue(line)) {
      items.push({
        text: line,
        location: activeLocation,
        repaired: false,
        strategy: 'report-summary',
      });
    }
  }
  flush();

  return dedupe(items);
}

function looksLikeHeading(line: string): boolean {
  if (line.length < 2 || line.length > 80 || /[.!?,]$/.test(line)) return false;
  if (/^(?:location|room|area)\s*:/i.test(line)) return true;
  if (/^\d+\s+/.test(line)) return false;
  const words = line.split(/\s+/);
  const titleWords = words.filter((word, idx) =>
    /^[A-Z][a-z]/.test(word) || (idx > 0 && /^#?\d{1,3}$/.test(word)),
  ).length;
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

  const numbered = parseNumberedDeficiencies(lines, text);
  if (numbered.length > 0) return { items: numbered, strategy: 'numbered-deficiencies' };

  const checklist = parseInspectionChecklist(lines);
  if (checklist.length > 0) return { items: checklist, strategy: 'inspection-checklist' };

  const reportSummary = parseReportSummarySection(lines);
  if (reportSummary.length > 0) return { items: reportSummary, strategy: 'report-summary' };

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
