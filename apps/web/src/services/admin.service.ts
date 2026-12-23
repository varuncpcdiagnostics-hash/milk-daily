import type {
  ActorRoleCode,
  AdminUserSummary,
  AssignRoleInput,
  AuditLogDto,
  CreateAdminUserInput,
  CreateServiceAreaInput,
} from '@milk/contracts';
import { prisma } from '@milk/db';
import { AppError } from '@/http/responses';
import { hashPassword } from '@/auth/crypto';
import type { AuthContext } from '@/auth/rbac';
import {
  listAllPermissions,
  listOrgAuditLogs,
  listOrgRoles,
  listOrgServiceAreas,
  listOrgUsers,
} from '@/repositories/admin.repo';
import { writeAuditLog } from './audit.service';

export async function getAdminUsers(ctx: AuthContext): Promise<AdminUserSummary[]> {
  const users = await listOrgUsers(ctx.user.orgId);
  return users.map((u) => ({
    id: u.id,
    phoneE164: u.phoneE164,
    email: u.email,
    status: u.status,
    locale: u.locale,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    roles: u.userRoles.map((ur) => ({
      roleCode: ur.role.code as ActorRoleCode,
      roleName: ur.role.name,
      hubId: ur.hubId,
      hubName: ur.hub?.name ?? null,
    })),
  }));
}

export async function createStaffOrAdminUser(
  ctx: AuthContext,
  input: CreateAdminUserInput,
  requestId: string
): Promise<AdminUserSummary> {
  // Only OWNER_SUPER_ADMIN can assign OWNER_SUPER_ADMIN
  if (
    input.roleCode === 'OWNER_SUPER_ADMIN' &&
    !ctx.user.roles.some((r) => r.roleCode === 'OWNER_SUPER_ADMIN')
  ) {
    throw new AppError(403, 'OWNER_REQUIRED', 'error.forbidden');
  }

  const created = await prisma.$transaction(async (tx) => {
    const existingPhone = await tx.user.findUnique({ where: { phoneE164: input.phoneE164 } });
    if (existingPhone) {
      throw new AppError(409, 'PHONE_EXISTS', 'error.conflict');
    }

    const role = await tx.role.findUnique({
      where: { orgId_code: { orgId: ctx.user.orgId, code: input.roleCode } },
    });
    if (!role) {
      throw new AppError(404, 'ROLE_NOT_FOUND', 'error.notFound');
    }

    if (input.hubId) {
      const hub = await tx.warehouse.findFirst({
        where: { id: input.hubId, orgId: ctx.user.orgId },
      });
      if (!hub) {
        throw new AppError(404, 'HUB_NOT_FOUND', 'error.notFound');
      }
    }

    const user = await tx.user.create({
      data: {
        orgId: ctx.user.orgId,
        phoneE164: input.phoneE164,
        email: input.email?.toLowerCase() ?? null,
        name: input.name,
        passwordHash: input.password ? hashPassword(input.password) : null,
        locale: input.locale,
        status: 'ACTIVE',
      },
    });

    await tx.preference.create({
      data: { userId: user.id, locale: input.locale },
    });

    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        hubId: input.hubId ?? null,
      },
    });

    await writeAuditLog(tx, {
      orgId: ctx.user.orgId,
      actorId: ctx.user.id,
      action: 'user.created',
      entityType: 'user',
      entityId: user.id,
      afterRedacted: {
        phoneE164: user.phoneE164,
        roleCode: input.roleCode,
        hubId: input.hubId ?? null,
      },
      requestId,
      reason: input.reason,
    });

    return tx.user.findUniqueOrThrow({
      where: { id: user.id },
      include: {
        userRoles: {
          include: {
            role: { select: { code: true, name: true } },
            hub: { select: { id: true, name: true } },
          },
        },
      },
    });
  });

  return {
    id: created.id,
    phoneE164: created.phoneE164,
    email: created.email,
    status: created.status,
    locale: created.locale,
    lastLoginAt: null,
    roles: created.userRoles.map((ur) => ({
      roleCode: ur.role.code as ActorRoleCode,
      roleName: ur.role.name,
      hubId: ur.hubId,
      hubName: ur.hub?.name ?? null,
    })),
  };
}

export async function assignRoleToUser(
  ctx: AuthContext,
  targetUserId: string,
  input: AssignRoleInput,
  requestId: string
): Promise<AdminUserSummary> {
  if (
    input.roleCode === 'OWNER_SUPER_ADMIN' &&
    !ctx.user.roles.some((r) => r.roleCode === 'OWNER_SUPER_ADMIN')
  ) {
    throw new AppError(403, 'OWNER_REQUIRED', 'error.forbidden');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id: targetUserId, orgId: ctx.user.orgId },
    });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'error.notFound');
    }

    const role = await tx.role.findUnique({
      where: { orgId_code: { orgId: ctx.user.orgId, code: input.roleCode } },
    });
    if (!role) {
      throw new AppError(404, 'ROLE_NOT_FOUND', 'error.notFound');
    }

    const existing = await tx.userRole.findFirst({
      where: { userId: target.id, roleId: role.id, hubId: input.hubId ?? null },
    });
    if (!existing) {
      await tx.userRole.create({
        data: { userId: target.id, roleId: role.id, hubId: input.hubId ?? null },
      });
    }

    await writeAuditLog(tx, {
      orgId: ctx.user.orgId,
      actorId: ctx.user.id,
      action: 'user_role.assigned',
      entityType: 'user',
      entityId: target.id,
      afterRedacted: { roleCode: input.roleCode, hubId: input.hubId ?? null },
      requestId,
      reason: input.reason,
    });

    return tx.user.findUniqueOrThrow({
      where: { id: target.id },
      include: {
        userRoles: {
          include: {
            role: { select: { code: true, name: true } },
            hub: { select: { id: true, name: true } },
          },
        },
      },
    });
  });

  return {
    id: updated.id,
    phoneE164: updated.phoneE164,
    email: updated.email,
    status: updated.status,
    locale: updated.locale,
    lastLoginAt: updated.lastLoginAt ? updated.lastLoginAt.toISOString() : null,
    roles: updated.userRoles.map((ur) => ({
      roleCode: ur.role.code as ActorRoleCode,
      roleName: ur.role.name,
      hubId: ur.hubId,
      hubName: ur.hub?.name ?? null,
    })),
  };
}

export async function getAdminRoles(ctx: AuthContext) {
  const roles = await listOrgRoles(ctx.user.orgId);
  return roles.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    permissions: r.rolePermissions.map((rp) => rp.permission.code),
  }));
}

export async function getPermissionsCatalog() {
  return listAllPermissions();
}

export async function getAdminServiceAreas(ctx: AuthContext) {
  return listOrgServiceAreas(ctx.user.orgId);
}

export async function createAdminServiceArea(
  ctx: AuthContext,
  input: CreateServiceAreaInput,
  requestId: string
) {
  return prisma.$transaction(async (tx) => {
    const hub = await tx.warehouse.findFirst({
      where: { id: input.hubId, orgId: ctx.user.orgId },
    });
    if (!hub) {
      throw new AppError(404, 'HUB_NOT_FOUND', 'error.notFound');
    }

    const area = await tx.serviceArea.create({
      data: {
        orgId: ctx.user.orgId,
        hubId: hub.id,
        name: input.name,
        pin: input.pin,
        cutoffLocal: input.cutoffLocal,
        deliveryWindow: input.deliveryWindow,
        status: 'ACTIVE',
      },
      include: { hub: { select: { id: true, name: true, code: true } } },
    });

    await writeAuditLog(tx, {
      orgId: ctx.user.orgId,
      actorId: ctx.user.id,
      action: 'service_area.created',
      entityType: 'service_area',
      entityId: area.id,
      afterRedacted: { name: area.name, pin: area.pin, hubId: area.hubId },
      requestId,
      reason: input.reason,
    });

    return area;
  });
}

export async function getAdminAuditLogs(ctx: AuthContext): Promise<AuditLogDto[]> {
  const rows = await listOrgAuditLogs(ctx.user.orgId);
  return rows.map((row) => ({
    id: row.id,
    actorId: row.actorId,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    reason: row.reason,
    requestId: row.requestId,
    at: row.at.toISOString(),
    beforeRedacted: row.beforeRedacted,
    afterRedacted: row.afterRedacted,
  }));
}
