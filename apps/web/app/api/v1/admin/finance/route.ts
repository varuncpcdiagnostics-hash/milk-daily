import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const postFinanceSchema = z.union([
  z.object({
    debitAccountId: z.string().uuid(),
    creditAccountId: z.string().uuid(),
    amountPaise: z.coerce.number().int().positive(),
    description: z.string().trim().min(3).max(200),
  }),
  z.object({
    customerId: z.string().uuid(),
    totalPaise: z.coerce.number().int().positive(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
]);

const patchInvoiceSchema = z.object({
  id: z.string().uuid(),
  state: z.enum(['ISSUED', 'PAID', 'PARTIALLY_PAID', 'VOID']),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'finance.read');

    const [wallets, invoices, accounts, journals, customers] = await Promise.all([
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
      prisma.customer.findMany({ where: { orgId: ctx.user.orgId }, select: { id: true, name: true } }),
    ]);

    return ok(
      {
        customers,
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
    const body = postFinanceSchema.parse(await req.json());

    if ('debitAccountId' in body) {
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
    }

    const total = BigInt(body.totalPaise);
    const inv = await prisma.$transaction(async (tx) => {
      const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;
      const created = await tx.invoice.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: body.customerId,
          invoiceNo,
          periodStart: new Date(),
          periodEnd: new Date(),
          subtotalPaise: total,
          totalPaise: total,
          state: 'ISSUED',
          dueDate: new Date(body.dueDate),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'invoice.created',
        entityType: 'invoice',
        entityId: created.id,
        afterRedacted: { invoiceNo, totalPaise: total.toString(10) },
        requestId,
        reason: 'Created invoice in admin portal',
      });
      return created;
    });

    return ok({ id: inv.id, invoiceNo: inv.invoiceNo }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'finance.post');
    const body = patchInvoiceSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findFirst({ where: { id: body.id, orgId: ctx.user.orgId } });
      if (!inv) throw new AppError(404, 'INVOICE_NOT_FOUND', 'error.notFound');

      const res = await tx.invoice.update({
        where: { id: inv.id },
        data: {
          state: body.state,
          ...(body.dueDate ? { dueDate: new Date(body.dueDate) } : {}),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'invoice.updated',
        entityType: 'invoice',
        entityId: inv.id,
        beforeRedacted: { state: inv.state },
        afterRedacted: { state: body.state },
        requestId,
        reason: 'Updated invoice status',
      });
      return res;
    });

    return ok({ id: updated.id, state: updated.state }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'finance.post');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    const kind = searchParams.get('kind') ?? 'invoice';
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    if (kind === 'journal') {
      // Never delete posted journals: create balanced reversing journal entry
      const reversed = await prisma.$transaction(async (tx) => {
        const entry = await tx.journalEntry.findFirst({
          where: { id, orgId: ctx.user.orgId },
          include: { lines: true },
        });
        if (!entry) throw new AppError(404, 'JOURNAL_NOT_FOUND', 'error.notFound');

        const revNo = `REV-${entry.journalNo}`;
        const created = await tx.journalEntry.create({
          data: {
            orgId: ctx.user.orgId,
            journalNo: revNo,
            postingDate: new Date(),
            description: `Reversal of ${entry.journalNo}`,
            sourceKey: `rev:${entry.id}:${randomUUID()}`,
            status: 'POSTED',
            lines: {
              create: entry.lines.map((l) => ({
                accountId: l.accountId,
                debitPaise: l.creditPaise,
                creditPaise: l.debitPaise,
              })),
            },
          },
        });
        await tx.journalEntry.update({ where: { id: entry.id }, data: { status: 'REVERSED' } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'journal.reversed',
          entityType: 'journal_entry',
          entityId: entry.id,
          afterRedacted: { reversingJournalNo: revNo },
          requestId,
          reason: 'Reversed journal entry',
        });
        return created;
      });
      return ok({ mode: 'reversed', id: reversed.id }, { requestId });
    }

    await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findFirst({ where: { id, orgId: ctx.user.orgId } });
      if (!inv) throw new AppError(404, 'INVOICE_NOT_FOUND', 'error.notFound');
      await tx.invoice.update({ where: { id: inv.id }, data: { state: 'VOID' } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'invoice.voided',
        entityType: 'invoice',
        entityId: inv.id,
        requestId,
        reason: 'Voided invoice in admin portal',
      });
    });

    return ok({ mode: 'voided' }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
