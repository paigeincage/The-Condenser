import { describe, expect, it } from 'vitest';
import { HOME_BUILD_PLAYBOOK } from './home-build-playbook.js';

function assertUnique(values: string[], label: string): void {
  expect(new Set(values).size, `${label} keys must be unique`).toBe(values.length);
}

describe('HOME_BUILD_PLAYBOOK', () => {
  it('has internally valid keys, days, phases, and prerequisites', () => {
    const { maxDay, options, phases, tasks } = HOME_BUILD_PLAYBOOK;
    const taskKeys = new Set(tasks.map(({ key }) => key));
    const phaseByKey = new Map(phases.map((phase) => [phase.key, phase]));
    const optionKeys = new Set(options.map(({ key }) => key));

    assertUnique(tasks.map(({ key }) => key), 'task');
    assertUnique(phases.map(({ key }) => key), 'phase');
    assertUnique(options.map(({ key }) => key), 'option');

    const representedDays = new Set<number>();
    for (const task of tasks) {
      expect(task.day, `${task.key} has an out-of-range day`).toBeGreaterThanOrEqual(1);
      expect(task.day, `${task.key} has an out-of-range day`).toBeLessThanOrEqual(maxDay);
      representedDays.add(task.day);

      const phase = phaseByKey.get(task.phaseKey);
      expect(phase, `${task.key} references missing phase ${task.phaseKey}`).toBeDefined();
      expect(task.day, `${task.key} falls before phase ${task.phaseKey}`).toBeGreaterThanOrEqual(phase!.startDay);
      expect(task.day, `${task.key} falls after phase ${task.phaseKey}`).toBeLessThanOrEqual(phase!.endDay);

      for (const prerequisite of task.prerequisites) {
        expect(taskKeys.has(prerequisite), `${task.key} references missing prerequisite ${prerequisite}`).toBe(true);
        expect(prerequisite, `${task.key} cannot require itself`).not.toBe(task.key);
      }

      for (const condition of task.conditions ?? []) {
        expect(optionKeys.has(condition.optionKey), `${task.key} references missing option ${condition.optionKey}`).toBe(true);
        expect(condition.values.length, `${task.key} has an empty condition`).toBeGreaterThan(0);
      }
    }

    for (let day = 1; day <= maxDay; day += 1) {
      expect(representedDays.has(day), `day ${day} must contain at least one task`).toBe(true);
    }
  });

  it('contains no source-specific terminology', () => {
    const serialized = JSON.stringify(HOME_BUILD_PLAYBOOK);
    const bannedTerms = ['Pulte', 'Veritas', 'Strand', 'SCAR', 'Pink Dot', 'PCS', 'BWP', 'VFD'];

    for (const term of bannedTerms) {
      expect(serialized, `catalog must not contain ${term}`).not.toMatch(new RegExp(term, 'i'));
    }
  });
});
