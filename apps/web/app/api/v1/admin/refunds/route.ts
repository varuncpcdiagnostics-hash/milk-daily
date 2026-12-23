import { z } from 'zod';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { issuePaymentRefund } from '@/services/finance.service';

const refundSchema = z.object({
  paymentId: z.string().uuid(),
  amountPaise: z.coerce.number().int().positive(),
  reason: z.string().trim().min(3).max(240),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'finance.refund.approve');
    const body = refundSchema.parse(await req.json());

    const refund = await issuePaymentRefund({
      orgId: ctx.user.orgId,
      actorId: ctx.user.id,
      paymentId: body.paymentId,
      amountPaise: BigInt(body.amountPaise),
      reason: body.reason,
      requestId,
    });

    return ok(
      {
        id: refund.id,
        amountPaise: refund.amountPaise.toString(10),
        state: refund.state,
      },
      { status: 201, requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
