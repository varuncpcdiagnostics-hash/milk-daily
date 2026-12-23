import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const postQcSchema = z.union([
  z.object({
    batchId: z.string().uuid(),
    qualityState: z.enum(['RELEASED', 'QUARANTINED', 'REJECTED']),
    fatPct: z.coerce.number().min(0).max(20).optional(),
    snfPct: z.coerce.number().min(0).max(20).optional(),
    temperatureC: z.coerce.number().min(-5).max(40).optional(),
    method: z.string().trim().min(2).max(120).default('Lactoscan + Visual'),
  }),
  z.object({
    variantId: z.string().uuid(),
    supplierId: z.string().uuid(),
    lotNo: z.string().trim().min(3).max(40),
    expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    costPaise: z.coerce.number().int().nonnegative().default(2500),
  }),
]);

const patchQcSchema = z.object({
  id: z.string().uuid(),
  qualityState: z.enum(['QUARANTINED', 'RELEASED', 'REJECTED', 'EXPIRED']).optional(),
  fatPct: z.coerce.number().min(0).max(20).optional(),
  snfPct: z.coerce.number().min(0).max(20).optional(),
  temperatureC: z.coerce.number().min(-5).max(40).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'qc.inspect');

    const [batches, suppliers, variants] = await Promise.all([
      prisma.stockBatch.findMany({
        where: { orgId: ctx.user.orgId },
        orderBy: { expiresOn: 'asc' },
        include: {
          variant: { select: { sku: true } },
          supplier: { select: { name: true } },
          qualityChecks: { orderBy: { checkedAt: 'desc' }, take: 1 },
        },
      }),
      prisma.supplier.findMany({ where: { orgId: ctx.user.orgId }, select: { id: true, name: true } }),
      prisma.productVariant.findMany({ where: { orgId: ctx.user.orgId }, select: { id: true, sku: true } }),
    ]);

    return ok(
      {
        suppliers,
        variants,
        batches: batches.map((b) => ({
          id: b.id,
          lotNo: b.lotNo,
          sku: b.variant.sku,
          supplierName: b.supplier.name,
          manufacturedOn: b.manufacturedOn.toISOString().slice(0, 10),
          expiresOn: b.expiresOn.toISOString().slice(0, 10),
          qualityState: b.qualityState,
          latestCheck: b.qualityChecks[0]
            ? {
                fatPct: b.qualityChecks[0].fatPct,
                snfPct: b.qualityChecks[0].snfPct,
                temperatureC: b.qualityChecks[0].temperatureC,
                result: b.qualityChecks[0].result,
                method: b.qualityChecks[0].method,
              }
            : null,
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
    const body = postQcSchema.parse(await req.json());

    if ('batchId' in body) {
      requirePermission(ctx, 'qc.release');
      const updated = await prisma.$transaction(async (tx) => {
        const batch = await tx.stockBatch.findFirst({ where: { id: body.batchId, orgId: ctx.user.orgId } });
        if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'error.notFound');

        await tx.qualityCheck.create({
          data: {
            batchId: batch.id,
            checkedBy: ctx.user.id,
            fatPct: body.fatPct ?? null,
            snfPct: body.snfPct ?? null,
            temperatureC: body.temperatureC ?? null,
            method: body.method,
            result: body.qualityState === 'RELEASED' ? 'PASS' : 'FAIL',
            reviewedBy: ctx.user.id,
          },
        });
        const res = await tx.stockBatch.update({
          where: { id: batch.id },
          data: { qualityState: body.qualityState },
        });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'qc.batch_decision',
          entityType: 'stock_batch',
          entityId: batch.id,
          afterRedacted: { qualityState: body.qualityState },
          requestId,
          reason: `QC ${body.qualityState}`,
        });
        return res;
      });
      return ok({ id: updated.id, qualityState: updated.qualityState }, { requestId });
    }

    requirePermission(ctx, 'qc.inspect');
    const created = await prisma.$transaction(async (tx) => {
      const batch = await tx.stockBatch.create({
        data: {
          orgId: ctx.user.orgId,
          variantId: body.variantId,
          supplierId: body.supplierId,
          lotNo: body.lotNo.toUpperCase(),
          manufacturedOn: new Date(),
          expiresOn: new Date(body.expiresOn),
          qualityState: 'QUARANTINED',
          costPaise: BigInt(body.costPaise),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'stock_batch.created',
        entityType: 'stock_batch',
        entityId: batch.id,
        afterRedacted: { lotNo: batch.lotNo },
        requestId,
        reason: 'Created batch in QC',
      });
      return batch;
    });

    return ok({ id: created.id, lotNo: created.lotNo }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'qc.release');
    const body = patchQcSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const batch = await tx.stockBatch.findFirst({ where: { id: body.id, orgId: ctx.user.orgId } });
      if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'error.notFound');

      if (body.qualityState !== undefined) {
        await tx.stockBatch.update({ where: { id: batch.id }, data: { qualityState: body.qualityState } });
      }
      if (body.fatPct !== undefined || body.snfPct !== undefined || body.temperatureC !== undefined) {
        await tx.qualityCheck.create({
          data: {
            batchId: batch.id,
            checkedBy: ctx.user.id,
            fatPct: body.fatPct ?? null,
            snfPct: body.snfPct ?? null,
            temperatureC: body.temperatureC ?? null,
            method: 'Edited QC sample',
            result: (body.qualityState ?? batch.qualityState) === 'RELEASED' ? 'PASS' : 'HOLD',
            reviewedBy: ctx.user.id,
          },
        });
      }
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'qc.updated',
        entityType: 'stock_batch',
        entityId: batch.id,
        afterRedacted: body,
        requestId,
        reason: 'Updated QC in admin portal',
      });
      return batch;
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
    requirePermission(ctx, 'qc.release');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    const res = await prisma.$transaction(async (tx) => {
      const batch = await tx.stockBatch.findFirst({
        where: { id, orgId: ctx.user.orgId },
        include: { _count: { select: { balances: true } } },
      });
      if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'error.notFound');

      if (batch._count.balances > 0) {
        await tx.stockBatch.update({ where: { id: batch.id }, data: { qualityState: 'REJECTED' } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'qc.rejected',
          entityType: 'stock_batch',
          entityId: batch.id,
          requestId,
          reason: 'Rejected (has stock balance)',
        });
        return { mode: 'rejected' };
      }

      await tx.stockBatch.delete({ where: { id: batch.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'stock_batch.deleted',
        entityType: 'stock_batch',
        entityId: batch.id,
        requestId,
        reason: 'Deleted unreferenced batch',
      });
      return { mode: 'deleted' };
    });

    return ok(res, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
