import { otpRequestSchema } from '@milk/contracts';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { requestCustomerOtp } from '@/services/auth.service';

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const body = otpRequestSchema.parse(await req.json());
    const result = await requestCustomerOtp(body);
    return ok(result, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
