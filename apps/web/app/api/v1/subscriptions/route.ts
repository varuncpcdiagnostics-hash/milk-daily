import { z } from 'zod';
import { prisma } from '@milk/db';
import { getNextEligibleServiceDate } from '@milk/domain';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const createSubSchema = z.object({
  variantId: z.string().uuid(),
  frequency: z.enum(['DAILY', 'ALTERNATE', 'SELECTED_DAYS', 'WEEKLY']).default('DAILY'),
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).default([]),
  quantity: z.coerce.number().int().min(1).max(20),
  pin: z.string().regex(/^\d{6}$/).default('600024'),
  addressLine1: z.string().trim().min(3).max(200).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) {
      return ok([], { requestId });
    }

    const subs = await prisma.subscription.findMany({
      where: { customerId: ctx.user.customerId },
      orderBy: { createdAt: 'desc' },
      include: {
        variant: {
          include: {
            product: { include: { translations: { where: { locale: ctx.user.locale } } } },
            prices: { where: { serviceAreaId: null }, orderBy: { validFrom: 'desc' }, take: 1 },
          },
        },
        schedules: { orderBy: { effectiveFrom: 'desc' }, take: 1 },
      },
    });

    return ok(
      subs.map((s) => ({
        id: s.id,
        state: s.state,
        startDate: s.startDate.toISOString().slice(0, 10),
        sku: s.variant.sku,
        productName: s.variant.product.translations[0]?.name ?? s.variant.sku,
        packSize: s.variant.packSize,
        unit: s.variant.unit,
        pricePaise: (s.variant.prices[0]?.amountPaise ?? 0n).toString(10),
        frequency: s.schedules[0]?.frequency ?? 'DAILY',
        quantity: s.schedules[0]?.quantity ?? 1,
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
    if (!ctx.user.customerId) {
      throw new AppError(403, 'CUSTOMER_ACCOUNT_REQUIRED', 'error.forbidden');
    }

    const body = createSubSchema.parse(await req.json());
    const area = await prisma.serviceArea.findFirst({
      where: { orgId: ctx.user.orgId, pin: body.pin, status: 'ACTIVE' },
    });
    if (!area) {
      throw new AppError(422, 'PIN_NOT_SERVICEABLE', 'error.validation');
    }

    const startIso = getNextEligibleServiceDate(area.cutoffLocal);
    const created = await prisma.$transaction(async (tx) => {
      let address = await tx.address.findFirst({
        where: { customerId: ctx.user.customerId!, active: true },
        orderBy: { isDefault: 'desc' },
      });
      if (!address) {
        address = await tx.address.create({
          data: {
            orgId: ctx.user.orgId,
            customerId: ctx.user.customerId!,
            line1: body.addressLine1 ?? 'Chennai Pilot Delivery Address',
            city: 'Chennai',
            state: 'Tamil Nadu',
            pin: body.pin,
            serviceAreaId: area.id,
            isDefault: true,
            active: true,
          },
        });
      }

      const sub = await tx.subscription.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: ctx.user.customerId!,
          addressId: address.id,
          variantId: body.variantId,
          state: 'ACTIVE',
          startDate: new Date(startIso),
          billingMode: 'PREPAID',
          schedules: {
            create: {
              effectiveFrom: new Date(startIso),
              frequency: body.frequency,
              anchorDate: new Date(startIso),
              weekdays: body.weekdays,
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
        reason: 'Customer created subscription',
      });

      return sub;
    });

    return ok({ id: created.id, state: created.state, startDate: startIso }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
