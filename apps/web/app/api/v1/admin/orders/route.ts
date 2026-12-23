import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const updateOrderSchema = z.object({
  orderId: z.string().uuid(),
  fulfillmentState: z.enum([
    'PLANNED',
    'LOCKED',
    'ALLOCATED',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'PARTIAL',
    'FAILED',
    'CANCELLED',
  ]),
  reason: z.string().trim().min(2).max(200).default('Operations status update'),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'orders.read');

    const orders = await prisma.order.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        customer: { select: { name: true, customerNo: true } },
        hub: { select: { name: true } },
        items: {
          include: { variant: { select: { sku: true } } },
        },
      },
    });

    return ok(
      orders.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        serviceDate: o.serviceDate.toISOString().slice(0, 10),
        customerName: o.customer.name,
        customerNo: o.customer.customerNo,
        hubName: o.hub.name,
        fulfillmentState: o.fulfillmentState,
        paymentState: o.paymentState,
        totalPaise: o.totalPaise.toString(10),
        itemsSummary: o.items.map((i) => `${i.variant.sku} × ${i.requestedQty}`).join(', '),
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
    requirePermission(ctx, 'orders.write');
    const body = updateOrderSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id: body.orderId, orgId: ctx.user.orgId },
      });
      if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'error.notFound');

      const res = await tx.order.update({
        where: { id: existing.id },
        data: { fulfillmentState: body.fulfillmentState },
      });

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'order.state_changed',
        entityType: 'order',
        entityId: existing.id,
        beforeRedacted: { fulfillmentState: existing.fulfillmentState },
        afterRedacted: { fulfillmentState: body.fulfillmentState },
        requestId,
        reason: body.reason,
      });

      return res;
    });

    return ok({ id: updated.id, fulfillmentState: updated.fulfillmentState }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
