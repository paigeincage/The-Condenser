import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';

export const templatesRouter = Router();

const VALID_TYPES = new Set(['email', 'text']);
const VALID_KINDS = new Set(['scope', 'eta_request', 'followup']);

export const DEFAULT_TEMPLATES = [
  {
    name: 'Standard Email Scope',
    type: 'email',
    kind: 'scope',
    subject: 'Punch list — {project}',
    body: 'Hi {trade},\n\nPlease review the punch items below for {project}:\n\n{items}\n\nLet us know once these are scheduled.\n\nThanks,\n{signoff}',
    isDefault: true,
  },
  {
    name: 'Standard SMS Scope',
    type: 'text',
    kind: 'scope',
    subject: '',
    body: 'Hi {trade} — punch list for {project}:\n{items}\n— {signoff}',
    isDefault: true,
  },
  {
    name: 'ETA Request (Text)',
    type: 'text',
    kind: 'eta_request',
    subject: '',
    body: 'Hi {first_name}, can you send an ETA / completion date for these {trade} items at {project}?\n{items}\nThanks — {signoff}',
    isDefault: false,
  },
  {
    name: 'ETA Request (Email)',
    type: 'email',
    kind: 'eta_request',
    subject: 'ETA requested — {trade} at {project}',
    body: 'Hi {first_name},\n\nPlease reply with your expected completion date (ETA) for the following {trade} items at {project}:\n\n{items}\n\nThank you,\n{signoff}',
    isDefault: false,
  },
];

// GET /api/templates — list tenant templates (seeds defaults on first fetch)
templatesRouter.get('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  let templates = await prisma.template.findMany({
    where: tenantScopeWhere(ctx),
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });

  if (templates.length === 0) {
    await prisma.template.createMany({
      data: DEFAULT_TEMPLATES.map((tpl) => ({
        userId: ctx.userId,
        organizationId: ctx.primaryOrganizationId,
        ...tpl,
      })),
    });
    templates = await prisma.template.findMany({
      where: tenantScopeWhere(ctx),
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  res.json({ templates });
});

// POST /api/templates — create reusable template
templatesRouter.post('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const { name, type, kind, subject, body, isDefault } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanBody = typeof body === 'string' ? body.trim() : '';
  const cleanType = typeof type === 'string' && VALID_TYPES.has(type) ? type : 'text';
  const cleanKind = typeof kind === 'string' && VALID_KINDS.has(kind) ? kind : 'scope';

  if (!cleanName || !cleanBody) {
    res.status(400).json({ error: 'name and body are required' });
    return;
  }

  if (isDefault) {
    await prisma.template.updateMany({
      where: { ...tenantScopeWhere(ctx), type: cleanType, kind: cleanKind },
      data: { isDefault: false },
    });
  }

  const template = await prisma.template.create({
    data: {
      userId: ctx.userId,
      organizationId: ctx.primaryOrganizationId,
      name: cleanName.slice(0, 120),
      type: cleanType,
      kind: cleanKind,
      subject: typeof subject === 'string' ? subject.trim().slice(0, 200) : '',
      body: cleanBody.slice(0, 5000),
      isDefault: Boolean(isDefault),
    },
  });

  res.status(201).json({ template });
});

// PATCH /api/templates/:id — update template
templatesRouter.patch('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.template.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
  });
  if (!existing) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }

  const { name, type, kind, subject, body, isDefault } = req.body ?? {};
  const nextType = typeof type === 'string' && VALID_TYPES.has(type) ? type : existing.type;
  const nextKind = typeof kind === 'string' && VALID_KINDS.has(kind) ? kind : existing.kind;

  if (isDefault === true) {
    await prisma.template.updateMany({
      where: { ...tenantScopeWhere(ctx), type: nextType, kind: nextKind },
      data: { isDefault: false },
    });
  }

  const template = await prisma.template.update({
    where: { id: existing.id },
    data: {
      ...(typeof name === 'string' && name.trim() ? { name: name.trim().slice(0, 120) } : {}),
      type: nextType,
      kind: nextKind,
      ...(typeof subject === 'string' ? { subject: subject.trim().slice(0, 200) } : {}),
      ...(typeof body === 'string' && body.trim() ? { body: body.trim().slice(0, 5000) } : {}),
      ...(typeof isDefault === 'boolean' ? { isDefault } : {}),
    },
  });

  res.json({ template });
});

// DELETE /api/templates/:id — delete template
templatesRouter.delete('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.template.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
  });
  if (!existing) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }

  await prisma.template.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});
