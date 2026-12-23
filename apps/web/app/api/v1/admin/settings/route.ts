import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const updateSettingsSchema = z.object({
  orgName: z.string().trim().min(2).max(160),
  defaultCutoffLocal: z.string().regex(/^\d{2}:\d{2}$/),
  defaultDeliveryWindow: z.string().trim().min(3).max(40),
  allowMonthlyCreditForApprovedOnly: z.boolean(),
  reason: z.string().trim().min(3).max(300),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'org.manage');

    const [org, policy] = await Promise.all([
      prisma.organization.findUniqueOrThrow({ where: { id: ctx.user.orgId } }),
      prisma.setting.findUnique({
        where: {
          scopeType_scopeId_key: { scopeType: 'ORG', scopeId: ctx.user.orgId, key: 'pilot_policy' },
        },
      }),
    ]);

    const val = (policy?.valueJson ?? {}) as Record<string, unknown>;
    return ok(
      {
        orgId: org.id,
        orgName: org.name,
        slug: org.slug,
        timezone: org.timezone,
        currency: org.currency,
        defaultCutoffLocal: typeof val.defaultCutoffLocal === 'string' ? val.defaultCutoffLocal : '21:00',
        defaultDeliveryWindow:
          typeof val.defaultDeliveryWindow === 'string' ? val.defaultDeliveryWindow : '05:30-07:30',
        allowMonthlyCreditForApprovedOnly:
          typeof val.allowMonthlyCreditForApprovedOnly === 'boolean'
            ? val.allowMonthlyCreditForApprovedOnly
            : true,
      },
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'org.manage');
    const body = updateSettingsSchema.parse(await req.json());

    const result = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({
        where: { id: ctx.user.orgId },
        data: { name: body.orgName },
      });

      await tx.setting.upsert({
        where: {
          scopeType_scopeId_key: { scopeType: 'ORG', scopeId: ctx.user.orgId, key: 'pilot_policy' },
        },
        update: {
          valueJson: {
            defaultCutoffLocal: body.defaultCutoffLocal,
            defaultDeliveryWindow: body.defaultDeliveryWindow,
            allowMonthlyCreditForApprovedOnly: body.allowMonthlyCreditForApprovedOnly,
          },
        },
        create: {
          orgId: ctx.user.orgId,
          scopeType: 'ORG',
          scopeId: ctx.user.orgId,
          key: 'pilot_policy',
          valueJson: {
            defaultCutoffLocal: body.defaultCutoffLocal,
            defaultDeliveryWindow: body.defaultDeliveryWindow,
            allowMonthlyCreditForApprovedOnly: body.allowMonthlyCreditForApprovedOnly,
          },
        },
      });

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'org_settings.updated',
        entityType: 'organization',
        entityId: org.id,
        afterRedacted: {
          orgName: body.orgName,
          defaultCutoffLocal: body.defaultCutoffLocal,
          defaultDeliveryWindow: body.defaultDeliveryWindow,
        },
        requestId,
        reason: body.reason,
      });

      return org;
    });

    return ok({ orgName: result.name, updated: true }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
