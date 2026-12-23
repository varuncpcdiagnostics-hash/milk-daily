import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth, requirePermission } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';
import { writeAuditLog } from '@/services/audit.service';

const createProductSchema = z.object({
  categoryId: z.string().uuid(),
  sku: z.string().trim().min(3).max(40),
  slug: z.string().trim().min(3).max(80),
  nameEn: z.string().trim().min(2).max(120),
  nameTa: z.string().trim().min(2).max(120),
  nameMl: z.string().trim().min(2).max(120),
  packSize: z.coerce.number().int().positive(),
  unit: z.string().trim().min(1).max(16),
  amountPaise: z.coerce.number().int().nonnegative(),
  reason: z.string().trim().min(3).max(300).default('Admin catalogue addition'),
});

const patchProductSchema = z.object({
  id: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  nameEn: z.string().trim().min(2).max(120).optional(),
  nameTa: z.string().trim().min(2).max(120).optional(),
  nameMl: z.string().trim().min(2).max(120).optional(),
  packSize: z.coerce.number().int().positive().optional(),
  unit: z.string().trim().min(1).max(16).optional(),
  amountPaise: z.coerce.number().int().nonnegative().optional(),
  active: z.boolean().optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'catalogue.read');

    const [categories, products] = await Promise.all([
      prisma.category.findMany({
        where: { orgId: ctx.user.orgId },
        orderBy: { sortOrder: 'asc' },
        include: { translations: true },
      }),
      prisma.product.findMany({
        where: { orgId: ctx.user.orgId },
        orderBy: [{ category: { sortOrder: 'asc' } }, { slug: 'asc' }],
        include: {
          translations: true,
          variants: {
            include: {
              prices: {
                where: { serviceAreaId: null },
                orderBy: { validFrom: 'desc' },
                take: 1,
              },
            },
          },
        },
      }),
    ]);

    return ok(
      {
        categories: categories.map((c) => ({
          id: c.id,
          slug: c.slug,
          name: c.translations.find((t) => t.locale === 'en')?.name ?? c.slug,
        })),
        products: products.map((p) => ({
          id: p.id,
          slug: p.slug,
          active: p.active,
          categoryId: p.categoryId,
          nameEn: p.translations.find((t) => t.locale === 'en')?.name ?? p.slug,
          nameTa: p.translations.find((t) => t.locale === 'ta')?.name ?? p.slug,
          nameMl: p.translations.find((t) => t.locale === 'ml')?.name ?? p.slug,
          variants: p.variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            packSize: v.packSize,
            unit: v.unit,
            pricePaise: (v.prices[0]?.amountPaise ?? 0n).toString(10),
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
    requirePermission(ctx, 'catalogue.write');
    const body = createProductSchema.parse(await req.json());

    const created = await prisma.$transaction(async (tx) => {
      const tax = await tx.taxCategory.findFirst({ where: { orgId: ctx.user.orgId } });
      if (!tax) throw new AppError(400, 'TAX_MISSING', 'error.validation');

      const product = await tx.product.create({
        data: {
          orgId: ctx.user.orgId,
          categoryId: body.categoryId,
          slug: body.slug.toLowerCase(),
          brand: 'Nila Pilot',
          active: true,
          translations: {
            create: [
              { locale: 'en', name: body.nameEn },
              { locale: 'ta', name: body.nameTa },
              { locale: 'ml', name: body.nameMl },
            ],
          },
        },
      });

      const variant = await tx.productVariant.create({
        data: {
          orgId: ctx.user.orgId,
          productId: product.id,
          sku: body.sku.toUpperCase(),
          packSize: body.packSize,
          unit: body.unit,
          active: true,
        },
      });

      await tx.price.create({
        data: {
          orgId: ctx.user.orgId,
          variantId: variant.id,
          amountPaise: BigInt(body.amountPaise),
          taxCategoryId: tax.id,
          validFrom: new Date('2026-01-01'),
        },
      });

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'product.created',
        entityType: 'product',
        entityId: product.id,
        afterRedacted: { sku: variant.sku, amountPaise: body.amountPaise },
        requestId,
        reason: body.reason,
      });

      return product;
    });

    return ok({ id: created.id }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'catalogue.write');
    const body = patchProductSchema.parse(await req.json());

    const updated = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: body.id, orgId: ctx.user.orgId },
        include: { variants: { take: 1 } },
      });
      if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'error.notFound');

      if (body.active !== undefined) {
        await tx.product.update({ where: { id: product.id }, data: { active: body.active } });
      }

      const locUpdates: Array<{ locale: 'en' | 'ta' | 'ml'; name?: string }> = [
        { locale: 'en', name: body.nameEn },
        { locale: 'ta', name: body.nameTa },
        { locale: 'ml', name: body.nameMl },
      ];
      for (const l of locUpdates) {
        if (l.name) {
          await tx.productTranslation.upsert({
            where: { productId_locale: { productId: product.id, locale: l.locale } },
            update: { name: l.name },
            create: { productId: product.id, locale: l.locale, name: l.name },
          });
        }
      }

      const targetVariantId = body.variantId ?? product.variants[0]?.id;
      if (targetVariantId) {
        if (body.packSize !== undefined || body.unit !== undefined) {
          await tx.productVariant.update({
            where: { id: targetVariantId },
            data: {
              ...(body.packSize !== undefined ? { packSize: body.packSize } : {}),
              ...(body.unit !== undefined ? { unit: body.unit } : {}),
            },
          });
        }
        if (body.amountPaise !== undefined) {
          const existingPrice = await tx.price.findFirst({
            where: { variantId: targetVariantId, serviceAreaId: null },
            orderBy: { validFrom: 'desc' },
          });
          if (existingPrice) {
            await tx.price.update({
              where: { id: existingPrice.id },
              data: { amountPaise: BigInt(body.amountPaise) },
            });
          }
        }
      }

      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'product.updated',
        entityType: 'product',
        entityId: product.id,
        afterRedacted: { nameEn: body.nameEn, amountPaise: body.amountPaise, active: body.active },
        requestId,
        reason: 'Updated in admin portal',
      });
      return product;
    });

    return ok({ id: updated.id }, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'catalogue.write');
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') ?? (await req.json().catch(() => ({}))).id;
    if (!id) throw new AppError(400, 'ID_REQUIRED', 'error.validation');

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id, orgId: ctx.user.orgId },
        include: {
          variants: {
            include: { _count: { select: { orderItems: true, subscriptions: true, purchaseItems: true, stockBatches: true } } },
          },
        },
      });
      if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'error.notFound');

      const hasHistory = product.variants.some(
        (v) =>
          v._count.orderItems > 0 ||
          v._count.subscriptions > 0 ||
          v._count.purchaseItems > 0 ||
          v._count.stockBatches > 0
      );

      if (hasHistory) {
        await tx.product.update({ where: { id: product.id }, data: { active: false } });
        await writeAuditLog(tx, {
          orgId: ctx.user.orgId,
          actorId: ctx.user.id,
          action: 'product.deactivated',
          entityType: 'product',
          entityId: product.id,
          requestId,
          reason: 'Deactivated (referenced by history)',
        });
        return { mode: 'deactivated' };
      }

      const variantIds = product.variants.map((v) => v.id);
      if (variantIds.length > 0) {
        await tx.price.deleteMany({ where: { variantId: { in: variantIds } } });
        await tx.productVariant.deleteMany({ where: { id: { in: variantIds } } });
      }
      await tx.product.delete({ where: { id: product.id } });
      await writeAuditLog(tx, {
        orgId: ctx.user.orgId,
        actorId: ctx.user.id,
        action: 'product.deleted',
        entityType: 'product',
        entityId: product.id,
        requestId,
        reason: 'Deleted unreferenced product',
      });
      return { mode: 'deleted' };
    });

    return ok(result, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
