import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const runActionSchema = z.object({
  runId: z.string().uuid(),
  state: z.enum(['PLANNED', 'DISPATCHED', 'COMPLETED', 'CLOSED']),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'routes.read');

    const [routes, runs] = await Promise.all([
      prisma.route.findMany({
        where: { orgId: ctx.user.orgId },
        include: { hub: { select: { name: true } } },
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
        runs: runs.map((run) => ({
          id: run.id,
          runNo: run.runNo,
          routeName: run.route.name,
          hubName: run.route.hub.name,
          serviceDate: run.serviceDate.toISOString().slice(0, 10),
          state: run.state,
          agentCode: run.agent?.employeeCode ?? 'Unassigned',
          stopCount: run.deliveries.length,
          stops: run.deliveries.map((d) => ({
            id: d.id,
            stopSequence: d.stopSequence,
            state: d.state,
            orderNo: d.order.orderNo,
            customerName: d.order.customer.name,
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
    const body = runActionSchema.parse(await req.json());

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
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
