import { updateProfileSchema } from '@milk/contracts';
import { requireAuth } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { updateMyProfile } from '@/services/auth.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    return ok(ctx.user, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = updateProfileSchema.parse(await req.json());
    const updated = await updateMyProfile(ctx.user.id, body);
    return ok(updated, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
