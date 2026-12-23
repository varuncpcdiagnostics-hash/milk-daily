import type { NextResponse } from 'next/server';
import { getServerEnv } from '@/env';

export const ACCESS_COOKIE_NAME = 'milk_access_token';
export const REFRESH_COOKIE_NAME = 'milk_refresh_token';

export function attachSessionCookies(
  res: NextResponse,
  tokens: { accessToken: string; refreshToken: string; accessExpiresAt: Date; refreshExpiresAt: Date }
) {
  const isProd = getServerEnv().NODE_ENV === 'production';

  res.cookies.set(ACCESS_COOKIE_NAME, tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    expires: tokens.accessExpiresAt,
  });

  res.cookies.set(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    expires: tokens.refreshExpiresAt,
  });
}

export function clearSessionCookies(res: NextResponse) {
  const isProd = getServerEnv().NODE_ENV === 'production';
  res.cookies.set(ACCESS_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(REFRESH_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: 0,
  });
}
