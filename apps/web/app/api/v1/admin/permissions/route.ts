import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { getPermissionsCatalog } from '@/services/admin.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users.read');
    const permissions = await getPermissionsCatalog();
    return ok(permissions, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
