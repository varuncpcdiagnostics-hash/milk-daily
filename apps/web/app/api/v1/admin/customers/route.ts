import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'customers.read');

    const customers = await prisma.customer.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { phoneE164: true, locale: true, status: true } },
        addresses: {
          where: { active: true },
          include: { serviceArea: { select: { name: true, pin: true } } },
        },
        wallet: { select: { balancePaise: true, reservedPaise: true } },
        _count: { select: { subscriptions: true, orders: true } },
      },
    });

    return ok(
      customers.map((c) => ({
        id: c.id,
        customerNo: c.customerNo,
        name: c.name,
        phoneE164: c.user.phoneE164,
        locale: c.user.locale,
        billingMode: c.billingMode,
        creditLimitPaise: c.creditLimitPaise.toString(10),
        walletBalancePaise: (c.wallet?.balancePaise ?? 0n).toString(10),
        status: c.status,
        subscriptionCount: c._count.subscriptions,
        orderCount: c._count.orders,
        defaultAddress: c.addresses.find((a) => a.isDefault) ?? c.addresses[0] ?? null,
      })),
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
