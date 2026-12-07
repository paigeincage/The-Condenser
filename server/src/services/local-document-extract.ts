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
  | 'recommendation-blocks'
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
  pageNumber?: number;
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

interface PageLine {
  text: string;
  pageNumber: number;
}

const PAGE_MARKER = /^--\s*(\d+)\s+of\s+\d+\s*--$/i;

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
  /^click\s+here\b/i,
  /^photo\s*\d*\s*$/i,
  /^figure\s*\d*\s*$/i,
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
  /\bwatch a brief video\b/i,
  /\bcall our office\b/i,
  /\ball rights reserved\b/i,
  /\bcontractual agreements?\b/i,
  /\bprior to the end of your option period\b/i,
  /\bthe decision to correct a hazard\b/i,
  /\binspector(?:'s)? (?:is|are) not (?:required|responsible|licensed)\b/i,
  /\bvisual survey of a structure\b/i,
  /\bplease read all of this information\b/i,
  /\brepresentative of certain deficiencies\b/i,
  /\bdiy activities as part of the obligation\b/i,
  /\bwalk through the property the day before closing\b/i,
  /\btexas real estate commission\b/i,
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
const STANDALONE_HIERARCHICAL_NUM = /^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)\.?$/;
const LABELED_FINDING_ITEM = /^(?:item|defect|issue|finding)\s*#?\s*(\d{1,3})\s*[:.–—-]\s+(.+)$/i;
const TREC_COMPONENT_HEADING = /^([A-Z])\.\s+(.{2,120})$/;
const TREC_SYSTEM_HEADING = /^[IVX]+\.\s+[A-Z][A-Z\s,&/()'-]+$/;
const NUMBERED_SECTION_HEADING = /^(\d{1,2})\.\s+([A-Z][A-Za-z0-9\s,&/()-]{1,55})$/;
const SUB_ITEM = /^\((\d{1,3})\)\s*(.*)$/;
const SUMMARY_SECTION_HEADING = /^(?:general|report|inspection|inspection\s+report|deficiency|defect|executive|repair|action|punch\s*list)?\s*summary(?:\s+of\s+(?:findings|deficiencies|defects|repairs|items))?$|^(?:action\s+items|deficiency\s+list|defect\s+summary|items?\s+(?:requiring|needing)\s+attention|punch\s*list(?:\s+summary)?|repair\s+(?:list|summary|items|request\s+list)|summary\s+items)$/i;
const SUMMARY_END_HEADING = /^(?:full\s+report|table\s+of\s+contents|glossary|standards?\s+of\s+practice|inspection\s+agreement|limitations?\s+and\s+exclusions?|report\s+overview)$/i;
const CHECKLIST_TABLE_HEADER = /^(?:title|item|component|area|element|feature)\s+(?:conditions?|status|rating|result)\s+(?:comments?|notes?|remarks?)$/i;
const INSPECTION_SIGNATURE = /\b(?:trec|rei\s*7-\d|spectora|homegauge|home inspector pro|palm-?tech|internachi|property inspection report|home inspection|comment key)\b/i;
const RECOMMENDATION_LINE = /^(?:recommendations?|recommended\s+action|action\s+required|repair\s+recommendation)\s*:\s*(.*)$/i;
const FINDING_BODY_STOP = /^(?:recommendation|comments?|notes?|photos?\s*[-:]|no\s+(?:deficiencies|defects)\s+observed|overall\s+condition|viewed\s+from|type\s+of\s+|location\s+of\s+|approximate\s+average|energy\s+sources?|capacity|numbers?\s+of\s+|life\s+expectancy|safety\s+features?|bathtub\/sink\s+drain\s+load\s+test|laundry\s+drain\s+tested|shower\s+pans?\s+not\s+loaded|sewer\s+camera|rain\s+sensor|drip\s+lines|tpr\s+test|gas\s+shut\s*off|dryer\s+vents?|anti\s+tip\s+device)\b/i;

const DESCRIPTION_HEADERS = new Set([
  'description', 'item', 'punch item', 'issue', 'deficiency', 'deficiencies',
  'comment', 'comments', 'action', 'scope', 'task', 'work item', 'repair',
]);
const LOCATION_HEADERS = new Set(['location', 'room', 'area', 'unit', 'lot', 'space']);
const STATUS_HEADERS = new Set(['status', 'state', 'complete', 'completed', 'repaired', 'resolved']);
const SEVERITY_HEADERS = new Set(['severity', 'priority', 'level']);
const TRADE_HEADERS = new Set(['trade', 'category', 'contractor', 'responsible trade']);

const NON_LOCATION_HEADING = /^(?:other|general|summary|report\s+summary|general\s+summary|inspection\s+summary|deficiency\s+summary|defect\s+summary|executive\s+summary|comment\s+key|important\s+(?:information|notice|scope|notes?)|scope\s+and\s+limitations?|limitations?|disclaimer|notice|purpose\s+of\s+inspection|table\s+of\s+contents|report\s+overview|property\s+info(?:rmation)?|inspection\s+overview|home\s+inspection|photos?|photo\s+\d+|video|observations?|recommendations?|deficiencies|defects?|findings?|action\s+items?|notes?|comments?|inspector|client|agent|buyer|seller|standards?\s+of\s+practice|spectora\s+report\s+tools|thermal\s+image\s+samples?|further\s+evaluation|possible\s+hidden\s+damage|glossary|appendix|legend|key|page\s+\d+|minor\s+concerns?|major\s+concerns?|marginal\s+concerns?|significant\s+concerns?|safety\s+hazards?|maintenance\s+items?|repair\s*\/?\s*replace|repair\s+or\s+replace|deferred\s+cost|monitor|informational|fyi|details?|description|status|priority|severity|category|trade|item)$/i;

const VALID_LOCATION_KEYWORD = /\b(?:kitchen|bath(?:room)?|powder|half\s+bath|bed(?:room)?|master|primary|guest|living|dining|family|great\s+room|den|office|study|loft|bonus|media|game|hall(?:way)?|foyer|entry(?:way)?|mudroom|laundry|utility|closet|pantry|garage|carport|attic|roof(?:ing)?|foundation|slab|basement|crawl\s*space|exterior|interior|front|rear|back|left|right|north|south|east|west|side|elevation|porch|patio|deck|balcony|yard|lot|driveway|sidewalk|walkway|fence|gate|pool|spa|stair(?:s|way)?|wall|ceiling|floor(?:ing)?|door|window|plumbing|electrical|hvac|heating|cooling|duct|water\s+heat(?:er|ing)|panel|service\s+entrance|branch\s+circuit|breaker|appliance|dishwasher|oven|range|cooktop|microwave|dryer|exhaust|fireplace|chimney|gutter|downspout|grading|drainage|irrigation|sprinkler|siding|soffit|fascia|trim|cabinet|counter(?:top)?|insulation|structural|gas\s+distribution|drains?|wastes?|vents?|disposer|garage\s+door|unit\s*#?\d+|room\s*#?\d+|suite\s*#?\d+|level\s*#?\d+|1st\s+floor|2nd\s+floor|3rd\s+floor|upstairs|downstairs|main\s+floor|upper\s+level|lower\s+level)\b/i;

type BadgeMatch =
  | { kind: 'deficiency'; severity?: LocalTextCandidate['severity'] }
  | { kind: 'skip' };

const SKIP_BADGE = /^(?:info(?:rmational)?|fyi|limitation(?:s)?|not\s+inspected|not\s+present|inspected|satisfactory|acceptable|good|pass(?:ed)?|no\s+(?:defects?|deficiencies)(?:\s+observed)?)$/i;
const CRITICAL_BADGE = /^(?:safety\s+(?:hazards?|issues?|concerns?|defects?|deficienc(?:y|ies)|items?)|hazardous(?:\s+conditions?)?|fire\s+hazards?|critical(?:\s+(?:defects?|issues?|concerns?|deficienc(?:y|ies)))?|urgent(?:\s+(?:repairs?|actions?|issues?))?|immediate\s+(?:action|attention|repair|safety))$/i;
const MAJOR_BADGE = /^(?:significant(?:\/major)?\s+concerns?|major\s+(?:concerns?|defects?|issues?|deficienc(?:y|ies)|repairs?)|repair\s*(?:\/|or)\s*replace|replace(?:ment)?(?:\s+needed|\s+recommended)?|action\s+required|immediate\s+repair|defective|unsatisfactory|fail(?:ed)?|significant\s+defects?)$/i;
const NORMAL_DEFICIENCY_BADGE = /^(?:deficien(?:t|cy|cies)|defects?|marginal(?:\s+(?:concerns?|defects?|issues?))?|minor\s+(?:concerns?|defects?|issues?|deficienc(?:y|ies)|repairs?)(?:\s*\/\s*(?:maintenance(?:\s+items?)?|fyi|observations?))*|maintenance(?:\s+items?)?(?:\s*\/\s*fyi)?|action\s+items?|needs?\s+(?:attention|repair|service)|further\s+evaluation|monitor(?:\s*\/\s*maintain)?|deferred\s+cost|repair(?:\s+items?|\s+recommended)?|recommended\s+(?:repairs?|upgrades?|actions?)|recommendations?|attention|improvements?|correct(?:ion)?)$/i;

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

function meaningfulPageLines(text: string): PageLine[] {
  const result: PageLine[] = [];
  let currentPage = 1;
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line) continue;
    const pageMatch = line.match(PAGE_MARKER);
    if (pageMatch) {
      currentPage = Number.parseInt(pageMatch[1]!, 10) || currentPage;
      continue;
    }
    if (isChrome(line)) continue;
    result.push({ text: line, pageNumber: currentPage });
  }
  return result;
}

function normalizeIdentity(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleCaseAllCaps(value: string): string {
  if (value !== value.toUpperCase() || value.length < 4) return value;
  const minorWords = new Set(['and', 'or', 'of', 'the', 'in', 'on', 'at', 'to', 'for']);
  return value
    .toLowerCase()
    .split(/\s+/)
    .map((word, idx) => {
      if (idx > 0 && minorWords.has(word)) return word;
      if (/^(?:hvac|gfci|afci|ac|tv)$/i.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Validate and normalize a location string so non-location headings, URLs,
 * disclaimers, addresses, or report chrome never appear after the location icon.
 */
export function sanitizeLocation(
  raw: string | null | undefined,
  options: { explicit?: boolean } = {},
): string | null {
  if (!raw) return null;
  let value = cleanLine(raw)
    .replace(/^(?:location|room|area|section)\s*:\s*/i, '')
    .replace(/^(?:[IVX]+\.|[A-Z]\.|\d{1,2}\.)\s+/, '')
    .replace(/[:;,.-]+$/, '')
    .trim();

  if (!value || value.length < 2 || value.length > 60) return null;
  if (NON_LOCATION_HEADING.test(value)) return null;
  if (classifyFindingBadge(value)) return null;
  if (isBoilerplate(value)) return null;
  if (/https?:\/\/|www\.|@|\$\d|\b\d{3}[-.)\s]+\d{3}[-.\s]+\d{4}\b/i.test(value)) return null;
  if (/^\d+\s+[A-Za-z]/.test(value)) return null; // Street address
  if (/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(value)) return null; // Date
  if (/[.!?]\s+\S/.test(value)) return null; // Multiple sentences
  if (/\b(?:is|are|was|were|should|must|does|cannot|click|observed|recommended)\b/i.test(value)) {
    return null;
  }

  const words = value.split(/\s+/);
  if (words.length > 7) return null;

  // Implicit headings must actually name a residential room, area, or building system
  if (!options.explicit && !VALID_LOCATION_KEYWORD.test(value)) {
    return null;
  }

  value = titleCaseAllCaps(value);
  return value;
}

function isPositiveOnly(text: string): boolean {
  const lower = text.toLowerCase();
  const explicitlyNegative = /\b(?:not|isn't|wasn't|aren't|failed|missing|deficient)\b/.test(lower);
  return !explicitlyNegative && POSITIVE_RESULT.some((pattern) => pattern.test(text));
}

function isBoilerplate(text: string): boolean {
  return BOILERPLATE.some((pattern) => pattern.test(text));
}

/**
 * Clean extracted report text into a crisp, readable, professional punch-list
 * sentence with no URLs, phone numbers, trailing fragments, or boilerplate fluff.
 */
export function cleanPunchSentence(raw: string, maxLength = 260): string {
  let text = cleanLine(raw)
    .replace(/^(?:[-*•▪‣–—]\s+|\[\s*[xX ]?\s*\]\s+|\(\d{1,3}\)\s+)/, '')
    .replace(/https?:\/\/[^\s<>]+[^\s<>.,;:!?)]|www\.[^\s<>]+[^\s<>.,;:!?)]/gi, '')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '')
    .replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, '')
    .replace(/\(click here[^)]*\)/gi, '')
    .replace(/\b(?:see|refer to)\s+(?:attached\s+)?photos?\s*#?\d*\.?/gi, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip trailing generic contractor referral sentence when real issue text precedes it
  const strippedReferral = text.replace(
    /\s+(?:Recommend(?:ed)?\s+(?:that\s+)?(?:a\s+)?(?:qualified|licensed)|Contact\s+a\s+(?:qualified|licensed)|Have\s+a\s+(?:qualified|licensed))[^.!?]{0,160}\.?$/i,
    '',
  ).trim();
  if (strippedReferral.length >= 20) text = strippedReferral;

  if (!text) return '';

  // Capitalize the first alphabetic character if it's lowercase
  if (/^[a-z]/.test(text)) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  if (text.length <= maxLength) return text;

  const clipped = text.slice(0, maxLength);
  const sentenceEnd = Math.max(
    clipped.lastIndexOf('. '),
    clipped.lastIndexOf('! '),
    clipped.lastIndexOf('? '),
  );
  if (sentenceEnd >= 40) {
    return clipped.slice(0, sentenceEnd + 1).trim();
  }
  const wordBoundary = clipped.lastIndexOf(' ');
  return `${clipped.slice(0, wordBoundary > 40 ? wordBoundary : maxLength).replace(/[,;:\s-]+$/, '').trim()}.`;
}

function isJunkCandidate(text: string): boolean {
  if (!text || text.length < 6) return true;
  if (isBoilerplate(text) || isPositiveOnly(text)) return true;

  // Must contain at least 2 real alphabetic words
  const alphaWords = text.match(/[A-Za-z]{2,}/g) ?? [];
  if (alphaWords.length < 2) return true;

  // Reject lines dominated by digits/punctuation (tables of numbers, license codes, TOCs)
  const alphaChars = (text.match(/[A-Za-z]/g) ?? []).length;
  if (alphaChars / text.length < 0.45) return true;

  // Reject broken sentence continuations starting with conjunctions/relative pronouns
  if (/^(?:and|or|but|however|therefore|that|which|who|whom|whose|because)\s+[a-z]/i.test(text)) {
    return true;
  }

  // Reject pure generic "contact a qualified contractor / further evaluation" without a defect
  if (
    /^(?:contact|consult|have|hire|recommend)\s+(?:a\s+)?(?:qualified|licensed|certified)\s+(?:contractor|professional|specialist|technician|electrician|plumber|roofer)/i.test(
      text,
    )
  ) {
    return true;
  }

  return false;
}

const VAGUE_TITLE = /^(?:mechanical\s+(?:surface\s+)?damage|general\s+(?:defect|damage|issue)|deficienc(?:y|ies)|issue|damage|crack|leak|repair|observation|note|concern)\.?$/i;

function enrichVagueTitle(title: string, bodyLines: string[]): string {
  const cleanedTitle = cleanPunchSentence(title, 220);
  if (!VAGUE_TITLE.test(cleanedTitle) || bodyLines.length === 0) return cleanedTitle;

  const bodyText = cleanPunchSentence(bodyLines.join(' '), 220);
  if (!bodyText || isJunkCandidate(bodyText)) return cleanedTitle;

  const firstSentenceMatch = bodyText.match(/^(.+?[.!?])(?:\s|$)/);
  const firstSentence = firstSentenceMatch ? firstSentenceMatch[1]!.trim() : bodyText;
  if (
    firstSentence.length >= 12
    && !normalizeIdentity(firstSentence).includes(normalizeIdentity(cleanedTitle))
  ) {
    return cleanPunchSentence(`${cleanedTitle.replace(/\.$/, '')} — ${firstSentence}`, 260);
  }
  return cleanedTitle;
}

function isPotentialIssue(text: string): boolean {
  return text.length >= 6
    && text.length <= 1_200
    && !isJunkCandidate(text)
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
  // Track page numbers for structured confirmation items too
  const pageByNumber = new Map<number, number>();
  let currentPage = 1;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const pm = line.match(PAGE_MARKER);
    if (pm) {
      currentPage = Number.parseInt(pm[1]!, 10) || currentPage;
      continue;
    }
    const header = line.match(/^(\d{1,4})\.\s+(.+)$/);
    if (header) pageByNumber.set(Number.parseInt(header[1]!, 10), currentPage);
  }

  return parseStructuredInspectionReport(text).map((item) => ({
    text: cleanPunchSentence(item.text),
    location: sanitizeLocation(item.location, { explicit: true }),
    repaired: false,
    severity: item.severity,
    pageNumber: pageByNumber.get(item.number),
    strategy: 'structured-confirmation',
  }));
}

function nextNonSystemLine(lines: PageLine[], start: number): number {
  for (let index = start; index < lines.length; index++) {
    if (!TREC_SYSTEM_HEADING.test(lines[index]!.text)) return index;
  }
  return -1;
}

function splitSubItems(lines: PageLine[]): Array<{ text: string; pageNumber: number }> {
  const items: Array<{ text: string; pageNumber: number }> = [];
  let current: string[] = [];
  let currentPage = lines[0]?.pageNumber ?? 1;
  let foundMarkers = false;

  const flush = () => {
    const text = cleanPunchSentence(current.join(' '), 320);
    if (text) items.push({ text, pageNumber: currentPage });
    current = [];
  };

  for (const entry of lines) {
    const marker = entry.text.match(SUB_ITEM);
    if (marker) {
      foundMarkers = true;
      flush();
      currentPage = entry.pageNumber;
      if (marker[2]) current.push(marker[2]);
    } else {
      if (current.length === 0) currentPage = entry.pageNumber;
      current.push(entry.text);
    }
  }
  flush();

  if (!foundMarkers) return items;
  return items.filter((item) => !/^the following items?.{0,80}(?:attention|repair|deficien)/i.test(item.text));
}

/** Parse the concise deficient-only appendix used by TREC inspection reports. */
function parseTrecSummary(lines: PageLine[]): LocalTextCandidate[] {
  const summaryIndex = lines.findIndex((entry) => SUMMARY_SECTION_HEADING.test(entry.text));
  if (summaryIndex < 0) return [];

  const items: LocalTextCandidate[] = [];
  for (let index = summaryIndex + 1; index < lines.length; index++) {
    if (SUMMARY_END_HEADING.test(lines[index]!.text)) break;
    const heading = lines[index]!.text.match(TREC_COMPONENT_HEADING);
    if (!heading) continue;

    const badgeIndex = nextNonSystemLine(lines, index + 1);
    const badge = badgeIndex >= 0 ? classifyFindingBadge(lines[badgeIndex]!.text) : null;
    if (badgeIndex < 0 || badge?.kind !== 'deficiency') continue;

    const location = sanitizeLocation(heading[2]!, { explicit: true });
    const body: PageLine[] = [];
    let cursor = badgeIndex + 1;
    for (; cursor < lines.length; cursor++) {
      const entry = lines[cursor]!;
      if (SUMMARY_END_HEADING.test(entry.text)) break;
      const possibleHeading = entry.text.match(TREC_COMPONENT_HEADING);
      if (possibleHeading) {
        const possibleBadgeIndex = nextNonSystemLine(lines, cursor + 1);
        const possibleBadge = possibleBadgeIndex >= 0 ? classifyFindingBadge(lines[possibleBadgeIndex]!.text) : null;
        if (possibleBadge?.kind === 'deficiency') break;
      }
      if (/^home inspectors? are not required/i.test(entry.text)) break;
      if (TREC_SYSTEM_HEADING.test(entry.text)) continue;
      body.push(entry);
    }

    for (const sub of splitSubItems(body)) {
      if (isJunkCandidate(sub.text)) continue;
      items.push({
        text: sub.text,
        location,
        repaired: false,
        severity: badge.severity,
        pageNumber: sub.pageNumber,
        strategy: 'trec-summary',
      });
    }
    index = cursor - 1;
  }

  return dedupe(items);
}

function matchFindingHeader(
  lines: PageLine[],
  index: number,
): { title: string; style: 'colon' | 'hierarchical' | 'labeled'; headerEndIndex: number } | null {
  const line = lines[index]!.text;

  const trec = line.match(TREC_NUMBERED_ITEM);
  if (trec) return { title: cleanLine(trec[2]!), style: 'colon', headerEndIndex: index };

  const labeled = line.match(LABELED_FINDING_ITEM);
  if (labeled) return { title: cleanLine(labeled[2]!), style: 'labeled', headerEndIndex: index };

  const hierarchical = line.match(HIERARCHICAL_FINDING_ITEM);
  if (hierarchical) {
    const title = cleanLine(hierarchical[2]!);
    if (!/\.{3,}\s*\d+$/.test(title)) {
      return { title, style: 'hierarchical', headerEndIndex: index };
    }
  }

  // Spectora standard PDFs often place `1.1.1` on its own line right above the title
  if (STANDALONE_HIERARCHICAL_NUM.test(line) && index + 1 < lines.length) {
    const nextLine = lines[index + 1]!.text;
    if (
      nextLine.length >= 4
      && nextLine.length <= 160
      && /^[A-Za-z]/.test(nextLine)
      && !classifyFindingBadge(nextLine)
      && !/\.{3,}\s*\d+$/.test(nextLine)
    ) {
      return { title: cleanLine(nextLine), style: 'hierarchical', headerEndIndex: index + 1 };
    }
  }

  return null;
}

/**
 * Parse inspection reports that label each finding as `1: Title`, `1.1.1 Title`,
 * or `Item 1: Title` with a deficiency/severity badge, grouped severity header,
 * or `Recommendation:` block (Spectora, TREC, HomeGauge, HIP, Palm-Tech, etc.).
 */
function parseNumberedDeficiencies(lines: PageLine[], fullText: string): LocalTextCandidate[] {
  const items: LocalTextCandidate[] = [];
  let activeSection: string | null = null;
  let activeGroupBadge: BadgeMatch | null = null;
  const hasSignature = INSPECTION_SIGNATURE.test(fullText);

  for (let index = 0; index < lines.length; index++) {
    const entry = lines[index]!;
    const line = entry.text;

    const component = line.match(TREC_COMPONENT_HEADING);
    if (component) {
      activeSection = sanitizeLocation(component[2]!, { explicit: true });
      continue;
    }

    if (TREC_SYSTEM_HEADING.test(line)) {
      const cleanedSystem = sanitizeLocation(line, { explicit: false });
      if (cleanedSystem && !activeSection) activeSection = cleanedSystem;
      continue;
    }

    const numberedSection = line.match(NUMBERED_SECTION_HEADING);
    if (numberedSection && !/[.!?]$/.test(line)) {
      const candidateSection = sanitizeLocation(numberedSection[2]!, { explicit: false });
      if (candidateSection && !ACTIONABLE.test(numberedSection[2]!)) {
        activeSection = candidateSection;
        continue;
      }
    }

    // Track standalone severity group headers (e.g., Spectora Summary grouped by "Major Defect" / "Safety Hazard")
    const standaloneBadge = classifyFindingBadge(line);
    if (standaloneBadge) {
      activeGroupBadge = standaloneBadge;
      continue;
    }

    const header = matchFindingHeader(lines, index);
    if (!header) continue;

    const inline = splitInlineBadge(header.title);
    const afterHeaderIdx = header.headerEndIndex + 1;
    const nextLineBadge = afterHeaderIdx < lines.length ? classifyFindingBadge(lines[afterHeaderIdx]!.text) : null;
    const directBadge = nextLineBadge ?? inline.badge;

    if (directBadge?.kind === 'skip') {
      index = afterHeaderIdx;
      continue;
    }

    const bodyStart = nextLineBadge ? afterHeaderIdx + 1 : afterHeaderIdx;
    const body: string[] = [];
    let itemLocation = activeSection;
    let hasRecommendationOrLocation = false;
    let cursor = bodyStart;

    for (; cursor < lines.length; cursor++) {
      const next = lines[cursor]!.text;
      if (
        matchFindingHeader(lines, cursor)
        || TREC_COMPONENT_HEADING.test(next)
        || TREC_SYSTEM_HEADING.test(next)
      ) {
        break;
      }

      const locMatch = next.match(/^(?:location|room|area)\s*:\s*(.{2,80})$/i);
      if (locMatch) {
        const cleanLoc = sanitizeLocation(locMatch[1]!, { explicit: true });
        if (cleanLoc) itemLocation = cleanLoc;
        hasRecommendationOrLocation = true;
        continue;
      }

      const recMatch = next.match(RECOMMENDATION_LINE);
      if (recMatch) {
        hasRecommendationOrLocation = true;
        if (recMatch[1] && !isBoilerplate(recMatch[1])) {
          body.push(recMatch[1]);
        }
        break;
      }

      if (FINDING_BODY_STOP.test(next)) break;
      if (classifyFindingBadge(next)) break;
      body.push(next);
    }

    const effectiveBadge =
      directBadge
      ?? (activeGroupBadge?.kind === 'deficiency' ? activeGroupBadge : null)
      ?? (hasRecommendationOrLocation && header.style === 'hierarchical' ? { kind: 'deficiency' as const } : null);

    if (!effectiveBadge) {
      index = cursor - 1;
      continue;
    }

    const rawTitle = cleanLine(inline.title);
    if (!rawTitle || classifyFindingBadge(rawTitle)) {
      index = cursor - 1;
      continue;
    }

    const finalText = enrichVagueTitle(rawTitle, body);
    const context = compactText([rawTitle, ...body], 600);
    if (!isJunkCandidate(finalText) && !isPositiveOnly(context)) {
      items.push({
        text: finalText,
        classificationText: context,
        location: itemLocation,
        repaired: false,
        severity: effectiveBadge.severity,
        pageNumber: entry.pageNumber,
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
function parseInspectionChecklist(lines: PageLine[]): LocalTextCandidate[] {
  const hasChecklistHeader = lines.some((entry) => CHECKLIST_TABLE_HEADER.test(entry.text));
  if (!hasChecklistHeader) return [];

  const items: LocalTextCandidate[] = [];
  let activeLocation: string | null = null;
  let inChecklistTable = false;

  for (const entry of lines) {
    const line = entry.text;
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
        const cleanLoc = sanitizeLocation(line, { explicit: false });
        if (cleanLoc) activeLocation = cleanLoc;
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
        const text = cleanPunchSentence(
          comment ? `${component} — ${status}: ${comment}` : `${component} — ${status}`,
        );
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
          pageNumber: entry.pageNumber,
          strategy: 'inspection-checklist',
        });
      }
      continue;
    }

    const negBoolMatch = line.match(CHECKLIST_ROW_NEGATIVE_BOOL);
    if (negBoolMatch) {
      const component = cleanLine(negBoolMatch[1]!);
      const comment = cleanLine(negBoolMatch[2] ?? '');
      const text = cleanPunchSentence(
        comment ? `${component} — No (${comment})` : `${component} — No`,
      );
      items.push({
        text,
        classificationText: [activeLocation, text].filter(Boolean).join(' — '),
        location: activeLocation,
        repaired: false,
        pageNumber: entry.pageNumber,
        strategy: 'inspection-checklist',
      });
      continue;
    }

    const passWithComment = line.match(CHECKLIST_ROW_PASS_WITH_COMMENT);
    if (passWithComment) {
      const component = cleanLine(passWithComment[1]!);
      const comment = cleanLine(passWithComment[3]!);
      if (component && comment && isPotentialIssue(comment)) {
        const text = cleanPunchSentence(`${component} — ${comment}`);
        items.push({
          text,
          classificationText: [activeLocation, text].filter(Boolean).join(' — '),
          location: activeLocation,
          repaired: false,
          pageNumber: entry.pageNumber,
          strategy: 'inspection-checklist',
        });
      }
    }
  }

  return dedupe(items);
}

/**
 * Parse 3rd-party reports structured around `Recommendation:` / `Action Required:`
 * blocks (common across Spectora, HomeGauge, Home Inspector Pro, and InterNACHI
 * PDFs when numbered badges are omitted).
 */
function parseRecommendationBlocks(lines: PageLine[]): LocalTextCandidate[] {
  const items: LocalTextCandidate[] = [];
  let activeLocation: string | null = null;
  let activeSeverity: LocalTextCandidate['severity'] = undefined;

  for (let index = 0; index < lines.length; index++) {
    const entry = lines[index]!;
    const line = entry.text;

    const locLine = line.match(/^(?:location|room|area)\s*:\s*(.{2,80})$/i);
    if (locLine) {
      const cleanLoc = sanitizeLocation(locLine[1]!, { explicit: true });
      if (cleanLoc) activeLocation = cleanLoc;
      continue;
    }

    const badge = classifyFindingBadge(line);
    if (badge) {
      activeSeverity = badge.kind === 'deficiency' ? badge.severity : undefined;
      continue;
    }

    if (looksLikeHeading(line)) {
      const cleanLoc = sanitizeLocation(line, { explicit: false });
      if (cleanLoc) activeLocation = cleanLoc;
    }

    const recMatch = line.match(RECOMMENDATION_LINE);
    if (!recMatch) continue;

    // Look back 1..4 lines for the observation/defect statement right above `Recommendation:`
    const priorLines: string[] = [];
    for (let back = index - 1; back >= Math.max(0, index - 4); back--) {
      const prev = lines[back]!.text;
      if (
        RECOMMENDATION_LINE.test(prev)
        || SUMMARY_SECTION_HEADING.test(prev)
        || TREC_COMPONENT_HEADING.test(prev)
        || TREC_SYSTEM_HEADING.test(prev)
        || classifyFindingBadge(prev)
        || /^(?:location|room|area)\s*:/i.test(prev)
      ) {
        break;
      }
      if (looksLikeHeading(prev) && sanitizeLocation(prev, { explicit: false })) break;
      priorLines.unshift(prev);
    }

    const recBody = [recMatch[1] ?? ''];
    if (index + 1 < lines.length && !looksLikeHeading(lines[index + 1]!.text) && !RECOMMENDATION_LINE.test(lines[index + 1]!.text)) {
      const nextLine = lines[index + 1]!.text;
      if (nextLine.length <= 220 && !classifyFindingBadge(nextLine)) {
        recBody.push(nextLine);
      }
    }

    const observation = cleanPunchSentence(priorLines.join(' '), 240);
    const recommendation = cleanPunchSentence(recBody.join(' '), 240);
    const chosen = !isJunkCandidate(observation) && ACTIONABLE.test(observation)
      ? observation
      : !isJunkCandidate(recommendation) && ACTIONABLE.test(recommendation)
        ? recommendation
        : '';

    if (chosen) {
      items.push({
        text: chosen,
        classificationText: compactText([observation, recommendation, activeLocation ?? ''], 500),
        location: activeLocation,
        repaired: false,
        severity: activeSeverity,
        pageNumber: entry.pageNumber,
        strategy: 'recommendation-blocks',
      });
    }
  }

  return items.length >= 2 ? dedupe(items) : [];
}

/**
 * Parse general inspection report summary sections (`Report Summary`,
 * `Inspection Summary`, `Deficiency Summary`, `Action Items`, `Punch List`)
 * that do not follow strict TREC `A.` or `1:` syntax.
 */
function parseReportSummarySection(lines: PageLine[]): LocalTextCandidate[] {
  const summaryStart = lines.findIndex((entry) => SUMMARY_SECTION_HEADING.test(entry.text));
  if (summaryStart < 0) return [];

  const sectionLines: PageLine[] = [];
  for (let index = summaryStart + 1; index < lines.length; index++) {
    const entry = lines[index]!;
    if (SUMMARY_END_HEADING.test(entry.text)) break;
    if (sectionLines.length > 0 && /^I\.\s+STRUCTURAL\s+SYSTEMS$/i.test(entry.text) && index - summaryStart > 5) {
      break;
    }
    sectionLines.push(entry);
  }

  if (sectionLines.length === 0) return [];

  const items: LocalTextCandidate[] = [];
  let activeLocation: string | null = null;
  let current: string[] | null = null;
  let currentLocation: string | null = null;
  let currentSeverity: LocalTextCandidate['severity'] = undefined;
  let currentPage = sectionLines[0]!.pageNumber;
  let skipCurrent = false;

  const flush = () => {
    if (!current || skipCurrent) {
      current = null;
      currentSeverity = undefined;
      skipCurrent = false;
      return;
    }
    const text = cleanPunchSentence(current.join(' '), 260);
    if (text && (currentSeverity || ACTIONABLE.test(text)) && !isJunkCandidate(text)) {
      items.push({
        text,
        classificationText: [currentLocation, text].filter(Boolean).join(' — '),
        location: currentLocation,
        repaired: false,
        severity: currentSeverity,
        pageNumber: currentPage,
        strategy: 'report-summary',
      });
    }
    current = null;
    currentSeverity = undefined;
    skipCurrent = false;
  };

  for (let index = 0; index < sectionLines.length; index++) {
    const entry = sectionLines[index]!;
    const line = entry.text;
    if (/\.{3,}\s*\d+$/.test(line)) continue;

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
      const loc = sanitizeLocation(locLine[1]!, { explicit: true });
      if (loc) {
        if (current) currentLocation = loc;
        else activeLocation = loc;
      }
      continue;
    }

    const marker = line.match(LIST_MARKER) ?? line.match(SUB_ITEM);
    const finding = matchFindingHeader(sectionLines, index);
    if (finding || marker) {
      flush();
      const rawText = finding ? finding.title : cleanLine(marker![2] ?? marker![1] ?? '');
      if (finding) index = finding.headerEndIndex;
      const inline = splitInlineBadge(rawText);
      if (inline.badge?.kind === 'skip') {
        skipCurrent = true;
      } else {
        current = [inline.title];
        currentLocation = activeLocation;
        currentSeverity = inline.badge?.severity;
        currentPage = entry.pageNumber;
      }
      continue;
    }

    const trecComp = line.match(TREC_COMPONENT_HEADING);
    if (trecComp) {
      flush();
      const loc = sanitizeLocation(trecComp[2]!, { explicit: true });
      if (loc) activeLocation = loc;
      continue;
    }

    if (looksLikeHeading(line)) {
      flush();
      const loc = sanitizeLocation(line, { explicit: false });
      if (loc) activeLocation = loc;
      continue;
    }

    if (current && line.length <= 300 && !FINDING_BODY_STOP.test(line)) {
      current.push(line);
    } else if (!current && isPotentialIssue(line)) {
      const cleaned = cleanPunchSentence(line);
      if (!isJunkCandidate(cleaned)) {
        items.push({
          text: cleaned,
          location: activeLocation,
          repaired: false,
          pageNumber: entry.pageNumber,
          strategy: 'report-summary',
        });
      }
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

function parseExplicitList(lines: PageLine[]): LocalTextCandidate[] {
  const rawItems: { text: string; location: string | null; pageNumber: number }[] = [];
  let activeLocation: string | null = null;
  let current: string[] | null = null;
  let currentLocation: string | null = null;
  let currentPage = 1;

  const flush = () => {
    if (!current) return;
    const text = cleanPunchSentence(current.join(' '), 260);
    if (text) rawItems.push({ text, location: currentLocation, pageNumber: currentPage });
    current = null;
  };

  for (const entry of lines) {
    const line = entry.text;
    if (/\.{3,}\s*\d+$/.test(line)) continue; // Table of contents line

    const locLine = line.match(/^(?:location|room|area)\s*:\s*(.{2,80})$/i);
    if (locLine) {
      flush();
      const loc = sanitizeLocation(locLine[1]!, { explicit: true });
      if (loc) activeLocation = loc;
      continue;
    }

    const marker = line.match(LIST_MARKER);
    if (marker) {
      flush();
      current = [marker[1]!];
      currentLocation = activeLocation;
      currentPage = entry.pageNumber;
      continue;
    }

    if (looksLikeHeading(line)) {
      flush();
      const loc = sanitizeLocation(line, { explicit: false });
      if (loc) activeLocation = loc;
      continue;
    }

    if (current && current.length < 3 && line.length <= 220 && !isBoilerplate(line)) {
      current.push(line);
    }
  }
  flush();

  const issueItems = rawItems.filter((item) => isPotentialIssue(item.text));
  return dedupe(issueItems.map((item) => ({
    ...item,
    repaired: false,
    strategy: 'explicit-list' as const,
  })));
}

function parseActionableText(lines: PageLine[]): LocalTextCandidate[] {
  // Conservative cap: large narrative reports should match a structured profile
  if (lines.length > 300) return [];

  const items: LocalTextCandidate[] = [];
  let activeLocation: string | null = null;
  for (const entry of lines) {
    const line = entry.text;
    const locLine = line.match(/^(?:location|room|area)\s*:\s*(.{2,80})$/i);
    if (locLine) {
      const loc = sanitizeLocation(locLine[1]!, { explicit: true });
      if (loc) activeLocation = loc;
      continue;
    }
    if (looksLikeHeading(line)) {
      const loc = sanitizeLocation(line, { explicit: false });
      if (loc) activeLocation = loc;
      continue;
    }
    const cleaned = cleanPunchSentence(line);
    if (!isPotentialIssue(cleaned)) continue;
    items.push({
      text: cleaned,
      location: activeLocation,
      repaired: false,
      pageNumber: entry.pageNumber,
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

  const lines = meaningfulPageLines(text);
  const summary = parseTrecSummary(lines);
  if (summary.length > 0) return { items: summary, strategy: 'trec-summary' };

  const numbered = parseNumberedDeficiencies(lines, text);
  if (numbered.length > 0) return { items: numbered, strategy: 'numbered-deficiencies' };

  const checklist = parseInspectionChecklist(lines);
  if (checklist.length > 0) return { items: checklist, strategy: 'inspection-checklist' };

  const reportSummary = parseReportSummarySection(lines);
  if (reportSummary.length > 0) return { items: reportSummary, strategy: 'report-summary' };

  const recommendations = parseRecommendationBlocks(lines);
  if (recommendations.length > 0) return { items: recommendations, strategy: 'recommendation-blocks' };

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

    if (nextDescriptionColumn >= 0) {
      descriptionColumn = nextDescriptionColumn;
      locationColumn = findHeaderIndex(headers, LOCATION_HEADERS);
      statusColumn = findHeaderIndex(headers, STATUS_HEADERS);
      severityColumn = findHeaderIndex(headers, SEVERITY_HEADERS);
      tradeColumn = findHeaderIndex(headers, TRADE_HEADERS);
      continue;
    }

    if (hasRecognizedHeader && descriptionColumn < 0) continue;
    const rawText = descriptionColumn >= 0
      ? row[descriptionColumn] ?? ''
      : row.filter(Boolean).join(' — ');
    if (!rawText || isPositiveOnly(rawText) || /^(?:n\/?a|none|pass|passed)$/i.test(rawText)) continue;
    if (!hasRecognizedHeader && !isPotentialIssue(rawText)) continue;

    const text = cleanPunchSentence(rawText, 300);
    if (!text) continue;

    const rawLocation = locationColumn >= 0 ? row[locationColumn] || null : null;
    const location = sanitizeLocation(rawLocation, { explicit: true });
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
