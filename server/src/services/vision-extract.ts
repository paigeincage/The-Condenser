// ═══════════════════════════════════════════════
// THE CONDENSER — Claude Extraction (with safe JSON parsing & chunking)
// Used for voice extraction and optional user-triggered AI fallback on
// non-standard PDFs that deterministic local rules cannot recognize.
// ═══════════════════════════════════════════════

import { anthropic } from '../lib/anthropic.js';
import { tradeListForPrompt, CLASSIFICATION_RULES } from './classify.js';

export interface ExtractedItem {
  text: string;
  trade: string;
  priority: 'normal' | 'elevated' | 'hot';
  location: string | null;
  repaired: boolean;
}

const SYSTEM_PROMPT = `You are an expert construction document reader for residential home building.
You will receive images of document pages (inspection reports, punch lists, field notes, screenshots).

Your job: Extract every individual deficiency / punch item from the document and classify it.

TRADE CATEGORIES:
${tradeListForPrompt()}
- Uncategorized (only if truly no match)

CLASSIFICATION RULES:
${CLASSIFICATION_RULES}

FOR EACH DEFICIENCY ITEM, RETURN:
- text: Clean, actionable description of the issue. Fix grammar, remove jargon, keep it specific.
- trade: The single best trade category from the list above.
- priority: "normal", "elevated" (active water/moisture/leak), or "hot" (safety, code violation, structural, urgent, mold).
- location: Room or area if mentioned, null if not.
- repaired: true if the document marks this item as repaired/completed/addressed, false otherwise.

RULES:
- ONE deficiency per item. If a section lists multiple issues, split them.
- Do NOT include items that are satisfactory / passing / no issues.
- Do NOT include boilerplate, disclaimers, maintenance checklists, or inspector info.
- If you see tables with checkboxes, extract only the deficient/failed items.
- If text is hard to read or handwritten, do your best and note [unclear] for illegible parts.
- Deduplicate: if the same item appears on multiple pages (e.g. summary page), include it only once.
- Keep the text concise but complete — enough for a trade partner to understand what to fix.

Return ONLY valid JSON — no markdown fences, no explanation:
[{"text": "...", "trade": "...", "priority": "normal", "location": null, "repaired": false}]

If no deficiency items are found, return: []`;

export function safeParseExtractedJson(raw: string): ExtractedItem[] {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // Recover valid prefix if output hit token limit mid-array
    const start = cleaned.indexOf('[');
    if (start === -1) return [];
    const lastObjectEnd = cleaned.lastIndexOf('}');
    if (lastObjectEnd <= start) return [];
    try {
      const recovered = JSON.parse(`${cleaned.slice(start, lastObjectEnd + 1)}]`);
      return Array.isArray(recovered) ? recovered : [];
    } catch {
      return [];
    }
  }
}

function wordSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
}

/** Deduplicate extracted items across chunks using >80% token overlap. */
export function deduplicateExtractedItems(items: ExtractedItem[]): ExtractedItem[] {
  const unique: ExtractedItem[] = [];
  const sets: Set<string>[] = [];

  for (const item of items) {
    if (!item?.text?.trim()) continue;
    const words = wordSet(item.text);
    const isDup = sets.some((existing) => {
      if (words.size === 0 || existing.size === 0) return false;
      let shared = 0;
      for (const w of words) {
        if (existing.has(w)) shared += 1;
      }
      const overlap = shared / Math.min(words.size, existing.size);
      return overlap >= 0.8;
    });
    if (!isDup) {
      unique.push({
        text: item.text.trim(),
        trade: item.trade || 'Uncategorized',
        priority:
          item.priority === 'hot' || item.priority === 'elevated'
            ? item.priority
            : 'normal',
        location: item.location || null,
        repaired: Boolean(item.repaired),
      });
      sets.push(words);
    }
  }

  return unique;
}

export function splitIntoChunks(text: string, maxChunkSize = 15_000): string[] {
  if (text.length <= maxChunkSize) return [text];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + maxChunkSize);
    if (end < text.length) {
      const breakAt = text.lastIndexOf('\n\n', end);
      if (breakAt > cursor + maxChunkSize * 0.5) {
        end = breakAt;
      }
    }
    chunks.push(text.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

export async function extractFromPdf(
  base64Pdf: string,
  feedbackExamples?: { text: string; correctedTrade: string }[],
): Promise<ExtractedItem[]> {
  let userPrompt = 'Extract all deficiency / punch list items from this document.';
  if (feedbackExamples && feedbackExamples.length > 0) {
    const examples = feedbackExamples
      .slice(0, 20)
      .map((f) => `  "${f.text}" → ${f.correctedTrade}`)
      .join('\n');
    userPrompt += `\n\nNote: The user has previously corrected these classifications:\n${examples}`;
  }

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    system: SYSTEM_PROMPT.replace(
      'You will receive images of document pages (inspection reports, punch lists, field notes, screenshots).',
      'You will receive a document (inspection report, punch list, field notes) as a PDF.',
    ),
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'document',
            source: { type: 'base64', media_type: 'application/pdf', data: base64Pdf },
          },
          { type: 'text', text: userPrompt },
        ],
      },
    ],
  });

  const textBlock = response.content.find((b) => b.type === 'text');
  return deduplicateExtractedItems(safeParseExtractedJson(textBlock?.text || '[]'));
}

export async function extractFromImage(
  base64: string,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
  feedbackExamples?: { text: string; correctedTrade: string }[],
): Promise<ExtractedItem[]> {
  const content: Array<
    | {
        type: 'image';
        source: {
          type: 'base64';
          media_type: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
          data: string;
        };
      }
    | { type: 'text'; text: string }
  > = [
    {
      type: 'image',
      source: { type: 'base64', media_type: mimeType, data: base64 },
    },
  ];

  let userPrompt = 'Extract all deficiency / punch list items from this image.';
  if (feedbackExamples && feedbackExamples.length > 0) {
    const examples = feedbackExamples
      .slice(0, 20)
      .map((f) => `  "${f.text}" → ${f.correctedTrade}`)
      .join('\n');
    userPrompt += `\n\nNote: The user has previously corrected these classifications:\n${examples}`;
  }

  content.push({ type: 'text', text: userPrompt });

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content }],
  });

  const textBlock = response.content.find((b) => b.type === 'text');
  return deduplicateExtractedItems(safeParseExtractedJson(textBlock?.text || '[]'));
}

/**
 * Chunked text extraction for large documents (e.g., 44-page TREC reports).
 * Processes up to 3 chunks of 15,000 chars in parallel and deduplicates across chunks.
 */
export async function extractFromText(
  text: string,
  feedbackExamples?: { text: string; correctedTrade: string }[],
): Promise<ExtractedItem[]> {
  const chunks = splitIntoChunks(text.slice(0, 240_000), 15_000);
  const feedbackBlock =
    feedbackExamples && feedbackExamples.length > 0
      ? `\n\nNote: The user has previously corrected these classifications:\n${feedbackExamples
          .slice(0, 20)
          .map((f) => `  "${f.text}" → ${f.correctedTrade}`)
          .join('\n')}`
      : '';

  const systemPrompt = SYSTEM_PROMPT.replace(
    'You will receive images of document pages (inspection reports, punch lists, field notes, screenshots).',
    'You will receive the raw text of a document (inspection report, punch list, field notes).',
  );

  const allItems: ExtractedItem[] = [];
  const CONCURRENCY = 3;

  for (let i = 0; i < chunks.length; i += CONCURRENCY) {
    const batch = chunks.slice(i, i + CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map(async (chunk, offset) => {
        const chunkIndex = i + offset + 1;
        const userPrompt = `Extract all deficiency / punch list items from this document section (${chunkIndex}/${chunks.length}) and classify each one.\n\nDOCUMENT TEXT:\n${chunk}${feedbackBlock}`;
        const response = await anthropic.messages.create({
          model: 'claude-sonnet-4-6',
          max_tokens: 8192,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        });
        const textBlock = response.content.find((b) => b.type === 'text');
        return safeParseExtractedJson(textBlock?.text || '[]');
      }),
    );
    for (const chunkItems of batchResults) {
      allItems.push(...chunkItems);
    }
  }

  return deduplicateExtractedItems(allItems);
}
