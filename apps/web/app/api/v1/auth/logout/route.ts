import { clearSessionCookies } from '@/auth/cookies';
import { getAuthContextOptional } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { logoutSession } from '@/services/auth.service';

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await getAuthContextOptional(req).catch(() => null);
    if (ctx) {
      await logoutSession(ctx.sessionId);
    }
    const res = ok({ loggedOut: true }, { requestId });
    clearSessionCookies(res);
    return res;
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
