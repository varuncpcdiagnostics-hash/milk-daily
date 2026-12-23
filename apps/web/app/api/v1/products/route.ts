import { normalizeLocale } from '@milk/i18n';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { getLocalizedProducts } from '@/services/catalogue.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const { searchParams } = new URL(req.url);
    const locale = normalizeLocale(searchParams.get('locale'));
    const categorySlug = searchParams.get('category') ?? undefined;
    const areaId = searchParams.get('areaId') ?? undefined;
    const products = await getLocalizedProducts({ locale, categorySlug, areaId });
    return ok(products, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
