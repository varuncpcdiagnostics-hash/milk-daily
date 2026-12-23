import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const putCartSchema = z.object({
  addressId: z.string().uuid().optional(),
  variantId: z.string().uuid(),
  qty: z.coerce.number().int().min(1).max(20),
  intent: z.enum(['ONE_TIME', 'SUBSCRIPTION']).default('ONE_TIME'),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) return ok(null, { requestId });
    const cart = await prisma.cart.findFirst({
      where: { customerId: ctx.user.customerId, state: 'ACTIVE' },
      include: { items: true },
    });
    return ok(cart, { requestId });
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

    const cart = await prisma.$transaction(async (tx) => {
      const addr = body.addressId
        ? await tx.address.findFirst({ where: { id: body.addressId, customerId: ctx.user.customerId! } })
        : await tx.address.findFirst({
            where: { customerId: ctx.user.customerId!, active: true },
            orderBy: { isDefault: 'desc' },
          });
      if (!addr) throw new AppError(422, 'ADDRESS_REQUIRED', 'error.validation');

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
      if (existingItem) {
        await tx.cartItem.update({ where: { id: existingItem.id }, data: { qty: body.qty } });
      } else {
        await tx.cartItem.create({
          data: { cartId: activeCart.id, variantId: body.variantId, qty: body.qty, intent: body.intent },
        });
      }

      return tx.cart.findUniqueOrThrow({ where: { id: activeCart.id }, include: { items: true } });
    });

    return ok(cart, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
