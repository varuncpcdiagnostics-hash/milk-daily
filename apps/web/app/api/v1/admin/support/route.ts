import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const updateTicketSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
  replyBody: z.string().trim().min(1).max(500).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'support.read');

    const tickets = await prisma.ticket.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { name: true, customerNo: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    return ok(
      tickets.map((t) => ({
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
    const body = updateTicketSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: body.ticketId, orgId: ctx.user.orgId },
      });
      if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'error.notFound');

      if (body.replyBody) {
        await tx.ticketMessage.create({
          data: {
            ticketId: ticket.id,
            authorId: ctx.user.id,
            body: body.replyBody,
            visibility: 'PUBLIC',
          },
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
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
