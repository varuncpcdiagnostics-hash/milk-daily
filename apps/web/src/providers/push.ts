import { getServerEnv } from '@/env';

export async function sendPushNotification(params: {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<{ accepted: boolean; provider: 'mock' | 'fcm' }> {
  void params;
  const env = getServerEnv();
  if (env.PUSH_PROVIDER === 'mock') {
    return { accepted: true, provider: 'mock' };
  }
  return { accepted: false, provider: 'fcm' };
}
