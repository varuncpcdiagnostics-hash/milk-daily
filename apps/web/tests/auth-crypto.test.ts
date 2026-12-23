import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  sha256Hex,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../src/auth/crypto';
import { dispatchOtp } from '../src/providers/otp';

describe('web auth crypto & mock providers', () => {
  it('hashes and verifies passwords with scrypt timing-safe check', () => {
    const hash = hashPassword('PilotDev!2026');
    expect(verifyPassword('PilotDev!2026', hash)).toBe(true);
    expect(verifyPassword('WrongPass!2026', hash)).toBe(false);
    expect(verifyPassword('anything', null)).toBe(false);
  });

  it('signs and verifies HMAC access tokens and rejects tampered tokens', () => {
    const { token } = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', orgId: '22222222-2222-2222-2222-222222222222', sid: '33333333-3333-3333-3333-333333333333' },
      300
    );
    const verified = verifyAccessToken(token);
    expect(verified?.sub).toBe('11111111-1111-1111-1111-111111111111');

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifyAccessToken(tampered)).toBeNull();
    expect(sha256Hex('abc')).toHaveLength(64);
  });

  it('uses deterministic mock OTP in non-production', async () => {
    const otp = await dispatchOtp({ phoneE164: '+919000000101', purpose: 'CUSTOMER_LOGIN', locale: 'en' });
    expect(otp.channel).toBe('mock');
    expect(otp.code).toBe('123456');
  });
});
