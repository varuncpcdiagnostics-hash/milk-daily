import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const postInventorySchema = z.union([
  z.object({
    balanceId: z.string().uuid(),
    deltaOnHand: z.coerce.number().int().min(-10000).max(10000),
    reason: z.string().trim().min(3).max(200),
  }),
  z.object({
    hubId: z.string().uuid(),
    batchId: z.string().uuid(),
    onHand: z.coerce.number().int().min(0).max(100000),
  }),
]);

const patchInventorySchema = z.object({
  id: z.string().uuid(),
  targetOnHand: z.coerce.number().int().min(0).max(100000),
  reason: z.string().trim().min(2).max(200).default('Physical stock count update'),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'inventory.read');

    const [balances, movements, hubs, batches] = await Promise.all([
      prisma.stockBalance.findMany({
        where: { hub: { orgId: ctx.user.orgId } },
        orderBy: [{ batch: { expiresOn: 'asc' } }],
        include: {
          hub: { select: { id: true, name: true, code: true } },
          batch: {
            include: { variant: { select: { sku: true, packSize: true, unit: true } } },
          },
        },
      }),
      prisma.stockMovement.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
      prisma.warehouse.findMany({ where: { orgId: ctx.user.orgId, state: 'ACTIVE' }, select: { id: true, name: true } }),
      prisma.stockBatch.findMany({
        where: { orgId: ctx.user.orgId },
        include: { variant: { select: { sku: true } } },
      }),
    ]);

    return ok(
      {
        hubs,
        batches: batches.map((b) => ({ id: b.id, lotNo: b.lotNo, sku: b.variant.sku })),
        balances: balances.map((b) => ({
          id: b.id,
          hubId: b.hubId,
          hubName: b.hub.name,
          lotNo: b.batch.lotNo,
          sku: b.batch.variant.sku,
          qualityState: b.batch.qualityState,
          expiresOn: b.batch.expiresOn.toISOString().slice(0, 10),
          onHand: b.onHand,
          reserved: b.reserved,
          available: b.onHand - b.reserved,
        })),
        movements,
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
    const body = postInventorySchema.parse(await req.json());

    if ('balanceId' in body) {
      const balance = await prisma.stockBalance.findUnique({
        where: { id: body.balanceId },
        include: { hub: { select: { orgId: true } } },
      });
      if (!balance || balance.hub.orgId !== ctx.user.orgId) {
        throw new AppError(404, 'STOCK_BALANCE_NOT_FOUND', 'error.notFound');
      }
      requirePermission(ctx, 'inventory.adjust', balance.hubId);

      const nextOnHand = balance.onHand + body.deltaOnHand;
      if (nextOnHand < balance.reserved || nextOnHand < 0) {
        throw new AppError(422, 'STOCK_NEGATIVE_BLOCKED', 'error.validation', 'Stock cannot drop below reserved');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.stockBalance.update({
          where: { id: balance.id },
          data: { onHand: nextOnHand, version: { increment: 1 } },
        });
        await tx.stockMovement.create({
          data: {
            hubId: balance.hubId,
            batchId: balance.batchId,
            type: 'ADJUST',
            deltaOnHand: body.deltaOnHand,
            deltaReserved: 0,
            referenceType: 'ADMIN_ADJUST',
            referenceId: balance.id,
            sourceKey: `adj:${balance.id}:${randomUUID()}`,
            reason: body.reason,
          },
        });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'inventory.adjusted',
          entityType: 'stock_balance',
          entityId: balance.id,
          beforeRedacted: { onHand: balance.onHand },
          afterRedacted: { onHand: nextOnHand },
          requestId,
          reason: body.reason,
        });
        return res;
      });
      return ok({ id: updated.id, onHand: updated.onHand }, { requestId });
    }

    requirePermission(ctx, 'inventory.adjust', body.hubId);
    const created = await prisma.$transaction(async (tx) => {
      const bal = await tx.stockBalance.upsert({
        where: { hubId_batchId: { hubId: body.hubId, batchId: body.batchId } },
        update: { onHand: { increment: body.onHand }, version: { increment: 1 } },
        create: { hubId: body.hubId, batchId: body.batchId, onHand: body.onHand, reserved: 0 },
      });
      await tx.stockMovement.create({
        data: {
          hubId: body.hubId,
          batchId: body.batchId,
          type: 'RECEIVE',
          deltaOnHand: body.onHand,
          deltaReserved: 0,
          referenceType: 'ADMIN_RECEIVE',
          referenceId: bal.id,
          sourceKey: `rcv:${bal.id}:${randomUUID()}`,
          reason: 'Added stock in admin portal',
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'inventory.received',
        entityType: 'stock_balance',
        entityId: bal.id,
        afterRedacted: { onHand: bal.onHand },
        requestId,
        reason: 'Added stock balance',
      });
      return bal;
    });

    return ok({ id: created.id, onHand: created.onHand }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = patchInventorySchema.parse(await req.json());

    const balance = await prisma.stockBalance.findUnique({
      where: { id: body.id },
      include: { hub: { select: { orgId: true } } },
    });
    if (!balance || balance.hub.orgId !== ctx.user.orgId) {
      throw new AppError(404, 'STOCK_BALANCE_NOT_FOUND', 'error.notFound');
    }
    requirePermission(ctx, 'inventory.adjust', balance.hubId);

    if (body.targetOnHand < balance.reserved) {
      throw new AppError(422, 'STOCK_NEGATIVE_BLOCKED', 'error.validation', 'Target cannot be below reserved');
    }

    const delta = body.targetOnHand - balance.onHand;
    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.stockBalance.update({
        where: { id: balance.id },
        data: { onHand: body.targetOnHand, version: { increment: 1 } },
      });
      await tx.stockMovement.create({
        data: {
          hubId: balance.hubId,
          batchId: balance.batchId,
          type: 'ADJUST',
          deltaOnHand: delta,
          deltaReserved: 0,
          referenceType: 'ADMIN_COUNT',
          referenceId: balance.id,
          sourceKey: `cnt:${balance.id}:${randomUUID()}`,
          reason: body.reason,
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'inventory.edited',
        entityType: 'stock_balance',
        entityId: balance.id,
        beforeRedacted: { onHand: balance.onHand },
        afterRedacted: { onHand: body.targetOnHand },
        requestId,
        reason: body.reason,
      });
      return res;
    });

    return ok({ id: updated.id, onHand: updated.onHand }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    const balance = await prisma.stockBalance.findUnique({
      where: { id },
      include: { hub: { select: { orgId: true } } },
    });
    if (!balance || balance.hub.orgId !== ctx.user.orgId) {
      throw new AppError(404, 'STOCK_BALANCE_NOT_FOUND', 'error.notFound');
    }
    requirePermission(ctx, 'inventory.adjust', balance.hubId);

    if (balance.reserved > 0) {
      throw new AppError(409, 'STOCK_HAS_RESERVATIONS', 'error.conflict', 'Cannot delete balance with reserved stock');
    }

    await prisma.$transaction(async (tx) => {
      if (balance.onHand > 0) {
        await tx.stockMovement.create({
          data: {
            hubId: balance.hubId,
            batchId: balance.batchId,
            type: 'WASTE',
            deltaOnHand: -balance.onHand,
            deltaReserved: 0,
            referenceType: 'ADMIN_CLEAR',
            referenceId: balance.id,
            sourceKey: `clr:${balance.id}:${randomUUID()}`,
            reason: 'Cleared balance in admin portal',
          },
        });
      }
      await tx.stockBalance.delete({ where: { id: balance.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'inventory.deleted',
        entityType: 'stock_balance',
        entityId: balance.id,
        requestId,
        reason: 'Deleted stock balance',
      });
    });

    return ok({ deleted: true }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
