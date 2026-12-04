import { describe, expect, it } from 'vitest';
import type { PunchItem } from '../types';
import {
  findDuplicateGroups,
  isOverdueItem,
  isStaleItem,
  localTodayIso,
} from './duplicates';

function makeItem(overrides: Partial<PunchItem>): PunchItem {
  return {
    id: overrides.id ?? 'item-1',
    projectId: overrides.projectId ?? 'site-1',
    text: overrides.text ?? 'Touch up paint on kitchen island',
    trade: overrides.trade ?? 'Painting & Touch-Up',
    assignee: '',
    status: overrides.status ?? 'pending',
    priority: 'normal',
    source: 'Manual',
    sourceFileId: null,
    location: overrides.location ?? 'Kitchen',
    notes: '',
    sendDate: null,
    dueDate: overrides.dueDate ?? null,
    createdAt: overrides.createdAt ?? '2026-12-01T12:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-01T12:00:00.000Z',
  };
}

describe('duplicate detection, aging, and overdue helpers', () => {
  it('groups near-duplicate items within the same site', () => {
    const items = [
      makeItem({ id: 'a', text: 'Touch up chipped paint on kitchen island cabinet', location: 'Kitchen' }),
      makeItem({ id: 'b', text: 'Touch up chipped paint on kitchen island', location: 'Kitchen' }),
      makeItem({ id: 'c', text: 'Install missing GFCI outlet cover', location: 'Garage' }),
      makeItem({ id: 'd', projectId: 'site-2', text: 'Touch up chipped paint on kitchen island', location: 'Kitchen' }),
    ];

    const groups = findDuplicateGroups(items);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.primary.id).toBe('a');
    expect(groups[0]!.duplicates.map((d) => d.id)).toEqual(['b']);
  });

  it('flags open items untouched for >= 72 hours as stale, excluding done and N/A', () => {
    const now = new Date('2026-12-04T12:00:00.000Z');
    const oldPending = makeItem({ status: 'pending', updatedAt: '2026-12-01T11:00:00.000Z' });
    const freshPending = makeItem({ status: 'pending', updatedAt: '2026-12-03T12:00:00.000Z' });
    const oldDone = makeItem({ status: 'done', updatedAt: '2026-11-20T11:00:00.000Z' });
    const oldNa = makeItem({ status: 'na', updatedAt: '2026-11-20T11:00:00.000Z' });

    expect(isStaleItem(oldPending, now)).toBe(true);
    expect(isStaleItem(freshPending, now)).toBe(false);
    expect(isStaleItem(oldDone, now)).toBe(false);
    expect(isStaleItem(oldNa, now)).toBe(false);
  });

  it('treats due-today as NOT overdue, yesterday as overdue, and excludes done/na', () => {
    const now = new Date(2026, 11, 3, 21, 0, 0); // Dec 3, 2026 9pm local
    expect(localTodayIso(now)).toBe('2026-12-03');

    expect(isOverdueItem(makeItem({ dueDate: '2026-12-03', status: 'pending' }), now)).toBe(false);
    expect(isOverdueItem(makeItem({ dueDate: '2026-12-02', status: 'pending' }), now)).toBe(true);
    expect(isOverdueItem(makeItem({ dueDate: '2026-12-02', status: 'done' }), now)).toBe(false);
    expect(isOverdueItem(makeItem({ dueDate: '2026-12-02', status: 'na' }), now)).toBe(false);
  });
});
