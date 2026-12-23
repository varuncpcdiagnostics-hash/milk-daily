import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from '@milk/db';
import { addBusinessDays, toIstBusinessDate } from '@milk/domain';
import { parseServerEnv } from '@milk/config';

export function signJobPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyJobSignature(payload: string, signatureHex: string, secret: string): boolean {
  const expected = createHmac('sha256', secret).update(payload).digest();
  const provided = Buffer.from(signatureHex, 'hex');
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

async function triggerRemoteJob(name: string, body: Record<string, unknown>) {
  const env = parseServerEnv({
    ...process.env,
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/milk_platform',
    AUTH_SECRET: process.env.AUTH_SECRET ?? 'dev-only-insecure-auth-secret-32chars',
  });
  const baseUrl = process.env.JOB_API_URL ?? env.APP_BASE_URL;
  const payload = JSON.stringify(body);
  const sig = signJobPayload(payload, env.JOB_SIGNING_SECRET);

  const res = await fetch(`${baseUrl}/api/v1/internal/jobs/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-job-signature': sig,
    },
    body: payload,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Remote job ${name} failed (${res.status}): ${text}`);
  }
  return JSON.parse(text);
}

async function runDispatchOutboxLocal(limit = 50) {
  const now = new Date();
  const pending = await prisma.outboxEvent.findMany({
    where: { status: 'PENDING', nextRunAt: { lte: now } },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });

  for (const ev of pending) {
    await prisma.outboxEvent.update({
      where: { id: ev.id },
      data: { status: 'SENT', attempts: { increment: 1 } },
    });
  }
  return { job: 'dispatch-outbox', dispatched: pending.length };
}

async function runGenerateInvoicesLocal(serviceDate: string) {
  const periodStart = new Date(`${serviceDate.slice(0, 8)}01T00:00:00.000Z`);
  const periodEnd = new Date(`${serviceDate}T23:59:59.999Z`);
  const org = await prisma.organization.findFirst({ where: { status: 'ACTIVE' } });
  if (!org) return { job: 'generate-invoices', created: 0 };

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

    const total = orders.reduce((acc, o) => acc + o.totalPaise, 0n);
    const invoiceNo = `INV-${serviceDate.slice(0, 7).replace('-', '')}-${cust.customerNo}`;
    const existing = await prisma.invoice.findUnique({
      where: { orgId_invoiceNo: { orgId: org.id, invoiceNo } },
    });
    if (existing) continue;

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

  return { job: 'generate-invoices', serviceDate, created };
}

async function main() {
  const cmd = process.argv[2] ?? 'health';
  const argDate = process.argv[3];
  const serviceDate = argDate && /^\d{4}-\d{2}-\d{2}$/.test(argDate)
    ? argDate
    : addBusinessDays(toIstBusinessDate(new Date()), 1);

  if (cmd === 'health') {
    console.log(JSON.stringify({ job: 'health', serviceDate: toIstBusinessDate(new Date()), status: 'ready', phases: '1-8' }));
    return;
  }

  if (cmd === 'generate-orders') {
    const res = await triggerRemoteJob('generate-orders', { serviceDate });
    console.log(JSON.stringify(res));
    return;
  }

  if (cmd === 'dispatch-outbox') {
    const res = process.env.JOB_API_URL
      ? await triggerRemoteJob('dispatch-outbox', {})
      : await runDispatchOutboxLocal();
    console.log(JSON.stringify(res));
    return;
  }

  if (cmd === 'generate-invoices') {
    const res = process.env.JOB_API_URL
      ? await triggerRemoteJob('generate-invoices', { serviceDate })
      : await runGenerateInvoicesLocal(serviceDate);
    console.log(JSON.stringify(res));
    return;
  }

  throw new Error(`Unknown job command: ${cmd}`);
}

if (process.argv[1]?.endsWith('runner.ts')) {
  main()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
