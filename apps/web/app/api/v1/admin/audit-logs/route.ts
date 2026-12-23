import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { getAdminAuditLogs } from '@/services/admin.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'audit.read');
    const logs = await getAdminAuditLogs(ctx);
    return ok(logs, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
