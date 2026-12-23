import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const postRunSchema = z.union([
  z.object({
    runId: z.string().uuid(),
    state: z.enum(['PLANNED', 'DISPATCHED', 'COMPLETED', 'CLOSED']),
  }),
  z.object({
    routeId: z.string().uuid(),
    serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    runNo: z.string().trim().min(2).max(30),
    agentId: z.string().uuid().optional(),
  }),
]);

const patchRunSchema = z.object({
  id: z.string().uuid(),
  state: z.enum(['PLANNED', 'DISPATCHED', 'COMPLETED', 'CLOSED']).optional(),
  agentId: z.string().uuid().nullable().optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'routes.read');

    const [routes, agents, runs] = await Promise.all([
      prisma.route.findMany({
        where: { orgId: ctx.user.orgId },
        include: { hub: { select: { name: true } } },
      }),
      prisma.deliveryAgent.findMany({
        where: { hub: { orgId: ctx.user.orgId }, state: 'ACTIVE' },
        select: { id: true, employeeCode: true },
      }),
      prisma.routeRun.findMany({
        where: { route: { orgId: ctx.user.orgId } },
        orderBy: { serviceDate: 'desc' },
        include: {
          route: { include: { hub: { select: { name: true } } } },
          agent: true,
          deliveries: {
            include: {
              order: {
                select: {
                  orderNo: true,
                  fulfillmentState: true,
                  customer: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    return ok(
      {
        routes: routes.map((r) => ({ id: r.id, name: r.name, code: r.code, hubName: r.hub.name, active: r.active })),
        agents,
        runs: runs.map((run) => ({
          id: run.id,
          runNo: run.runNo,
          routeName: run.route.name,
          hubName: run.route.hub.name,
          serviceDate: run.serviceDate.toISOString().slice(0, 10),
          state: run.state,
          agentId: run.agentId,
          agentCode: run.agent?.employeeCode ?? 'Unassigned',
          stopCount: run.deliveries.length,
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
    const body = postRunSchema.parse(await req.json());

    if ('runId' in body) {
      const run = await prisma.routeRun.findUnique({
        where: { id: body.runId },
        include: { route: { select: { orgId: true, hubId: true } } },
      });
      if (!run || run.route.orgId !== ctx.user.orgId) {
        throw new AppError(404, 'ROUTE_RUN_NOT_FOUND', 'error.notFound');
      }
      requirePermission(ctx, 'routes.assign', run.route.hubId);

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.routeRun.update({
          where: { id: run.id },
          data: {
            state: body.state,
            ...(body.state === 'DISPATCHED' ? { startedAt: new Date() } : {}),
            ...(body.state === 'CLOSED' ? { closedAt: new Date() } : {}),
          },
        });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'route_run.state_changed',
          entityType: 'route_run',
          entityId: run.id,
          beforeRedacted: { state: run.state },
          afterRedacted: { state: body.state },
          requestId,
          reason: `Route run moved to ${body.state}`,
        });
        return res;
      });
      return ok({ id: updated.id, state: updated.state }, { requestId });
    }

    const route = await prisma.route.findFirst({ where: { id: body.routeId, orgId: ctx.user.orgId } });
    if (!route) throw new AppError(404, 'ROUTE_NOT_FOUND', 'error.notFound');
    requirePermission(ctx, 'routes.assign', route.hubId);

    const created = await prisma.$transaction(async (tx) => {
      const run = await tx.routeRun.create({
        data: {
          routeId: route.id,
          serviceDate: new Date(body.serviceDate),
          runNo: body.runNo.toUpperCase(),
          agentId: body.agentId ?? null,
          state: 'PLANNED',
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'route_run.created',
        entityType: 'route_run',
        entityId: run.id,
        afterRedacted: { runNo: run.runNo },
        requestId,
        reason: 'Created route run',
      });
      return run;
    });

    return ok({ id: created.id, runNo: created.runNo }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    const body = patchRunSchema.parse(await req.json());

    const run = await prisma.routeRun.findUnique({
      where: { id: body.id },
      include: { route: { select: { orgId: true, hubId: true } } },
    });
    if (!run || run.route.orgId !== ctx.user.orgId) {
      throw new AppError(404, 'ROUTE_RUN_NOT_FOUND', 'error.notFound');
    }
    requirePermission(ctx, 'routes.assign', run.route.hubId);

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.routeRun.update({
        where: { id: run.id },
        data: {
          ...(body.state !== undefined ? { state: body.state } : {}),
          ...(body.agentId !== undefined ? { agentId: body.agentId } : {}),
        },
      });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'route_run.updated',
        entityType: 'route_run',
        entityId: run.id,
        afterRedacted: body,
        requestId,
        reason: 'Updated route run',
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
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    const run = await prisma.routeRun.findUnique({
      where: { id },
      include: { route: { select: { orgId: true, hubId: true } }, _count: { select: { deliveries: true } } },
    });
    if (!run || run.route.orgId !== ctx.user.orgId) {
      throw new AppError(404, 'ROUTE_RUN_NOT_FOUND', 'error.notFound');
    }
    requirePermission(ctx, 'routes.assign', run.route.hubId);

    const res = await prisma.$transaction(async (tx) => {
      if (run._count.deliveries > 0) {
        await tx.routeRun.update({ where: { id: run.id }, data: { state: 'CLOSED', closedAt: new Date() } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'route_run.closed',
          entityType: 'route_run',
          entityId: run.id,
          requestId,
          reason: 'Closed run (has deliveries)',
        });
        return { mode: 'closed' };
      }

      await tx.routeRun.delete({ where: { id: run.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'route_run.deleted',
        entityType: 'route_run',
        entityId: run.id,
        requestId,
        reason: 'Deleted empty route run',
      });
      return { mode: 'deleted' };
    });

    return ok(res, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
