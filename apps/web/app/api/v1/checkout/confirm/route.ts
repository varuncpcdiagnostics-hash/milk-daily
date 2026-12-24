import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const confirmSchema = z.object({
  quoteId: z.string().uuid(),
  paymentMode: z.enum(['PREPAID', 'GATEWAY', 'COD']).default('COD'),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');

    const rawBody = await req.text();
    const idempKey = req.headers.get('idempotency-key');
    const body = confirmSchema.parse(JSON.parse(rawBody));
    const reqHash = createHash('sha256').update(rawBody).digest('hex');

    if (idempKey) {
      const existing = await prisma.idempotencyKey.findUnique({
        where: { actorScope_key: { actorScope: ctx.user.id, key: idempKey } },
      });
      if (existing) {
        if (existing.requestHash !== reqHash) {
          throw new AppError(409, 'IDEMPOTENCY_HASH_MISMATCH', 'error.conflict');
        }
        return ok(existing.responseJson, { status: existing.statusCode, requestId });
      }
    }

    const order = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findFirst({
        where: { id: body.quoteId, customerId: ctx.user.customerId! },
      });
      if (!quote || quote.state !== 'OPEN' || quote.expiresAt <= new Date()) {
        throw new AppError(409, 'QUOTE_EXPIRED_OR_CONSUMED', 'error.conflict');
      }

      const address = await tx.address.findUniqueOrThrow({
        where: { id: quote.addressId },
        include: { serviceArea: true },
      });
      if (!address.serviceArea) throw new AppError(422, 'UNSERVICEABLE', 'error.validation');

      const totals = quote.totalsJson as {
        subtotalPaise: string;
        discountPaise: string;
        taxPaise: string;
        totalPaise: string;
        nextEligibleDate: string;
        lines: Array<{ variantId: string; qty: number; unitPricePaise: string; totalPaise: string }>;
      };

      const totalPaise = BigInt(totals.totalPaise);
      if (body.paymentMode === 'PREPAID') {
        const wallet = await tx.wallet.findUnique({ where: { customerId: ctx.user.customerId! } });
        const avail = wallet ? wallet.balancePaise - wallet.reservedPaise : 0n;
        if (!wallet || avail < totalPaise) {
          throw new AppError(422, 'INSUFFICIENT_WALLET_BALANCE', 'error.validation');
        }
        await tx.wallet.update({
          where: { id: wallet.id },
          data: { reservedPaise: { increment: totalPaise }, version: { increment: 1 } },
        });
      }

      await tx.quote.update({ where: { id: quote.id }, data: { state: 'CONSUMED' } });
      const serviceDateObj = new Date(`${totals.nextEligibleDate}T00:00:00.000Z`);
      const orderNo = `ORD-${totals.nextEligibleDate.replace(/-/g, '')}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const created = await tx.order.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: ctx.user.customerId!,
          addressId: address.id,
          hubId: address.serviceArea.hubId,
          serviceDate: serviceDateObj,
          groupingKey: `onetime:${quote.id}`,
          orderNo,
          fulfillmentState: 'PLANNED',
          paymentState: body.paymentMode === 'PREPAID' ? 'AUTHORIZED' : 'UNPAID',
          subtotalPaise: BigInt(totals.subtotalPaise),
          discountPaise: BigInt(totals.discountPaise),
          taxPaise: BigInt(totals.taxPaise),
          totalPaise,
          items: {
            create: totals.lines.map((l) => ({
              variantId: l.variantId,
              serviceDate: serviceDateObj,
              sourceKey: `quote:${quote.id}:${l.variantId}`,
              requestedQty: l.qty,
              unitPricePaise: BigInt(l.unitPricePaise),
              totalPaise: BigInt(l.totalPaise),
            })),
          },
        },
      });

      await tx.cart.updateMany({
        where: { customerId: ctx.user.customerId!, state: 'ACTIVE' },
        data: { state: 'CHECKED_OUT' },
      });

      const responseData = {
        orderId: created.id,
        orderNo: created.orderNo,
        serviceDate: totals.nextEligibleDate,
        paymentMode: body.paymentMode,
        totalPaise: totalPaise.toString(10),
      };

      if (idempKey) {
        await tx.idempotencyKey.create({
          data: {
            actorScope: ctx.user.id,
            key: idempKey,
            requestHash: reqHash,
            responseJson: responseData,
            statusCode: 201,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }

      return responseData;
    });

    return ok(order, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
