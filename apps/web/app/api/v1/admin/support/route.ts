import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const postSupportSchema = z.union([
  z.object({
    ticketId: z.string().uuid(),
    status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
    replyBody: z.string().trim().min(1).max(500).optional(),
  }),
  z.object({
    customerId: z.string().uuid(),
    subject: z.string().trim().min(3).max(200),
    category: z.string().trim().min(2).max(40).default('OTHER'),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  }),
]);

const patchSupportSchema = z.object({
  id: z.string().uuid(),
  subject: z.string().trim().min(3).max(200).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  replyBody: z.string().trim().min(1).max(500).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'support.read');

    const [tickets, customers] = await Promise.all([
      prisma.ticket.findMany({
        where: { orgId: ctx.user.orgId },
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { name: true, customerNo: true } },
          messages: { orderBy: { createdAt: 'asc' } },
        },
      }),
      prisma.customer.findMany({ where: { orgId: ctx.user.orgId }, select: { id: true, name: true } }),
    ]);

    return ok(
      {
        customers,
        tickets: tickets.map((t) => ({
          id: t.id,
          subject: t.subject,
          category: t.category,
          priority: t.priority,
          status: t.status,
          customerName: t.customer.name,
          customerNo: t.customer.customerNo,
          createdAt: t.createdAt.toISOString(),
          messageCount: t.messages.length,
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
    requirePermission(ctx, 'support.write');
    const body = postSupportSchema.parse(await req.json());

    if ('ticketId' in body) {
      const updated = await prisma.$transaction(async (tx) => {
        const ticket = await tx.ticket.findFirst({ where: { id: body.ticketId, orgId: ctx.user.orgId } });
        if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'error.notFound');

        if (body.replyBody) {
          await tx.ticketMessage.create({
            data: { ticketId: ticket.id, authorId: ctx.user.id, body: body.replyBody, visibility: 'PUBLIC' },
          });
        }
        const res = await tx.ticket.update({
          where: { id: ticket.id },
          data: { status: body.status, assignedTo: ctx.user.id },
        });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'ticket.updated',
          entityType: 'ticket',
          entityId: ticket.id,
          beforeRedacted: { status: ticket.status },
          afterRedacted: { status: body.status },
          requestId,
          reason: 'Support ticket updated',
        });
        return res;
      });
      return ok({ id: updated.id, status: updated.status }, { requestId });
    }

    const created = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: body.customerId,
          subject: body.subject,
          category: body.category,
          priority: body.priority,
          status: 'OPEN',
          assignedTo: ctx.user.id,
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'ticket.created',
        entityType: 'ticket',
        entityId: ticket.id,
        afterRedacted: { subject: ticket.subject },
        requestId,
        reason: 'Created ticket in admin portal',
      });
      return ticket;
    });

    return ok({ id: created.id }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'support.write');
    const body = patchSupportSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findFirst({ where: { id: body.id, orgId: ctx.user.orgId } });
      if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'error.notFound');

      if (body.replyBody) {
        await tx.ticketMessage.create({
          data: { ticketId: ticket.id, authorId: ctx.user.id, body: body.replyBody, visibility: 'PUBLIC' },
        });
      }
      const res = await tx.ticket.update({
        where: { id: ticket.id },
        data: {
          ...(body.subject !== undefined ? { subject: body.subject } : {}),
          ...(body.priority !== undefined ? { priority: body.priority } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'ticket.edited',
        entityType: 'ticket',
        entityId: ticket.id,
        afterRedacted: { status: res.status, priority: res.priority },
        requestId,
        reason: 'Edited ticket in admin portal',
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
    requirePermission(ctx, 'support.write');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findFirst({ where: { id, orgId: ctx.user.orgId } });
      if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'error.notFound');
      await tx.ticket.delete({ where: { id: ticket.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'ticket.deleted',
        entityType: 'ticket',
        entityId: ticket.id,
        requestId,
        reason: 'Deleted ticket',
      });
    });

    return ok({ deleted: true }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
