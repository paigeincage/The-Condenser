import { describe, expect, it } from 'vitest';
import {
  blockersForTask,
  filterTasksByOptions,
  formatIsoDate,
  parseIsoDate,
  plannedDateForDay,
  resolvePlaybookOptions,
} from './playbook-schedule';

describe('playbook scheduling', () => {
  it('uses the start as day one and skips weekends in weekday mode', () => {
    const start = parseIsoDate('2026-07-16'); // Thursday
    expect(formatIsoDate(plannedDateForDay(start, 1, 'weekdays'))).toBe('2026-07-16');
    expect(formatIsoDate(plannedDateForDay(start, 2, 'weekdays'))).toBe('2026-07-17');
    expect(formatIsoDate(plannedDateForDay(start, 3, 'weekdays'))).toBe('2026-07-20');
    expect(formatIsoDate(plannedDateForDay(start, 3, 'calendar'))).toBe('2026-07-18');
  });

  it('rejects rolled-over dates', () => {
    expect(() => parseIsoDate('2026-02-30')).toThrow('valid calendar date');
  });

  it('validates options, supplies defaults, and filters conditional tasks', () => {
    const definitions = [
      { key: 'hasFence', type: 'boolean' as const, defaultValue: false },
      {
        key: 'flooring',
        type: 'select' as const,
        defaultValue: 'wood',
        choices: [{ value: 'wood', label: 'Wood' }, { value: 'tile', label: 'Tile' }],
      },
    ];
    const options = resolvePlaybookOptions(definitions, { hasFence: true });
    expect(options).toEqual({ hasFence: true, flooring: 'wood' });
    const tasks = [
      { key: 'always' },
      { key: 'fence', conditions: [{ optionKey: 'hasFence', values: [true] }] },
      { key: 'tile', conditions: [{ optionKey: 'flooring', values: ['tile'] }] },
    ];
    expect(filterTasksByOptions(tasks, options).map((task) => task.key)).toEqual(['always', 'fence']);
    expect(() => resolvePlaybookOptions(definitions, { unknown: true })).toThrow('Unknown playbook option');
  });

  it('treats complete and skipped prerequisites as resolved', () => {
    const tasks = [
      { templateTaskKey: 'a', title: 'A', status: 'complete', prerequisites: [] },
      { templateTaskKey: 'b', title: 'B', status: 'skipped', prerequisites: [] },
      { templateTaskKey: 'c', title: 'C', status: 'in_progress', prerequisites: [] },
      { templateTaskKey: 'd', title: 'D', status: 'pending', prerequisites: ['a', 'b', 'c'] },
    ];
    expect(blockersForTask(tasks[3]!, tasks).map((task) => task.templateTaskKey)).toEqual(['c']);
  });
});
