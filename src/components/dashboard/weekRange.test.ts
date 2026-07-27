import { describe, expect, it } from 'vitest';
import { getDashboardWeekRange } from './weekRange';

describe('dashboard week range', () => {
  it('formats a Monday-through-Sunday range in one month', () => {
    expect(getDashboardWeekRange(new Date(2026, 6, 22, 12))).toEqual({
      label: 'Jul 20–26',
      dateTime: '2026-07-20/2026-07-26',
    });
  });

  it('includes both month names when the week crosses a month', () => {
    expect(getDashboardWeekRange(new Date(2026, 6, 1, 12)).label).toBe(
      'Jun 29–Jul 5',
    );
  });

  it('includes years when the week crosses a year', () => {
    expect(getDashboardWeekRange(new Date(2026, 0, 1, 12)).label).toBe(
      'Dec 29, 2025–Jan 4, 2026',
    );
  });
});
