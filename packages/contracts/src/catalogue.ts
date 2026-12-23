import { z } from 'zod';
import { localeSchema } from './enums';
import { paiseStringSchema, uuidSchema } from './common';

export const serviceabilityQuerySchema = z.object({
  pin: z.string().trim().regex(/^\d{6}$/, 'PIN must be 6 digits'),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});
export type ServiceabilityQuery = z.infer<typeof serviceabilityQuerySchema>;

export const serviceabilityResponseSchema = z.object({
  serviceable: z.boolean(),
  serviceAreaId: uuidSchema.nullable(),
  serviceAreaName: z.string().nullable(),
  hubId: uuidSchema.nullable(),
  hubName: z.string().nullable(),
  cutoffLocal: z.string().nullable(),
  deliveryWindow: z.string().nullable(),
  nextEligibleDate: z.string().nullable(),
  illustrativeNotice: z.string(),
});
export type ServiceabilityResponse = z.infer<typeof serviceabilityResponseSchema>;

export const categoryDtoSchema = z.object({
  id: uuidSchema,
  slug: z.string(),
  parentId: uuidSchema.nullable(),
  sortOrder: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  localeUsed: localeSchema,
});
export type CategoryDto = z.infer<typeof categoryDtoSchema>;

export const productVariantDtoSchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  packSize: z.number().int().positive(),
  unit: z.string(),
  baseVolumeMl: z.number().int().nullable(),
  baseWeightG: z.number().int().nullable(),
  returnable: z.boolean(),
  pricePaise: paiseStringSchema.nullable(),
  taxRateBps: z.number().int().nullable(),
});
export type ProductVariantDto = z.infer<typeof productVariantDtoSchema>;

export const productDtoSchema = z.object({
  id: uuidSchema,
  categoryId: uuidSchema,
  slug: z.string(),
  brand: z.string().nullable(),
  dietaryTags: z.array(z.string()),
  name: z.string(),
  description: z.string().nullable(),
  ingredients: z.string().nullable(),
  allergens: z.string().nullable(),
  localeUsed: localeSchema,
  variants: z.array(productVariantDtoSchema),
});
export type ProductDto = z.infer<typeof productDtoSchema>;
