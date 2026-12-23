import { randomBytes, scryptSync } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const createCustomerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phoneE164: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  billingMode: z.enum(['PREPAID', 'MONTHLY_CREDIT']).default('PREPAID'),
  creditLimitPaise: z.coerce.number().int().nonnegative().default(0),
  pin: z.string().regex(/^\d{6}$/).default('600024'),
  addressLine1: z.string().trim().min(3).max(200).default('Chennai Pilot Address'),
});

const patchCustomerSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  billingMode: z.enum(['PREPAID', 'MONTHLY_CREDIT']).optional(),
  creditLimitPaise: z.coerce.number().int().nonnegative().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'customers.read');

    const customers = await prisma.customer.findMany({
      where: { orgId: ctx.user.orgId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { phoneE164: true, locale: true, status: true } },
        addresses: {
          where: { active: true },
          include: { serviceArea: { select: { name: true, pin: true } } },
        },
        wallet: { select: { balancePaise: true, reservedPaise: true } },
        _count: { select: { subscriptions: true, orders: true } },
      },
    });

    return ok(
      customers.map((c) => ({
        id: c.id,
        customerNo: c.customerNo,
        name: c.name,
        phoneE164: c.user.phoneE164,
        locale: c.user.locale,
        billingMode: c.billingMode,
        creditLimitPaise: c.creditLimitPaise.toString(10),
        walletBalancePaise: (c.wallet?.balancePaise ?? 0n).toString(10),
        status: c.status,
        subscriptionCount: c._count.subscriptions,
        orderCount: c._count.orders,
        defaultAddress: c.addresses.find((a) => a.isDefault) ?? c.addresses[0] ?? null,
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
    requirePermission(ctx, 'customers.write');
    const body = createCustomerSchema.parse(await req.json());

    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { phoneE164: body.phoneE164 } });
      if (existing) throw new AppError(409, 'PHONE_EXISTS', 'error.conflict');

      const role = await tx.role.findUnique({
        where: { orgId_code: { orgId: ctx.user.orgId, code: 'CUSTOMER' } },
      });

      const salt = randomBytes(16).toString('hex');
      const pw = `scrypt$${salt}$${scryptSync('Customer!2026', salt, 64).toString('hex')}`;
      const user = await tx.user.create({
        data: {
          orgId: ctx.user.orgId,
          phoneE164: body.phoneE164,
          name: body.name,
          passwordHash: pw,
          status: 'ACTIVE',
          locale: 'en',
        },
      });
      if (role) {
        await tx.userRole.create({ data: { userId: user.id, roleId: role.id, hubId: null } });
      }

      const area = await tx.serviceArea.findFirst({ where: { orgId: ctx.user.orgId, pin: body.pin } });
      const customerNo = `CUST-${Date.now().toString().slice(-6)}`;
      const customer = await tx.customer.create({
        data: {
          orgId: ctx.user.orgId,
          userId: user.id,
          customerNo,
          name: body.name,
          billingMode: body.billingMode,
          creditLimitPaise: BigInt(body.creditLimitPaise),
          status: 'ACTIVE',
        },
      });

      await tx.address.create({
        data: {
          orgId: ctx.user.orgId,
          customerId: customer.id,
          line1: body.addressLine1,
          city: 'Chennai',
          state: 'Tamil Nadu',
          pin: body.pin,
          serviceAreaId: area?.id ?? null,
          isDefault: true,
          active: true,
        },
      });
      await tx.wallet.create({ data: { customerId: customer.id, balancePaise: 0n, reservedPaise: 0n } });

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'customer.created',
        entityType: 'customer',
        entityId: customer.id,
        afterRedacted: { customerNo, name: body.name },
        requestId,
        reason: 'Created in admin portal',
      });
      return customer;
    });

    return ok({ id: created.id, customerNo: created.customerNo }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'customers.write');
    const body = patchCustomerSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.customer.findFirst({ where: { id: body.id, orgId: ctx.user.orgId } });
      if (!existing) throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'error.notFound');

      const res = await tx.customer.update({
        where: { id: existing.id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.billingMode !== undefined ? { billingMode: body.billingMode } : {}),
          ...(body.creditLimitPaise !== undefined ? { creditLimitPaise: BigInt(body.creditLimitPaise) } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'customer.updated',
        entityType: 'customer',
        entityId: existing.id,
        afterRedacted: { name: res.name, billingMode: res.billingMode, status: res.status },
        requestId,
        reason: 'Updated in admin portal',
      });
      return res;
    });

    return ok({ id: updated.id, status: updated.status }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'customers.write');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    const result = await prisma.$transaction(async (tx) => {
      const cust = await tx.customer.findFirst({
        where: { id, orgId: ctx.user.orgId },
        include: { _count: { select: { orders: true, subscriptions: true, invoices: true } } },
      });
      if (!cust) throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'error.notFound');

      const hasHistory = cust._count.orders > 0 || cust._count.subscriptions > 0 || cust._count.invoices > 0;
      if (hasHistory) {
        await tx.customer.update({ where: { id: cust.id }, data: { status: 'INACTIVE' } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'customer.deactivated',
          entityType: 'customer',
          entityId: cust.id,
          requestId,
          reason: 'Deactivated (has transactional history)',
        });
        return { mode: 'deactivated' };
      }

      await tx.wallet.deleteMany({ where: { customerId: cust.id } });
      await tx.address.deleteMany({ where: { customerId: cust.id } });
      await tx.customer.delete({ where: { id: cust.id } });
      await tx.user.delete({ where: { id: cust.userId } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'customer.deleted',
        entityType: 'customer',
        entityId: cust.id,
        requestId,
        reason: 'Deleted unreferenced customer',
      });
      return { mode: 'deleted' };
    });

    return ok(result, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
