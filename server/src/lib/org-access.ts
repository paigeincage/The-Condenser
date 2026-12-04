import { prisma } from './prisma.js';

export interface UserOrgContext {
  userId: string;
  organizationIds: string[];
  primaryOrganizationId: string | null;
}

/**
 * Returns all organization IDs the user belongs to, creating a default personal
 * organization on first access so new records cleanly carry an organizationId
 * while preserving 100% access to legacy userId-only records.
 */
export async function getUserOrgContext(userId: string): Promise<UserOrgContext> {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { organizationId: true, role: true },
  });

  if (memberships.length > 0) {
    return {
      userId,
      organizationIds: memberships.map((m) => m.organizationId),
      primaryOrganizationId: memberships[0]!.organizationId,
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, company: true },
  });
  const orgName =
    user?.company?.trim() ||
    (user?.name?.trim() ? `${user.name.trim()} Workspace` : 'My Workspace');

  const created = await prisma.organization.create({
    data: {
      name: orgName,
      members: {
        create: {
          userId,
          role: 'owner',
        },
      },
    },
    select: { id: true },
  });

  return {
    userId,
    organizationIds: [created.id],
    primaryOrganizationId: created.id,
  };
}

/**
 * Tenant scope filter for models with `userId` and optional `organizationId`.
 * Grants access to records owned directly by `userId` OR belonging to any
 * organization where `userId` is a member.
 */
export function tenantScopeWhere(ctx: UserOrgContext) {
  if (ctx.organizationIds.length === 0) {
    return { userId: ctx.userId };
  }
  return {
    OR: [
      { userId: ctx.userId },
      { organizationId: { in: ctx.organizationIds } },
    ],
  };
}
