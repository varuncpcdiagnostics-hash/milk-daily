import { randomUUID } from 'node:crypto';
import { getServerEnv } from '@/env';
import { AppError } from '@/http/responses';

export async function createSignedUploadIntent(params: {
  mimeType: string;
  ownerUserId: string;
  scope: string;
}): Promise<{ provider: 'mock' | 'cloudinary'; objectKey: string; uploadUrl: string }> {
  const env = getServerEnv();
  const objectKey = `${params.scope}/${params.ownerUserId}/${randomUUID()}`;
  if (env.STORAGE_PROVIDER === 'mock') {
    return {
      provider: 'mock',
      objectKey,
      uploadUrl: `${env.APP_BASE_URL}/api/v1/assets/mock-upload/${encodeURIComponent(objectKey)}`,
    };
  }
  if (!env.CLOUDINARY_URL) {
    throw new AppError(503, 'STORAGE_UNCONFIGURED', 'error.generic');
  }
  throw new AppError(503, 'STORAGE_LIVE_REQUIRES_APPROVAL', 'error.generic');
}
