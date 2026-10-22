// ═══════════════════════════════════════════════
// THE CONDENSER — Trade Taxonomy (Single Source of Truth)
// Every classification (vision, keyword, AI) uses this file.
// ═══════════════════════════════════════════════

export const TRADES = [
  'Painting & Touch-Up',
  'Trim / Baseboard / Caulk',
  'Stairs / Flooring',
  'Plumbing',
  'HVAC',
  'Door Hardware',
  'Drywall',
  'Concrete',
  'Framing / Siding',
  'Windows',
  'Garage',
  'Garage Door',
  'General Cleaning',
  'Landscaping / Irrigation',
  'Gutters',
  'Electrical',
  'Roofing',
  'Insulation',
  'Appliances',
  'Cabinets / Countertops',
  'Masonry / Stone',
  'Mirrors / Shower Glass',
  'Stucco / Plastering',
  'Fencing',
  'Pest Control',
] as const;

export type Trade = (typeof TRADES)[number] | 'Uncategorized';
type CategorizedTrade = (typeof TRADES)[number];

export const TRADE_KEYWORDS: Record<string, string[]> = {
  'Painting & Touch-Up': [
    'paint', 'stain', 'touch up', 'touchup', 'primer', 'repaint', 'overspray',
    'roller marks', 'brush marks', 'color match', 'not fully painted', 'texture flaws',
    'painting', 'painted', 'unpainted', 'touch ups', 'touchups',
    'sheetrock texture', 'scuff marks', 'paint patch',
  ],
  'Trim / Baseboard / Caulk': [
    'trim', 'baseboard', 'caulk', 'caulking', 'molding', 'shoe mold', 'crown',
    'wainscot', 'chair rail', 'escutcheon', 'sealant', 'casing', 'not fully caulked',
    're-caulk', 'caulked', 'nail holes', 'shoe molding', 'skirt board',
  ],
  'Stairs / Flooring': [
    'flooring', 'tile floor', 'stair', 'baluster', 'railing', 'vinyl plank',
    'hardwood', 'grout', 'carpet', 'laminate', 'tread', 'riser', 'newel',
    'handrail', 'transition strip', 'newel post', 'staircase', 'stairway',
    'tile punch', 'backsplash grout', 'cracked tile', 'grout gap', 'grouted', 'grouting',
  ],
  'Plumbing': [
    'plumb', 'plumbing', 'plumber', 'faucet', 'drain', 'pipe', 'leak', 'shower', 'tub', 'toilet',
    'sink', 'water heater', 'disposal', 'supply line', 'shut-off', 'p-trap',
    'water pressure', 'pr valve', 'shower diverter', 'shower hardware',
    'toilet tank', 'bathtub faucet', 'tankless', 'drain line', 'flue',
    'psi', 'plumbing supply',
  ],
  'HVAC': [
    'hvac', 'air condition', 'ductwork', 'air vent', 'furnace', 'air filter',
    'thermostat', 'refrigerant', 'evaporator', 'return air', 'register cover',
    'condenser unit', 'refrigerant lines', 'vent registers', 'air leaks',
    'evaporator coil', 'cooling system', 'heating', 'delta-t', 'venthood',
  ],
  'Door Hardware': [
    'door', 'hinge', 'knob', 'lock', 'handle', 'jamb', 'threshold', 'deadbolt',
    'weatherstrip', 'strike plate', 'latch', 'bifold', 'door stop', 'dead bolt',
    'attic access door', 'rear entry door', 'garage entry door', 'weather stripping',
    'door does not latch', 'door rubbing',
  ],
  'Drywall': [
    'drywall', 'nail pop', 'nail pops', 'ceiling nail', 'joint compound',
    'skim coat', 'corner bead', 'non-structural cracking', 'drywall crack',
    'sheetrock punch', 'sheetrock', 'interior wall crack',
  ],
  'Concrete': [
    'concrete', 'slab', 'sidewalk', 'driveway', 'flatwork', 'expansion joint',
    'control joint', 'foundation', 'stress cracks', 'support posts', 'column post',
    'porch post', 'porch slab', 'corner pop',
  ],
  'Framing / Siding': [
    'framing', 'siding', 'sheathing', 'soffit', 'fascia', 'wall flashing',
    'house wrap', 'siding panel', 'corner trim board', 'gap in siding',
    'kick-out flashing', 'attic ladder', 'joist', 'truss',
    'cornice', 'decking', 'wall panel',
  ],
  'Windows': [
    'window', 'glass', 'screen', 'sash', 'glazing', 'weep hole', 'mullion',
    'sill drain', 'flappers', 'window lock', 'window screen',
  ],
  'Garage': [
    'garage floor', 'garage wall', 'garage ceiling', 'garage opener',
    'fire separation', 'dwelling-garage', 'improper material on garage',
  ],
  'Garage Door': [
    'garage door', 'garage seal', 'garage track', 'garage spring',
    'garage door operator', 'bottom seal', 'force settings',
  ],
  'General Cleaning': [
    'clean', 'cleaned', 'cleaning', 'trash', 'debris', 'sweep', 'dust', 'wipe', 'vacuum', 'mop',
    'sticker', 'label', 'final clean', 'window clean', 'remove debris',
    'pressure wash', 'pressure clean',
  ],
  'Landscaping / Irrigation': [
    'landscape', 'sprinkler', 'irrigation', 'grading', 'sod', 'mulch',
    'erosion', 'retaining wall', 'freeze sensor',
    'sprinkler system', 'downspout discharge', 'storm water',
  ],
  'Gutters': [
    'gutter', 'downspout', 'splash block', 'gutter guard', 'gutter discharge',
  ],
  'Electrical': [
    'electric', 'outlet', 'switch', 'light fixture', 'light switch', 'wire',
    'breaker', 'gfci', 'arc fault', 'receptacle', 'junction box', 'bulb',
    'grounding', 'service panel', 'floor receptacle', 'low voltage',
    'copper wiring', 'conduit', 'oven trips', 'breaker trips',
  ],
  'Roofing': [
    'roof', 'shingle', 'ridge', 'valley', 'eave', 'drip edge',
    'starter strip', 'starter course', 'kick-out', 'roof covering',
    'composition shingles', 'roof structure', 'dry-in',
  ],
  'Insulation': [
    'insulation', 'r-value', 'blown-in', 'batt', 'foam', 'vapor barrier',
    'weather seal', 'radiant barrier', 'blown insulation', 'poly',
    'insulated cover', 'attic insulation',
  ],
  'Appliances': [
    'appliance', 'dishwasher', 'microwave', 'range', 'oven', 'refrigerator',
    'washer', 'dryer', 'dryer vent', 'dryer exhaust', 'vent pipe',
  ],
  'Cabinets / Countertops': [
    'cabinet', 'countertop', 'drawer', 'shelf', 'lazy susan', 'pull-out',
    'soft close', 'granite', 'quartz', 'cabinet panel', 'cabinet drawer',
    'rear panel', 'lower cabinets', 'stone counter',
  ],
  'Masonry / Stone': [
    'masonry', 'brick', 'weep holes', 'masonry veneer', 'wall ties',
    'mortar', 'stone veneer', 'stone labor',
  ],
  'Mirrors / Shower Glass': [
    'mirror', 'shower door', 'shower glass', 'shower enclosure',
    'mirror frame',
  ],
  'Stucco / Plastering': [
    'stucco', 'plastering', 'underpinning',
  ],
  'Fencing': [
    'fence', 'fencing', 'gate',
  ],
  'Pest Control': [
    'termite', 'pest defense', 'pest control',
  ],
};

export const PRIORITY_KEYWORDS: Record<string, 'hot' | 'elevated'> = {
  'urgent': 'hot',
  'asap': 'hot',
  'immediately': 'hot',
  'safety hazard': 'hot',
  'safety concern': 'hot',
  'water damage': 'hot',
  'mold': 'hot',
  'code violation': 'hot',
  'not to code': 'hot',
  'active leak': 'elevated',
  'active water': 'elevated',
  'moisture intrusion': 'elevated',
};

/** Normalize text before deterministic phrase matching. */
export function normalizeClassificationText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function containsPhrase(normalizedText: string, phrase: string): boolean {
  const normalizedPhrase = normalizeClassificationText(phrase);
  if (!normalizedText || !normalizedPhrase) return false;
  return ` ${normalizedText} `.includes(` ${normalizedPhrase} `);
}

function containsAny(normalizedText: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) => containsPhrase(normalizedText, phrase));
}

/** High-signal combinations that resolve known cross-trade ambiguity. */
function classifyByContext(normalizedText: string): CategorizedTrade | null {
  if (
    containsAny(normalizedText, ['caulk', 'caulking', 're-caulk', 'sealant']) &&
    containsAny(normalizedText, ['tub', 'bathtub', 'shower'])
  ) {
    return 'Trim / Baseboard / Caulk';
  }

  if (containsPhrase(normalizedText, 'garage door')) return 'Garage Door';
  if (containsAny(normalizedText, ['nail pop', 'nail pops'])) return 'Drywall';
  if (containsAny(normalizedText, ['grout', 'grouted', 'grouting'])) return 'Stairs / Flooring';
  if (containsAny(normalizedText, ['breaker', 'breaker trips', 'grounding', 'receptacle'])) return 'Electrical';
  if (containsAny(normalizedText, ['floor transition', 'transition strip'])) return 'Stairs / Flooring';
  if (containsAny(normalizedText, ['weatherstrip', 'weather stripping'])) return 'Door Hardware';
  if (containsAny(normalizedText, ['weep hole', 'weep holes'])) return 'Masonry / Stone';
  if (containsPhrase(normalizedText, 'mirror frame')) return 'Mirrors / Shower Glass';
  if (containsAny(normalizedText, ['kick-out flashing', 'kick out flashing', 'starter course'])) return 'Roofing';
  if (containsPhrase(normalizedText, 'fire separation')) return 'Garage';

  if (
    containsAny(normalizedText, ['stress crack', 'stress cracks']) &&
    containsAny(normalizedText, ['support post', 'support posts', 'column post', 'porch post'])
  ) {
    return 'Concrete';
  }

  return null;
}

interface TradeEvidence {
  trade: CategorizedTrade;
  score: number;
  matchCount: number;
  strongestWordCount: number;
  strongestLength: number;
}

/** Deterministic, local keyword classification. */
export function classifyByKeyword(text: string): { trade: Trade; confidence: number } | null {
  const normalizedText = normalizeClassificationText(text);
  if (!normalizedText) return null;

  const contextualTrade = classifyByContext(normalizedText);
  if (contextualTrade) return { trade: contextualTrade, confidence: 0.95 };

  const evidence: TradeEvidence[] = [];

  for (const trade of TRADES) {
    const seen = new Set<string>();
    const matches = (TRADE_KEYWORDS[trade] ?? [])
      .map((keyword) => normalizeClassificationText(keyword))
      .filter((keyword) => {
        if (!keyword || seen.has(keyword) || !containsPhrase(normalizedText, keyword)) return false;
        seen.add(keyword);
        return true;
      });

    if (matches.length === 0) continue;

    const matchStrengths = matches.map((keyword) => {
      const wordCount = keyword.split(' ').length;
      return {
        wordCount,
        length: keyword.length,
        score: wordCount * 100 + Math.min(keyword.length, 99),
      };
    });
    const strongest = matchStrengths.reduce((best, match) =>
      match.score > best.score ? match : best,
    );

    // The strongest phrase carries most of the decision. Additional distinct
    // matches provide corroboration without letting many generic words beat a
    // precise multi-word phrase.
    const score = strongest.score * 10 + matchStrengths.reduce((sum, match) => sum + match.score, 0);
    evidence.push({
      trade,
      score,
      matchCount: matches.length,
      strongestWordCount: strongest.wordCount,
      strongestLength: strongest.length,
    });
  }

  if (evidence.length === 0) return null;

  evidence.sort((a, b) =>
    b.score - a.score ||
    b.strongestWordCount - a.strongestWordCount ||
    b.strongestLength - a.strongestLength ||
    b.matchCount - a.matchCount ||
    TRADES.indexOf(a.trade) - TRADES.indexOf(b.trade),
  );

  const winner = evidence[0]!;
  const runnerUp = evidence[1];

  // An exact evidence tie is genuinely ambiguous. Returning no classification
  // is safer than silently choosing based on taxonomy order.
  if (runnerUp && runnerUp.score === winner.score) return null;

  const confidence = Math.min(
    0.95,
    0.62 +
      Math.min(0.16, (winner.strongestWordCount - 1) * 0.08) +
      Math.min(0.12, (winner.matchCount - 1) * 0.04) +
      (runnerUp && winner.score < runnerUp.score * 1.15 ? 0 : 0.03),
  );

  return { trade: winner.trade, confidence };
}

const PRIORITY_NEGATORS = new Set([
  'no', 'not', 'without', 'never', 'neither', 'deny', 'denies', 'denied',
]);

const RESOLVED_WORDS = new Set([
  'resolved', 'repaired', 'fixed', 'remediated', 'cleared', 'inactive', 'absent',
]);

const ABSENCE_WORDS = new Set([
  'observed', 'present', 'found', 'detected', 'confirmed', 'active',
]);

function phraseStarts(tokens: string[], phraseTokens: string[]): number[] {
  const starts: number[] = [];
  for (let index = 0; index <= tokens.length - phraseTokens.length; index++) {
    if (phraseTokens.every((token, offset) => tokens[index + offset] === token)) starts.push(index);
  }
  return starts;
}

function isNegatedPriorityMatch(tokens: string[], start: number, phraseLength: number): boolean {
  const before = tokens.slice(Math.max(0, start - 5), start);
  for (let index = 0; index < before.length; index++) {
    const token = before[index]!;
    // "not only urgent" is emphatic, not a negation.
    if (token === 'not' && before[index + 1] === 'only') continue;
    if (PRIORITY_NEGATORS.has(token)) return true;
  }

  const after = tokens.slice(start + phraseLength, start + phraseLength + 4);
  if (after.length === 0) return false;
  if (RESOLVED_WORDS.has(after[0]!)) return true;

  let cursor = 0;
  if (['is', 'was', 'has', 'have', 'had', 'been'].includes(after[cursor]!)) cursor++;
  if (after[cursor] === 'been') cursor++;
  if (RESOLVED_WORDS.has(after[cursor]!)) return true;
  if (
    ['not', 'never'].includes(after[cursor]!) &&
    ABSENCE_WORDS.has(after[cursor + 1]!)
  ) {
    return true;
  }

  return false;
}

/** Detect priority locally, ignoring explicitly negated or resolved hazards. */
export function detectPriority(text: string): 'normal' | 'elevated' | 'hot' {
  let detected: 'normal' | 'elevated' | 'hot' = 'normal';
  const clauses = text
    .normalize('NFKC')
    .split(/[.!?;\n]+|\b(?:but|however|although|yet)\b/giu);

  for (const clause of clauses) {
    const normalizedClause = normalizeClassificationText(clause);
    if (!normalizedClause) continue;
    const tokens = normalizedClause.split(' ');

    for (const [keyword, priority] of Object.entries(PRIORITY_KEYWORDS)) {
      const phraseTokens = normalizeClassificationText(keyword).split(' ');
      const hasActiveMatch = phraseStarts(tokens, phraseTokens).some((start) =>
        !isNegatedPriorityMatch(tokens, start, phraseTokens.length),
      );
      if (!hasActiveMatch) continue;
      if (priority === 'hot') return 'hot';
      detected = 'elevated';
    }
  }

  return detected;
}

/** Build the trade list string for AI prompts */
export function tradeListForPrompt(): string {
  return TRADES.map((t) => `- ${t}`).join('\n');
}

/** Classification rules for AI prompts */
export const CLASSIFICATION_RULES = `
- If an item mentions multiple trades, pick the PRIMARY trade responsible for the fix
- "Garage door" is its own trade, separate from "Garage"
- Caulk/sealant at tubs or showers = "Trim / Baseboard / Caulk" NOT "Plumbing"
- Nail pops = "Drywall" even if they need paint after
- Floor transitions = "Stairs / Flooring"
- Grout = "Stairs / Flooring"
- Weatherstrip = "Door Hardware"
- Weep holes = "Masonry / Stone"
- Mirror frame damage = "Mirrors / Shower Glass"
- Siding panel / corner trim / gap in siding = "Framing / Siding"
- Sprinkler / freeze sensor / irrigation = "Landscaping / Irrigation"
- Breaker trips / grounding / receptacle = "Electrical"
- Starter course / kick-out flashing / shingles = "Roofing"
- Toilet / shower diverter / water pressure = "Plumbing"
- Stress cracks in porch support posts = "Concrete"
- Cabinet panel damage / drawer handles = "Cabinets / Countertops"
- Fire separation at garage ceiling = "Garage"`.trim();
