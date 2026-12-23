import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const createCouponSchema = z.object({
  code: z.string().trim().min(3).max(24),
  type: z.enum(['PERCENT', 'FLAT_PAISE']),
  value: z.coerce.number().int().positive(),
  minOrderPaise: z.coerce.number().int().nonnegative().default(0),
});

const patchCouponSchema = z.object({
  id: z.string().uuid(),
  code: z.string().trim().min(3).max(24).optional(),
  type: z.enum(['PERCENT', 'FLAT_PAISE']).optional(),
  value: z.coerce.number().int().positive().optional(),
  active: z.boolean().optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'marketing.write');

    const coupons = await prisma.coupon.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: { createdAt: 'desc' },
    });

    return ok(
      coupons.map((c) => ({
        id: c.id,
        code: c.code,
        type: c.type,
        value: c.value,
        minOrderPaise: c.minOrderPaise.toString(10),
        maxDiscountPaise: c.maxDiscountPaise.toString(10),
        validFrom: c.validFrom.toISOString().slice(0, 10),
        validUntil: c.validUntil.toISOString().slice(0, 10),
        active: c.active,
      })),
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'marketing.write');
    const body = createCouponSchema.parse(await req.json());

    const created = await prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({
        data: {
          orgId: ctx.user.orgId,
          code: body.code.toUpperCase(),
          type: body.type,
          value: body.value,
          minOrderPaise: BigInt(body.minOrderPaise),
          maxDiscountPaise: body.type === 'PERCENT' ? 10000n : BigInt(body.value),
          validFrom: new Date('2026-12-01'),
          validUntil: new Date('2027-06-30'),
          active: true,
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'coupon.created',
        entityType: 'coupon',
        entityId: coupon.id,
        afterRedacted: { code: coupon.code, type: coupon.type, value: coupon.value },
        requestId,
        reason: 'Marketing campaign coupon created',
      });
      return coupon;
    });

    return ok({ id: created.id, code: created.code }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'marketing.write');
    const body = patchCouponSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.coupon.findFirst({ where: { id: body.id, orgId: ctx.user.orgId } });
      if (!existing) throw new AppError(404, 'COUPON_NOT_FOUND', 'error.notFound');

      const res = await tx.coupon.update({
        where: { id: existing.id },
        data: {
          ...(body.code !== undefined ? { code: body.code.toUpperCase() } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.value !== undefined ? { value: body.value } : {}),
          ...(body.active !== undefined ? { active: body.active } : {}),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'coupon.updated',
        entityType: 'coupon',
        entityId: existing.id,
        afterRedacted: { code: res.code, value: res.value, active: res.active },
        requestId,
        reason: 'Updated coupon in admin portal',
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
    requirePermission(ctx, 'marketing.write');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    await prisma.$transaction(async (tx) => {
      const existing = await tx.coupon.findFirst({ where: { id, orgId: ctx.user.orgId } });
      if (!existing) throw new AppError(404, 'COUPON_NOT_FOUND', 'error.notFound');
      await tx.coupon.delete({ where: { id: existing.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'coupon.deleted',
        entityType: 'coupon',
        entityId: existing.id,
        requestId,
        reason: 'Deleted coupon',
      });
    });

    return ok({ deleted: true }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
