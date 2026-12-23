import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const createOrActionSchema = z.union([
  z.object({
    subscriptionId: z.string().uuid(),
    action: z.enum(['PAUSE', 'RESUME', 'CANCEL']),
    reason: z.string().trim().min(2).max(200).default('Admin subscription update'),
  }),
  z.object({
    customerId: z.string().uuid(),
    variantId: z.string().uuid(),
    frequency: z.enum(['DAILY', 'ALTERNATE', 'SELECTED_DAYS', 'WEEKLY']).default('DAILY'),
    quantity: z.coerce.number().int().min(1).max(20).default(1),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-12-25'),
  }),
]);

const patchSubSchema = z.object({
  id: z.string().uuid(),
  frequency: z.enum(['DAILY', 'ALTERNATE', 'SELECTED_DAYS', 'WEEKLY']).optional(),
  quantity: z.coerce.number().int().min(1).max(20).optional(),
  state: z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED']).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'subscriptions.read');

    const subs = await prisma.subscription.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { name: true, customerNo: true } },
        variant: {
          include: {
            product: { include: { translations: { where: { locale: 'en' } } } },
          },
        },
        schedules: { orderBy: { effectiveFrom: 'desc' }, take: 1 },
        pauses: { orderBy: { fromDate: 'desc' }, take: 1 },
      },
    });

    return ok(
      subs.map((s) => ({
        id: s.id,
        customerId: s.customerId,
        customerName: s.customer.name,
        customerNo: s.customer.customerNo,
        variantId: s.variantId,
        productName: s.variant.product.translations[0]?.name ?? s.variant.sku,
        sku: s.variant.sku,
        state: s.state,
        billingMode: s.billingMode,
        startDate: s.startDate.toISOString().slice(0, 10),
        frequency: s.schedules[0]?.frequency ?? 'DAILY',
        quantity: s.schedules[0]?.quantity ?? 1,
        latestPause: s.pauses[0]
          ? `${s.pauses[0].fromDate.toISOString().slice(0, 10)} → ${s.pauses[0].toDate.toISOString().slice(0, 10)}`
          : null,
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
    requirePermission(ctx, 'subscriptions.write');
    const body = createOrActionSchema.parse(await req.json());

    if ('subscriptionId' in body) {
      const nextState =
        body.action === 'PAUSE' ? 'PAUSED' : body.action === 'RESUME' ? 'ACTIVE' : 'CANCELLED';

      const updated = await prisma.$transaction(async (tx) => {
        const sub = await tx.subscription.findFirst({
          where: { id: body.subscriptionId, orgId: ctx.user.orgId },
        });
        if (!sub) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'error.notFound');

        const res = await tx.subscription.update({
          where: { id: sub.id },
          data: {
            state: nextState,
            ...(nextState === 'CANCELLED' ? { cancelledAt: new Date() } : {}),
          },
        });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: `subscription.${body.action.toLowerCase()}`,
          entityType: 'subscription',
          entityId: sub.id,
          beforeRedacted: { state: sub.state },
          afterRedacted: { state: nextState },
          requestId,
          reason: body.reason,
        });
        return res;
      });
      return ok({ id: updated.id, state: updated.state }, { requestId });
    }

    const created = await prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: { customerId: body.customerId, active: true },
        orderBy: { isDefault: 'desc' },
      });
      if (!address) throw new AppError(400, 'ADDRESS_REQUIRED', 'error.validation');

      const sub = await tx.subscription.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: body.customerId,
          addressId: address.id,
          variantId: body.variantId,
          state: 'ACTIVE',
          startDate: new Date(body.startDate),
          billingMode: 'PREPAID',
          schedules: {
            create: {
              effectiveFrom: new Date(body.startDate),
              frequency: body.frequency,
              anchorDate: new Date(body.startDate),
              weekdays: [],
              quantity: body.quantity,
            },
          },
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'subscription.created',
        entityType: 'subscription',
        entityId: sub.id,
        afterRedacted: { variantId: body.variantId, frequency: body.frequency, quantity: body.quantity },
        requestId,
        reason: 'Created in admin portal',
      });
      return sub;
    });

    return ok({ id: created.id }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'subscriptions.write');
    const body = patchSubSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.findFirst({
        where: { id: body.id, orgId: ctx.user.orgId },
        include: { schedules: { orderBy: { effectiveFrom: 'desc' }, take: 1 } },
      });
      if (!sub) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'error.notFound');

      if (body.state !== undefined) {
        await tx.subscription.update({ where: { id: sub.id }, data: { state: body.state } });
      }
      if (sub.schedules[0] && (body.frequency !== undefined || body.quantity !== undefined)) {
        await tx.subscriptionSchedule.update({
          where: { id: sub.schedules[0].id },
          data: {
            ...(body.frequency !== undefined ? { frequency: body.frequency } : {}),
            ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
          },
        });
      }
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'subscription.updated',
        entityType: 'subscription',
        entityId: sub.id,
        afterRedacted: body,
        requestId,
        reason: 'Updated in admin portal',
      });
      return sub;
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
    requirePermission(ctx, 'subscriptions.write');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    await prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.findFirst({ where: { id, orgId: ctx.user.orgId } });
      if (!sub) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'error.notFound');

      await tx.subscription.delete({ where: { id: sub.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'subscription.deleted',
        entityType: 'subscription',
        entityId: sub.id,
        requestId,
        reason: 'Deleted from admin portal',
      });
    });

    return ok({ deleted: true }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
