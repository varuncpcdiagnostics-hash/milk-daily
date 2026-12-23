import { createAdminUserSchema } from '@milk/contracts';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { createStaffOrAdminUser, getAdminUsers } from '@/services/admin.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users.read');
    const users = await getAdminUsers(ctx);
    return ok(users, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = createAdminUserSchema.parse(await req.json());
    requirePermission(ctx, 'users.write', body.hubId ?? null);
    requirePermission(ctx, 'roles.assign', body.hubId ?? null);
    const user = await createStaffOrAdminUser(ctx, body, requestId);
    return ok(user, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
