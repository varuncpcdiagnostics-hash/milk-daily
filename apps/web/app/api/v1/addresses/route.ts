import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const createAddressSchema = z.object({
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80).default('Chennai'),
  state: z.string().trim().min(2).max(80).default('Tamil Nadu'),
  pin: z.string().trim().regex(/^\d{6}$/),
  landmark: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(200).optional(),
  isDefault: z.boolean().default(true),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) return ok([], { requestId });
    const rows = await prisma.address.findMany({
      where: { customerId: ctx.user.customerId, active: true },
      include: { serviceArea: { select: { id: true, name: true, cutoffLocal: true, deliveryWindow: true } } },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return ok(rows, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');
    const body = createAddressSchema.parse(await req.json());

    const area = await prisma.serviceArea.findFirst({
      where: { orgId: ctx.user.orgId, pin: body.pin, status: 'ACTIVE' },
    });
    if (!area) throw new AppError(422, 'PIN_NOT_SERVICEABLE', 'error.validation');

    const created = await prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.address.updateMany({
          where: { customerId: ctx.user.customerId!, isDefault: true, active: true },
          data: { isDefault: false },
        });
      }
      return tx.address.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: ctx.user.customerId!,
          line1: body.line1,
          line2: body.line2 ?? null,
          city: body.city,
          state: body.state,
          pin: body.pin,
          landmark: body.landmark ?? null,
          notes: body.notes ?? null,
          serviceAreaId: area.id,
          isDefault: body.isDefault,
          active: true,
        },
      });
    });

    return ok(created, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
