import { describe, expect, it } from 'vitest';
import {
  normalizeScheduleSteps,
  TRADE_STEP_SCHEDULE_LIMITS,
} from './items';

const existingSteps = [
  {
    id: 'step-drywall',
    trade: 'Drywall',
    note: 'Patch and float',
    dueDate: '2026-07-28',
  },
  {
    id: 'step-paint',
    trade: 'Painting & Touch-Up',
    note: 'Match and blend',
    dueDate: null,
  },
];

describe('trade-step schedule normalization', () => {
  it('keeps each authored trade, note, due date, and owned step id', () => {
    expect(
      normalizeScheduleSteps(
        [
          {
            id: 'step-paint',
            trade: 'Painting & Touch-Up',
            note: 'Prime, match, and blend',
            dueDate: '2026-07-30',
          },
          {
            trade: 'Cleaning',
            note: 'Final cleanup',
            dueDate: null,
          },
        ],
        'Drywall',
        undefined,
        existingSteps,
      ),
    ).toEqual([
      {
        id: 'step-paint',
        trade: 'Painting & Touch-Up',
        note: 'Prime, match, and blend',
        dueDate: '2026-07-30',
      },
      {
        trade: 'Cleaning',
        note: 'Final cleanup',
        dueDate: null,
      },
    ]);
  });

  it('accepts legacy string steps and preserves matching persisted identities', () => {
    expect(
      normalizeScheduleSteps(
        ['Patch the opening', 'Blend the paint'],
        'General',
        '2026-08-01',
        existingSteps,
      ),
    ).toEqual([
      {
        id: 'step-drywall',
        trade: 'Drywall',
        note: 'Patch the opening',
        dueDate: '2026-08-01',
      },
      {
        id: 'step-paint',
        trade: 'Painting & Touch-Up',
        note: 'Blend the paint',
        dueDate: '2026-08-01',
      },
    ]);
  });

  it('ignores blank legacy notes without shifting persisted step ownership', () => {
    expect(
      normalizeScheduleSteps(
        ['   ', 'Patch the opening'],
        'General',
        undefined,
        existingSteps,
      ),
    ).toEqual([
      {
        id: 'step-drywall',
        trade: 'Drywall',
        note: 'Patch the opening',
        dueDate: '2026-07-28',
      },
    ]);
  });

  it('rejects a step id that is not owned by the scheduled item', () => {
    expect(() =>
      normalizeScheduleSteps(
        [
          {
            id: 'another-items-step',
            trade: 'Plumbing',
            note: 'Repair leak',
            dueDate: null,
          },
        ],
        'Drywall',
        undefined,
        existingSteps,
      ),
    ).toThrow('does not belong to this item');
  });

  it('rejects duplicate ids and malformed structured steps', () => {
    expect(() =>
      normalizeScheduleSteps(
        [
          {
            id: 'step-drywall',
            trade: 'Drywall',
            note: 'First',
          },
          {
            id: 'step-drywall',
            trade: 'Drywall',
            note: 'Second',
          },
        ],
        'Drywall',
        undefined,
        existingSteps,
      ),
    ).toThrow('duplicated');

    expect(() =>
      normalizeScheduleSteps(
        [{ trade: 'Drywall', note: '   ' }],
        'Drywall',
        undefined,
        existingSteps,
      ),
    ).toThrow('note is required');
  });

  it('rejects an oversized sequence before opening a transaction', () => {
    expect(() =>
      normalizeScheduleSteps(
        Array.from(
          { length: TRADE_STEP_SCHEDULE_LIMITS.steps + 1 },
          (_, index) => ({
            trade: 'Drywall',
            note: `Step ${index + 1}`,
          }),
        ),
        'Drywall',
        undefined,
        existingSteps,
      ),
    ).toThrow(`at most ${TRADE_STEP_SCHEDULE_LIMITS.steps} entries`);
  });

  it.each([
    [
      'trade',
      {
        trade: 'x'.repeat(TRADE_STEP_SCHEDULE_LIMITS.trade + 1),
        note: 'Repair',
      },
      TRADE_STEP_SCHEDULE_LIMITS.trade,
    ],
    [
      'note',
      {
        trade: 'Drywall',
        note: 'x'.repeat(TRADE_STEP_SCHEDULE_LIMITS.note + 1),
      },
      TRADE_STEP_SCHEDULE_LIMITS.note,
    ],
    [
      'dueDate',
      {
        trade: 'Drywall',
        note: 'Repair',
        dueDate: 'x'.repeat(TRADE_STEP_SCHEDULE_LIMITS.dueDate + 1),
      },
      TRADE_STEP_SCHEDULE_LIMITS.dueDate,
    ],
  ])('rejects an oversized structured %s field', (_field, step, limit) => {
    expect(() =>
      normalizeScheduleSteps(
        [step],
        'Drywall',
        undefined,
        existingSteps,
      ),
    ).toThrow(`at most ${limit} characters`);
  });

  it('applies note and due-date limits to legacy scheduling input', () => {
    expect(() =>
      normalizeScheduleSteps(
        ['x'.repeat(TRADE_STEP_SCHEDULE_LIMITS.note + 1)],
        'Drywall',
        undefined,
        existingSteps,
      ),
    ).toThrow(`at most ${TRADE_STEP_SCHEDULE_LIMITS.note} characters`);

    expect(() =>
      normalizeScheduleSteps(
        ['Repair'],
        'Drywall',
        'x'.repeat(TRADE_STEP_SCHEDULE_LIMITS.dueDate + 1),
        existingSteps,
      ),
    ).toThrow(`at most ${TRADE_STEP_SCHEDULE_LIMITS.dueDate} characters`);
  });

  it('leaves persisted steps untouched when the steps field is omitted', () => {
    expect(
      normalizeScheduleSteps(undefined, 'Drywall', undefined, existingSteps),
    ).toBeNull();
  });
});
