import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';
import { UPLOADS_DIR } from '../middleware/upload.js';
import { removeUploadedFile } from '../middleware/walk-photo-upload.js';
import { resolveExtractedPhotoPath } from '../services/pdf-images.js';
import { classifyTextItems } from '../services/text-classify.js';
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

const VALID_ETA_STATUSES = new Set(['none', 'requested', 'confirmed']);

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

// GET /api/items — cross-site punch list query for Today, Punch, and Trades tabs
itemsRouter.get('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const trade = typeof req.query.trade === 'string' ? req.query.trade.trim() : '';
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  const items = await prisma.punchItem.findMany({
    where: {
      project: tenantScopeWhere(ctx),
      ...(projectId ? { projectId } : {}),
      ...(status && status !== 'all' ? { status } : {}),
      ...(trade && trade !== 'all' ? { trade } : {}),
      ...(search
        ? {
            OR: [
              { text: { contains: search, mode: 'insensitive' } },
              { trade: { contains: search, mode: 'insensitive' } },
              { location: { contains: search, mode: 'insensitive' } },
              { assignee: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: [{ updatedAt: 'desc' }],
    take: 500,
    include: {
      project: {
        select: { id: true, address: true, community: true, lot: true, stage: true, status: true },
      },
      tradeSteps: { orderBy: { sequence: 'asc' } },
      photos: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          punchItemId: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          captureSource: true,
          createdAt: true,
        },
      },
    },
  });

  res.json({
    items: items.map((item) => ({
      ...item,
      photos: item.photos.map((photo) => ({
        ...photo,
        contentUrl: `/api/items/${item.id}/photos/${photo.id}/content`,
      })),
    })),
  });
});

// Create items (bulk — used after extraction review and quick-add).
// Auto-classifies items whose trade is omitted or 'Uncategorized'.
itemsRouter.post('/bulk', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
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
      dueDate?: string | null;
      notes?: string;
      extractedPhotoNames?: string[];
    }[];
  };

  if (!items || !items.length) {
    res.status(400).json({ error: 'items array is required' });
    return;
  }

  const projectIds = [...new Set(items.map((i) => i.projectId))];
  const owned = await prisma.project.findMany({
    where: { id: { in: projectIds }, ...tenantScopeWhere(ctx) },
    select: { id: true },
  });
  if (owned.length !== projectIds.length) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }

  // Auto-classify any item whose trade was left blank or Uncategorized
  const needsClassificationIdx: number[] = [];
  items.forEach((item, idx) => {
    if (!item.trade || item.trade === 'Uncategorized') {
      needsClassificationIdx.push(idx);
    }
  });

  const autoClassified: Map<number, { trade: string; priority: string }> = new Map();
  if (needsClassificationIdx.length > 0) {
    const feedback = await prisma.classificationFeedback
      .findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      })
      .then((rows) =>
        rows.map((r) => ({ text: r.originalText, correctedTrade: r.correctedTrade })),
      )
      .catch(() => []);

    const classified = await classifyTextItems(
      needsClassificationIdx.map((idx) => items[idx]!.text),
      feedback,
    );
    needsClassificationIdx.forEach((origIdx, pos) => {
      const result = classified[pos];
      if (result) autoClassified.set(origIdx, result);
    });
  }

  const hasExtractedPhotos = items.some(
    (item) => Boolean(item.sourceFileId && item.extractedPhotoNames?.length),
  );

  let createdCount = 0;

  if (!hasExtractedPhotos) {
    const created = await prisma.punchItem.createMany({
      data: items.map((item, idx) => {
        const inferred = autoClassified.get(idx);
        return {
          projectId: item.projectId,
          text: item.text.trim(),
          trade: item.trade && item.trade !== 'Uncategorized'
            ? item.trade
            : inferred?.trade || 'Uncategorized',
          priority: item.priority || inferred?.priority || 'normal',
          source: item.source || 'Manual',
          sourceFileId: item.sourceFileId || null,
          location: item.location || '',
          assignee: item.assignee || '',
          dueDate: item.dueDate || null,
          notes: item.notes || '',
        };
      }),
    });
    createdCount = created.count;
  } else {
    // Verify tenant ownership of any referenced sourceFileIds before attaching photos
    const referencedFileIds = [
      ...new Set(items.filter((i) => i.sourceFileId).map((i) => i.sourceFileId!)),
    ];
    const ownedFiles = referencedFileIds.length
      ? await prisma.sourceFile.findMany({
          where: { id: { in: referencedFileIds }, project: tenantScopeWhere(ctx) },
          select: { id: true },
        })
      : [];
    const ownedFileIdSet = new Set(ownedFiles.map((f) => f.id));
    const reportPhotoRoot = path.resolve(UPLOADS_DIR, 'item-photos');
    fs.mkdirSync(reportPhotoRoot, { recursive: true });

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx]!;
      const inferred = autoClassified.get(idx);
      const createdItem = await prisma.punchItem.create({
        data: {
          projectId: item.projectId,
          text: item.text.trim(),
          trade: item.trade && item.trade !== 'Uncategorized'
            ? item.trade
            : inferred?.trade || 'Uncategorized',
          priority: item.priority || inferred?.priority || 'normal',
          source: item.source || 'Manual',
          sourceFileId: item.sourceFileId || null,
          location: item.location || '',
          assignee: item.assignee || '',
          dueDate: item.dueDate || null,
          notes: item.notes || '',
        },
      });
      createdCount += 1;

      if (
        item.sourceFileId
        && ownedFileIdSet.has(item.sourceFileId)
        && Array.isArray(item.extractedPhotoNames)
        && item.extractedPhotoNames.length > 0
      ) {
        const photoRecords: Array<{
          punchItemId: string;
          originalName: string;
          mimeType: string;
          storagePath: string;
          sizeBytes: number;
          captureSource: string;
        }> = [];

        for (const photoName of item.extractedPhotoNames.slice(0, 4)) {
          const srcPath = resolveExtractedPhotoPath(item.sourceFileId, photoName);
          if (!srcPath || !fs.existsSync(srcPath)) continue;
          const ext = path.extname(photoName).toLowerCase() || '.png';
          const destName = `${createdItem.id}_${randomUUID().slice(0, 8)}${ext}`;
          const destPath = path.join(reportPhotoRoot, destName);
          fs.copyFileSync(srcPath, destPath);
          const stat = fs.statSync(destPath);
          photoRecords.push({
            punchItemId: createdItem.id,
            originalName: photoName,
            mimeType: ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png',
            storagePath: destPath,
            sizeBytes: stat.size,
            captureSource: 'report',
          });
        }

        if (photoRecords.length > 0) {
          await prisma.itemPhoto.createMany({ data: photoRecords });
        }
      }
    }
  }

  // Set sourceFile extractedItemCount accurately without double-counting
  const fileIds = [...new Set(items.filter((i) => i.sourceFileId).map((i) => i.sourceFileId!))];
  for (const fileId of fileIds) {
    const totalForFile = await prisma.punchItem.count({
      where: { sourceFileId: fileId, project: tenantScopeWhere(ctx) },
    });
    await prisma.sourceFile.updateMany({
      where: { id: fileId, project: tenantScopeWhere(ctx) },
      data: { extractedItemCount: totalForFile },
    });
  }

  res.json({ count: createdCount });
});

// POST /api/items/merge — consolidate duplicate punch items into a single primary item
itemsRouter.post('/merge', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const { primaryId, duplicateIds } = req.body as {
    primaryId?: string;
    duplicateIds?: string[];
  };

  const cleanDuplicates = Array.isArray(duplicateIds)
    ? [...new Set(duplicateIds.filter((id) => typeof id === 'string' && id !== primaryId))]
    : [];

  if (!primaryId || cleanDuplicates.length === 0) {
    res.status(400).json({ error: 'primaryId and at least one duplicateId are required' });
    return;
  }

  const allIds = [primaryId, ...cleanDuplicates];
  const found = await prisma.punchItem.findMany({
    where: { id: { in: allIds }, project: tenantScopeWhere(ctx) },
    include: { tradeSteps: true },
  });

  const primary = found.find((item) => item.id === primaryId);
  const duplicates = found.filter((item) => item.id !== primaryId);

  if (!primary || duplicates.length !== cleanDuplicates.length) {
    res.status(404).json({ error: 'One or more punch items were not found' });
    return;
  }

  const mergedNotes = [
    primary.notes,
    ...duplicates.map((d) =>
      d.notes ? `[Merged] ${d.notes}` : d.text !== primary.text ? `[Merged] ${d.text}` : '',
    ),
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join('\n');

  const mergedLocation = primary.location || duplicates.find((d) => d.location)?.location || '';
  const mergedDueDate = primary.dueDate || duplicates.find((d) => d.dueDate)?.dueDate || null;
  const mergedAssignee = primary.assignee || duplicates.find((d) => d.assignee)?.assignee || '';

  const priorityRank: Record<string, number> = { normal: 0, elevated: 1, hot: 2 };
  const highestPriority = [primary, ...duplicates].reduce((best, item) =>
    (priorityRank[item.priority] ?? 0) > (priorityRank[best] ?? 0) ? item.priority : best,
  primary.priority);

  const updated = await prisma.$transaction(async (tx) => {
    // Move photos & trade steps from duplicates onto primary item
    await tx.itemPhoto.updateMany({
      where: { punchItemId: { in: cleanDuplicates } },
      data: { punchItemId: primary.id },
    });

    const maxSeq = primary.tradeSteps.reduce((m, s) => Math.max(m, s.sequence), -1);
    let nextSeq = maxSeq + 1;
    for (const dup of duplicates) {
      for (const step of dup.tradeSteps) {
        await tx.tradeStep.update({
          where: { id: step.id },
          data: { punchItemId: primary.id, sequence: nextSeq++ },
        });
      }
    }

    await tx.punchItem.deleteMany({
      where: { id: { in: cleanDuplicates } },
    });

    return tx.punchItem.update({
      where: { id: primary.id },
      data: {
        notes: mergedNotes,
        location: mergedLocation,
        dueDate: mergedDueDate,
        assignee: mergedAssignee,
        priority: highestPriority,
      },
      include: {
        tradeSteps: { orderBy: { sequence: 'asc' } },
        photos: true,
      },
    });
  });

  res.json({ item: updated, mergedCount: cleanDuplicates.length });
});

// POST /api/items/eta/request — mark selected items as ETA requested
itemsRouter.post('/eta/request', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const { itemIds } = req.body as { itemIds?: string[] };
  if (!Array.isArray(itemIds) || itemIds.length === 0) {
    res.status(400).json({ error: 'itemIds array is required' });
    return;
  }

  const now = new Date();
  const result = await prisma.punchItem.updateMany({
    where: {
      id: { in: itemIds },
      project: tenantScopeWhere(ctx),
    },
    data: {
      etaRequestedAt: now,
      etaStatus: 'requested',
    },
  });

  res.json({ count: result.count, etaRequestedAt: now.toISOString() });
});

// Update single item (must belong to tenant)
itemsRouter.patch('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.punchItem.findFirst({
    where: { id: req.params.id, project: tenantScopeWhere(ctx) },
  });
  if (!existing) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  const {
    text,
    trade,
    assignee,
    status,
    priority,
    notes,
    location,
    dueDate,
    sendDate,
    etaDate,
    etaStatus,
  } = req.body ?? {};

  if (status !== undefined && !isPunchItemStatus(status)) {
    res.status(400).json({ error: 'status must be pending, wip, done, or na' });
    return;
  }
  if (etaStatus !== undefined && !VALID_ETA_STATUSES.has(etaStatus)) {
    res.status(400).json({ error: 'etaStatus must be none, requested, or confirmed' });
    return;
  }

  const computedEtaPatch: Record<string, unknown> = {};
  if (etaDate !== undefined) {
    const cleanEta = typeof etaDate === 'string' && etaDate.trim() ? etaDate.trim() : null;
    computedEtaPatch.etaDate = cleanEta;
    if (cleanEta && etaStatus === undefined) {
      computedEtaPatch.etaStatus = 'confirmed';
    } else if (!cleanEta && etaStatus === undefined && existing.etaStatus === 'confirmed') {
      computedEtaPatch.etaStatus = existing.etaRequestedAt ? 'requested' : 'none';
    }
  }
  if (etaStatus !== undefined) {
    computedEtaPatch.etaStatus = etaStatus;
    if (etaStatus === 'requested' && !existing.etaRequestedAt) {
      computedEtaPatch.etaRequestedAt = new Date();
    }
  }

  const updateData = {
    ...(text !== undefined && { text }),
    ...(trade !== undefined && { trade }),
    ...(assignee !== undefined && { assignee }),
    ...(priority !== undefined && { priority }),
    ...(notes !== undefined && { notes }),
    ...(location !== undefined && { location }),
    ...(dueDate !== undefined && { dueDate: dueDate || null }),
    ...(sendDate !== undefined && { sendDate: sendDate || null }),
    ...computedEtaPatch,
  };

  if (status === undefined) {
    const item = await prisma.punchItem.update({
      where: { id: existing.id },
      data: updateData,
    });
    res.json({ item });
    return;
  }

  // Couple status and completedAt with optimistic compare-and-swap.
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
      where: { id: existing.id, project: tenantScopeWhere(ctx) },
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
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.punchItem.findFirst({
    where: { id: req.params.id, project: tenantScopeWhere(ctx) },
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

// Delete item (must belong to tenant)
itemsRouter.delete('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const item = await prisma.punchItem.findFirst({
    where: { id: req.params.id, project: tenantScopeWhere(ctx) },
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
    if (result.status === 'rejected') {
      console.error('[items] Failed to remove photo file', result.reason);
    }
  });
  res.json({ ok: true });
});
