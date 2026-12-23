import { z } from 'zod';
import { actorRoleCodeSchema, localeSchema, userStatusSchema } from './enums';
import { phoneE164Schema, uuidSchema } from './common';

export const createAdminUserSchema = z.object({
  phoneE164: phoneE164Schema,
  email: z.string().email().optional(),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(128).optional(),
  locale: localeSchema.default('en'),
  roleCode: actorRoleCodeSchema,
  hubId: uuidSchema.nullable().optional(),
  reason: z.string().trim().min(3).max(300),
});
export type CreateAdminUserInput = z.infer<typeof createAdminUserSchema>;

export const assignRoleSchema = z.object({
  roleCode: actorRoleCodeSchema,
  hubId: uuidSchema.nullable().optional(),
  reason: z.string().trim().min(3).max(300),
});
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;

export const createServiceAreaSchema = z.object({
  hubId: uuidSchema,
  name: z.string().trim().min(2).max(120),
  pin: z.string().trim().regex(/^\d{6}$/),
  cutoffLocal: z.string().regex(/^\d{2}:\d{2}$/).default('21:00'),
  deliveryWindow: z.string().trim().min(3).max(60).default('05:30-07:30'),
  reason: z.string().trim().min(3).max(300),
});
export type CreateServiceAreaInput = z.infer<typeof createServiceAreaSchema>;

export const adminUserSummarySchema = z.object({
  id: uuidSchema,
  phoneE164: z.string(),
  email: z.string().nullable(),
  status: userStatusSchema,
  locale: localeSchema,
  lastLoginAt: z.string().datetime().nullable(),
  roles: z.array(
    z.object({
      roleCode: actorRoleCodeSchema,
      roleName: z.string(),
      hubId: uuidSchema.nullable(),
      hubName: z.string().nullable(),
    })
  ),
});
export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>;

export const auditLogDtoSchema = z.object({
  id: uuidSchema,
  actorId: uuidSchema.nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  reason: z.string().nullable(),
  requestId: z.string(),
  at: z.string().datetime(),
  beforeRedacted: z.unknown().nullable(),
  afterRedacted: z.unknown().nullable(),
});
export type AuditLogDto = z.infer<typeof auditLogDtoSchema>;
