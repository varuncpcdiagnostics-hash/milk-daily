import { z } from 'zod';
import type { Locale } from '@milk/contracts';
import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const putCartSchema = z.object({
  addressId: z.string().uuid().optional(),
  pin: z.string().trim().regex(/^\d{6}$/).optional(),
  addressLine1: z.string().trim().min(3).max(200).optional(),
  variantId: z.string().uuid(),
  qty: z.coerce.number().int().min(0).max(20).optional(),
  delta: z.coerce.number().int().min(-20).max(20).optional(),
  intent: z.enum(['ONE_TIME', 'SUBSCRIPTION']).default('ONE_TIME'),
});

async function serializeCart(cartId: string, locale: Locale) {
  const cart = await prisma.cart.findUnique({
    where: { id: cartId },
    include: { items: { orderBy: { id: 'asc' } } },
  });
  if (!cart) return null;

  const variantIds = Array.from(new Set(cart.items.map((i) => i.variantId)));
  if (variantIds.length === 0) {
    return { id: cart.id, addressId: cart.addressId, state: cart.state, items: [] };
  }

  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds } },
    include: {
      product: { include: { translations: { where: { locale } } } },
      prices: { where: { serviceAreaId: null }, orderBy: { validFrom: 'desc' }, take: 1 },
    },
  });
  const variantMap = new Map(variants.map((v) => [v.id, v]));

  return {
    id: cart.id,
    addressId: cart.addressId,
    state: cart.state,
    items: cart.items.map((item) => {
      const v = variantMap.get(item.variantId);
      return {
        id: item.id,
        variantId: item.variantId,
        qty: item.qty,
        intent: item.intent,
        sku: v?.sku,
        packSize: v?.packSize,
        unit: v?.unit,
        productName: v?.product.translations[0]?.name ?? v?.sku ?? 'Dairy Item',
        pricePaise: (v?.prices[0]?.amountPaise ?? 0n).toString(10),
      };
    }),
  };
}

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) return ok(null, { requestId });
    const cart = await prisma.cart.findFirst({
      where: { customerId: ctx.user.customerId, state: 'ACTIVE' },
      select: { id: true },
    });
    if (!cart) return ok(null, { requestId });
    return ok(await serializeCart(cart.id, ctx.user.locale), { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PUT(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');
    const body = putCartSchema.parse(await req.json());

    const cartId = await prisma.$transaction(async (tx) => {
      let addr = body.addressId
        ? await tx.address.findFirst({ where: { id: body.addressId, customerId: ctx.user.customerId! } })
        : await tx.address.findFirst({
            where: { customerId: ctx.user.customerId!, active: true },
            orderBy: { isDefault: 'desc' },
          });

      if (!addr) {
        const targetPin = body.pin ?? '600024';
        const area = await tx.serviceArea.findFirst({
          where: { orgId: ctx.user.orgId, pin: targetPin, status: 'ACTIVE' },
        });
        if (!area) throw new AppError(422, 'PIN_NOT_SERVICEABLE', 'error.validation');

        addr = await tx.address.create({
          data: {
            orgId: ctx.user.orgId,
            customerId: ctx.user.customerId!,
            line1: body.addressLine1 ?? 'Chennai Pilot Delivery Address',
            city: 'Chennai',
            state: 'Tamil Nadu',
            pin: targetPin,
            serviceAreaId: area.id,
            isDefault: true,
            active: true,
          },
        });
      }

      let activeCart = await tx.cart.findFirst({
        where: { customerId: ctx.user.customerId!, addressId: addr.id, state: 'ACTIVE' },
      });
      if (!activeCart) {
        activeCart = await tx.cart.create({
          data: {
            customerId: ctx.user.customerId!,
            addressId: addr.id,
            state: 'ACTIVE',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }

      const existingItem = await tx.cartItem.findFirst({
        where: { cartId: activeCart.id, variantId: body.variantId, intent: body.intent },
      });

      const nextQty =
        body.qty !== undefined
          ? body.qty
          : Math.max(0, Math.min(20, (existingItem?.qty ?? 0) + (body.delta ?? 1)));

      if (nextQty <= 0) {
        if (existingItem) {
          await tx.cartItem.delete({ where: { id: existingItem.id } });
        }
      } else if (existingItem) {
        await tx.cartItem.update({ where: { id: existingItem.id }, data: { qty: nextQty } });
      } else {
        await tx.cartItem.create({
          data: { cartId: activeCart.id, variantId: body.variantId, qty: nextQty, intent: body.intent },
        });
      }

      return activeCart.id;
    });

    return ok(await serializeCart(cartId, ctx.user.locale), { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');
    await prisma.cart.updateMany({
      where: { customerId: ctx.user.customerId, state: 'ACTIVE' },
      data: { state: 'ABANDONED' },
    });
    return ok({ cleared: true }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
