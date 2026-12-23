import { z } from 'zod';
import { actorRoleCodeSchema, createAdminUserSchema, localeSchema, userStatusSchema } from '@milk/contracts';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { createStaffOrAdminUser, getAdminUsers } from '@/services/admin.service';
import { writeAuditLog } from '@/services/audit.service';

const patchUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().email().nullable().optional(),
  status: userStatusSchema.optional(),
  locale: localeSchema.optional(),
  roleCode: actorRoleCodeSchema.optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users.read');
    const users = await getAdminUsers(ctx);
    return ok(users, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = createAdminUserSchema.parse(await req.json());
    requirePermission(ctx, 'users.write', body.hubId ?? null);
    requirePermission(ctx, 'roles.assign', body.hubId ?? null);
    const user = await createStaffOrAdminUser(ctx, body, requestId);
    return ok(user, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users.write');
    const body = patchUserSchema.parse(await req.json());

    if (
      body.roleCode === 'OWNER_SUPER_ADMIN' &&
      !ctx.user.roles.some((r) => r.roleCode === 'OWNER_SUPER_ADMIN')
    ) {
      throw new AppError(403, 'OWNER_REQUIRED', 'error.forbidden');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({ where: { id: body.id, orgId: ctx.user.orgId } });
      if (!target) throw new AppError(404, 'USER_NOT_FOUND', 'error.notFound');

      const res = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.email !== undefined ? { email: body.email?.toLowerCase() ?? null } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.locale !== undefined ? { locale: body.locale } : {}),
        },
      });

      if (body.roleCode) {
        requirePermission(ctx, 'roles.assign');
        const role = await tx.role.findUnique({
          where: { orgId_code: { orgId: ctx.user.orgId, code: body.roleCode } },
        });
        if (role) {
          await tx.userRole.deleteMany({ where: { userId: target.id } });
          await tx.userRole.create({ data: { userId: target.id, roleId: role.id, hubId: null } });
        }
      }

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'user.updated',
        entityType: 'user',
        entityId: target.id,
        afterRedacted: { status: res.status, roleCode: body.roleCode },
        requestId,
        reason: 'Updated user in admin portal',
      });
      return res;
    });

    return ok({ id: updated.id, status: updated.status }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users.write');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');
    if (id === ctx.user.id) {
      throw new AppError(409, 'CANNOT_DELETE_SELF', 'error.conflict', 'Cannot delete or disable active signed-in user');
    }

    const res = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id, orgId: ctx.user.orgId },
        include: { customer: true, _count: { select: { auditLogs: true } } },
      });
      if (!target) throw new AppError(404, 'USER_NOT_FOUND', 'error.notFound');

      if (target.customer || target._count.auditLogs > 0) {
        await tx.user.update({ where: { id: target.id }, data: { status: 'DISABLED' } });
        await tx.session.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'user.disabled',
          entityType: 'user',
          entityId: target.id,
          requestId,
          reason: 'Disabled user (referenced by history)',
        });
        return { mode: 'disabled' };
      }

      await tx.user.delete({ where: { id: target.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'user.deleted',
        entityType: 'user',
        entityId: target.id,
        requestId,
        reason: 'Deleted unreferenced user',
      });
      return { mode: 'deleted' };
    });

    return ok(res, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
