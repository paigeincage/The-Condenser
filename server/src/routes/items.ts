import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { removeUploadedFile } from '../middleware/walk-photo-upload.js';
import {
  completionPatchForStatusTransition,
  isPunchItemStatus,
} from '../services/item-status.js';

export const itemsRouter = Router();

export interface ExistingScheduleStep {
  id: string;
  trade: string;
  note: string;
  dueDate: string | null;
}

export interface NormalizedScheduleStep {
  id?: string;
  trade: string;
  note: string;
  dueDate: string | null;
}

export const TRADE_STEP_SCHEDULE_LIMITS = {
  steps: 100,
  trade: 160,
  note: 4_000,
  dueDate: 64,
} as const;

/**
 * Accepts both the legacy string[] payload and the current structured payload.
 * Existing IDs are scoped to this item's already-loaded steps so a caller can
 * never update a step owned by another item.
 */
export function normalizeScheduleSteps(
  rawSteps: unknown,
  itemTrade: string,
  legacyDueDate: unknown,
  existingSteps: ExistingScheduleStep[],
): NormalizedScheduleStep[] | null {
  let cleanLegacyDueDate: string | null | undefined;
  if (legacyDueDate === undefined || legacyDueDate === null) {
    cleanLegacyDueDate = legacyDueDate;
  } else if (typeof legacyDueDate === 'string') {
    if (legacyDueDate.length > TRADE_STEP_SCHEDULE_LIMITS.dueDate) {
      throw new Error(
        `dueDate must be at most ${TRADE_STEP_SCHEDULE_LIMITS.dueDate} characters`,
      );
    }
    cleanLegacyDueDate = legacyDueDate;
  } else {
    throw new Error('dueDate must be a string or null');
  }

  if (rawSteps === undefined) return null;
  if (!Array.isArray(rawSteps)) throw new Error('steps must be an array');
  if (rawSteps.length > TRADE_STEP_SCHEDULE_LIMITS.steps) {
    throw new Error(
      `steps must contain at most ${TRADE_STEP_SCHEDULE_LIMITS.steps} entries`,
    );
  }

  const existingById = new Map(existingSteps.map((step) => [step.id, step]));
  const usedIds = new Set<string>();
  const fallbackTrade = itemTrade.trim() || 'Uncategorized';
  const normalized: NormalizedScheduleStep[] = [];

  rawSteps.forEach((rawStep, inputIndex) => {
    // Backward compatibility: old clients sent an ordered list of note strings.
    if (typeof rawStep === 'string') {
      if (rawStep.length > TRADE_STEP_SCHEDULE_LIMITS.note) {
        throw new Error(
          `steps[${inputIndex}] must be at most ${TRADE_STEP_SCHEDULE_LIMITS.note} characters`,
        );
      }
      const note = rawStep.trim();
      if (!note) return;
      const existing = existingSteps[normalized.length];
      if (existing) usedIds.add(existing.id);
      normalized.push({
        ...(existing ? { id: existing.id } : {}),
        trade: existing?.trade.trim() || fallbackTrade,
        note,
        dueDate:
          cleanLegacyDueDate !== undefined
            ? cleanLegacyDueDate
            : existing?.dueDate ?? null,
      });
      return;
    }

    if (!rawStep || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
      throw new Error(`steps[${inputIndex}] must be a string or object`);
    }

    const candidate = rawStep as Record<string, unknown>;
    if (
      candidate.id !== undefined &&
      candidate.id !== null &&
      typeof candidate.id !== 'string'
    ) {
      throw new Error(`steps[${inputIndex}].id must be a string`);
    }
    const id =
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id.trim()
        : undefined;
    const existing = id ? existingById.get(id) : undefined;
    if (id && !existing) {
      throw new Error(`steps[${inputIndex}].id does not belong to this item`);
    }
    if (id && usedIds.has(id)) {
      throw new Error(`steps[${inputIndex}].id is duplicated`);
    }
    if (id) usedIds.add(id);

    if (candidate.trade !== undefined && typeof candidate.trade !== 'string') {
      throw new Error(`steps[${inputIndex}].trade must be a string`);
    }
    if (
      typeof candidate.trade === 'string' &&
      candidate.trade.length > TRADE_STEP_SCHEDULE_LIMITS.trade
    ) {
      throw new Error(
        `steps[${inputIndex}].trade must be at most ${TRADE_STEP_SCHEDULE_LIMITS.trade} characters`,
      );
    }
    if (typeof candidate.note !== 'string') {
      throw new Error(`steps[${inputIndex}].note is required`);
    }
    if (candidate.note.length > TRADE_STEP_SCHEDULE_LIMITS.note) {
      throw new Error(
        `steps[${inputIndex}].note must be at most ${TRADE_STEP_SCHEDULE_LIMITS.note} characters`,
      );
    }
    if (!candidate.note.trim()) {
      throw new Error(`steps[${inputIndex}].note is required`);
    }
    if (
      candidate.dueDate !== undefined &&
      candidate.dueDate !== null &&
      typeof candidate.dueDate !== 'string'
    ) {
      throw new Error(`steps[${inputIndex}].dueDate must be a string or null`);
    }
    if (
      typeof candidate.dueDate === 'string' &&
      candidate.dueDate.length > TRADE_STEP_SCHEDULE_LIMITS.dueDate
    ) {
      throw new Error(
        `steps[${inputIndex}].dueDate must be at most ${TRADE_STEP_SCHEDULE_LIMITS.dueDate} characters`,
      );
    }

    const dueDate =
      candidate.dueDate === undefined
        ? existing?.dueDate ?? null
        : candidate.dueDate === null
          ? null
          : candidate.dueDate.trim() || null;

    normalized.push({
      ...(id ? { id } : {}),
      trade:
        typeof candidate.trade === 'string' && candidate.trade.trim()
          ? candidate.trade.trim()
          : existing?.trade.trim() || fallbackTrade,
      note: candidate.note.trim(),
      dueDate,
    });
  });

  return normalized;
}

// Create items (bulk — used after extraction review).
// Every referenced project must belong to the authenticated user.
itemsRouter.post('/bulk', async (req, res) => {
  const userId = req.user!.userId;
  const { items } = req.body as {
    items: {
      projectId: string;
      text: string;
      trade?: string;
      priority?: string;
      source?: string;
      sourceFileId?: string;
      location?: string;
      assignee?: string;
    }[];
  };

  if (!items || !items.length) {
    res.status(400).json({ error: 'items array is required' });
    return;
  }

  // Verify ownership of every project referenced in the batch
  const projectIds = [...new Set(items.map((i) => i.projectId))];
  const owned = await prisma.project.findMany({
    where: { id: { in: projectIds }, userId },
    select: { id: true },
  });
  if (owned.length !== projectIds.length) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const created = await prisma.punchItem.createMany({
    data: items.map((item) => ({
      projectId: item.projectId,
      text: item.text,
      trade: item.trade || 'Uncategorized',
      priority: item.priority || 'normal',
      source: item.source || 'Manual',
      sourceFileId: item.sourceFileId || null,
      location: item.location || '',
      assignee: item.assignee || '',
    })),
  });

  // Update extracted item count on source files (only files in the user's projects)
  const fileIds = [...new Set(items.filter((i) => i.sourceFileId).map((i) => i.sourceFileId!))];
  for (const fileId of fileIds) {
    const count = items.filter((i) => i.sourceFileId === fileId).length;
    await prisma.sourceFile.updateMany({
      where: { id: fileId, project: { userId } },
      data: { extractedItemCount: { increment: count } },
    });
  }

  res.json({ count: created.count });
});

// Update single item (must belong to one of the user's projects)
itemsRouter.patch('/:id', async (req, res) => {
  const userId = req.user!.userId;
  const existing = await prisma.punchItem.findFirst({
    where: { id: req.params.id, project: { userId } },
  });
  if (!existing) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  const { text, trade, assignee, status, priority, notes, location } = req.body;
  if (status !== undefined && !isPunchItemStatus(status)) {
    res.status(400).json({ error: 'status must be pending, wip, or done' });
    return;
  }
  const updateData = {
    ...(text !== undefined && { text }),
    ...(trade !== undefined && { trade }),
    ...(assignee !== undefined && { assignee }),
    ...(priority !== undefined && { priority }),
    ...(notes !== undefined && { notes }),
    ...(location !== undefined && { location }),
  };

  if (status === undefined) {
    const item = await prisma.punchItem.update({
      where: { id: existing.id },
      data: updateData,
    });
    res.json({ item });
    return;
  }

  // Couple status and completedAt with an optimistic compare-and-swap. If a
  // concurrent status write wins, recompute from the newly persisted state so
  // a reopened item can never retain a closure timestamp (or vice versa).
  let observedStatus = existing.status;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const completionPatch = completionPatchForStatusTransition(
      observedStatus,
      status,
    );
    const updated = await prisma.punchItem.updateMany({
      where: { id: existing.id, status: observedStatus },
      data: { ...updateData, status, ...completionPatch },
    });

    if (updated.count === 1) {
      const item = await prisma.punchItem.findUnique({
        where: { id: existing.id },
      });
      if (!item) {
        res.status(404).json({ error: 'Item not found' });
        return;
      }
      res.json({ item });
      return;
    }

    const latest = await prisma.punchItem.findFirst({
      where: { id: existing.id, project: { userId } },
      select: { status: true },
    });
    if (!latest) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }
    observedStatus = latest.status;
  }

  res.status(409).json({ error: 'Item changed while it was being updated; try again' });
});

// Save ordered trade-step scheduling for an item.
itemsRouter.patch('/:id/schedule', async (req, res) => {
  const userId = req.user!.userId;
  const existing = await prisma.punchItem.findFirst({
    where: { id: req.params.id, project: { userId } },
    include: { tradeSteps: { orderBy: { sequence: 'asc' } } },
  });
  if (!existing) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  const { steps, assignee, notes, sendDate, dueDate } = req.body as {
    steps?: unknown;
    assignee?: string;
    notes?: string;
    sendDate?: string | null;
    dueDate?: string | null;
  };

  let cleanSteps: NormalizedScheduleStep[] | null;
  try {
    cleanSteps = normalizeScheduleSteps(
      steps,
      existing.trade,
      dueDate,
      existing.tradeSteps,
    );
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Invalid trade steps',
    });
    return;
  }

  const item = await prisma.$transaction(async (tx) => {
    await tx.punchItem.update({
      where: { id: existing.id },
      data: {
        ...(assignee !== undefined && { assignee }),
        ...(notes !== undefined && { notes }),
        ...(sendDate !== undefined && { sendDate }),
        ...(dueDate !== undefined && { dueDate }),
      },
    });

    if (cleanSteps !== null) {
      const retainedIds = cleanSteps.flatMap((step) => (step.id ? [step.id] : []));
      await tx.tradeStep.deleteMany({
        where: {
          punchItemId: existing.id,
          ...(retainedIds.length ? { id: { notIn: retainedIds } } : {}),
        },
      });

      for (const [sequence, step] of cleanSteps.entries()) {
        if (step.id) {
          const updated = await tx.tradeStep.updateMany({
            where: { id: step.id, punchItemId: existing.id },
            data: {
              trade: step.trade,
              sequence,
              note: step.note,
              dueDate: step.dueDate,
            },
          });
          if (updated.count !== 1) {
            throw new Error('Trade step changed while the sequence was being saved');
          }
        } else {
          await tx.tradeStep.create({
            data: {
              punchItemId: existing.id,
              trade: step.trade,
              sequence,
              note: step.note,
              dueDate: step.dueDate,
            },
          });
        }
      }
    }

    return tx.punchItem.findUnique({
      where: { id: existing.id },
      include: { tradeSteps: { orderBy: { sequence: 'asc' } } },
    });
  });

  res.json({ item });
});

// Delete item (must belong to one of the user's projects)
itemsRouter.delete('/:id', async (req, res) => {
  const userId = req.user!.userId;
  const item = await prisma.punchItem.findFirst({
    where: { id: req.params.id, project: { userId } },
    select: { id: true, photos: { select: { storagePath: true } } },
  });
  if (!item) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }
  await prisma.punchItem.delete({ where: { id: item.id } });
  const cleanup = await Promise.allSettled(
    item.photos.map((photo) => removeUploadedFile(photo.storagePath)),
  );
  cleanup.forEach((result) => {
    if (result.status === 'rejected') console.error('[items] Failed to remove photo file', result.reason);
  });
  res.json({ ok: true });
});
