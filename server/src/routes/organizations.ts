import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext } from '../lib/org-access.js';

export const organizationsRouter = Router();

const VALID_ROLES = new Set(['owner', 'admin', 'member']);

// GET /api/organizations/current — active organization + members
organizationsRouter.get('/current', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  if (!ctx.primaryOrganizationId) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }

  const org = await prisma.organization.findUnique({
    where: { id: ctx.primaryOrganizationId },
    include: {
      members: {
        orderBy: { createdAt: 'asc' },
        include: {
          user: {
            select: { id: true, name: true, email: true, company: true, phone: true },
          },
        },
      },
    },
  });

  res.json({ organization: org });
});

// PATCH /api/organizations/current — rename organization (owner/admin only)
organizationsRouter.patch('/current', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  if (!ctx.primaryOrganizationId) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId: ctx.primaryOrganizationId,
        userId: ctx.userId,
      },
    },
  });
  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    res.status(403).json({ error: 'Only organization owners or admins can update settings' });
    return;
  }

  const cleanName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!cleanName) {
    res.status(400).json({ error: 'Organization name is required' });
    return;
  }

  const organization = await prisma.organization.update({
    where: { id: ctx.primaryOrganizationId },
    data: { name: cleanName.slice(0, 120) },
    include: {
      members: {
        orderBy: { createdAt: 'asc' },
        include: {
          user: {
            select: { id: true, name: true, email: true, company: true, phone: true },
          },
        },
      },
    },
  });

  // Backfill any legacy personal records owned by the caller into this org so the team can see them
  await Promise.all([
    prisma.project.updateMany({
      where: { userId: ctx.userId, organizationId: null },
      data: { organizationId: ctx.primaryOrganizationId },
    }),
    prisma.contact.updateMany({
      where: { userId: ctx.userId, organizationId: null },
      data: { organizationId: ctx.primaryOrganizationId },
    }),
    prisma.template.updateMany({
      where: { userId: ctx.userId, organizationId: null },
      data: { organizationId: ctx.primaryOrganizationId },
    }),
  ]);

  res.json({ organization });
});

// POST /api/organizations/current/members — add an existing Condenser user by email to share workspace
organizationsRouter.post('/current/members', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  if (!ctx.primaryOrganizationId) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }

  const callerMembership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId: ctx.primaryOrganizationId,
        userId: ctx.userId,
      },
    },
  });
  if (!callerMembership || !['owner', 'admin'].includes(callerMembership.role)) {
    res.status(403).json({ error: 'Only owners or admins can add team members' });
    return;
  }

  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const requestedRole = typeof req.body?.role === 'string' && VALID_ROLES.has(req.body.role)
    ? req.body.role
    : 'member';

  if (!rawEmail) {
    res.status(400).json({ error: 'Team member email is required' });
    return;
  }

  const targetUser = await prisma.user.findFirst({
    where: { email: { equals: rawEmail, mode: 'insensitive' } },
    select: { id: true, name: true, email: true },
  });
  if (!targetUser) {
    res.status(404).json({
      error: 'No Condenser account exists for that email yet. Have them sign up first, then add them here.',
    });
    return;
  }

  // Ensure caller's legacy records are attached to the organization before sharing
  await Promise.all([
    prisma.project.updateMany({
      where: { userId: ctx.userId, organizationId: null },
      data: { organizationId: ctx.primaryOrganizationId },
    }),
    prisma.contact.updateMany({
      where: { userId: ctx.userId, organizationId: null },
      data: { organizationId: ctx.primaryOrganizationId },
    }),
  ]);

  const member = await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: ctx.primaryOrganizationId,
        userId: targetUser.id,
      },
    },
    update: { role: requestedRole },
    create: {
      organizationId: ctx.primaryOrganizationId,
      userId: targetUser.id,
      role: requestedRole,
    },
    include: {
      user: { select: { id: true, name: true, email: true, company: true, phone: true } },
    },
  });

  res.status(201).json({ member });
});

// DELETE /api/organizations/current/members/:memberId — remove a team member
organizationsRouter.delete('/current/members/:memberId', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  if (!ctx.primaryOrganizationId) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }

  const callerMembership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId: ctx.primaryOrganizationId,
        userId: ctx.userId,
      },
    },
  });
  if (!callerMembership || !['owner', 'admin'].includes(callerMembership.role)) {
    res.status(403).json({ error: 'Only owners or admins can remove team members' });
    return;
  }

  const target = await prisma.organizationMember.findFirst({
    where: { id: req.params.memberId, organizationId: ctx.primaryOrganizationId },
  });
  if (!target) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }
  if (target.userId === ctx.userId) {
    res.status(400).json({ error: 'You cannot remove yourself from your organization' });
    return;
  }

  await prisma.organizationMember.delete({ where: { id: target.id } });
  res.json({ ok: true });
});
