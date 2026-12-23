import { prisma } from '@milk/db';
import { AppError } from '@/http/responses';

export async function confirmDeliveryStop(params: {
  actorUserId: string;
  deliveryId: string;
  operationId: string;
  manifestVersion?: number;
  deviceAt: string;
  status: 'DELIVERED' | 'PARTIAL' | 'FAILED';
  items: Array<{ orderItemId: string; deliveredQty: number; failedQty: number; reason?: string }>;
  notes?: string;
}) {
  // 1. Offline/online idempotency check
  const existingEvent = await prisma.deliveryEvent.findUnique({
    where: { operationId: params.operationId },
  });
  if (existingEvent) {
    const delivery = await prisma.delivery.findUniqueOrThrow({ where: { id: params.deliveryId } });
    return { idempotent: true, state: delivery.state, operationId: params.operationId };
  }

  return prisma.$transaction(async (tx) => {
    const delivery = await tx.delivery.findUnique({
      where: { id: params.deliveryId },
      include: {
        run: { include: { agent: true } },
        order: { include: { items: true, customer: true } },
      },
    });
    if (!delivery) throw new AppError(404, 'DELIVERY_NOT_FOUND', 'error.notFound');

    // Enforce rider ownership (reassigned rider blocked)
    if (!delivery.run.agent || delivery.run.agent.userId !== params.actorUserId) {
      throw new AppError(409, 'RIDER_REASSIGNED_OR_UNAUTHORIZED', 'error.conflict');
    }
    if (
      params.manifestVersion !== undefined &&
      params.manifestVersion !== delivery.run.manifestVersion
    ) {
      throw new AppError(409, 'STALE_MANIFEST_VERSION', 'error.conflict');
    }

    let settledAmountPaise = 0n;
    let totalReservedForOrderPaise = 0n;

    for (const lineInput of params.items) {
      const orderItem = delivery.order.items.find((i) => i.id === lineInput.orderItemId);
      if (!orderItem) throw new AppError(400, 'ORDER_ITEM_MISMATCH', 'error.validation');
      if (lineInput.deliveredQty + lineInput.failedQty > orderItem.requestedQty) {
        throw new AppError(422, 'QTY_EXCEEDS_REQUESTED', 'error.validation');
      }

      await tx.deliveryItem.upsert({
        where: {
          deliveryId_orderItemId: { deliveryId: delivery.id, orderItemId: orderItem.id },
        },
        update: {
          deliveredQty: lineInput.deliveredQty,
          failedQty: lineInput.failedQty,
          reason: lineInput.reason ?? null,
        },
        create: {
          deliveryId: delivery.id,
          orderItemId: orderItem.id,
          deliveredQty: lineInput.deliveredQty,
          failedQty: lineInput.failedQty,
          reason: lineInput.reason ?? null,
        },
      });

      await tx.orderItem.update({
        where: { id: orderItem.id },
        data: { deliveredQty: lineInput.deliveredQty },
      });

      // Consume FEFO stock reservations for deliveredQty and release remaining
      const reservations = await tx.stockReservation.findMany({
        where: { orderItemId: orderItem.id, state: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      });

      let remainingToConsume = lineInput.deliveredQty;
      for (const res of reservations) {
        const consumeQty = Math.min(res.qty, remainingToConsume);
        const releaseQty = res.qty - consumeQty;
        remainingToConsume -= consumeQty;

        await tx.stockReservation.update({
          where: { id: res.id },
          data: { state: consumeQty > 0 ? 'CONSUMED' : 'RELEASED' },
        });

        await tx.stockBalance.update({
          where: { hubId_batchId: { hubId: res.hubId, batchId: res.batchId } },
          data: {
            onHand: { decrement: consumeQty },
            reserved: { decrement: res.qty },
            version: { increment: 1 },
          },
        });

        if (consumeQty > 0) {
          await tx.stockMovement.create({
            data: {
              hubId: res.hubId,
              batchId: res.batchId,
              type: 'ISSUE',
              deltaOnHand: -consumeQty,
              deltaReserved: -consumeQty,
              referenceType: 'DELIVERY',
              referenceId: delivery.id,
              sourceKey: `issue:${delivery.id}:${res.id}`,
              reason: 'Delivered to customer',
            },
          });
        }
        if (releaseQty > 0) {
          await tx.stockMovement.create({
            data: {
              hubId: res.hubId,
              batchId: res.batchId,
              type: 'RELEASE',
              deltaOnHand: 0,
              deltaReserved: -releaseQty,
              referenceType: 'DELIVERY',
              referenceId: delivery.id,
              sourceKey: `release:${delivery.id}:${res.id}`,
              reason: 'Undelivered qty released',
            },
          });
        }
      }

      const deliveredSubtotal = orderItem.unitPricePaise * BigInt(lineInput.deliveredQty);
      settledAmountPaise += deliveredSubtotal;
      totalReservedForOrderPaise += orderItem.totalPaise;
    }

    // Settle prepaid wallet reservation
    if (delivery.order.customer.billingMode === 'PREPAID' && totalReservedForOrderPaise > 0n) {
      const wallet = await tx.wallet.findUnique({ where: { customerId: delivery.order.customerId } });
      if (wallet) {
        const releaseDelta =
          wallet.reservedPaise >= totalReservedForOrderPaise
            ? totalReservedForOrderPaise
            : wallet.reservedPaise;
        await tx.wallet.update({
          where: { id: wallet.id },
          data: {
            balancePaise: { decrement: settledAmountPaise },
            reservedPaise: { decrement: releaseDelta },
            version: { increment: 1 },
          },
        });
        await tx.walletLedger.create({
          data: {
            walletId: wallet.id,
            type: 'CAPTURE',
            deltaBalance: -settledAmountPaise,
            deltaReserved: -releaseDelta,
            sourceKey: `settle:${delivery.id}:${params.operationId}`,
            referenceType: 'DELIVERY',
            referenceId: delivery.id,
          },
        });
      }
    }

    await tx.delivery.update({
      where: { id: delivery.id },
      data: {
        state: params.status,
        completedAt: new Date(),
        ...(params.status === 'FAILED' ? { failureCode: params.notes ?? 'FAILED' } : {}),
      },
    });

    await tx.order.update({
      where: { id: delivery.orderId },
      data: {
        fulfillmentState: params.status,
        paymentState:
          params.status === 'DELIVERED'
            ? 'PAID'
            : params.status === 'PARTIAL'
              ? 'PARTIALLY_PAID'
              : 'UNPAID',
      },
    });

    await tx.deliveryEvent.create({
      data: {
        deliveryId: delivery.id,
        operationId: params.operationId,
        actorId: params.actorUserId,
        eventType: 'CONFIRM_DELIVERY',
        payloadJson: params,
        deviceAt: new Date(params.deviceAt),
      },
    });

    return { idempotent: false, state: params.status, operationId: params.operationId };
  });
}
