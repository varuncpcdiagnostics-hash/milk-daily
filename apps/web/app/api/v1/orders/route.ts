import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) return ok([], { requestId });

    const orders = await prisma.order.findMany({
      where: { customerId: ctx.user.customerId },
      orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
      include: { items: { include: { variant: { select: { sku: true } } } } },
    });

    return ok(
      orders.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        serviceDate: o.serviceDate.toISOString().slice(0, 10),
        fulfillmentState: o.fulfillmentState,
        paymentState: o.paymentState,
        totalPaise: o.totalPaise.toString(10),
        items: o.items.map((i) => ({
          sku: i.variant.sku,
          requestedQty: i.requestedQty,
          deliveredQty: i.deliveredQty,
          totalPaise: i.totalPaise.toString(10),
        })),
      })),
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
