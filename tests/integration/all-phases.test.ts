import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '@milk/db';
import { generateOrdersForHubDate } from '@/services/orderGeneration.service';
import { hashPassword } from '@/auth/crypto';
import { POST as otpRequestPost } from '../../apps/web/app/api/v1/auth/otp/request/route';
import { POST as otpVerifyPost } from '../../apps/web/app/api/v1/auth/otp/verify/route';
import { POST as staffLoginPost } from '../../apps/web/app/api/v1/auth/staff/login/route';
import { PUT as cartPut } from '../../apps/web/app/api/v1/cart/route';
import { POST as quotePost } from '../../apps/web/app/api/v1/checkout/quote/route';
import { POST as confirmCheckoutPost } from '../../apps/web/app/api/v1/checkout/confirm/route';
import { POST as paymentIntentPost } from '../../apps/web/app/api/v1/payments/intents/route';
import { POST as razorpayWebhookPost } from '../../apps/web/app/api/v1/webhooks/razorpay/route';
import { POST as refundPost } from '../../apps/web/app/api/v1/admin/refunds/route';
import { POST as referralsPost, GET as referralsGet } from '../../apps/web/app/api/v1/referrals/route';
import { POST as confirmDeliveryPost } from '../../apps/web/app/api/v1/rider/deliveries/[id]/confirm/route';
import { POST as riderSyncPost } from '../../apps/web/app/api/v1/rider/sync/route';

const cleanupIds: {
  orderIds: string[];
  subIds: string[];
  batchIds: string[];
  hubIds: string[];
  customerIds: string[];
  userIds: string[];
  serviceAreaIds: string[];
  routeIds: string[];
} = {
  orderIds: [],
  subIds: [],
  batchIds: [],
  hubIds: [],
  customerIds: [],
  userIds: [],
  serviceAreaIds: [],
  routeIds: [],
};

afterAll(async () => {
  const extraOrders = await prisma.order.findMany({
    where: {
      OR: [
        { customerId: { in: cleanupIds.customerIds } },
        { hubId: { in: cleanupIds.hubIds } },
      ],
    },
    select: { id: true },
  });
  const allOrderIds = Array.from(new Set([...cleanupIds.orderIds, ...extraOrders.map((o) => o.id)]));

  // Clean up test records safely in reverse dependency order
  for (const orderId of allOrderIds) {
    const deliveries = await prisma.delivery.findMany({ where: { orderId }, select: { id: true } });
    const deliveryIds = deliveries.map((d) => d.id);
    if (deliveryIds.length > 0) {
      await prisma.deliveryEvent.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
      await prisma.deliveryItem.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
      await prisma.delivery.deleteMany({ where: { id: { in: deliveryIds } } });
    }
    const items = await prisma.orderItem.findMany({ where: { orderId }, select: { id: true } });
    const itemIds = items.map((i) => i.id);
    if (itemIds.length > 0) {
      await prisma.stockReservation.deleteMany({ where: { orderItemId: { in: itemIds } } });
    }
    await prisma.orderException.deleteMany({ where: { orderId } });
    await prisma.orderItem.deleteMany({ where: { orderId } });
    await prisma.order.deleteMany({ where: { id: orderId } });
  }
  for (const routeId of cleanupIds.routeIds) {
    await prisma.routeRun.deleteMany({ where: { routeId } });
    await prisma.route.deleteMany({ where: { id: routeId } });
  }
  for (const subId of cleanupIds.subIds) {
    await prisma.subscriptionSchedule.deleteMany({ where: { subscriptionId: subId } });
    await prisma.subscription.deleteMany({ where: { id: subId } });
  }
  for (const batchId of cleanupIds.batchIds) {
    await prisma.stockMovement.deleteMany({ where: { batchId } });
    await prisma.stockBalance.deleteMany({ where: { batchId } });
    await prisma.stockBatch.deleteMany({ where: { id: batchId } });
  }
  for (const saId of cleanupIds.serviceAreaIds) {
    await prisma.address.deleteMany({ where: { serviceAreaId: saId } });
    await prisma.serviceArea.deleteMany({ where: { id: saId } });
  }
  for (const userId of cleanupIds.userIds) {
    await prisma.userRole.deleteMany({ where: { userId } });
  }
  for (const hubId of cleanupIds.hubIds) {
    await prisma.deliveryAgent.deleteMany({ where: { hubId } });
    await prisma.warehouse.deleteMany({ where: { id: hubId } });
  }
  for (const customerId of cleanupIds.customerIds) {
    const wallets = await prisma.wallet.findMany({ where: { customerId }, select: { id: true } });
    const walletIds = wallets.map((w) => w.id);
    if (walletIds.length > 0) {
      await prisma.walletLedger.deleteMany({ where: { walletId: { in: walletIds } } });
      await prisma.wallet.deleteMany({ where: { id: { in: walletIds } } });
    }
    const payments = await prisma.payment.findMany({ where: { customerId }, select: { id: true } });
    const paymentIds = payments.map((p) => p.id);
    if (paymentIds.length > 0) {
      await prisma.refund.deleteMany({ where: { paymentId: { in: paymentIds } } });
    }
    await prisma.payment.deleteMany({ where: { customerId } });
    await prisma.quote.deleteMany({ where: { customerId } });
    await prisma.cart.deleteMany({ where: { customerId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
  }
  for (const userId of cleanupIds.userIds) {
    await prisma.user.deleteMany({ where: { id: userId } }).catch(() => null);
  }
  await prisma.$disconnect();
});

describe('Phases 2-8 Section 12 Acceptance Criteria Integration', () => {
  it('enforces FEFO split-batch allocation, excludes quarantined/expired lots, maintains cron idempotency, and settles delivery safely', async () => {
    const org = await prisma.organization.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { orgId: org.id, active: true },
      include: { prices: true },
    });
    const supplier = await prisma.supplier.findFirstOrThrow({ where: { orgId: org.id } });
    const riderRole = await prisma.role.findFirstOrThrow({
      where: { orgId: org.id, code: 'DELIVERY_PARTNER' },
    });

    const suffix = randomUUID().slice(0, 6).toUpperCase();
    const serviceDate = '2027-01-02';
    const serviceDateObj = new Date(`${serviceDate}T00:00:00.000Z`);

    // Create isolated test hub, service area, customer, and wallet
    const hub = await prisma.warehouse.create({
      data: {
        orgId: org.id,
        code: `THB-${suffix}`,
        name: `Test Hub ${suffix}`,
        address: '10 Test Hub Dairy Road, Chennai',
        state: 'ACTIVE',
      },
    });
    cleanupIds.hubIds.push(hub.id);

    const area = await prisma.serviceArea.create({
      data: {
        orgId: org.id,
        hubId: hub.id,
        name: `Zone ${suffix}`,
        pin: '600099',
        cutoffLocal: '21:00',
        deliveryWindow: '05:30-07:30',
        status: 'ACTIVE',
      },
    });
    cleanupIds.serviceAreaIds.push(area.id);

    const customerUser = await prisma.user.create({
      data: {
        orgId: org.id,
        phoneE164: `+919899${Math.floor(100000 + Math.random() * 899999)}`,
        name: `Test Cust ${suffix}`,
        locale: 'en',
        status: 'ACTIVE',
      },
    });
    cleanupIds.userIds.push(customerUser.id);

    const customer = await prisma.customer.create({
      data: {
        orgId: org.id,
        userId: customerUser.id,
        customerNo: `TCUST-${suffix}`,
        name: `Test Cust ${suffix}`,
        billingMode: 'PREPAID',
        status: 'ACTIVE',
      },
    });
    cleanupIds.customerIds.push(customer.id);

    await prisma.wallet.create({
      data: {
        customerId: customer.id,
        balancePaise: 500000n,
        reservedPaise: 0n,
      },
    });

    const address = await prisma.address.create({
      data: {
        orgId: org.id,
        customerId: customer.id,
        line1: '42 Test Dairy Lane',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pin: '600099',
        serviceAreaId: area.id,
        isDefault: true,
        active: true,
      },
    });

    const sub = await prisma.subscription.create({
      data: {
        orgId: org.id,
        customerId: customer.id,
        addressId: address.id,
        variantId: variant.id,
        state: 'ACTIVE',
        startDate: new Date('2027-01-01T00:00:00.000Z'),
        billingMode: 'PREPAID',
        schedules: {
          create: {
            effectiveFrom: new Date('2027-01-01T00:00:00.000Z'),
            frequency: 'DAILY',
            anchorDate: new Date('2027-01-01T00:00:00.000Z'),
            weekdays: [],
            quantity: 5,
          },
        },
      },
    });
    cleanupIds.subIds.push(sub.id);

    // 4 batches: QUARANTINED (must skip), EXPIRED (must skip), RELEASED earliest (qty 3), RELEASED later (qty 10)
    const quarantinedBatch = await prisma.stockBatch.create({
      data: {
        orgId: org.id,
        variantId: variant.id,
        supplierId: supplier.id,
        lotNo: `LOT-Q-${suffix}`,
        manufacturedOn: new Date('2027-01-01'),
        expiresOn: new Date('2027-01-03'),
        qualityState: 'QUARANTINED',
        costPaise: 2000n,
      },
    });
    const expiredBatch = await prisma.stockBatch.create({
      data: {
        orgId: org.id,
        variantId: variant.id,
        supplierId: supplier.id,
        lotNo: `LOT-EXP-${suffix}`,
        manufacturedOn: new Date('2026-12-01'),
        expiresOn: new Date('2026-12-20'),
        qualityState: 'RELEASED',
        costPaise: 2000n,
      },
    });
    const fefoFirstBatch = await prisma.stockBatch.create({
      data: {
        orgId: org.id,
        variantId: variant.id,
        supplierId: supplier.id,
        lotNo: `LOT-F1-${suffix}`,
        manufacturedOn: new Date('2027-01-01'),
        expiresOn: new Date('2027-01-05'),
        qualityState: 'RELEASED',
        costPaise: 2000n,
      },
    });
    const fefoSecondBatch = await prisma.stockBatch.create({
      data: {
        orgId: org.id,
        variantId: variant.id,
        supplierId: supplier.id,
        lotNo: `LOT-F2-${suffix}`,
        manufacturedOn: new Date('2027-01-01'),
        expiresOn: new Date('2027-01-12'),
        qualityState: 'RELEASED',
        costPaise: 2000n,
      },
    });
    cleanupIds.batchIds.push(quarantinedBatch.id, expiredBatch.id, fefoFirstBatch.id, fefoSecondBatch.id);

    await prisma.stockBalance.createMany({
      data: [
        { hubId: hub.id, batchId: quarantinedBatch.id, onHand: 10, reserved: 0 },
        { hubId: hub.id, batchId: expiredBatch.id, onHand: 10, reserved: 0 },
        { hubId: hub.id, batchId: fefoFirstBatch.id, onHand: 3, reserved: 0 },
        { hubId: hub.id, batchId: fefoSecondBatch.id, onHand: 10, reserved: 0 },
      ],
    });

    // Run generator twice: 1st creates 1 allocated item, 2nd skips duplicate cleanly
    const run1 = await generateOrdersForHubDate({ orgId: org.id, hubId: hub.id, serviceDate });
    const run2 = await generateOrdersForHubDate({ orgId: org.id, hubId: hub.id, serviceDate });

    expect(run1.createdItems).toBe(1);
    expect(run1.exceptionsCreated).toBe(0);
    expect(run2.createdItems).toBe(0);
    expect(run2.skippedDuplicates).toBe(1);

    const order = await prisma.order.findFirstOrThrow({
      where: { hubId: hub.id, serviceDate: serviceDateObj },
      include: { items: true },
    });
    cleanupIds.orderIds.push(order.id);
    expect(order.fulfillmentState).toBe('ALLOCATED');
    expect(order.items).toHaveLength(1);

    const reservations = await prisma.stockReservation.findMany({
      where: { orderItemId: order.items[0]!.id },
      orderBy: { qty: 'asc' },
    });
    expect(reservations).toHaveLength(2);
    expect(reservations.map((r) => ({ batchId: r.batchId, qty: r.qty }))).toEqual([
      { batchId: fefoSecondBatch.id, qty: 2 },
      { batchId: fefoFirstBatch.id, qty: 3 },
    ]);

    // Delivery confirmation: block reassigned/unauthorized rider (409), accept assigned rider, verify sync idempotency
    const route = await prisma.route.create({
      data: { orgId: org.id, hubId: hub.id, code: `RT-${suffix}`, name: `Test Route ${suffix}` },
    });
    cleanupIds.routeIds.push(route.id);

    const riderPass = 'PilotRider!2026';
    const riderHash = await hashPassword(riderPass);

    const assignedRiderUser = await prisma.user.create({
      data: {
        orgId: org.id,
        phoneE164: `+919888${Math.floor(100000 + Math.random() * 899999)}`,
        staffCode: `rider_${suffix.toLowerCase()}`,
        name: 'Assigned Rider',
        passwordHash: riderHash,
        status: 'ACTIVE',
        userRoles: { create: { roleId: riderRole.id, hubId: hub.id } },
      },
    });
    const wrongRiderUser = await prisma.user.create({
      data: {
        orgId: org.id,
        phoneE164: `+919877${Math.floor(100000 + Math.random() * 899999)}`,
        staffCode: `wrong_${suffix.toLowerCase()}`,
        name: 'Wrong Rider',
        passwordHash: riderHash,
        status: 'ACTIVE',
        userRoles: { create: { roleId: riderRole.id, hubId: hub.id } },
      },
    });
    cleanupIds.userIds.push(assignedRiderUser.id, wrongRiderUser.id);

    const assignedAgent = await prisma.deliveryAgent.create({
      data: {
        userId: assignedRiderUser.id,
        hubId: hub.id,
        employeeCode: `EMP-${suffix}`,
        state: 'ACTIVE',
      },
    });
    const routeRun = await prisma.routeRun.create({
      data: {
        routeId: route.id,
        agentId: assignedAgent.id,
        serviceDate: serviceDateObj,
        runNo: `TRUN-${suffix}`,
        state: 'DISPATCHED',
        manifestVersion: 1,
      },
    });
    const delivery = await prisma.delivery.create({
      data: {
        runId: routeRun.id,
        orderId: order.id,
        stopSequence: 1,
        state: 'OUT_FOR_DELIVERY',
      },
    });

    const wrongLogin = await (
      await staffLoginPost(
        new Request('http://localhost:3000/api/v1/auth/staff/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: wrongRiderUser.staffCode, password: riderPass }),
        })
      )
    ).json();

    const assignedLogin = await (
      await staffLoginPost(
        new Request('http://localhost:3000/api/v1/auth/staff/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: assignedRiderUser.staffCode, password: riderPass }),
        })
      )
    ).json();

    const opId = `op-confirm-${suffix}`;
    const blockedRes = await confirmDeliveryPost(
      new Request(`http://localhost:3000/api/v1/rider/deliveries/${delivery.id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${wrongLogin.data.accessToken}`,
        },
        body: JSON.stringify({
          operationId: `op-wrong-${suffix}`,
          manifestVersion: 1,
          deviceAt: new Date().toISOString(),
          status: 'DELIVERED',
          items: [{ orderItemId: order.items[0]!.id, deliveredQty: 5, failedQty: 0 }],
        }),
      }),
      { params: Promise.resolve({ id: delivery.id }) }
    );
    expect(blockedRes.status).toBe(409);

    const confirmRes = await confirmDeliveryPost(
      new Request(`http://localhost:3000/api/v1/rider/deliveries/${delivery.id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${assignedLogin.data.accessToken}`,
        },
        body: JSON.stringify({
          operationId: opId,
          manifestVersion: 1,
          deviceAt: new Date().toISOString(),
          status: 'DELIVERED',
          items: [{ orderItemId: order.items[0]!.id, deliveredQty: 5, failedQty: 0 }],
        }),
      }),
      { params: Promise.resolve({ id: delivery.id }) }
    );
    expect(confirmRes.status).toBe(200);

    // Offline replay via batch sync with same operationId -> IDEMPOTENT (no double charge)
    const replayRes = await riderSyncPost(
      new Request('http://localhost:3000/api/v1/rider/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${assignedLogin.data.accessToken}`,
        },
        body: JSON.stringify({
          operations: [
            {
              operationId: opId,
              eventType: 'CONFIRM_DELIVERY',
              deliveryId: delivery.id,
              deviceAt: new Date().toISOString(),
              payload: {
                manifestVersion: 1,
                status: 'DELIVERED',
                items: [{ orderItemId: order.items[0]!.id, deliveredQty: 5, failedQty: 0 }],
              },
            },
          ],
        }),
      })
    );
    expect(replayRes.status).toBe(200);
    const replayJson = await replayRes.json();
    expect(replayJson.data.results[0].status).toBe('IDEMPOTENT');

    // Verify FEFO balances settled & prepaid wallet captured once
    const bal1 = await prisma.stockBalance.findUniqueOrThrow({
      where: { hubId_batchId: { hubId: hub.id, batchId: fefoFirstBatch.id } },
    });
    const bal2 = await prisma.stockBalance.findUniqueOrThrow({
      where: { hubId_batchId: { hubId: hub.id, batchId: fefoSecondBatch.id } },
    });
    expect(bal1.onHand).toBe(0);
    expect(bal1.reserved).toBe(0);
    expect(bal2.onHand).toBe(8);
    expect(bal2.reserved).toBe(0);

    const settledWallet = await prisma.wallet.findUniqueOrThrow({ where: { customerId: customer.id } });
    expect(settledWallet.reservedPaise).toBe(0n);
    expect(settledWallet.balancePaise).toBeLessThan(500000n);
  });

  it('rolls back holds and logs exceptions on insufficient stock and insufficient wallet', async () => {
    const org = await prisma.organization.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    const variant = await prisma.productVariant.findFirstOrThrow({ where: { orgId: org.id, active: true } });
    const suffix = randomUUID().slice(0, 6).toUpperCase();
    const serviceDate = '2027-01-03';

    const hub = await prisma.warehouse.create({
      data: {
        orgId: org.id,
        code: `SHB-${suffix}`,
        name: `Shortage Hub ${suffix}`,
        address: '20 Shortage Dairy Ave, Chennai',
        state: 'ACTIVE',
      },
    });
    cleanupIds.hubIds.push(hub.id);

    const area = await prisma.serviceArea.create({
      data: { orgId: org.id, hubId: hub.id, name: `Short Zone ${suffix}`, pin: '600098', status: 'ACTIVE' },
    });
    cleanupIds.serviceAreaIds.push(area.id);

    // Rich customer with 0 stock -> INSUFFICIENT_STOCK + wallet hold rolled back
    const custUser = await prisma.user.create({
      data: { orgId: org.id, phoneE164: `+919866${Math.floor(100000 + Math.random() * 899999)}`, status: 'ACTIVE' },
    });
    cleanupIds.userIds.push(custUser.id);

    const cust = await prisma.customer.create({
      data: { orgId: org.id, userId: custUser.id, customerNo: `SCUST-${suffix}`, name: 'Rich NoStock', billingMode: 'PREPAID' },
    });
    cleanupIds.customerIds.push(cust.id);
    await prisma.wallet.create({ data: { customerId: cust.id, balancePaise: 100000n, reservedPaise: 0n } });

    const addr = await prisma.address.create({
      data: {
        orgId: org.id,
        customerId: cust.id,
        line1: '10 Shortage St',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pin: '600098',
        serviceAreaId: area.id,
        active: true,
      },
    });
    const sub = await prisma.subscription.create({
      data: {
        orgId: org.id,
        customerId: cust.id,
        addressId: addr.id,
        variantId: variant.id,
        state: 'ACTIVE',
        startDate: new Date('2027-01-01'),
        billingMode: 'PREPAID',
        schedules: {
          create: { effectiveFrom: new Date('2027-01-01'), frequency: 'DAILY', anchorDate: new Date('2027-01-01'), weekdays: [], quantity: 2 },
        },
      },
    });
    cleanupIds.subIds.push(sub.id);

    const gen = await generateOrdersForHubDate({ orgId: org.id, hubId: hub.id, serviceDate });
    expect(gen.exceptionsCreated).toBe(1);

    const createdOrder = await prisma.order.findFirstOrThrow({ where: { hubId: hub.id } });
    cleanupIds.orderIds.push(createdOrder.id);

    const walletAfter = await prisma.wallet.findUniqueOrThrow({ where: { customerId: cust.id } });
    expect(walletAfter.reservedPaise).toBe(0n);

    const ex = await prisma.orderException.findFirstOrThrow({ where: { orderId: createdOrder.id } });
    expect(ex.type).toBe('INSUFFICIENT_STOCK');

    // Low wallet customer -> INSUFFICIENT_WALLET exception + OutboxEvent + 0 reserved
    const lowUser = await prisma.user.create({
      data: { orgId: org.id, phoneE164: `+919855${Math.floor(100000 + Math.random() * 899999)}`, status: 'ACTIVE' },
    });
    cleanupIds.userIds.push(lowUser.id);
    const lowCust = await prisma.customer.create({
      data: { orgId: org.id, userId: lowUser.id, customerNo: `LCUST-${suffix}`, name: 'Low Wallet', billingMode: 'PREPAID' },
    });
    cleanupIds.customerIds.push(lowCust.id);
    await prisma.wallet.create({ data: { customerId: lowCust.id, balancePaise: 100n, reservedPaise: 0n } });
    const lowAddr = await prisma.address.create({
      data: {
        orgId: org.id,
        customerId: lowCust.id,
        line1: '11 Low Funds St',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pin: '600098',
        serviceAreaId: area.id,
        active: true,
      },
    });
    const lowSub = await prisma.subscription.create({
      data: {
        orgId: org.id,
        customerId: lowCust.id,
        addressId: lowAddr.id,
        variantId: variant.id,
        state: 'ACTIVE',
        startDate: new Date('2027-01-01'),
        billingMode: 'PREPAID',
        schedules: {
          create: { effectiveFrom: new Date('2027-01-01'), frequency: 'DAILY', anchorDate: new Date('2027-01-01'), weekdays: [], quantity: 2 },
        },
      },
    });
    cleanupIds.subIds.push(lowSub.id);

    const gen2 = await generateOrdersForHubDate({ orgId: org.id, hubId: hub.id, serviceDate: '2027-01-04' });
    expect(gen2.exceptionsCreated).toBe(2);
    const lowOrder = await prisma.order.findFirstOrThrow({ where: { customerId: lowCust.id } });
    cleanupIds.orderIds.push(lowOrder.id);
    const walletEx = await prisma.orderException.findFirstOrThrow({ where: { orderId: lowOrder.id } });
    expect(walletEx.type).toBe('INSUFFICIENT_WALLET');
    const outboxEv = await prisma.outboxEvent.findFirst({ where: { aggregateId: lowOrder.id, kind: 'notification.low_wallet' } });
    expect(outboxEv).not.toBeNull();
  });

  it('deduplicates Razorpay webhooks, blocks over-refunds (422), enforces idempotent checkout, and blocks self-referral', async () => {
    const reqOtp = await (
      await otpRequestPost(
        new Request('http://localhost:3000/api/v1/auth/otp/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: '+919000000101', purpose: 'CUSTOMER_LOGIN' }),
        })
      )
    ).json();
    const custSession = await (
      await otpVerifyPost(
        new Request('http://localhost:3000/api/v1/auth/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ challengeId: reqOtp.data.challengeId, code: '123456' }),
        })
      )
    ).json();
    const custToken = custSession.data.accessToken as string;

    // 1. Self-referral rejected with 422
    const myRef = await (
      await referralsGet(new Request('http://localhost:3000/api/v1/referrals', { headers: { Authorization: `Bearer ${custToken}` } }))
    ).json();
    const selfRefRes = await referralsPost(
      new Request('http://localhost:3000/api/v1/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
        body: JSON.stringify({ code: myRef.data.referralCode }),
      })
    );
    expect(selfRefRes.status).toBe(422);

    // 2. Payment intent + webhook replay deduplication
    const intentRes = await paymentIntentPost(
      new Request('http://localhost:3000/api/v1/payments/intents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
        body: JSON.stringify({ amountPaise: 5000 }),
      })
    );
    expect(intentRes.status).toBe(201);
    const intentJson = await intentRes.json();

    const eventId = `evt_${randomUUID().slice(0, 12)}`;
    const whBody = JSON.stringify({
      eventId,
      event: 'payment.captured',
      providerOrderId: intentJson.data.providerOrderId,
      providerPaymentId: `pay_${randomUUID().slice(0, 10)}`,
    });
    const wh1 = await (
      await razorpayWebhookPost(
        new Request('http://localhost:3000/api/v1/webhooks/razorpay', { method: 'POST', body: whBody })
      )
    ).json();
    const wh2 = await (
      await razorpayWebhookPost(
        new Request('http://localhost:3000/api/v1/webhooks/razorpay', { method: 'POST', body: whBody })
      )
    ).json();
    expect(wh1.data.deduplicated).toBe(false);
    expect(wh2.data.deduplicated).toBe(true);

    // 3. Over-refund rejection (422)
    const adminLogin = await (
      await staffLoginPost(
        new Request('http://localhost:3000/api/v1/auth/staff/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'admin', password: 'admin123' }),
        })
      )
    ).json();

    const rfOk = await refundPost(
      new Request('http://localhost:3000/api/v1/admin/refunds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminLogin.data.accessToken}` },
        body: JSON.stringify({ paymentId: intentJson.data.paymentId, amountPaise: 3000, reason: 'Partial goodwill refund' }),
      })
    );
    expect(rfOk.status).toBe(201);

    const rfOver = await refundPost(
      new Request('http://localhost:3000/api/v1/admin/refunds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminLogin.data.accessToken}` },
        body: JSON.stringify({ paymentId: intentJson.data.paymentId, amountPaise: 3000, reason: 'Exceeds 5000 cap' }),
      })
    );
    expect(rfOver.status).toBe(422);

    // 4. Cart -> Quote -> Confirm idempotency key
    const variant = await prisma.productVariant.findFirstOrThrow({ where: { active: true } });
    const putCartRes = await cartPut(
      new Request('http://localhost:3000/api/v1/cart', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
        body: JSON.stringify({ variantId: variant.id, qty: 1, intent: 'ONE_TIME' }),
      })
    );
    expect(putCartRes.status).toBe(200);

    const quoteRes = await quotePost(
      new Request('http://localhost:3000/api/v1/checkout/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
        body: JSON.stringify({ couponCode: 'MORNING10' }),
      })
    );
    expect(quoteRes.status).toBe(200);
    const quoteJson = await quoteRes.json();

    const idemp = `chk-${randomUUID()}`;
    const confirmBody = JSON.stringify({ quoteId: quoteJson.data.quoteId, paymentMode: 'PREPAID' });
    const c1 = await (
      await confirmCheckoutPost(
        new Request('http://localhost:3000/api/v1/checkout/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemp, Authorization: `Bearer ${custToken}` },
          body: confirmBody,
        })
      )
    ).json();
    const c2 = await (
      await confirmCheckoutPost(
        new Request('http://localhost:3000/api/v1/checkout/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemp, Authorization: `Bearer ${custToken}` },
          body: confirmBody,
        })
      )
    ).json();
    expect(c1.data.orderId).toBe(c2.data.orderId);
    cleanupIds.orderIds.push(c1.data.orderId);
  });
});
