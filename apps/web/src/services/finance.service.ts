import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { prisma } from '@milk/db';
import { getServerEnv } from '@/env';
import { AppError } from '@/http/responses';
import { createGatewayOrder } from '@/providers/payment';
import { writeAuditLog } from './audit.service';

export async function createCustomerPaymentIntent(params: {
  orgId: string;
  customerId: string;
  amountPaise: bigint;
  orderId?: string;
  invoiceId?: string;
}) {
  const gateway = await createGatewayOrder({
    amountPaise: params.amountPaise,
    currency: 'INR',
    receiptRef: params.orderId ?? params.invoiceId ?? `wallet_${params.customerId.slice(0, 8)}`,
  });

  const payment = await prisma.payment.create({
    data: {
      orgId: params.orgId,
      customerId: params.customerId,
      orderId: params.orderId ?? null,
      invoiceId: params.invoiceId ?? null,
      provider: gateway.provider,
      providerOrderId: gateway.providerOrderId,
      amountPaise: params.amountPaise,
      currency: 'INR',
      state: 'CREATED',
    },
  });

  return {
    paymentId: payment.id,
    provider: gateway.provider,
    providerOrderId: payment.providerOrderId,
    amountPaise: payment.amountPaise.toString(10),
    currency: 'INR',
  };
}

export async function processRazorpayWebhook(params: {
  rawBody: string;
  signatureHeader: string | null;
  eventId: string;
  providerOrderId: string;
  providerPaymentId: string;
  eventType: string;
}) {
  const env = getServerEnv();
  if (env.PAYMENT_PROVIDER !== 'mock') {
    if (!env.RAZORPAY_WEBHOOK_SECRET || !params.signatureHeader) {
      throw new AppError(401, 'WEBHOOK_SIGNATURE_MISSING', 'error.unauthorized');
    }
    const expected = createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(params.rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(params.signatureHeader, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppError(401, 'WEBHOOK_SIGNATURE_INVALID', 'error.unauthorized');
    }
  }

  const digest = createHash('sha256').update(params.rawBody).digest('hex');

  return prisma.$transaction(async (tx) => {
    const existingWebhook = await tx.paymentWebhook.findUnique({
      where: { provider_eventId: { provider: 'razorpay', eventId: params.eventId } },
    });
    if (existingWebhook) {
      return { deduplicated: true, eventId: params.eventId };
    }

    await tx.paymentWebhook.create({
      data: {
        provider: 'razorpay',
        eventId: params.eventId,
        payloadDigest: digest,
        processedAt: new Date(),
        status: 'PROCESSED',
      },
    });

    if (params.eventType === 'payment.captured') {
      const payment = await tx.payment.findUnique({
        where: { providerOrderId: params.providerOrderId },
      });
      if (payment && payment.state !== 'CAPTURED') {
        await tx.payment.update({
          where: { id: payment.id },
          data: { state: 'CAPTURED', providerPaymentId: params.providerPaymentId },
        });

        // Credit prepaid wallet if not tied to invoice
        if (!payment.invoiceId) {
          const wallet = await tx.wallet.upsert({
            where: { customerId: payment.customerId },
            update: { balancePaise: { increment: payment.amountPaise }, version: { increment: 1 } },
            create: { customerId: payment.customerId, balancePaise: payment.amountPaise, reservedPaise: 0n },
          });
          await tx.walletLedger.create({
            data: {
              walletId: wallet.id,
              type: 'RECHARGE',
              deltaBalance: payment.amountPaise,
              deltaReserved: 0n,
              sourceKey: `capture:${payment.id}`,
              referenceType: 'PAYMENT',
              referenceId: payment.id,
            },
          });
        }
      }
    }

    return { deduplicated: false, eventId: params.eventId };
  });
}

export async function issuePaymentRefund(params: {
  orgId: string;
  actorId: string;
  paymentId: string;
  amountPaise: bigint;
  reason: string;
  requestId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id: params.paymentId, orgId: params.orgId },
    });
    if (!payment || payment.state !== 'CAPTURED') {
      throw new AppError(422, 'PAYMENT_NOT_REFUNDABLE', 'error.validation');
    }

    const priorRefunds = await tx.refund.findMany({ where: { paymentId: payment.id } });
    const refundedSoFar = priorRefunds.reduce((acc, r) => acc + r.amountPaise, 0n);
    if (refundedSoFar + params.amountPaise > payment.amountPaise) {
      throw new AppError(
        422,
        'OVER_REFUND_BLOCKED',
        'error.validation',
        'Cumulative refunds cannot exceed captured payment amount'
      );
    }

    const refund = await tx.refund.create({
      data: {
        orgId: params.orgId,
        paymentId: payment.id,
        orderId: payment.orderId,
        amountPaise: params.amountPaise,
        reason: params.reason,
        state: 'CONFIRMED',
        providerRef: `mock_rfnd_${randomUUID().slice(0, 12)}`,
        approvedBy: params.actorId,
      },
    });

    await writeAuditLog(tx, {
      orgId: params.orgId,
      actorId: params.actorId,
      action: 'refund.approved',
      entityType: 'refund',
      entityId: refund.id,
      afterRedacted: { paymentId: payment.id, amountPaise: params.amountPaise.toString(10) },
      requestId: params.requestId,
      reason: params.reason,
    });

    return refund;
  });
}
