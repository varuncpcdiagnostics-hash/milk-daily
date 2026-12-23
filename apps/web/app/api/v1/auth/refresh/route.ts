import { cookies } from 'next/headers';
import { refreshTokenSchema } from '@milk/contracts';
import { attachSessionCookies, REFRESH_COOKIE_NAME } from '@/auth/cookies';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { refreshAuthSession } from '@/services/auth.service';

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const rawBody = await req.json().catch(() => ({}));
    const body = refreshTokenSchema.parse(rawBody);
    let token = body.refreshToken;
    if (!token) {
      const cookieStore = await cookies();
      token = cookieStore.get(REFRESH_COOKIE_NAME)?.value;
    }
    if (!token) {
      throw new AppError(401, 'REFRESH_TOKEN_REQUIRED', 'error.unauthorized');
    }

    const result = await refreshAuthSession(token);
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
