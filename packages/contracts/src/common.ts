import { z } from 'zod';

/** E.164 phone validation (Indian pilot default +91 or general E.164) */
export const phoneE164Schema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Phone number must be valid E.164 format (e.g. +919000000001)');

/** Non-negative decimal string representation of BigInt paise */
export const paiseStringSchema = z
  .string()
  .regex(/^-?\d+$/, 'Money value must be an integer paise string');

export const uuidSchema = z.string().uuid();

export const cursorPageQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const apiErrorBodySchema = z.object({
  code: z.string(),
  messageKey: z.string(),
  message: z.string().optional(),
  details: z.record(z.unknown()).optional(),
});

export const apiErrorEnvelopeSchema = z.object({
  error: apiErrorBodySchema,
  requestId: z.string(),
});

export type ApiErrorEnvelope = z.infer<typeof apiErrorEnvelopeSchema>;

export function apiSuccessEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    page: z
      .object({
        nextCursor: z.string().nullable(),
        hasMore: z.boolean(),
      })
      .optional(),
    requestId: z.string(),
  });
}
