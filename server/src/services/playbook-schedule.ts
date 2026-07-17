export type ScheduleMode = 'calendar' | 'weekdays';
export type PlaybookOptionValue = string | boolean;
export type PlaybookTaskStatus = 'pending' | 'in_progress' | 'complete' | 'skipped';

export interface PlaybookOptionDefinition {
  key: string;
  type: 'boolean' | 'select';
  defaultValue: PlaybookOptionValue;
  choices?: readonly { value: string; label: string }[];
}

export interface PlaybookTaskCondition {
  optionKey: string;
  values: readonly PlaybookOptionValue[];
}

export class PlaybookValidationError extends Error {}

/** Parse a calendar date without allowing JS Date rollover or timezone shifts. */
export function parseIsoDate(value: unknown, fieldName = 'startDate'): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new PlaybookValidationError(`${fieldName} must use YYYY-MM-DD format`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new PlaybookValidationError(`${fieldName} must be a valid calendar date`);
  }
  return parsed;
}

export function formatIsoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function validateScheduleMode(value: unknown): ScheduleMode {
  if (value !== 'calendar' && value !== 'weekdays') {
    throw new PlaybookValidationError('scheduleMode must be calendar or weekdays');
  }
  return value;
}

/** Day 1 is always the supplied start date. Later weekday days skip Saturday/Sunday. */
export function plannedDateForDay(startDate: Date, day: number, mode: ScheduleMode): Date {
  if (!Number.isInteger(day) || day < 1) {
    throw new PlaybookValidationError('Playbook task days must be positive integers');
  }
  const result = new Date(startDate.getTime());
  let elapsedDays = 1;
  while (elapsedDays < day) {
    result.setUTCDate(result.getUTCDate() + 1);
    if (mode === 'weekdays' && (result.getUTCDay() === 0 || result.getUTCDay() === 6)) continue;
    elapsedDays += 1;
  }
  return result;
}

function validateOptionValue(definition: PlaybookOptionDefinition, value: unknown): PlaybookOptionValue {
  if (definition.type === 'boolean') {
    if (typeof value !== 'boolean') {
      throw new PlaybookValidationError(`${definition.key} must be a boolean`);
    }
    return value;
  }

  if (typeof value !== 'string') {
    throw new PlaybookValidationError(`${definition.key} must be one of its supported values`);
  }
  const choices = definition.choices ?? [];
  if (!choices.some((choice) => choice.value === value)) {
    throw new PlaybookValidationError(`${definition.key} must be one of its supported values`);
  }
  return value;
}

export function resolvePlaybookOptions(
  definitions: readonly PlaybookOptionDefinition[],
  supplied: unknown,
): Record<string, PlaybookOptionValue> {
  if (supplied !== undefined && (supplied === null || typeof supplied !== 'object' || Array.isArray(supplied))) {
    throw new PlaybookValidationError('options must be an object');
  }
  const suppliedOptions = (supplied ?? {}) as Record<string, unknown>;
  const knownKeys = new Set(definitions.map((definition) => definition.key));
  const unknownKey = Object.keys(suppliedOptions).find((key) => !knownKeys.has(key));
  if (unknownKey) throw new PlaybookValidationError(`Unknown playbook option: ${unknownKey}`);

  return Object.fromEntries(definitions.map((definition) => {
    const value = Object.prototype.hasOwnProperty.call(suppliedOptions, definition.key)
      ? suppliedOptions[definition.key]
      : definition.defaultValue;
    return [definition.key, validateOptionValue(definition, value)];
  }));
}

export function taskMatchesOptions(
  task: { conditions?: readonly PlaybookTaskCondition[] },
  options: Readonly<Record<string, PlaybookOptionValue>>,
): boolean {
  return (task.conditions ?? []).every((condition) => {
    if (!Object.prototype.hasOwnProperty.call(options, condition.optionKey)) {
      throw new PlaybookValidationError(`Task references unknown option: ${condition.optionKey}`);
    }
    return condition.values.some((value) => Object.is(value, options[condition.optionKey]));
  });
}

export function filterTasksByOptions<T extends { conditions?: readonly PlaybookTaskCondition[] }>(
  tasks: readonly T[],
  options: Readonly<Record<string, PlaybookOptionValue>>,
): T[] {
  return tasks.filter((task) => taskMatchesOptions(task, options));
}

export interface BlockerTask {
  templateTaskKey: string;
  title: string;
  status: PlaybookTaskStatus | string;
  prerequisites: readonly string[];
}

export function blockersForTask<T extends BlockerTask>(task: T, tasks: readonly T[]): T[] {
  const byKey = new Map(tasks.map((candidate) => [candidate.templateTaskKey, candidate]));
  return task.prerequisites.flatMap((key) => {
    const prerequisite = byKey.get(key);
    return prerequisite && prerequisite.status !== 'complete' && prerequisite.status !== 'skipped'
      ? [prerequisite]
      : [];
  });
}
