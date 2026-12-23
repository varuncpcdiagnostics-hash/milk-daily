import { prisma } from '@milk/db';
import { addBusinessDays, evaluateSubscriptionDay, isServiceDateLocked, toIstBusinessDate } from '@milk/domain';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const from = searchParams.get('from') ?? toIstBusinessDate();

    const sub = await prisma.subscription.findFirst({
      where: { id, customerId: ctx.user.customerId ?? undefined },
      include: {
        address: { include: { serviceArea: true } },
        schedules: { orderBy: { effectiveFrom: 'desc' }, take: 1 },
        pauses: true,
        overrides: true,
      },
    });
    if (!sub) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'error.notFound');

    const cutoff = sub.address.serviceArea?.cutoffLocal ?? '21:00';
    const sched = sub.schedules[0];
    const days: Array<{
      date: string;
      locked: boolean;
      quantity: number;
      status: string;
    }> = [];

    for (let i = 0; i < 30; i += 1) {
      const dateStr = addBusinessDays(from, i);
      const locked = isServiceDateLocked(dateStr, cutoff);
      const isPaused = sub.pauses.some(
        (p) =>
          dateStr >= p.fromDate.toISOString().slice(0, 10) &&
          dateStr <= p.toDate.toISOString().slice(0, 10)
      );
      const ov = sub.overrides.find((o) => o.serviceDate.toISOString().slice(0, 10) === dateStr);
      const evalRes = sched
        ? evaluateSubscriptionDay({
            serviceDate: dateStr,
            startDate: sub.startDate.toISOString().slice(0, 10),
            endDate: sub.endDate ? sub.endDate.toISOString().slice(0, 10) : null,
            frequency: sched.frequency,
            anchorDate: sched.anchorDate.toISOString().slice(0, 10),
            weekdays: sched.weekdays,
            baseQuantity: sched.quantity,
            isCancelledOrInvalid: sub.state !== 'ACTIVE',
            isPaused,
            overrideQuantity: ov?.quantity ?? null,
          })
        : { eligible: false, effectiveQuantity: 0, reason: 'OUT_OF_RANGE' };

      days.push({
        date: dateStr,
        locked,
        quantity: evalRes.effectiveQuantity,
        status: evalRes.reason,
      });
    }

    return ok({ subscriptionId: sub.id, cutoffLocal: cutoff, days }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
