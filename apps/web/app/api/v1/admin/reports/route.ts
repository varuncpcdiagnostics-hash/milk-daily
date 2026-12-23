import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'reports.read');

    const [
      activeSubscriptions,
      pausedSubscriptions,
      totalCustomers,
      orders,
      stockBalances,
      wallets,
      openTickets,
    ] = await Promise.all([
      prisma.subscription.count({ where: { orgId: ctx.user.orgId, state: 'ACTIVE' } }),
      prisma.subscription.count({ where: { orgId: ctx.user.orgId, state: 'PAUSED' } }),
      prisma.customer.count({ where: { orgId: ctx.user.orgId, status: 'ACTIVE' } }),
      prisma.order.findMany({ where: { orgId: ctx.user.orgId }, select: { totalPaise: true, fulfillmentState: true } }),
      prisma.stockBalance.findMany({
        where: { hub: { orgId: ctx.user.orgId } },
        select: { onHand: true, reserved: true },
      }),
      prisma.wallet.findMany({
        where: { customer: { orgId: ctx.user.orgId } },
        select: { balancePaise: true },
      }),
      prisma.ticket.count({ where: { orgId: ctx.user.orgId, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    ]);

    const orderValuePaise = orders.reduce((acc, o) => acc + o.totalPaise, 0n);
    const walletLiabilityPaise = wallets.reduce((acc, w) => acc + w.balancePaise, 0n);
    const totalOnHandPacks = stockBalances.reduce((acc, s) => acc + s.onHand, 0);
    const totalReservedPacks = stockBalances.reduce((acc, s) => acc + s.reserved, 0);

    return ok(
      {
        activeCustomers: totalCustomers,
        activeSubscriptions,
        pausedSubscriptions,
        totalOrders: orders.length,
        orderValuePaise: orderValuePaise.toString(10),
        walletLiabilityPaise: walletLiabilityPaise.toString(10),
        totalOnHandPacks,
        totalReservedPacks,
        openTickets,
      },
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
