import type { Locale, OtpPurpose } from '@milk/contracts';
import { getServerEnv } from '@/env';
import { AppError } from '@/http/responses';

export interface OtpDispatchResult {
  code: string;
  channel: 'mock' | 'sms';
  mockHint?: string;
}

export async function dispatchOtp(params: {
  phoneE164: string;
  purpose: OtpPurpose;
  locale?: Locale;
}): Promise<OtpDispatchResult> {
  void params;
  const env = getServerEnv();

  if (env.OTP_PROVIDER === 'mock') {
    if (env.NODE_ENV === 'production') {
      throw new AppError(503, 'OTP_PROVIDER_DISABLED', 'error.generic', 'Mock OTP cannot run in production');
    }
    return {
      code: env.MOCK_OTP_CODE,
      channel: 'mock',
      mockHint: env.MOCK_OTP_CODE,
    };
  }

  if (!env.OTP_PROVIDER_KEY) {
    throw new AppError(503, 'OTP_PROVIDER_UNCONFIGURED', 'error.generic', 'Live OTP provider key is missing');
  }

  // Live SMS provider adapter hook (implemented after owner provider signoff)
  throw new AppError(503, 'OTP_PROVIDER_NOT_ENABLED', 'error.generic', 'Live OTP provider requires launch approval');
}
