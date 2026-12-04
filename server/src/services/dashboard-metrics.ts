const DAY_MS = 86_400_000;
const STALE_THRESHOLD_MS = 72 * 60 * 60 * 1000;

export interface DashboardMetricItem {
  status: string;
  priority: string;
  createdAt: Date | string;
  updatedAt?: Date | string;
  completedAt?: Date | string | null;
  dueDate?: string | null;
  etaStatus?: string | null;
}

export interface DashboardHeroMetrics {
  openItems: number;
  priorityItems: number;
  closedThisWeek: number;
  avgDaysOpen: number | null;
}

export interface ExtendedDashboardHeroMetrics extends DashboardHeroMetrics {
  staleItems: number;
  overdueItems: number;
  pendingEtaItems: number;
}

function validDate(value: Date | string): Date | null {
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Local YYYY-MM-DD date string for timezone-safe dueDate comparisons. */
export function localDateIso(value: Date): string {
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isItemOpen(status: string): boolean {
  return status !== 'done' && status !== 'na';
}

export function isItemOverdue(
  dueDate: string | null | undefined,
  status: string,
  now = new Date(),
): boolean {
  if (!dueDate || !isItemOpen(status)) return false;
  const normalized = dueDate.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;
  return normalized < localDateIso(now);
}

export function isItemStale(
  item: Pick<DashboardMetricItem, 'status' | 'createdAt' | 'updatedAt'>,
  now = new Date(),
): boolean {
  if (!isItemOpen(item.status)) return false;
  const lastTouch = validDate(item.updatedAt ?? item.createdAt);
  if (!lastTouch) return false;
  return now.getTime() - lastTouch.getTime() >= STALE_THRESHOLD_MS;
}

export function startOfDashboardWeek(value: Date): Date {
  const start = new Date(
    value.getFullYear(),
    value.getMonth(),
    value.getDate(),
  );
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

export function summarizeDashboardHeroes(
  items: DashboardMetricItem[],
  now = new Date(),
): DashboardHeroMetrics {
  const openItems = items.filter((item) => isItemOpen(item.status));
  const weekStart = startOfDashboardWeek(now);
  const nextWeek = new Date(weekStart);
  nextWeek.setDate(nextWeek.getDate() + 7);

  const openAges = openItems
    .map((item) => validDate(item.createdAt))
    .filter((created): created is Date => created !== null && created <= now)
    .map((created) => (now.getTime() - created.getTime()) / DAY_MS);

  return {
    openItems: openItems.length,
    priorityItems: openItems.filter((item) => item.priority === 'hot').length,
    closedThisWeek: items.filter((item) => {
      if (item.status !== 'done') return false;
      const completed = item.completedAt
        ? validDate(item.completedAt)
        : null;
      return completed !== null && completed >= weekStart && completed < nextWeek;
    }).length,
    avgDaysOpen: openAges.length
      ? Math.round(
          (openAges.reduce((total, age) => total + age, 0) /
            openAges.length) *
            10,
        ) / 10
      : null,
  };
}

export function summarizeExtendedHeroes(
  items: DashboardMetricItem[],
  now = new Date(),
): ExtendedDashboardHeroMetrics {
  const base = summarizeDashboardHeroes(items, now);
  const openItems = items.filter((item) => isItemOpen(item.status));
  return {
    ...base,
    staleItems: openItems.filter((item) => isItemStale(item, now)).length,
    overdueItems: openItems.filter((item) => isItemOverdue(item.dueDate, item.status, now)).length,
    pendingEtaItems: openItems.filter((item) => item.etaStatus === 'requested').length,
  };
}

export function buildWeeklyClosedActivity(
  items: DashboardMetricItem[],
  now = new Date(),
  weekCount = 6,
): { week: string; count: number }[] {
  const thisWeek = startOfDashboardWeek(now);

  return Array.from({ length: weekCount }, (_, index) => {
    const weeksAgo = weekCount - index - 1;
    const weekStart = new Date(thisWeek);
    weekStart.setDate(weekStart.getDate() - weeksAgo * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const count = items.filter((item) => {
      if (item.status !== 'done') return false;
      const completed = item.completedAt
        ? validDate(item.completedAt)
        : null;
      return completed !== null && completed >= weekStart && completed < weekEnd;
    }).length;

    return {
      week: weekStart.toLocaleDateString('en-US', {
        month: 'numeric',
        day: 'numeric',
      }),
      count,
    };
  });
}
