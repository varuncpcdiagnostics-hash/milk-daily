import { z } from 'zod';
import { prisma } from '@milk/db';
import { getNextEligibleServiceDate, isServiceDateLocked } from '@milk/domain';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const overrideSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(20),
  reason: z.string().trim().max(200).optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string; date: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const { id, date } = await context.params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new AppError(400, 'INVALID_DATE', 'error.validation');
    }
    const body = overrideSchema.parse(await req.json());

    const sub = await prisma.subscription.findFirst({
      where: { id, customerId: ctx.user.customerId ?? undefined },
      include: { address: { include: { serviceArea: true } } },
    });
    if (!sub) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'error.notFound');

    const cutoff = sub.address.serviceArea?.cutoffLocal ?? '21:00';
    if (isServiceDateLocked(date, cutoff)) {
      throw new AppError(409, 'CUTOFF_CLOSED', 'error.cutoff', undefined, {
        serviceDate: date,
        nextDate: getNextEligibleServiceDate(cutoff),
      });
    }

    const serviceDate = new Date(`${date}T00:00:00.000Z`);
    const ov = await prisma.subscriptionOverride.upsert({
      where: { subscriptionId_serviceDate: { subscriptionId: sub.id, serviceDate } },
      update: { quantity: body.quantity, reason: body.reason ?? null },
      create: { subscriptionId: sub.id, serviceDate, quantity: body.quantity, reason: body.reason ?? null },
    });

    return ok({ id: ov.id, date, quantity: ov.quantity }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; date: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const { id, date } = await context.params;
    const sub = await prisma.subscription.findFirst({
      where: { id, customerId: ctx.user.customerId ?? undefined },
      include: { address: { include: { serviceArea: true } } },
    });
    if (!sub) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'error.notFound');

    const cutoff = sub.address.serviceArea?.cutoffLocal ?? '21:00';
    if (isServiceDateLocked(date, cutoff)) {
      throw new AppError(409, 'CUTOFF_CLOSED', 'error.cutoff', undefined, {
        serviceDate: date,
        nextDate: getNextEligibleServiceDate(cutoff),
      });
    }

    await prisma.subscriptionOverride.deleteMany({
      where: { subscriptionId: sub.id, serviceDate: new Date(`${date}T00:00:00.000Z`) },
    });
    return ok({ restored: true }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
