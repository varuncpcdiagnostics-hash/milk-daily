import { z } from 'zod';

const providerModeSchema = z.enum(['mock', 'live']).default('mock');

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_DATABASE_URL: z.string().min(1).optional(),
  APP_BASE_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_API_BASE_URL: z.string().min(1).default('http://localhost:3000/api/v1'),
  AUTH_SECRET: z.string().min(16, 'AUTH_SECRET must be at least 16 characters'),
  OTP_PROVIDER: z.enum(['mock', 'msg91', 'twilio']).default('mock'),
  OTP_PROVIDER_KEY: z.string().optional().default(''),
  MOCK_OTP_CODE: z.string().regex(/^\d{6}$/).default('123456'),
  PAYMENT_PROVIDER: providerModeSchema,
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),
  PUSH_PROVIDER: providerModeSchema,
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional().default(''),
  MAPS_PROVIDER: providerModeSchema,
  GOOGLE_MAPS_SERVER_KEY: z.string().optional().default(''),
  STORAGE_PROVIDER: providerModeSchema,
  CLOUDINARY_URL: z.string().optional().default(''),
  JOB_SIGNING_SECRET: z.string().min(16).default('dev-job-signing-secret-change-me'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  return serverEnvSchema.parse(raw);
}

export const mobileEnvSchema = z.object({
  EXPO_PUBLIC_API_BASE_URL: z.string().url().default('http://localhost:3000/api/v1'),
});

export type MobileEnv = z.infer<typeof mobileEnvSchema>;
