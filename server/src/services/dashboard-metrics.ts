const DAY_MS = 86_400_000;

export interface DashboardMetricItem {
  status: string;
  priority: string;
  createdAt: Date | string;
  completedAt?: Date | string | null;
}

export interface DashboardHeroMetrics {
  openItems: number;
  priorityItems: number;
  closedThisWeek: number;
  avgDaysOpen: number | null;
}

function validDate(value: Date | string): Date | null {
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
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
  const openItems = items.filter((item) => item.status !== 'done');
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
