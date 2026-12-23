import { z } from 'zod';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { createCustomerPaymentIntent } from '@/services/finance.service';

const intentSchema = z.object({
  amountPaise: z.coerce.number().int().min(100).max(5000000),
  orderId: z.string().uuid().optional(),
  invoiceId: z.string().uuid().optional(),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');
    const body = intentSchema.parse(await req.json());

    const intent = await createCustomerPaymentIntent({
      orgId: ctx.user.orgId,
      customerId: ctx.user.customerId,
      amountPaise: BigInt(body.amountPaise),
      orderId: body.orderId,
      invoiceId: body.invoiceId,
    });

    return ok(intent, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
