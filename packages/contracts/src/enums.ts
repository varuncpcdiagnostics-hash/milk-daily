import { z } from 'zod';

export const localeSchema = z.enum(['en', 'ta', 'ml']);
export type Locale = z.infer<typeof localeSchema>;

export const actorRoleCodeSchema = z.enum([
  'OWNER_SUPER_ADMIN',
  'OPERATIONS_ADMIN',
  'WAREHOUSE_STAFF',
  'DISTRIBUTION_MANAGER',
  'DELIVERY_PARTNER',
  'PROCUREMENT_QC',
  'FINANCE',
  'SUPPORT_MARKETING',
  'CUSTOMER',
]);
export type ActorRoleCode = z.infer<typeof actorRoleCodeSchema>;

export const PERMISSION_CODES = [
  'org.manage',
  'users.read',
  'users.write',
  'roles.assign',
  'audit.read',
  'catalogue.read',
  'catalogue.write',
  'service_areas.read',
  'service_areas.write',
  'customers.read',
  'customers.write',
  'subscriptions.read',
  'subscriptions.write',
  'orders.read',
  'orders.write',
  'inventory.read',
  'inventory.adjust',
  'procurement.read',
  'procurement.write',
  'qc.inspect',
  'qc.release',
  'routes.read',
  'routes.assign',
  'delivery.execute',
  'finance.read',
  'finance.post',
  'finance.refund.approve',
  'support.read',
  'support.write',
  'marketing.write',
  'reports.read',
] as const;

export const permissionCodeSchema = z.enum(PERMISSION_CODES);
export type PermissionCode = z.infer<typeof permissionCodeSchema>;

export const userStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'DISABLED']);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const otpPurposeSchema = z.enum(['CUSTOMER_LOGIN', 'STAFF_MFA', 'PHONE_CHANGE']);
export type OtpPurpose = z.infer<typeof otpPurposeSchema>;

export const billingModeSchema = z.enum(['PREPAID', 'MONTHLY_CREDIT']);
export type BillingMode = z.infer<typeof billingModeSchema>;

export const subscriptionFrequencySchema = z.enum(['DAILY', 'ALTERNATE', 'SELECTED_DAYS', 'WEEKLY']);
export type SubscriptionFrequency = z.infer<typeof subscriptionFrequencySchema>;

export const subscriptionStateSchema = z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED']);
export type SubscriptionState = z.infer<typeof subscriptionStateSchema>;

export const orderFulfillmentStateSchema = z.enum([
  'PLANNED',
  'LOCKED',
  'ALLOCATED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'PARTIAL',
  'FAILED',
  'CANCELLED',
]);
export type OrderFulfillmentState = z.infer<typeof orderFulfillmentStateSchema>;

export const paymentStateSchema = z.enum([
  'UNPAID',
  'AUTHORIZED',
  'PAID',
  'PARTIALLY_PAID',
  'FAILED',
  'EXPIRED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
]);
export type PaymentState = z.infer<typeof paymentStateSchema>;
