import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';
import { removeUploadedFile } from '../middleware/walk-photo-upload.js';

export const projectsRouter = Router();

// List all sites for the authenticated tenant (with status breakdown including N/A)
projectsRouter.get('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const projects = await prisma.project.findMany({
    where: tenantScopeWhere(ctx),
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { items: true, files: true, communications: true } },
      items: { select: { status: true } },
      playbook: {
        select: {
          id: true,
          templateKey: true,
          scheduleMode: true,
          startDate: true,
        },
      },
    },
  });

  const result = projects.map((p) => {
    const statusCounts = { pending: 0, wip: 0, done: 0, na: 0 };
    for (const item of p.items) {
      if (item.status in statusCounts) {
        statusCounts[item.status as keyof typeof statusCounts]++;
      }
    }
    const { items: _items, ...rest } = p;
    void _items;
    return { ...rest, statusCounts };
  });

  res.json({ projects: result });
});

// Get single site with items, photos, and files (verify tenant ownership)
projectsRouter.get('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const project = await prisma.project.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
    include: {
      items: {
        orderBy: [{ trade: 'asc' }, { createdAt: 'asc' }],
        include: {
          tradeSteps: { orderBy: { sequence: 'asc' } },
          photos: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              punchItemId: true,
              walkSessionId: true,
              originalName: true,
              mimeType: true,
              sizeBytes: true,
              captureSource: true,
              confidence: true,
              createdAt: true,
            },
          },
        },
      },
      files: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!project) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }
  res.json({
    project: {
      ...project,
      items: project.items.map((item) => ({
        ...item,
        photos: item.photos.map((photo) => ({
          ...photo,
          contentUrl: `/api/items/${item.id}/photos/${photo.id}/content`,
        })),
      })),
    },
  });
});

// Create site (auto-assign to authenticated user + active organization)
projectsRouter.post('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const { address, community, lot, date, status, stage, startDate, targetDate } = req.body ?? {};
  if (!address || typeof address !== 'string' || !address.trim()) {
    res.status(400).json({ error: 'address is required' });
    return;
  }
  const project = await prisma.project.create({
    data: {
      address: address.trim(),
      community: typeof community === 'string' ? community.trim() : '',
      lot: typeof lot === 'string' ? lot.trim() : '',
      date: typeof date === 'string' ? date.trim() : '',
      status: typeof status === 'string' && status.trim() ? status.trim() : 'active',
      ...(typeof stage === 'string' && stage.trim() ? { stage: stage.trim() } : {}),
      ...(typeof startDate === 'string' && startDate.trim() ? { startDate: startDate.trim() } : {}),
      ...(typeof targetDate === 'string' && targetDate.trim() ? { targetDate: targetDate.trim() } : {}),
      userId: ctx.userId,
      organizationId: ctx.primaryOrganizationId,
    },
  });
  res.json({ project });
});

// Update site (verify tenant access)
projectsRouter.patch('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.project.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
  });
  if (!existing) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }
  const { address, community, lot, date, status, stage, startDate, targetDate, completedAt } =
    req.body ?? {};

  let completedAtPatch: { completedAt?: string | null } = {};
  if (completedAt !== undefined) {
    completedAtPatch = { completedAt };
  } else if (stage !== undefined && stage !== existing.stage) {
    if (stage === 'Complete' && !existing.completedAt) {
      completedAtPatch = { completedAt: new Date().toISOString().slice(0, 10) };
    } else if (stage !== 'Complete' && existing.completedAt) {
      completedAtPatch = { completedAt: null };
    }
  }

  const project = await prisma.project.update({
    where: { id: existing.id },
    data: {
      ...(address !== undefined && { address }),
      ...(community !== undefined && { community }),
      ...(lot !== undefined && { lot }),
      ...(date !== undefined && { date }),
      ...(status !== undefined && { status }),
      ...(stage !== undefined && { stage }),
      ...(startDate !== undefined && { startDate }),
      ...(targetDate !== undefined && { targetDate }),
      ...completedAtPatch,
    },
  });
  res.json({ project });
});

// Delete site (verify tenant access & clean up uploaded files/photos)
projectsRouter.delete('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.project.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
    select: {
      id: true,
      files: { select: { storagePath: true } },
      items: { select: { photos: { select: { storagePath: true } } } },
      playbook: {
        select: {
          tasks: {
            select: { evidence: { select: { storagePath: true } } },
          },
        },
      },
    },
  });
  if (!existing) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }
  await prisma.project.delete({ where: { id: existing.id } });
  const paths = [
    ...existing.files.map((file) => file.storagePath),
    ...existing.items.flatMap((item) => item.photos.map((photo) => photo.storagePath)),
    ...(existing.playbook?.tasks.flatMap((task) =>
      task.evidence.flatMap((evidence) => (evidence.storagePath ? [evidence.storagePath] : [])),
    ) ?? []),
  ];
  const cleanup = await Promise.allSettled(paths.map((filePath) => removeUploadedFile(filePath)));
  cleanup.forEach((result) => {
    if (result.status === 'rejected') {
      console.error('[projects] Failed to remove uploaded file', result.reason);
    }
  });
  res.json({ ok: true });
});
