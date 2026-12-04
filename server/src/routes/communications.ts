import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';

export const communicationsRouter = Router();

const VALID_CHANNELS = new Set(['email', 'text', 'copy', 'share', 'pdf', 'print']);
const VALID_KINDS = new Set(['scope', 'eta_request', 'followup']);

// GET /api/communications — list communication history (optionally filtered by projectId or trade)
communicationsRouter.get('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const projectId = typeof req.query.projectId === 'string' && req.query.projectId.trim()
    ? req.query.projectId.trim()
    : undefined;
  const trade = typeof req.query.trade === 'string' && req.query.trade.trim()
    ? req.query.trade.trim()
    : undefined;
  const limitRaw = parseInt(String(req.query.limit || '100'), 10);
  const take = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 250) : 100;

  const logs = await prisma.communicationLog.findMany({
    where: {
      ...tenantScopeWhere(ctx),
      ...(projectId ? { projectId } : {}),
      ...(trade ? { trade: { equals: trade, mode: 'insensitive' } } : {}),
    },
    orderBy: { sentAt: 'desc' },
    take,
    include: {
      project: {
        select: { id: true, address: true, community: true, lot: true },
      },
      user: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  res.json({ communications: logs });
});

// POST /api/communications — record an outbound scope, ETA request, or follow-up
communicationsRouter.post('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const {
    projectId,
    trade,
    recipientName,
    recipientAddress,
    channel,
    kind,
    subject,
    body,
    itemIds,
    photoIds,
  } = req.body ?? {};

  const cleanChannel = typeof channel === 'string' && VALID_CHANNELS.has(channel) ? channel : null;
  const cleanKind = typeof kind === 'string' && VALID_KINDS.has(kind) ? kind : 'scope';
  const cleanBody = typeof body === 'string' ? body.trim() : '';

  if (!cleanChannel || !cleanBody) {
    res.status(400).json({ error: 'Valid channel and message body are required' });
    return;
  }

  let verifiedProjectId: string | null = null;
  if (typeof projectId === 'string' && projectId.trim()) {
    const project = await prisma.project.findFirst({
      where: { id: projectId.trim(), ...tenantScopeWhere(ctx) },
      select: { id: true },
    });
    if (!project) {
      res.status(404).json({ error: 'Site not found' });
      return;
    }
    verifiedProjectId = project.id;
  }

  const cleanItemIds = Array.isArray(itemIds)
    ? itemIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 500)
    : [];
  const cleanPhotoIds = Array.isArray(photoIds)
    ? photoIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 200)
    : [];

  const todayIso = new Date().toISOString().slice(0, 10);
  const now = new Date();

  const log = await prisma.$transaction(async (tx) => {
    const created = await tx.communicationLog.create({
      data: {
        userId: ctx.userId,
        organizationId: ctx.primaryOrganizationId,
        projectId: verifiedProjectId,
        trade: typeof trade === 'string' ? trade.trim().slice(0, 120) : '',
        recipientName: typeof recipientName === 'string' ? recipientName.trim().slice(0, 120) : '',
        recipientAddress: typeof recipientAddress === 'string' ? recipientAddress.trim().slice(0, 200) : '',
        channel: cleanChannel,
        kind: cleanKind,
        subject: typeof subject === 'string' ? subject.trim().slice(0, 240) : '',
        body: cleanBody.slice(0, 20_000),
        itemIds: cleanItemIds,
        photoIds: cleanPhotoIds,
      },
      include: {
        project: { select: { id: true, address: true, community: true, lot: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    // Stamp sendDate (and ETA requested metadata when kind === 'eta_request') on owned items
    if (cleanItemIds.length > 0) {
      await tx.punchItem.updateMany({
        where: {
          id: { in: cleanItemIds },
          project: tenantScopeWhere(ctx),
        },
        data: {
          sendDate: todayIso,
          ...(cleanKind === 'eta_request'
            ? { etaRequestedAt: now, etaStatus: 'requested' }
            : {}),
        },
      });
    }

    return created;
  });

  res.status(201).json({ communication: log });
});

// DELETE /api/communications/:id — delete a log entry owned by tenant
communicationsRouter.delete('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.communicationLog.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
  });
  if (!existing) {
    res.status(404).json({ error: 'Communication entry not found' });
    return;
  }
  await prisma.communicationLog.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});
