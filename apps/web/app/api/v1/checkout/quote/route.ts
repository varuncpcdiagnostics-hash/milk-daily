import { z } from 'zod';
import { prisma } from '@milk/db';
import { computeLineTotalPaise, getNextEligibleServiceDate } from '@milk/domain';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const quoteSchema = z.object({
  cartId: z.string().uuid().optional(),
  addressId: z.string().uuid().optional(),
  items: z
    .array(z.object({ variantId: z.string().uuid(), qty: z.coerce.number().int().min(1).max(20) }))
    .optional(),
  couponCode: z.string().trim().optional(),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');
    const body = quoteSchema.parse(await req.json());

    const addr = body.addressId
      ? await prisma.address.findFirst({
          where: { id: body.addressId, customerId: ctx.user.customerId },
          include: { serviceArea: true },
        })
      : await prisma.address.findFirst({
          where: { customerId: ctx.user.customerId, active: true },
          include: { serviceArea: true },
          orderBy: { isDefault: 'desc' },
        });

    if (!addr || !addr.serviceArea) {
      throw new AppError(422, 'SERVICEABLE_ADDRESS_REQUIRED', 'error.validation');
    }

    let lineInputs = body.items ?? [];
    if (lineInputs.length === 0) {
      const cart = await prisma.cart.findFirst({
        where: { customerId: ctx.user.customerId, state: 'ACTIVE' },
        include: { items: true },
      });
      lineInputs = (cart?.items ?? []).map((i) => ({ variantId: i.variantId, qty: i.qty }));
    }
    if (lineInputs.length === 0) throw new AppError(422, 'CART_EMPTY', 'error.validation');

    let subtotal = 0n;
    let tax = 0n;
    const pricedLines: Array<{ variantId: string; qty: number; unitPricePaise: string; totalPaise: string }> = [];

    for (const li of lineInputs) {
      const price = await prisma.price.findFirst({
        where: {
          variantId: li.variantId,
          OR: [{ serviceAreaId: addr.serviceAreaId }, { serviceAreaId: null }],
        },
        include: { taxCategory: true },
        orderBy: [{ serviceAreaId: 'desc' }, { validFrom: 'desc' }],
      });
      if (!price) throw new AppError(422, 'PRICE_MISSING', 'error.validation');
      const calc = computeLineTotalPaise({
        unitPricePaise: price.amountPaise,
        quantity: li.qty,
        taxRateBps: price.taxCategory.rateBps,
      });
      subtotal += calc.subtotalPaise;
      tax += calc.taxPaise;
      pricedLines.push({
        variantId: li.variantId,
        qty: li.qty,
        unitPricePaise: price.amountPaise.toString(10),
        totalPaise: calc.totalPaise.toString(10),
      });
    }

    let discount = 0n;
    if (body.couponCode) {
      const coupon = await prisma.coupon.findUnique({
        where: { orgId_code: { orgId: ctx.user.orgId, code: body.couponCode.toUpperCase() } },
      });
      if (coupon && coupon.active && subtotal >= coupon.minOrderPaise) {
        discount =
          coupon.type === 'PERCENT'
            ? (subtotal * BigInt(coupon.value)) / 100n
            : BigInt(coupon.value);
        if (coupon.maxDiscountPaise > 0n && discount > coupon.maxDiscountPaise) {
          discount = coupon.maxDiscountPaise;
        }
      }
    }

    const total = subtotal - discount + tax;
    const nextDate = getNextEligibleServiceDate(addr.serviceArea.cutoffLocal);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const quote = await prisma.quote.create({
      data: {
        customerId: ctx.user.customerId,
        addressId: addr.id,
        priceVersion: 'v1',
        expiresAt,
        totalsJson: {
          subtotalPaise: subtotal.toString(10),
          discountPaise: discount.toString(10),
          taxPaise: tax.toString(10),
          totalPaise: total.toString(10),
          nextEligibleDate: nextDate,
          lines: pricedLines,
        },
      },
    });

    return ok(
      {
        quoteId: quote.id,
        expiresAt: expiresAt.toISOString(),
        nextEligibleDate: nextDate,
        subtotalPaise: subtotal.toString(10),
        discountPaise: discount.toString(10),
        taxPaise: tax.toString(10),
        totalPaise: total.toString(10),
        lines: pricedLines,
      },
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
