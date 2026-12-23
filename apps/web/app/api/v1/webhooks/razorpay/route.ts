import { z } from 'zod';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { processRazorpayWebhook } from '@/services/finance.service';

const webhookSchema = z.object({
  eventId: z.string().min(3),
  event: z.string().min(3),
  providerOrderId: z.string().min(3),
  providerPaymentId: z.string().min(3),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const rawBody = await req.text();
    const body = webhookSchema.parse(JSON.parse(rawBody));
    const sig = req.headers.get('x-razorpay-signature');

    const res = await processRazorpayWebhook({
      rawBody,
      signatureHeader: sig,
      eventId: body.eventId,
      eventType: body.event,
      providerOrderId: body.providerOrderId,
      providerPaymentId: body.providerPaymentId,
    });

    return ok(res, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
