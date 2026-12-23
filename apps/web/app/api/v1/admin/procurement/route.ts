import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const createPoSchema = z.object({
  supplierId: z.string().uuid(),
  hubId: z.string().uuid(),
  variantId: z.string().uuid(),
  orderedQty: z.coerce.number().int().positive(),
  unitCostPaise: z.coerce.number().int().nonnegative(),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'procurement.read');

    const [suppliers, purchaseOrders, hubs, variants] = await Promise.all([
      prisma.supplier.findMany({ where: { orgId: ctx.user.orgId }, orderBy: { name: 'asc' } }),
      prisma.purchaseOrder.findMany({
        where: { orgId: ctx.user.orgId },
        orderBy: { createdAt: 'desc' },
        include: {
          supplier: { select: { name: true, supplierCode: true } },
          hub: { select: { name: true } },
          items: { include: { variant: { select: { sku: true } } } },
        },
      }),
      prisma.warehouse.findMany({ where: { orgId: ctx.user.orgId, state: 'ACTIVE' } }),
      prisma.productVariant.findMany({ where: { orgId: ctx.user.orgId, active: true } }),
    ]);

    return ok(
      {
        suppliers,
        hubs,
        variants,
        purchaseOrders: purchaseOrders.map((po) => ({
          id: po.id,
          poNo: po.poNo,
          supplierName: po.supplier.name,
          hubName: po.hub.name,
          state: po.state,
          expectedDate: po.expectedDate.toISOString().slice(0, 10),
          totalPaise: po.totalPaise.toString(10),
          itemsSummary: po.items.map((i) => `${i.variant.sku} (${i.receivedQty}/${i.orderedQty})`).join(', '),
        })),
      },
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'procurement.write');
    const body = createPoSchema.parse(await req.json());

    const po = await prisma.$transaction(async (tx) => {
      const total = BigInt(body.orderedQty) * BigInt(body.unitCostPaise);
      const poNo = `PO-CHN-${Date.now().toString().slice(-6)}`;
      const created = await tx.purchaseOrder.create({
        data: {
          orgId: ctx.user.orgId,
          supplierId: body.supplierId,
          hubId: body.hubId,
          poNo,
          state: 'SUBMITTED',
          totalPaise: total,
          expectedDate: new Date(body.expectedDate),
          items: {
            create: {
              variantId: body.variantId,
              orderedQty: body.orderedQty,
              unitCostPaise: BigInt(body.unitCostPaise),
            },
          },
        },
      });

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'purchase_order.created',
        entityType: 'purchase_order',
        entityId: created.id,
        afterRedacted: { poNo, totalPaise: total.toString(10) },
        requestId,
        reason: 'Procurement PO created',
      });
      return created;
    });

    return ok({ id: po.id, poNo: po.poNo }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
