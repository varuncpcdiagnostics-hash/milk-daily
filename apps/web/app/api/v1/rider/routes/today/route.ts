import { prisma } from '@milk/db';
import { toIstBusinessDate } from '@milk/domain';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'delivery.execute');

    const agent = await prisma.deliveryAgent.findUnique({ where: { userId: ctx.user.id } });
    if (!agent) return ok({ businessDate: toIstBusinessDate(), runs: [] }, { requestId });

    const runs = await prisma.routeRun.findMany({
      where: { agentId: agent.id },
      orderBy: { serviceDate: 'desc' },
      include: {
        route: { select: { name: true, code: true } },
        deliveries: {
          orderBy: { stopSequence: 'asc' },
          include: {
            order: {
              include: {
                customer: { select: { name: true, customerNo: true } },
                address: { select: { line1: true, pin: true, landmark: true, notes: true } },
                items: { include: { variant: { select: { sku: true, packSize: true, unit: true, returnable: true } } } },
              },
            },
          },
        },
      },
    });

    return ok(
      {
        businessDate: toIstBusinessDate(),
        runs: runs.map((r) => ({
          id: r.id,
          runNo: r.runNo,
          routeName: r.route.name,
          serviceDate: r.serviceDate.toISOString().slice(0, 10),
          state: r.state,
          manifestVersion: r.manifestVersion,
          stops: r.deliveries.map((d) => ({
            deliveryId: d.id,
            stopSequence: d.stopSequence,
            state: d.state,
            orderNo: d.order.orderNo,
            customerName: d.order.customer.name,
            addressLine1: d.order.address.line1,
            pin: d.order.address.pin,
            landmark: d.order.address.landmark,
            items: d.order.items.map((i) => ({
              orderItemId: i.id,
              variantId: i.variantId,
              sku: i.variant.sku,
              requestedQty: i.requestedQty,
              deliveredQty: i.deliveredQty,
            })),
          })),
        })),
      },
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
