import { z } from 'zod';
import { prisma } from '@milk/db';
import { getNextEligibleServiceDate, isServiceDateLocked } from '@milk/domain';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const pauseSchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().max(200).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = pauseSchema.parse(await req.json());

    if (body.fromDate > body.toDate) {
      throw new AppError(422, 'INVALID_DATE_RANGE', 'error.validation');
    }

    const sub = await prisma.subscription.findFirst({
      where: { id, customerId: ctx.user.customerId ?? undefined },
      include: { address: { include: { serviceArea: true } } },
    });
    if (!sub) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'error.notFound');

    const cutoff = sub.address.serviceArea?.cutoffLocal ?? '21:00';
    if (isServiceDateLocked(body.fromDate, cutoff)) {
      throw new AppError(409, 'CUTOFF_CLOSED', 'error.cutoff', undefined, {
        serviceDate: body.fromDate,
        nextDate: getNextEligibleServiceDate(cutoff),
      });
    }

    const pause = await prisma.subscriptionPause.create({
      data: {
        subscriptionId: sub.id,
        fromDate: new Date(`${body.fromDate}T00:00:00.000Z`),
        toDate: new Date(`${body.toDate}T00:00:00.000Z`),
        reason: body.reason ?? null,
      },
    });

    return ok({ id: pause.id, fromDate: body.fromDate, toDate: body.toDate }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
