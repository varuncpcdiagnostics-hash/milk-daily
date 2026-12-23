import type {
  AdminUserSummary,
  ApiErrorEnvelope,
  AssignRoleInput,
  AuditLogDto,
  AuthSessionResponse,
  AuthUser,
  CategoryDto,
  CreateAdminUserInput,
  Locale,
  OtpRequestInput,
  OtpRequestResponse,
  OtpVerifyInput,
  ProductDto,
  ServiceabilityQuery,
  ServiceabilityResponse,
  StaffLoginInput,
  UpdateProfileInput,
} from '@milk/contracts';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly messageKey: string;
  readonly requestId: string;
  readonly details?: Record<string, unknown>;

  constructor(status: number, envelope: ApiErrorEnvelope) {
    super(envelope.error.message ?? envelope.error.code);
    this.status = status;
    this.code = envelope.error.code;
    this.messageKey = envelope.error.messageKey;
    this.requestId = envelope.requestId;
    this.details = envelope.error.details;
  }
}

export type ApiCredentialsMode = 'include' | 'omit' | 'same-origin';

export interface ApiClientConfig {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  fetchImpl?: typeof fetch;
  credentials?: ApiCredentialsMode;
}

export class MilkApiClient {
  private readonly baseUrl: string;
  private readonly getAccessToken?: () => string | null | Promise<string | null>;
  private readonly fetchImpl: typeof fetch;
  private readonly credentials: ApiCredentialsMode;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.getAccessToken = config.getAccessToken;
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.credentials = config.credentials ?? 'include';
  }

  private async request<T>(
    path: string,
    init: RequestInit & { idempotencyKey?: string } = {}
  ): Promise<{ data: T; requestId: string; page?: { nextCursor: string | null; hasMore: boolean } }> {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (init.idempotencyKey) {
      headers.set('Idempotency-Key', init.idempotencyKey);
    }
    if (this.getAccessToken) {
      const token = await this.getAccessToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: this.credentials as RequestInit['credentials'],
    });

    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      const errorEnvelope = json as unknown as ApiErrorEnvelope;
      throw new ApiClientError(
        res.status,
        errorEnvelope?.error
          ? errorEnvelope
          : {
              error: { code: 'HTTP_ERROR', messageKey: 'error.generic' },
              requestId: 'unknown',
            }
      );
    }

    return json as { data: T; requestId: string; page?: { nextCursor: string | null; hasMore: boolean } };
  }

  requestOtp(input: OtpRequestInput) {
    return this.request<OtpRequestResponse>('/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  verifyOtp(input: OtpVerifyInput) {
    return this.request<AuthSessionResponse>('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  staffLogin(input: StaffLoginInput) {
    return this.request<AuthSessionResponse>('/auth/staff/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  refreshSession(refreshToken?: string) {
    return this.request<AuthSessionResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
  }

  logout() {
    return this.request<{ loggedOut: boolean }>('/auth/logout', {
      method: 'POST',
    });
  }

  getMe() {
    return this.request<AuthUser>('/me');
  }

  updateMe(input: UpdateProfileInput) {
    return this.request<AuthUser>('/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  checkServiceability(query: ServiceabilityQuery) {
    const qs = new URLSearchParams({ pin: query.pin });
    if (query.lat !== undefined) qs.set('lat', String(query.lat));
    if (query.lng !== undefined) qs.set('lng', String(query.lng));
    return this.request<ServiceabilityResponse>(`/serviceability?${qs.toString()}`);
  }

  getCategories(locale: Locale = 'en') {
    return this.request<CategoryDto[]>(`/categories?locale=${encodeURIComponent(locale)}`);
  }

  getProducts(params: { locale?: Locale; category?: string; areaId?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.locale) qs.set('locale', params.locale);
    if (params.category) qs.set('category', params.category);
    if (params.areaId) qs.set('areaId', params.areaId);
    return this.request<ProductDto[]>(`/products?${qs.toString()}`);
  }

  listAdminUsers() {
    return this.request<AdminUserSummary[]>('/admin/users');
  }

  createAdminUser(input: CreateAdminUserInput) {
    return this.request<AdminUserSummary>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  assignUserRole(userId: string, input: AssignRoleInput) {
    return this.request<AdminUserSummary>(`/admin/users/${encodeURIComponent(userId)}/roles`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  listAuditLogs() {
    return this.request<AuditLogDto[]>('/admin/audit-logs');
  }
}
