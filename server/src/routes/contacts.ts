import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';

export const contactsRouter = Router();

// List all contacts for authenticated tenant
contactsRouter.get('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const search = (req.query.search as string) || '';
  const scope = tenantScopeWhere(ctx);
  const where = search
    ? {
        AND: [
          scope,
          {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { trade: { contains: search, mode: 'insensitive' as const } },
              { company: { contains: search, mode: 'insensitive' as const } },
            ],
          },
        ],
      }
    : scope;
  const contacts = await prisma.contact.findMany({ where, orderBy: { name: 'asc' } });
  res.json({ contacts });
});

// Create contact (auto-assign to authenticated tenant)
contactsRouter.post('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const { name, email, phone, company, trade, notes, preferredChannel } = req.body ?? {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'name is required' });
    return;
  }
  const contact = await prisma.contact.create({
    data: {
      userId: ctx.userId,
      organizationId: ctx.primaryOrganizationId,
      name: name.trim(),
      email: typeof email === 'string' ? email.trim() : '',
      phone: typeof phone === 'string' ? phone.trim() : '',
      company: typeof company === 'string' ? company.trim() : '',
      trade: typeof trade === 'string' ? trade.trim() : '',
      notes: typeof notes === 'string' ? notes.trim() : '',
      preferredChannel: preferredChannel || 'email',
    },
  });
  res.json({ contact });
});

// Update contact (verify tenant access)
contactsRouter.put('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.contact.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
  });
  if (!existing) {
    res.status(404).json({ error: 'Contact not found' });
    return;
  }
  const { name, email, phone, company, trade, notes, preferredChannel, channelOverrideUntil } =
    req.body ?? {};
  const contact = await prisma.contact.update({
    where: { id: existing.id },
    data: {
      ...(name !== undefined && { name }),
      ...(email !== undefined && { email }),
      ...(phone !== undefined && { phone }),
      ...(company !== undefined && { company }),
      ...(trade !== undefined && { trade }),
      ...(notes !== undefined && { notes }),
      ...(preferredChannel !== undefined && { preferredChannel }),
      ...(channelOverrideUntil !== undefined && {
        channelOverrideUntil: channelOverrideUntil ? new Date(channelOverrideUntil) : null,
      }),
    },
  });
  res.json({ contact });
});

// Delete contact (verify tenant access)
contactsRouter.delete('/:id', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const existing = await prisma.contact.findFirst({
    where: { id: req.params.id, ...tenantScopeWhere(ctx) },
  });
  if (!existing) {
    res.status(404).json({ error: 'Contact not found' });
    return;
  }
  await prisma.contact.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});
