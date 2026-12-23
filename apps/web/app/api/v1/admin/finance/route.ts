import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const postJournalSchema = z.object({
  debitAccountId: z.string().uuid(),
  creditAccountId: z.string().uuid(),
  amountPaise: z.coerce.number().int().positive(),
  description: z.string().trim().min(3).max(200),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'finance.read');

    const [wallets, invoices, accounts, journals] = await Promise.all([
      prisma.wallet.findMany({
        where: { customer: { orgId: ctx.user.orgId } },
        include: { customer: { select: { name: true, customerNo: true } } },
      }),
      prisma.invoice.findMany({
        where: { orgId: ctx.user.orgId },
        orderBy: { createdAt: 'desc' },
        include: { customer: { select: { name: true, customerNo: true } } },
      }),
      prisma.account.findMany({ where: { orgId: ctx.user.orgId, active: true }, orderBy: { accountCode: 'asc' } }),
      prisma.journalEntry.findMany({
        where: { orgId: ctx.user.orgId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          lines: { include: { account: { select: { accountCode: true, name: true } } } },
        },
      }),
    ]);

    return ok(
      {
        wallets: wallets.map((w) => ({
          id: w.id,
          customerName: w.customer.name,
          customerNo: w.customer.customerNo,
          balancePaise: w.balancePaise.toString(10),
          reservedPaise: w.reservedPaise.toString(10),
        })),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoiceNo: inv.invoiceNo,
          customerName: inv.customer.name,
          period: `${inv.periodStart.toISOString().slice(0, 10)} → ${inv.periodEnd.toISOString().slice(0, 10)}`,
          totalPaise: inv.totalPaise.toString(10),
          state: inv.state,
          dueDate: inv.dueDate.toISOString().slice(0, 10),
        })),
        accounts,
        journals: journals.map((j) => ({
          id: j.id,
          journalNo: j.journalNo,
          postingDate: j.postingDate.toISOString().slice(0, 10),
          description: j.description,
          status: j.status,
          lines: j.lines.map((l) => ({
            accountCode: l.account.accountCode,
            accountName: l.account.name,
            debitPaise: l.debitPaise.toString(10),
            creditPaise: l.creditPaise.toString(10),
          })),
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
    requirePermission(ctx, 'finance.post');
    const body = postJournalSchema.parse(await req.json());

    if (body.debitAccountId === body.creditAccountId) {
      throw new AppError(422, 'JOURNAL_SAME_ACCOUNT', 'error.validation', 'Debit and credit accounts must differ');
    }

    const amount = BigInt(body.amountPaise);
    const entry = await prisma.$transaction(async (tx) => {
      const journalNo = `JRN-${Date.now().toString().slice(-6)}`;
      const created = await tx.journalEntry.create({
        data: {
          orgId: ctx.user.orgId,
          journalNo,
          postingDate: new Date(),
          description: body.description,
          sourceKey: `manual:${randomUUID()}`,
          status: 'POSTED',
          lines: {
            create: [
              { accountId: body.debitAccountId, debitPaise: amount, creditPaise: 0n },
              { accountId: body.creditAccountId, debitPaise: 0n, creditPaise: amount },
            ],
          },
        },
      });

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'journal.posted',
        entityType: 'journal_entry',
        entityId: created.id,
        afterRedacted: { journalNo, amountPaise: amount.toString(10) },
        requestId,
        reason: body.description,
      });

      return created;
    });

    return ok({ id: entry.id, journalNo: entry.journalNo }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
