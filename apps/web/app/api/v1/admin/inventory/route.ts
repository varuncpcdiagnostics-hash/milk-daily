import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const adjustSchema = z.object({
  balanceId: z.string().uuid(),
  deltaOnHand: z.coerce.number().int().min(-10000).max(10000),
  reason: z.string().trim().min(3).max(200),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'inventory.read');

    const [balances, movements] = await Promise.all([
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
      prisma.stockMovement.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    return ok(
      {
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
    const body = adjustSchema.parse(await req.json());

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
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
