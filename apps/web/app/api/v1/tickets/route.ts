import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(200),
  category: z.enum(['MISSED_DELIVERY', 'SPOILAGE', 'BILL_ISSUE', 'OTHER']).default('OTHER'),
  orderId: z.string().uuid().optional(),
  body: z.string().trim().min(3).max(1000),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) return ok([], { requestId });
    const tickets = await prisma.ticket.findMany({
      where: { customerId: ctx.user.customerId },
      orderBy: { createdAt: 'desc' },
      include: { messages: { where: { visibility: 'PUBLIC' }, orderBy: { createdAt: 'asc' } } },
    });
    return ok(tickets, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');
    const body = createTicketSchema.parse(await req.json());

    const ticket = await prisma.ticket.create({
      data: {
        orgId: ctx.user.orgId,
        customerId: ctx.user.customerId,
        orderId: body.orderId ?? null,
        subject: body.subject,
        category: body.category,
        priority: 'MEDIUM',
        status: 'OPEN',
        messages: {
          create: { authorId: ctx.user.id, body: body.body, visibility: 'PUBLIC' },
        },
      },
      include: { messages: true },
    });

    return ok(ticket, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
