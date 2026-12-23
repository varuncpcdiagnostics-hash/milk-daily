import { z } from 'zod';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { confirmDeliveryStop } from '@/services/delivery.service';

const confirmSchema = z.object({
  operationId: z.string().min(8).max(128),
  manifestVersion: z.number().int().optional(),
  deviceAt: z.string().datetime(),
  status: z.enum(['DELIVERED', 'PARTIAL', 'FAILED']),
  notes: z.string().max(300).optional(),
  items: z.array(
    z.object({
      orderItemId: z.string().uuid(),
      deliveredQty: z.coerce.number().int().min(0),
      failedQty: z.coerce.number().int().min(0),
      reason: z.string().max(120).optional(),
    })
  ),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'delivery.execute');
    const { id } = await context.params;
    const body = confirmSchema.parse(await req.json());

    const result = await confirmDeliveryStop({
      actorUserId: ctx.user.id,
      deliveryId: id,
      operationId: body.operationId,
      manifestVersion: body.manifestVersion,
      deviceAt: body.deviceAt,
      status: body.status,
      items: body.items,
      notes: body.notes,
    });

    return ok(result, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
