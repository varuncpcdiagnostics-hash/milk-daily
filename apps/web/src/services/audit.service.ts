import { prisma, type Prisma } from '@milk/db';

export async function writeAuditLog(
  tx: Prisma.TransactionClient | typeof prisma,
  input: {
    orgId: string;
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    beforeRedacted?: Prisma.InputJsonValue;
    afterRedacted?: Prisma.InputJsonValue;
    requestId: string;
    reason?: string | null;
  }
) {
  return tx.auditLog.create({
    data: {
      orgId: input.orgId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeRedacted: input.beforeRedacted,
      afterRedacted: input.afterRedacted,
      requestId: input.requestId,
      reason: input.reason ?? null,
    },
  });
}
