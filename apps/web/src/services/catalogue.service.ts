import type {
  CategoryDto,
  Locale,
  ProductDto,
  ServiceabilityQuery,
  ServiceabilityResponse,
} from '@milk/contracts';
import { getNextEligibleServiceDate } from '@milk/domain';
import { resolveGeocodeFallback } from '@/providers/maps';
import {
  findActiveServiceAreaByPin,
  listActiveCategories,
  listActiveProducts,
} from '@/repositories/catalogue.repo';

export async function checkServiceability(query: ServiceabilityQuery): Promise<ServiceabilityResponse> {
  const area = await findActiveServiceAreaByPin(query.pin);
  if (!area) {
    await resolveGeocodeFallback(query.pin);
    return {
      serviceable: false,
      serviceAreaId: null,
      serviceAreaName: null,
      hubId: null,
      hubName: null,
      cutoffLocal: null,
      deliveryWindow: null,
      nextEligibleDate: null,
      illustrativeNotice: 'Illustrative pilot zones & prices — subject to owner approval.',
    };
  }

  const nextEligibleDate = getNextEligibleServiceDate(area.cutoffLocal);
  return {
    serviceable: true,
    serviceAreaId: area.id,
    serviceAreaName: area.name,
    hubId: area.hub.id,
    hubName: area.hub.name,
    cutoffLocal: area.cutoffLocal,
    deliveryWindow: area.deliveryWindow,
    nextEligibleDate,
    illustrativeNotice: 'Illustrative pilot zones & prices — subject to owner approval.',
  };
}

export async function getLocalizedCategories(locale: Locale): Promise<CategoryDto[]> {
  const rows = await listActiveCategories(locale);
  return rows.map((row) => {
    const exact = row.translations.find((tr) => tr.locale === locale);
    const fallback = row.translations.find((tr) => tr.locale === 'en');
    const chosen = exact ?? fallback;

    return {
      id: row.id,
      slug: row.slug,
      parentId: row.parentId,
      sortOrder: row.sortOrder,
      name: chosen?.name ?? row.slug,
      description: chosen?.description ?? null,
      localeUsed: (chosen?.locale as Locale) ?? 'en',
    };
  });
}

export async function getLocalizedProducts(params: {
  locale: Locale;
  categorySlug?: string;
  areaId?: string;
}): Promise<ProductDto[]> {
  const rows = await listActiveProducts({
    locale: params.locale,
    categorySlug: params.categorySlug,
  });

  return rows.map((p) => {
    const exact = p.translations.find((tr) => tr.locale === params.locale);
    const fallback = p.translations.find((tr) => tr.locale === 'en');
    const chosen = exact ?? fallback;

    return {
      id: p.id,
      categoryId: p.categoryId,
      slug: p.slug,
      brand: p.brand,
      dietaryTags: p.dietaryTags,
      name: chosen?.name ?? p.slug,
      description: chosen?.description ?? null,
      ingredients: chosen?.ingredients ?? null,
      allergens: chosen?.allergens ?? null,
      localeUsed: (chosen?.locale as Locale) ?? 'en',
      variants: p.variants.map((v) => {
        const areaPrice = params.areaId
          ? v.prices.find((pr) => pr.serviceAreaId === params.areaId)
          : undefined;
        const defaultPrice = v.prices.find((pr) => pr.serviceAreaId === null);
        const activePrice = areaPrice ?? defaultPrice;

        return {
          id: v.id,
          sku: v.sku,
          packSize: v.packSize,
          unit: v.unit,
          baseVolumeMl: v.baseVolumeMl,
          baseWeightG: v.baseWeightG,
          returnable: v.returnable,
          pricePaise: activePrice ? activePrice.amountPaise.toString(10) : null,
          taxRateBps: activePrice ? activePrice.taxCategory.rateBps : null,
        };
      }),
    };
  });
}
