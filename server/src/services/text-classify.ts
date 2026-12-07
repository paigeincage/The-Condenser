// THE CONDENSER - Local Text Classification
// Runs entirely locally: exact user corrections, deterministic keyword/stem
// rules, then fuzzy learned-phrase matching from prior user corrections.

import {
  TRADES,
  classifyByKeyword,
  detectPriority,
  normalizeClassificationText,
  stemWord,
  type Trade,
} from './classify.js';

export interface ClassifiedItem {
  text: string;
  trade: string;
  priority: 'normal' | 'elevated' | 'hot';
  location: string | null;
  method: 'feedback' | 'keyword' | 'unmatched';
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were',
  'needs', 'need', 'should', 'must', 'has', 'have', 'not', 'out', 'into',
  'onto', 'over', 'under', 'near', 'per', 'all', 'any', 'item', 'issue',
]);

function contentTokens(text: string): Set<string> {
  return new Set(
    normalizeClassificationText(text)
      .split(' ')
      .map(stemWord)
      .filter((token) => token.length > 2 && !STOP_WORDS.has(token)),
  );
}

function matchFuzzyFeedback(
  text: string,
  entries: Array<{ tokens: Set<string>; trade: Trade }>,
): Trade | null {
  const tokens = contentTokens(text);
  if (tokens.size < 2) return null;

  let bestTrade: Trade | null = null;
  let bestScore = 0;

  for (const entry of entries) {
    if (entry.tokens.size < 2 || entry.trade === 'Uncategorized') continue;
    let shared = 0;
    for (const token of tokens) {
      if (entry.tokens.has(token)) shared += 1;
    }
    const overlap = shared / Math.min(tokens.size, entry.tokens.size);
    const jaccard = shared / (tokens.size + entry.tokens.size - shared);
    if (shared >= 2 && overlap >= 0.7 && jaccard > bestScore) {
      bestScore = jaccard;
      bestTrade = entry.trade;
    }
  }

  return bestTrade;
}

/**
 * Classify text without making any network or AI API calls.
 *
 * 1. Exact normalized user correction wins first (newest first).
 * 2. Deterministic keyword + plural-stem + context rules run next.
 * 3. For otherwise-unmatched items, high-overlap learned phrases from prior
 *    user corrections route to the user's preferred trade locally.
 */
export async function classifyTextItems(
  items: string[],
  feedbackExamples?: { text: string; correctedTrade: string }[],
): Promise<ClassifiedItem[]> {
  const canonicalTrades = new Map<string, Trade>(
    [...TRADES, 'Uncategorized' as const].map(
      (trade): [string, Trade] => [normalizeClassificationText(trade), trade],
    ),
  );
  const feedbackOverrides = new Map<string, Trade>();
  const fuzzyEntries: Array<{ tokens: Set<string>; trade: Trade }> = [];

  for (const feedback of feedbackExamples ?? []) {
    const normalizedText = normalizeClassificationText(feedback.text);
    const correctedTrade = canonicalTrades.get(normalizeClassificationText(feedback.correctedTrade));
    if (!normalizedText || !correctedTrade || feedbackOverrides.has(normalizedText)) continue;
    feedbackOverrides.set(normalizedText, correctedTrade);
    fuzzyEntries.push({ tokens: contentTokens(normalizedText), trade: correctedTrade });
  }

  const results: ClassifiedItem[] = [];

  for (const item of items) {
    const text = item.trim();
    if (!text) continue;

    const priority = detectPriority(text);
    const feedbackTrade = feedbackOverrides.get(normalizeClassificationText(text));

    if (feedbackTrade) {
      results.push({ text, trade: feedbackTrade, priority, location: null, method: 'feedback' });
      continue;
    }

    const keywordMatch = classifyByKeyword(text);
    if (keywordMatch && keywordMatch.confidence >= 0.6) {
      results.push({
        text,
        trade: keywordMatch.trade,
        priority,
        location: null,
        method: 'keyword',
      });
      continue;
    }

    const learnedTrade = matchFuzzyFeedback(text, fuzzyEntries);
    if (learnedTrade) {
      results.push({
        text,
        trade: learnedTrade,
        priority,
        location: null,
        method: 'feedback',
      });
    } else {
      results.push({
        text,
        trade: 'Uncategorized',
        priority,
        location: null,
        method: 'unmatched',
      });
    }
  }

  return results;
}
