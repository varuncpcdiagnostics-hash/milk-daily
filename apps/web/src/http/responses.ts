import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly messageKey: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    messageKey: string,
    message?: string,
    details?: Record<string, unknown>
  ) {
    super(message ?? code);
    this.status = status;
    this.code = code;
    this.messageKey = messageKey;
    this.details = details;
  }
}

export function getRequestId(req?: Request): string {
  const incoming = req?.headers.get('x-request-id');
  if (incoming && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return randomUUID();
}

export function ok<T>(
  data: T,
  options?: { status?: number; requestId?: string; page?: { nextCursor: string | null; hasMore: boolean } }
) {
  const requestId = options?.requestId ?? randomUUID();
  const body = options?.page ? { data, page: options.page, requestId } : { data, requestId };
  return NextResponse.json(body, {
    status: options?.status ?? 200,
    headers: { 'x-request-id': requestId },
  });
}

export function handleApiError(err: unknown, requestId: string) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          messageKey: err.messageKey,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
        requestId,
      },
      { status: err.status, headers: { 'x-request-id': requestId } }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          messageKey: 'error.validation',
          details: { issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
        },
        requestId,
      },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }

  console.error('[api-error]', { requestId, err: err instanceof Error ? err.message : 'unknown' });
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        messageKey: 'error.generic',
      },
      requestId,
    },
    { status: 500, headers: { 'x-request-id': requestId } }
  );
}
