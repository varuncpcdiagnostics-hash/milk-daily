import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const actionSchema = z.object({
  subscriptionId: z.string().uuid(),
  action: z.enum(['PAUSE', 'RESUME', 'CANCEL']),
  reason: z.string().trim().min(2).max(200).default('Admin subscription update'),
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
        customerName: s.customer.name,
        customerNo: s.customer.customerNo,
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
    const body = actionSchema.parse(await req.json());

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
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
