import { randomUUID } from 'node:crypto';
import { getServerEnv } from '@/env';
import { AppError } from '@/http/responses';

export interface GatewayOrderRequest {
  amountPaise: bigint;
  currency: 'INR';
  receiptRef: string;
}

export interface GatewayOrderResult {
  provider: 'mock' | 'razorpay';
  providerOrderId: string;
  amountPaise: string;
  currency: 'INR';
}

export async function createGatewayOrder(input: GatewayOrderRequest): Promise<GatewayOrderResult> {
  const env = getServerEnv();
  if (env.PAYMENT_PROVIDER === 'mock') {
    return {
      provider: 'mock',
      providerOrderId: `mock_order_${randomUUID().slice(0, 12)}`,
      amountPaise: input.amountPaise.toString(10),
      currency: input.currency,
    };
  }
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(503, 'PAYMENT_UNCONFIGURED', 'error.generic');
  }
  throw new AppError(503, 'PAYMENT_LIVE_REQUIRES_APPROVAL', 'error.generic');
}
