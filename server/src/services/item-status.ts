export interface ItemCompletionPatch {
  completedAt?: Date | null;
}

export const PUNCH_ITEM_STATUSES = ['pending', 'wip', 'done', 'na'] as const;
export type PunchItemStatus = (typeof PUNCH_ITEM_STATUSES)[number];

export function isPunchItemStatus(value: unknown): value is PunchItemStatus {
  return (
    typeof value === 'string' &&
    PUNCH_ITEM_STATUSES.some((status) => status === value)
  );
}

/**
 * Timestamp only real status transitions. Existing completed items without a
 * timestamp stay unknown until reopened and completed again.
 */
export function completionPatchForStatusTransition(
  currentStatus: string,
  requestedStatus: unknown,
  now = new Date(),
): ItemCompletionPatch {
  if (typeof requestedStatus !== 'string' || requestedStatus === currentStatus) {
    return {};
  }
  if (requestedStatus === 'done') return { completedAt: now };
  if (currentStatus === 'done') return { completedAt: null };
  return {};
}
