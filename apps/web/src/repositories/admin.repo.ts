import { prisma } from '@milk/db';

export async function listOrgUsers(orgId: string, limit: number = 50) {
  return prisma.user.findMany({
    where: { orgId },
    orderBy: { createdAt: 'asc' },
    take: limit,
    include: {
      userRoles: {
        include: {
          role: { select: { code: true, name: true } },
          hub: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function listOrgRoles(orgId: string) {
  return prisma.role.findMany({
    where: { orgId },
    orderBy: { code: 'asc' },
    include: {
      rolePermissions: {
        include: { permission: { select: { code: true, description: true } } },
      },
    },
  });
}

export async function listAllPermissions() {
  return prisma.permission.findMany({
    orderBy: { code: 'asc' },
  });
}

export async function listOrgServiceAreas(orgId: string) {
  return prisma.serviceArea.findMany({
    where: { orgId },
    orderBy: { name: 'asc' },
    include: { hub: { select: { id: true, name: true, code: true } } },
  });
}

export async function listOrgAuditLogs(orgId: string, limit: number = 50) {
  return prisma.auditLog.findMany({
    where: { orgId },
    orderBy: { at: 'desc' },
    take: limit,
  });
}
