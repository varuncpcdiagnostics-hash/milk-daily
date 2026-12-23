import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const createCouponSchema = z.object({
  code: z.string().trim().min(3).max(24),
  type: z.enum(['PERCENT', 'FLAT_PAISE']),
  value: z.coerce.number().int().positive(),
  minOrderPaise: z.coerce.number().int().nonnegative().default(0),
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
