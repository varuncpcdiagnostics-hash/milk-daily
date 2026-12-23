import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const rechargeSchema = z.object({
  amountPaise: z.coerce.number().int().min(1000).max(1000000),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) {
      return ok({ balancePaise: '0', reservedPaise: '0', ledger: [] }, { requestId });
    }

    const wallet = await prisma.wallet.findUnique({
      where: { customerId: ctx.user.customerId },
      include: { ledger: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });

    return ok(
      {
        balancePaise: (wallet?.balancePaise ?? 0n).toString(10),
        reservedPaise: (wallet?.reservedPaise ?? 0n).toString(10),
        ledger: (wallet?.ledger ?? []).map((l) => ({
          id: l.id,
          type: l.type,
          deltaBalance: l.deltaBalance.toString(10),
          createdAt: l.createdAt.toISOString(),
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
    if (!ctx.user.customerId) {
      throw new AppError(403, 'CUSTOMER_ACCOUNT_REQUIRED', 'error.forbidden');
    }

    const body = rechargeSchema.parse(await req.json());
    const delta = BigInt(body.amountPaise);

    const updated = await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.upsert({
        where: { customerId: ctx.user.customerId! },
        update: { balancePaise: { increment: delta }, version: { increment: 1 } },
        create: { customerId: ctx.user.customerId!, balancePaise: delta, reservedPaise: 0n },
      });

      await tx.walletLedger.create({
        data: {
          walletId: wallet.id,
          type: 'RECHARGE',
          deltaBalance: delta,
          deltaReserved: 0n,
          sourceKey: `mock-recharge:${randomUUID()}`,
          referenceType: 'MOCK_GATEWAY',
          referenceId: requestId,
        },
      });

      return wallet;
    });

    return ok({ balancePaise: updated.balancePaise.toString(10) }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
