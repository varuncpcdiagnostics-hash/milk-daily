import { z } from 'zod';
import { createServiceAreaSchema } from '@milk/contracts';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { createAdminServiceArea, getAdminServiceAreas } from '@/services/admin.service';
import { writeAuditLog } from '@/services/audit.service';

const patchServiceAreaSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  pin: z.string().trim().regex(/^\d{6}$/).optional(),
  cutoffLocal: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  deliveryWindow: z.string().trim().min(3).max(60).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'service_areas.read');
    const areas = await getAdminServiceAreas(ctx);
    return ok(areas, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = createServiceAreaSchema.parse(await req.json());
    requirePermission(ctx, 'service_areas.write', body.hubId);
    const area = await createAdminServiceArea(ctx, body, requestId);
    return ok(area, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = patchServiceAreaSchema.parse(await req.json());

    const existing = await prisma.serviceArea.findFirst({
      where: { id: body.id, orgId: ctx.user.orgId },
    });
    if (!existing) throw new AppError(404, 'SERVICE_AREA_NOT_FOUND', 'error.notFound');

    requirePermission(ctx, 'service_areas.write', existing.hubId);

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.serviceArea.update({
        where: { id: existing.id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.pin !== undefined ? { pin: body.pin } : {}),
          ...(body.cutoffLocal !== undefined ? { cutoffLocal: body.cutoffLocal } : {}),
          ...(body.deliveryWindow !== undefined ? { deliveryWindow: body.deliveryWindow } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'service_area.updated',
        entityType: 'service_area',
        entityId: existing.id,
        afterRedacted: { name: res.name, pin: res.pin, status: res.status },
        requestId,
        reason: 'Updated service area in admin portal',
      });
      return res;
    });

    return ok({ id: updated.id }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    const area = await prisma.serviceArea.findFirst({
      where: { id, orgId: ctx.user.orgId },
      include: { _count: { select: { addresses: true } } },
    });
    if (!area) throw new AppError(404, 'SERVICE_AREA_NOT_FOUND', 'error.notFound');

    requirePermission(ctx, 'service_areas.write', area.hubId);

    const res = await prisma.$transaction(async (tx) => {
      if (area._count.addresses > 0) {
        await tx.serviceArea.update({ where: { id: area.id }, data: { status: 'INACTIVE' } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'service_area.deactivated',
          entityType: 'service_area',
          entityId: area.id,
          requestId,
          reason: 'Deactivated (has linked customer addresses)',
        });
        return { mode: 'deactivated' };
      }

      await tx.serviceArea.delete({ where: { id: area.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'service_area.deleted',
        entityType: 'service_area',
        entityId: area.id,
        requestId,
        reason: 'Deleted unreferenced service area',
      });
      return { mode: 'deleted' };
    });

    return ok(res, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
