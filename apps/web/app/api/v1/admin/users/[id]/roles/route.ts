import { assignRoleSchema } from '@milk/contracts';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { assignRoleToUser } from '@/services/admin.service';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = assignRoleSchema.parse(await req.json());
    requirePermission(ctx, 'roles.assign', body.hubId ?? null);
    const updated = await assignRoleToUser(ctx, id, body, requestId);
    return ok(updated, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
