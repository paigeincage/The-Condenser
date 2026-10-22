// THE CONDENSER - Local Text Classification
// Runs entirely locally: exact user corrections, then deterministic rules.

import {
  TRADES,
  classifyByKeyword,
  detectPriority,
  normalizeClassificationText,
  type Trade,
} from './classify.js';

export interface ClassifiedItem {
  text: string;
  trade: string;
  priority: 'normal' | 'elevated' | 'hot';
  location: string | null;
  method: 'feedback' | 'keyword' | 'unmatched';
}

/**
 * Classify text without making any network or AI API calls.
 *
 * Feedback only applies to an exact normalized text match. Callers currently
 * supply newest feedback first, so the first valid correction wins if the same
 * item has been corrected more than once.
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

  for (const feedback of feedbackExamples ?? []) {
    const normalizedText = normalizeClassificationText(feedback.text);
    const correctedTrade = canonicalTrades.get(normalizeClassificationText(feedback.correctedTrade));
    if (!normalizedText || !correctedTrade || feedbackOverrides.has(normalizedText)) continue;
    feedbackOverrides.set(normalizedText, correctedTrade);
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
