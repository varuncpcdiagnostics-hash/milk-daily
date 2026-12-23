import { otpVerifySchema } from '@milk/contracts';
import { attachSessionCookies } from '@/auth/cookies';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { verifyCustomerOtp } from '@/services/auth.service';

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const body = otpVerifySchema.parse(await req.json());
    const result = await verifyCustomerOtp(body);
    const res = ok(
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresAt: result.expiresAt,
      },
      { requestId }
    );
    attachSessionCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      accessExpiresAt: new Date(result.expiresAt),
      refreshExpiresAt: result.refreshExpiresAt,
    });
    return res;
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
