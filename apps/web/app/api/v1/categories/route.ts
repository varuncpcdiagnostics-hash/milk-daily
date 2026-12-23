import { normalizeLocale } from '@milk/i18n';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { getLocalizedCategories } from '@/services/catalogue.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const { searchParams } = new URL(req.url);
    const locale = normalizeLocale(searchParams.get('locale'));
    const categories = await getLocalizedCategories(locale);
    return ok(categories, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
