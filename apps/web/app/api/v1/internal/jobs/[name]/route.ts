import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { toIstBusinessDate } from '@milk/domain';
import { getServerEnv } from '@/env';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { generateOrdersForHubDate } from '@/services/orderGeneration.service';

const jobBodySchema = z.object({
  hubId: z.string().uuid().optional(),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { name } = await context.params;
    const rawBody = await req.text();
    const sig = req.headers.get('x-job-signature');
    const secret = getServerEnv().JOB_SIGNING_SECRET;

    if (!sig) throw new AppError(401, 'JOB_SIGNATURE_MISSING', 'error.unauthorized');
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(sig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppError(401, 'JOB_SIGNATURE_INVALID', 'error.unauthorized');
    }

    const body = jobBodySchema.parse(rawBody ? JSON.parse(rawBody) : {});
    const serviceDate = body.serviceDate ?? toIstBusinessDate();

    if (name === 'generate-orders') {
      const org = await prisma.organization.findFirstOrThrow({ where: { status: 'ACTIVE' } });
      const hubs = body.hubId
        ? await prisma.warehouse.findMany({ where: { id: body.hubId, orgId: org.id } })
        : await prisma.warehouse.findMany({ where: { orgId: org.id, state: 'ACTIVE' } });

      const summaries = [];
      for (const hub of hubs) {
        summaries.push(await generateOrdersForHubDate({ orgId: org.id, hubId: hub.id, serviceDate }));
      }
      return ok({ job: name, summaries }, { requestId });
    }

    if (name === 'dispatch-outbox') {
      const pending = await prisma.outboxEvent.findMany({
        where: { status: 'PENDING', nextRunAt: { lte: new Date() } },
        take: 50,
      });
      for (const ev of pending) {
        await prisma.outboxEvent.update({ where: { id: ev.id }, data: { status: 'SENT', attempts: { increment: 1 } } });
      }
      return ok({ job: name, dispatched: pending.length }, { requestId });
    }

    if (name === 'generate-invoices') {
      const org = await prisma.organization.findFirstOrThrow({ where: { status: 'ACTIVE' } });
      const periodStart = new Date(`${serviceDate.slice(0, 8)}01T00:00:00.000Z`);
      const periodEnd = new Date(`${serviceDate}T23:59:59.999Z`);
      const customers = await prisma.customer.findMany({ where: { orgId: org.id, status: 'ACTIVE' } });
      let created = 0;

      for (const cust of customers) {
        const orders = await prisma.order.findMany({
          where: {
            customerId: cust.id,
            serviceDate: { gte: periodStart, lte: periodEnd },
            fulfillmentState: { in: ['DELIVERED', 'PARTIAL'] },
          },
        });
        if (orders.length === 0) continue;
        const invoiceNo = `INV-${serviceDate.slice(0, 7).replace('-', '')}-${cust.customerNo}`;
        const existing = await prisma.invoice.findUnique({
          where: { orgId_invoiceNo: { orgId: org.id, invoiceNo } },
        });
        if (existing) continue;
        const total = orders.reduce((acc, o) => acc + o.totalPaise, 0n);
        const dueDate = new Date(periodEnd.getTime() + 7 * 24 * 60 * 60 * 1000);
        await prisma.invoice.create({
          data: {
            orgId: org.id,
            customerId: cust.id,
            invoiceNo,
            periodStart,
            periodEnd,
            subtotalPaise: total,
            totalPaise: total,
            state: 'ISSUED',
            dueDate,
          },
        });
        created += 1;
      }
      return ok({ job: name, serviceDate, created }, { requestId });
    }

    throw new AppError(404, 'UNKNOWN_JOB', 'error.notFound');
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
