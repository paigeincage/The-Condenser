import { describe, expect, it } from 'vitest';
import {
  completionPatchForStatusTransition,
  isPunchItemStatus,
} from './item-status';

describe('punch-item completion timestamps', () => {
  const now = new Date('2026-07-26T14:30:00.000Z');

  it('stamps a real transition into done', () => {
    expect(
      completionPatchForStatusTransition('wip', 'done', now),
    ).toEqual({ completedAt: now });
  });

  it('clears the timestamp when a completed item is reopened', () => {
    expect(
      completionPatchForStatusTransition('done', 'pending', now),
    ).toEqual({ completedAt: null });
  });

  it('does not invent history for an item already marked done', () => {
    expect(
      completionPatchForStatusTransition('done', 'done', now),
    ).toEqual({});
    expect(
      completionPatchForStatusTransition('done', undefined, now),
    ).toEqual({});
  });

  it('does not touch the timestamp for non-completion transitions', () => {
    expect(
      completionPatchForStatusTransition('pending', 'wip', now),
    ).toEqual({});
  });

  it('accepts only supported item statuses', () => {
    expect(['pending', 'wip', 'done'].every(isPunchItemStatus)).toBe(true);
    expect(isPunchItemStatus('closed')).toBe(false);
    expect(isPunchItemStatus(null)).toBe(false);
  });
});
