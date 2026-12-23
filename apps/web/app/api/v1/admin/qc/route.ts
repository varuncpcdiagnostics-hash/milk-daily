import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const qcActionSchema = z.object({
  batchId: z.string().uuid(),
  qualityState: z.enum(['RELEASED', 'QUARANTINED', 'REJECTED']),
  fatPct: z.coerce.number().min(0).max(20).optional(),
  snfPct: z.coerce.number().min(0).max(20).optional(),
  temperatureC: z.coerce.number().min(-5).max(40).optional(),
  method: z.string().trim().min(2).max(120).default('Lactoscan + Visual'),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'qc.inspect');

    const batches = await prisma.stockBatch.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: { expiresOn: 'asc' },
      include: {
        variant: { select: { sku: true } },
        supplier: { select: { name: true } },
        qualityChecks: { orderBy: { checkedAt: 'desc' }, take: 1 },
      },
    });

    return ok(
      batches.map((b) => ({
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
    requirePermission(ctx, 'qc.release');
    const body = qcActionSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const batch = await tx.stockBatch.findFirst({
        where: { id: body.batchId, orgId: ctx.user.orgId },
      });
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
        beforeRedacted: { qualityState: batch.qualityState },
        afterRedacted: { qualityState: body.qualityState },
        requestId,
        reason: `QC ${body.qualityState}`,
      });

      return res;
    });

    return ok({ id: updated.id, qualityState: updated.qualityState }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
