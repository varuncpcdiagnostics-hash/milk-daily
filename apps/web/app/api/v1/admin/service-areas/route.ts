import { createServiceAreaSchema } from '@milk/contracts';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { createAdminServiceArea, getAdminServiceAreas } from '@/services/admin.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'service_areas.read');
    const areas = await getAdminServiceAreas(ctx);
    return ok(areas, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = createServiceAreaSchema.parse(await req.json());
    requirePermission(ctx, 'service_areas.write', body.hubId);
    const area = await createAdminServiceArea(ctx, body, requestId);
    return ok(area, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
