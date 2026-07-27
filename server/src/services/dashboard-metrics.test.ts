import { describe, expect, it } from 'vitest';
import {
  buildWeeklyClosedActivity,
  startOfDashboardWeek,
  summarizeDashboardHeroes,
  type DashboardMetricItem,
} from './dashboard-metrics';

function item(
  status: string,
  priority: string,
  createdAt: Date,
  completedAt: Date | null = null,
): DashboardMetricItem {
  return { status, priority, createdAt, completedAt };
}

describe('dashboard punch metrics', () => {
  const now = new Date(2026, 6, 22, 12);

  it('uses Monday as the start of the dashboard week', () => {
    const start = startOfDashboardWeek(now);
    expect([
      start.getFullYear(),
      start.getMonth(),
      start.getDate(),
      start.getHours(),
    ]).toEqual([2026, 6, 20, 0]);
  });

  it('counts only open hot items as priority and reports honest item age', () => {
    const items = [
      item('pending', 'hot', new Date(2026, 6, 20, 12)),
      item('wip', 'normal', new Date(2026, 6, 14, 12)),
      item(
        'done',
        'hot',
        new Date(2026, 6, 10, 12),
        new Date(2026, 6, 21, 12),
      ),
    ];

    expect(summarizeDashboardHeroes(items, now)).toEqual({
      openItems: 2,
      priorityItems: 1,
      closedThisWeek: 1,
      avgDaysOpen: 5,
    });
  });

  it('returns no average when there is no currently open work', () => {
    expect(
      summarizeDashboardHeroes(
        [item('done', 'hot', new Date(2026, 6, 20, 12))],
        now,
      ).avgDaysOpen,
    ).toBeNull();
  });

  it('buckets only persisted completion timestamps without inferring history', () => {
    const items = [
      item(
        'done',
        'normal',
        new Date(2026, 5, 1, 9),
        new Date(2026, 6, 13, 9),
      ),
      item(
        'done',
        'normal',
        new Date(2026, 5, 2, 9),
        new Date(2026, 6, 14, 9),
      ),
      item(
        'done',
        'normal',
        new Date(2026, 5, 3, 9),
        new Date(2026, 6, 20, 9),
      ),
      item(
        'done',
        'normal',
        new Date(2026, 5, 4, 9),
        new Date(2026, 6, 22, 9),
      ),
      item(
        'wip',
        'hot',
        new Date(2026, 5, 5, 9),
        new Date(2026, 6, 22, 10),
      ),
      item('done', 'normal', new Date(2026, 6, 22, 9)),
    ];

    expect(buildWeeklyClosedActivity(items, now, 2).map(({ count }) => count)).toEqual([
      2,
      2,
    ]);
  });
});
