import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { removeUploadedFile } from '../middleware/walk-photo-upload.js';

export const itemsRouter = Router();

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
  const item = await prisma.punchItem.update({
    where: { id: req.params.id },
    data: {
      ...(text !== undefined && { text }),
      ...(trade !== undefined && { trade }),
      ...(assignee !== undefined && { assignee }),
      ...(status !== undefined && { status }),
      ...(priority !== undefined && { priority }),
      ...(notes !== undefined && { notes }),
      ...(location !== undefined && { location }),
    },
  });
  res.json({ item });
});

// Save trade-step scheduling for an item (steps + assignee + dates + notes).
// Replaces the item's steps wholesale so the modal is the source of truth.
itemsRouter.patch('/:id/schedule', async (req, res) => {
  const userId = req.user!.userId;
  const existing = await prisma.punchItem.findFirst({
    where: { id: req.params.id, project: { userId } },
  });
  if (!existing) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  const { steps, assignee, notes, sendDate, dueDate } = req.body as {
    steps?: string[];
    assignee?: string;
    notes?: string;
    sendDate?: string | null;
    dueDate?: string | null;
  };

  const cleanSteps = Array.isArray(steps)
    ? steps.map((s) => (s || '').trim()).filter(Boolean)
    : null;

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
      await tx.tradeStep.deleteMany({ where: { punchItemId: existing.id } });
      if (cleanSteps.length) {
        await tx.tradeStep.createMany({
          data: cleanSteps.map((note, i) => ({
            punchItemId: existing.id,
            trade: existing.trade,
            sequence: i,
            note,
            dueDate: dueDate ?? null,
          })),
        });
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
