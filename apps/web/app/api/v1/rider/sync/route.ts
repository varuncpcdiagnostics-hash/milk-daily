import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { confirmDeliveryStop } from '@/services/delivery.service';

const syncSchema = z.object({
  operations: z.array(
    z.object({
      operationId: z.string().min(8).max(128),
      eventType: z.enum(['CONFIRM_DELIVERY', 'BOTTLE_RETURN', 'CASH_COLLECTION']),
      deliveryId: z.string().uuid(),
      deviceAt: z.string().datetime(),
      payload: z.record(z.unknown()),
    })
  ),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'delivery.execute');
    const body = syncSchema.parse(await req.json());

    const results: Array<{ operationId: string; status: 'APPLIED' | 'IDEMPOTENT' | 'CONFLICT'; error?: string }> = [];

    for (const op of body.operations) {
      try {
        if (op.eventType === 'CONFIRM_DELIVERY') {
          const p = op.payload as {
            manifestVersion?: number;
            status: 'DELIVERED' | 'PARTIAL' | 'FAILED';
            notes?: string;
            items: Array<{ orderItemId: string; deliveredQty: number; failedQty: number; reason?: string }>;
          };
          const res = await confirmDeliveryStop({
            actorUserId: ctx.user.id,
            deliveryId: op.deliveryId,
            operationId: op.operationId,
            manifestVersion: p.manifestVersion,
            deviceAt: op.deviceAt,
            status: p.status,
            items: p.items,
            notes: p.notes,
          });
          results.push({ operationId: op.operationId, status: res.idempotent ? 'IDEMPOTENT' : 'APPLIED' });
        } else if (op.eventType === 'CASH_COLLECTION') {
          const existing = await prisma.cashCollection.findUnique({ where: { operationId: op.operationId } });
          if (existing) {
            results.push({ operationId: op.operationId, status: 'IDEMPOTENT' });
            continue;
          }
          const delivery = await prisma.delivery.findUnique({
            where: { id: op.deliveryId },
            include: { run: { include: { agent: true } }, order: true },
          });
          if (!delivery || delivery.run.agent?.userId !== ctx.user.id) {
            throw new AppError(409, 'RIDER_REASSIGNED', 'error.conflict');
          }
          const p = op.payload as { amountPaise: string; receiptNo: string };
          await prisma.cashCollection.create({
            data: {
              deliveryId: delivery.id,
              customerId: delivery.order.customerId,
              operationId: op.operationId,
              amountPaise: BigInt(p.amountPaise),
              receiptNo: p.receiptNo,
              collectorId: ctx.user.id,
            },
          });
          results.push({ operationId: op.operationId, status: 'APPLIED' });
        } else {
          const existing = await prisma.deliveryEvent.findUnique({ where: { operationId: op.operationId } });
          if (existing) {
            results.push({ operationId: op.operationId, status: 'IDEMPOTENT' });
            continue;
          }
          const delivery = await prisma.delivery.findUnique({
            where: { id: op.deliveryId },
            include: { order: true },
          });
          if (!delivery) throw new AppError(404, 'DELIVERY_NOT_FOUND', 'error.notFound');
          const p = op.payload as { variantId: string; qtyDelta: number };
          await prisma.$transaction(async (tx) => {
            await tx.bottleTransaction.create({
              data: {
                customerId: delivery.order.customerId,
                deliveryId: delivery.id,
                variantId: p.variantId,
                qtyDelta: p.qtyDelta,
                reference: op.operationId,
              },
            });
            await tx.deliveryEvent.create({
              data: {
                deliveryId: delivery.id,
                operationId: op.operationId,
                actorId: ctx.user.id,
                eventType: 'BOTTLE_RETURN',
                payloadJson: p,
                deviceAt: new Date(op.deviceAt),
              },
            });
          });
          results.push({ operationId: op.operationId, status: 'APPLIED' });
        }
      } catch (err) {
        results.push({
          operationId: op.operationId,
          status: 'CONFLICT',
          error: err instanceof Error ? err.message : 'Conflict',
        });
      }
    }

    return ok({ results }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
