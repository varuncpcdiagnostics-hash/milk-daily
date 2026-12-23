import { z } from 'zod';
import { actorRoleCodeSchema, localeSchema, otpPurposeSchema, permissionCodeSchema, userStatusSchema } from './enums';
import { phoneE164Schema, uuidSchema } from './common';

export const otpRequestSchema = z.object({
  phone: phoneE164Schema,
  purpose: otpPurposeSchema.default('CUSTOMER_LOGIN'),
  locale: localeSchema.optional(),
});
export type OtpRequestInput = z.infer<typeof otpRequestSchema>;

export const otpRequestResponseSchema = z.object({
  challengeId: uuidSchema,
  expiresAt: z.string().datetime(),
  deliveryChannel: z.enum(['sms', 'mock']),
  mockHint: z.string().optional(),
});
export type OtpRequestResponse = z.infer<typeof otpRequestResponseSchema>;

export const otpVerifySchema = z.object({
  challengeId: uuidSchema,
  code: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  deviceId: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  locale: localeSchema.optional(),
});
export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

export const staffLoginSchema = z.object({
  identifier: z.string().trim().min(3).max(160), // email or E.164 phone
  password: z.string().min(8).max(128),
  mfaProof: z.string().trim().optional(),
  deviceId: z.string().trim().min(1).max(128).optional(),
});
export type StaffLoginInput = z.infer<typeof staffLoginSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(16).optional(),
});

export const authRoleAssignmentSchema = z.object({
  roleCode: actorRoleCodeSchema,
  roleName: z.string(),
  hubId: uuidSchema.nullable(),
  hubName: z.string().nullable(),
});

export const authUserSchema = z.object({
  id: uuidSchema,
  orgId: uuidSchema,
  phoneE164: z.string(),
  email: z.string().email().nullable(),
  name: z.string().nullable(),
  status: userStatusSchema,
  locale: localeSchema,
  roles: z.array(authRoleAssignmentSchema),
  permissions: z.array(permissionCodeSchema),
  customerId: uuidSchema.nullable(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const authSessionResponseSchema = z.object({
  user: authUserSchema,
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresAt: z.string().datetime(),
});
export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  locale: localeSchema.optional(),
  marketingOptIn: z.boolean().optional(),
  pushOptIn: z.boolean().optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
