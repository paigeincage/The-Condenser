import { describe, expect, it } from 'vitest';
import {
  completionPatchForStatusTransition,
  isPunchItemStatus,
} from './item-status.js';

describe('punch item status transitions', () => {
  it('accepts pending, wip, done, and na while rejecting invalid values', () => {
    expect(isPunchItemStatus('pending')).toBe(true);
    expect(isPunchItemStatus('wip')).toBe(true);
    expect(isPunchItemStatus('done')).toBe(true);
    expect(isPunchItemStatus('na')).toBe(true);
    expect(isPunchItemStatus('closed')).toBe(false);
    expect(isPunchItemStatus('')).toBe(false);
    expect(isPunchItemStatus(null)).toBe(false);
  });

  it('stamps completedAt when transitioning into done', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    expect(completionPatchForStatusTransition('pending', 'done', now)).toEqual({
      completedAt: now,
    });
    expect(completionPatchForStatusTransition('wip', 'done', now)).toEqual({
      completedAt: now,
    });
    expect(completionPatchForStatusTransition('na', 'done', now)).toEqual({
      completedAt: now,
    });
  });

  it('clears completedAt when moving out of done (including to N/A)', () => {
    expect(completionPatchForStatusTransition('done', 'pending')).toEqual({
      completedAt: null,
    });
    expect(completionPatchForStatusTransition('done', 'wip')).toEqual({
      completedAt: null,
    });
    expect(completionPatchForStatusTransition('done', 'na')).toEqual({
      completedAt: null,
    });
  });

  it('returns an empty patch for no-op or non-done transitions', () => {
    expect(completionPatchForStatusTransition('done', 'done')).toEqual({});
    expect(completionPatchForStatusTransition('pending', 'wip')).toEqual({});
    expect(completionPatchForStatusTransition('pending', 'na')).toEqual({});
  });
});
