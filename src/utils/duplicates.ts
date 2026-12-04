import type { PunchItem } from '../types';

const STALE_MS = 72 * 60 * 60 * 1000;

export function localTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isOpenItem(item: Pick<PunchItem, 'status'>): boolean {
  return item.status !== 'done' && item.status !== 'na';
}

export function isOverdueItem(
  item: Pick<PunchItem, 'dueDate' | 'status'>,
  now = new Date(),
): boolean {
  if (!item.dueDate || !isOpenItem(item)) return false;
  const iso = item.dueDate.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return iso < localTodayIso(now);
}

export function isDueTodayItem(
  item: Pick<PunchItem, 'dueDate' | 'status'>,
  now = new Date(),
): boolean {
  if (!item.dueDate || !isOpenItem(item)) return false;
  return item.dueDate.trim().slice(0, 10) === localTodayIso(now);
}

/** Flags open items untouched for >= 72 hours (3 days). */
export function isStaleItem(
  item: Pick<PunchItem, 'status' | 'createdAt' | 'updatedAt'>,
  now = new Date(),
): boolean {
  if (!isOpenItem(item)) return false;
  const parsed = new Date(item.updatedAt || item.createdAt);
  if (Number.isNaN(parsed.getTime())) return false;
  return now.getTime() - parsed.getTime() >= STALE_MS;
}

export function itemAgeHours(
  item: Pick<PunchItem, 'createdAt' | 'updatedAt'>,
  now = new Date(),
): number {
  const parsed = new Date(item.updatedAt || item.createdAt);
  if (Number.isNaN(parsed.getTime())) return 0;
  return Math.max(0, Math.round((now.getTime() - parsed.getTime()) / 3_600_000));
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was',
  'not', 'has', 'have', 'need', 'needs', 'please', 'item', 'area',
]);

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((token) => token.length > 2 && !STOP_WORDS.has(token)),
  );
}

export function textSimilarity(a: string, b: string): number {
  const normA = a.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normB = b.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const setA = tokenize(normA);
  const setB = tokenize(normB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;
  const containment = intersection / Math.min(setA.size, setB.size);
  return Math.max(jaccard, containment * 0.85);
}

export interface DuplicateGroup {
  key: string;
  primary: PunchItem;
  duplicates: PunchItem[];
  similarity: number;
}

/**
 * Finds groups of likely duplicate punch items within the same site.
 * Compares open/WIP items using normalized Jaccard + containment similarity.
 */
export function findDuplicateGroups(
  items: PunchItem[],
  threshold = 0.65,
): DuplicateGroup[] {
  const candidates = items.filter((item) => item.status !== 'na');
  const visited = new Set<string>();
  const groups: DuplicateGroup[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const base = candidates[i]!;
    if (visited.has(base.id)) continue;

    const matches: PunchItem[] = [];
    let bestSim = 0;

    for (let j = i + 1; j < candidates.length; j++) {
      const other = candidates[j]!;
      if (visited.has(other.id)) continue;
      if (other.projectId !== base.projectId) continue;

      const sim = textSimilarity(
        `${base.location} ${base.text}`,
        `${other.location} ${other.text}`,
      );
      if (sim >= threshold) {
        matches.push(other);
        bestSim = Math.max(bestSim, sim);
      }
    }

    if (matches.length > 0) {
      visited.add(base.id);
      matches.forEach((m) => visited.add(m.id));
      groups.push({
        key: base.id,
        primary: base,
        duplicates: matches,
        similarity: Math.round(bestSim * 100),
      });
    }
  }

  return groups;
}
