import { prisma, type Locale } from '@milk/db';

export async function findActiveServiceAreaByPin(pin: string) {
  return prisma.serviceArea.findFirst({
    where: { pin, status: 'ACTIVE', hub: { state: 'ACTIVE' } },
    include: { hub: { select: { id: true, name: true } } },
  });
}

export async function listActiveCategories(locale: Locale) {
  return prisma.category.findMany({
    where: { active: true },
    orderBy: { sortOrder: 'asc' },
    include: {
      translations: {
        where: { locale: { in: Array.from(new Set([locale, 'en'])) as Locale[] } },
      },
    },
  });
}

export async function listActiveProducts(params: { locale: Locale; categorySlug?: string }) {
  return prisma.product.findMany({
    where: {
      active: true,
      ...(params.categorySlug ? { category: { slug: params.categorySlug } } : {}),
    },
    orderBy: [{ category: { sortOrder: 'asc' } }, { slug: 'asc' }],
    include: {
      translations: {
        where: { locale: { in: Array.from(new Set([params.locale, 'en'])) as Locale[] } },
      },
      variants: {
        where: { active: true },
        orderBy: { packSize: 'asc' },
        include: {
          prices: {
            where: {
              validFrom: { lte: new Date() },
              OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
            },
            orderBy: [{ serviceAreaId: 'desc' }, { validFrom: 'desc' }],
            include: { taxCategory: { select: { rateBps: true } } },
          },
        },
      },
    },
  });
}
