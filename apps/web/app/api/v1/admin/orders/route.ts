import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const postOrderSchema = z.union([
  z.object({
    orderId: z.string().uuid(),
    fulfillmentState: z.enum([
      'PLANNED',
      'LOCKED',
      'ALLOCATED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'PARTIAL',
      'FAILED',
      'CANCELLED',
    ]),
    reason: z.string().trim().min(2).max(200).default('Operations status update'),
  }),
  z.object({
    customerId: z.string().uuid(),
    variantId: z.string().uuid(),
    quantity: z.coerce.number().int().min(1).max(50).default(1),
    serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-12-25'),
  }),
]);

const patchOrderSchema = z.object({
  id: z.string().uuid(),
  fulfillmentState: z
    .enum(['PLANNED', 'LOCKED', 'ALLOCATED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'PARTIAL', 'FAILED', 'CANCELLED'])
    .optional(),
  paymentState: z
    .enum(['UNPAID', 'AUTHORIZED', 'PAID', 'PARTIALLY_PAID', 'FAILED', 'EXPIRED', 'REFUNDED', 'PARTIALLY_REFUNDED'])
    .optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'orders.read');

    const orders = await prisma.order.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        customer: { select: { name: true, customerNo: true } },
        hub: { select: { name: true } },
        items: {
          include: { variant: { select: { sku: true } } },
        },
      },
    });

    return ok(
      orders.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        serviceDate: o.serviceDate.toISOString().slice(0, 10),
        customerName: o.customer.name,
        customerNo: o.customer.customerNo,
        hubName: o.hub.name,
        fulfillmentState: o.fulfillmentState,
        paymentState: o.paymentState,
        totalPaise: o.totalPaise.toString(10),
        itemsSummary: o.items.map((i) => `${i.variant.sku} × ${i.requestedQty}`).join(', '),
      })),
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
    requirePermission(ctx, 'orders.write');
    const body = postOrderSchema.parse(await req.json());

    if ('orderId' in body) {
      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.order.findFirst({ where: { id: body.orderId, orgId: ctx.user.orgId } });
        if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'error.notFound');

        const res = await tx.order.update({
          where: { id: existing.id },
          data: { fulfillmentState: body.fulfillmentState },
        });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'order.state_changed',
          entityType: 'order',
          entityId: existing.id,
          beforeRedacted: { fulfillmentState: existing.fulfillmentState },
          afterRedacted: { fulfillmentState: body.fulfillmentState },
          requestId,
          reason: body.reason,
        });
        return res;
      });
      return ok({ id: updated.id, fulfillmentState: updated.fulfillmentState }, { requestId });
    }

    const created = await prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: { customerId: body.customerId, active: true },
        include: { serviceArea: true },
      });
      const hub = await tx.warehouse.findFirst({ where: { orgId: ctx.user.orgId, state: 'ACTIVE' } });
      const hubId = address?.serviceArea?.hubId ?? hub?.id;
      if (!address || !hubId) throw new AppError(400, 'ADDRESS_OR_HUB_MISSING', 'error.validation');

      const price = await tx.price.findFirst({
        where: { variantId: body.variantId, serviceAreaId: null },
        orderBy: { validFrom: 'desc' },
      });
      const unitPrice = price?.amountPaise ?? 3200n;
      const total = unitPrice * BigInt(body.quantity);
      const orderNo = `ORD-CHN-${Date.now().toString().slice(-6)}`;

      const order = await tx.order.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: body.customerId,
          addressId: address.id,
          hubId,
          serviceDate: new Date(body.serviceDate),
          groupingKey: `manual:${randomUUID()}`,
          orderNo,
          fulfillmentState: 'PLANNED',
          paymentState: 'UNPAID',
          subtotalPaise: total,
          totalPaise: total,
          items: {
            create: {
              variantId: body.variantId,
              serviceDate: new Date(body.serviceDate),
              sourceKey: `manual-item:${randomUUID()}`,
              requestedQty: body.quantity,
              unitPricePaise: unitPrice,
              totalPaise: total,
            },
          },
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'order.created',
        entityType: 'order',
        entityId: order.id,
        afterRedacted: { orderNo, totalPaise: total.toString(10) },
        requestId,
        reason: 'Created in admin portal',
      });
      return order;
    });

    return ok({ id: created.id, orderNo: created.orderNo }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'orders.write');
    const body = patchOrderSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({ where: { id: body.id, orgId: ctx.user.orgId } });
      if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'error.notFound');

      const res = await tx.order.update({
        where: { id: existing.id },
        data: {
          ...(body.fulfillmentState !== undefined ? { fulfillmentState: body.fulfillmentState } : {}),
          ...(body.paymentState !== undefined ? { paymentState: body.paymentState } : {}),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'order.updated',
        entityType: 'order',
        entityId: existing.id,
        afterRedacted: { fulfillmentState: res.fulfillmentState, paymentState: res.paymentState },
        requestId,
        reason: 'Updated in admin portal',
      });
      return res;
    });

    return ok({ id: updated.id }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'orders.write');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    const res = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, orgId: ctx.user.orgId },
        include: { delivery: true },
      });
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'error.notFound');

      if (order.delivery) {
        await tx.order.update({ where: { id: order.id }, data: { fulfillmentState: 'CANCELLED' } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'order.cancelled',
          entityType: 'order',
          entityId: order.id,
          requestId,
          reason: 'Cancelled (linked to delivery run)',
        });
        return { mode: 'cancelled' };
      }

      await tx.order.delete({ where: { id: order.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'order.deleted',
        entityType: 'order',
        entityId: order.id,
        requestId,
        reason: 'Deleted unplanned order',
      });
      return { mode: 'deleted' };
    });

    return ok(res, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
