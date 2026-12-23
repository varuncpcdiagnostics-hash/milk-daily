import { randomUUID } from 'node:crypto';
import { prisma, type Prisma } from '@milk/db';
import { computeLineTotalPaise, evaluateSubscriptionDay } from '@milk/domain';

export interface OrderGenerationSummary {
  hubId: string;
  serviceDate: string;
  processedSubscriptions: number;
  createdItems: number;
  skippedDuplicates: number;
  exceptionsCreated: number;
}

/**
 * FEFO allocation on RELEASED, unexpired stock batches within a hub inside a transaction.
 */
export async function reserveFefoStockTx(
  tx: Prisma.TransactionClient,
  params: {
    hubId: string;
    variantId: string;
    orderItemId: string;
    serviceDate: Date;
    quantity: number;
  }
): Promise<{ ok: true; allocations: Array<{ batchId: string; qty: number }> } | { ok: false; available: number }> {
  const balances = await tx.stockBalance.findMany({
    where: {
      hubId: params.hubId,
      batch: {
        variantId: params.variantId,
        qualityState: 'RELEASED',
        expiresOn: { gte: params.serviceDate },
      },
    },
    include: { batch: true },
    orderBy: [{ batch: { expiresOn: 'asc' } }, { batchId: 'asc' }],
  });

  const totalAvailable = balances.reduce((acc, b) => acc + Math.max(0, b.onHand - b.reserved), 0);
  if (totalAvailable < params.quantity) {
    return { ok: false, available: totalAvailable };
  }

  let remaining = params.quantity;
  const allocations: Array<{ batchId: string; qty: number }> = [];

  for (const bal of balances) {
    if (remaining <= 0) break;
    const avail = bal.onHand - bal.reserved;
    if (avail <= 0) continue;

    const take = Math.min(avail, remaining);
    const updated = await tx.stockBalance.updateMany({
      where: {
        id: bal.id,
        version: bal.version,
        onHand: { gte: bal.reserved + take },
      },
      data: {
        reserved: { increment: take },
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      throw new Error('CONCURRENT_STOCK_CONFLICT');
    }

    await tx.stockReservation.create({
      data: {
        orderItemId: params.orderItemId,
        hubId: params.hubId,
        batchId: bal.batchId,
        qty: take,
        state: 'ACTIVE',
        expiryAt: new Date(params.serviceDate.getTime() + 48 * 60 * 60 * 1000),
      },
    });

    await tx.stockMovement.create({
      data: {
        hubId: params.hubId,
        batchId: bal.batchId,
        type: 'RESERVE',
        deltaOnHand: 0,
        deltaReserved: take,
        referenceType: 'ORDER_ITEM',
        referenceId: params.orderItemId,
        sourceKey: `reserve:${params.orderItemId}:${bal.batchId}`,
        reason: 'FEFO order reservation',
      },
    });

    allocations.push({ batchId: bal.batchId, qty: take });
    remaining -= take;
  }

  return { ok: true, allocations };
}

/**
 * Reliable order generation following Section 10 pseudocode:
 * - Deterministic sourceKey ("sub:" + sub.id + ":" + serviceDate)
 * - Grouping key per (customer, address, hub, serviceDate)
 * - Atomic FEFO stock + prepaid wallet reservation; rolls back holds on shortage/funds exception
 */
export async function generateOrdersForHubDate(params: {
  orgId: string;
  hubId: string;
  serviceDate: string; // YYYY-MM-DD
}): Promise<OrderGenerationSummary> {
  const serviceDateObj = new Date(`${params.serviceDate}T00:00:00.000Z`);
  const scopeKey = `${params.hubId}:${params.serviceDate}`;

  await prisma.jobRun.upsert({
    where: { jobName_scopeKey: { jobName: 'daily_order_generation', scopeKey } },
    update: { status: 'RUNNING', attempts: { increment: 1 }, startedAt: new Date(), errorRedacted: null },
    create: { jobName: 'daily_order_generation', scopeKey, status: 'RUNNING' },
  });

  const subs = await prisma.subscription.findMany({
    where: {
      orgId: params.orgId,
      state: 'ACTIVE',
      address: { active: true, serviceArea: { hubId: params.hubId, status: 'ACTIVE' } },
    },
    include: {
      customer: true,
      address: { include: { serviceArea: true } },
      variant: {
        include: {
          prices: {
            where: {
              validFrom: { lte: serviceDateObj },
              OR: [{ validUntil: null }, { validUntil: { gte: serviceDateObj } }],
            },
            include: { taxCategory: true },
            orderBy: [{ serviceAreaId: 'desc' }, { validFrom: 'desc' }],
          },
        },
      },
      schedules: {
        where: {
          effectiveFrom: { lte: serviceDateObj },
          OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: serviceDateObj } }],
        },
        orderBy: { effectiveFrom: 'desc' },
        take: 1,
      },
      pauses: {
        where: {
          fromDate: { lte: serviceDateObj },
          toDate: { gte: serviceDateObj },
        },
      },
      overrides: {
        where: { serviceDate: serviceDateObj },
      },
    },
  });

  let createdItems = 0;
  let skippedDuplicates = 0;
  let exceptionsCreated = 0;

  for (const sub of subs) {
    const sched = sub.schedules[0];
    if (!sched) continue;

    const evalRes = evaluateSubscriptionDay({
      serviceDate: params.serviceDate,
      startDate: sub.startDate.toISOString().slice(0, 10),
      endDate: sub.endDate ? sub.endDate.toISOString().slice(0, 10) : null,
      frequency: sched.frequency,
      anchorDate: sched.anchorDate.toISOString().slice(0, 10),
      weekdays: sched.weekdays,
      baseQuantity: sched.quantity,
      isCancelledOrInvalid: sub.state !== 'ACTIVE',
      isPaused: sub.pauses.length > 0,
      overrideQuantity: sub.overrides[0]?.quantity ?? null,
    });

    if (!evalRes.eligible || evalRes.effectiveQuantity <= 0) {
      continue;
    }

    const sourceKey = `sub:${sub.id}:${params.serviceDate}`;
    const existingItem = await prisma.orderItem.findUnique({ where: { sourceKey } });
    if (existingItem) {
      skippedDuplicates += 1;
      continue;
    }

    const areaPrice = sub.variant.prices.find((p) => p.serviceAreaId === sub.address.serviceAreaId);
    const basePrice = sub.variant.prices.find((p) => p.serviceAreaId === null);
    const activePrice = areaPrice ?? basePrice;
    if (!activePrice) continue;

    const line = computeLineTotalPaise({
      unitPricePaise: activePrice.amountPaise,
      quantity: evalRes.effectiveQuantity,
      taxRateBps: activePrice.taxCategory.rateBps,
    });

    const groupingKey = `${sub.customerId}:${sub.addressId}:${params.hubId}:${params.serviceDate}`;

    const outcome = await prisma.$transaction(async (tx) => {
      const doubleCheck = await tx.orderItem.findUnique({ where: { sourceKey } });
      if (doubleCheck) return 'DUPLICATE' as const;

      let order = await tx.order.findUnique({ where: { groupingKey } });
      if (!order) {
        order = await tx.order.create({
          data: {
            orgId: params.orgId,
            customerId: sub.customerId,
            addressId: sub.addressId,
            hubId: params.hubId,
            serviceDate: serviceDateObj,
            groupingKey,
            orderNo: `ORD-${params.serviceDate.replace(/-/g, '')}-${randomUUID().slice(0, 6).toUpperCase()}`,
            fulfillmentState: 'LOCKED',
            paymentState: 'UNPAID',
          },
        });
      }

      const item = await tx.orderItem.create({
        data: {
          orderId: order.id,
          variantId: sub.variantId,
          subscriptionId: sub.id,
          serviceDate: serviceDateObj,
          sourceKey,
          requestedQty: evalRes.effectiveQuantity,
          unitPricePaise: activePrice.amountPaise,
          taxPaise: line.taxPaise,
          totalPaise: line.totalPaise,
        },
      });

      // Check prepaid wallet funds atomically
      if (sub.billingMode === 'PREPAID') {
        const wallet = await tx.wallet.findUnique({ where: { customerId: sub.customerId } });
        const availablePaise = wallet ? wallet.balancePaise - wallet.reservedPaise : 0n;
        if (!wallet || availablePaise < line.totalPaise) {
          await tx.orderException.create({
            data: {
              orderId: order.id,
              orderItemId: item.id,
              type: 'INSUFFICIENT_WALLET',
              status: 'OPEN',
              notes: `Required ${line.totalPaise.toString()} paise, available ${availablePaise.toString()}`,
            },
          });
          await tx.outboxEvent.upsert({
            where: { dedupeKey: `low-wallet:${order.id}:${item.id}` },
            update: {},
            create: {
              aggregateType: 'order',
              aggregateId: order.id,
              kind: 'notification.low_wallet',
              payload: { customerId: sub.customerId, orderId: order.id },
              dedupeKey: `low-wallet:${order.id}:${item.id}`,
            },
          });
          return 'EXCEPTION' as const;
        }

        const wRes = await tx.wallet.updateMany({
          where: {
            id: wallet.id,
            version: wallet.version,
          },
          data: {
            reservedPaise: { increment: line.totalPaise },
            version: { increment: 1 },
          },
        });
        if (wRes.count !== 1) throw new Error('CONCURRENT_WALLET_CONFLICT');

        await tx.walletLedger.create({
          data: {
            walletId: wallet.id,
            type: 'RESERVE',
            deltaBalance: 0n,
            deltaReserved: line.totalPaise,
            sourceKey: `wallet-res:${item.id}`,
            referenceType: 'ORDER_ITEM',
            referenceId: item.id,
          },
        });
      }

      // Reserve FEFO stock
      const stockRes = await reserveFefoStockTx(tx, {
        hubId: params.hubId,
        variantId: sub.variantId,
        orderItemId: item.id,
        serviceDate: serviceDateObj,
        quantity: evalRes.effectiveQuantity,
      });

      if (!stockRes.ok) {
        // Roll back wallet reservation if stock is unavailable (no partial holds)
        if (sub.billingMode === 'PREPAID') {
          const w = await tx.wallet.findUniqueOrThrow({ where: { customerId: sub.customerId } });
          await tx.wallet.update({
            where: { id: w.id },
            data: { reservedPaise: { decrement: line.totalPaise }, version: { increment: 1 } },
          });
          await tx.walletLedger.create({
            data: {
              walletId: w.id,
              type: 'RELEASE',
              deltaBalance: 0n,
              deltaReserved: -line.totalPaise,
              sourceKey: `wallet-rel-short:${item.id}`,
              referenceType: 'ORDER_ITEM',
              referenceId: item.id,
            },
          });
        }
        await tx.orderException.create({
          data: {
            orderId: order.id,
            orderItemId: item.id,
            type: 'INSUFFICIENT_STOCK',
            status: 'OPEN',
            notes: `Requested ${evalRes.effectiveQuantity}, available ${stockRes.available}`,
          },
        });
        return 'EXCEPTION' as const;
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          fulfillmentState: 'ALLOCATED',
          paymentState: sub.billingMode === 'PREPAID' ? 'AUTHORIZED' : 'UNPAID',
          subtotalPaise: { increment: line.subtotalPaise },
          taxPaise: { increment: line.taxPaise },
          totalPaise: { increment: line.totalPaise },
        },
      });

      await tx.outboxEvent.upsert({
        where: { dedupeKey: `order-allocated:${order.id}:${item.id}` },
        update: {},
        create: {
          aggregateType: 'order',
          aggregateId: order.id,
          kind: 'order.allocated',
          payload: { orderId: order.id, customerId: sub.customerId, serviceDate: params.serviceDate },
          dedupeKey: `order-allocated:${order.id}:${item.id}`,
        },
      });

      return 'CREATED' as const;
    });

    if (outcome === 'CREATED') createdItems += 1;
    else if (outcome === 'DUPLICATE') skippedDuplicates += 1;
    else exceptionsCreated += 1;
  }

  await prisma.jobRun.update({
    where: { jobName_scopeKey: { jobName: 'daily_order_generation', scopeKey } },
    data: { status: 'COMPLETED', finishedAt: new Date() },
  });

  return {
    hubId: params.hubId,
    serviceDate: params.serviceDate,
    processedSubscriptions: subs.length,
    createdItems,
    skippedDuplicates,
    exceptionsCreated,
  };
}
