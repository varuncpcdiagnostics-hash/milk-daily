import { prisma } from '@milk/db';
import { getRequestId, handleApiError, ok } from '@/http/responses';

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    await prisma.$queryRaw`SELECT 1`;
    return ok(
      {
        status: 'ok',
        database: 'connected',
        timezone: 'Asia/Kolkata',
        phase: 'phase-1-foundation',
      },
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
