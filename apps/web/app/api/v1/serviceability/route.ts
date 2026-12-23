import { serviceabilityQuerySchema } from '@milk/contracts';
import { getRequestId, handleApiError, ok } from '@/http/responses';
import { checkServiceability } from '@/services/catalogue.service';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const { searchParams } = new URL(req.url);
    const query = serviceabilityQuerySchema.parse({
      pin: searchParams.get('pin'),
      lat: searchParams.get('lat') ?? undefined,
      lng: searchParams.get('lng') ?? undefined,
    });
    const result = await checkServiceability(query);
    return ok(result, { requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
