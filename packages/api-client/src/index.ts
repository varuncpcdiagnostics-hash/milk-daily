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

  // --- Phases 2-8 Customer SDK ---

  getAddresses() {
    return this.request<
      Array<{
        id: string;
        line1: string;
        pin: string;
        city: string;
        isDefault: boolean;
        serviceArea?: { id: string; name: string; cutoffLocal: string } | null;
      }>
    >('/addresses');
  }

  createAddress(input: {
    line1: string;
    pin: string;
    city?: string;
    state?: string;
    landmark?: string;
    isDefault?: boolean;
  }) {
    return this.request<{ id: string; line1: string; pin: string }>('/addresses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getCart() {
    return this.request<{
      id: string;
      items: Array<{
        id: string;
        variantId: string;
        qty: number;
        intent: string;
        sku?: string;
        packSize?: number;
        unit?: string;
        productName?: string;
        pricePaise?: string;
      }>;
    } | null>('/cart');
  }

  upsertCartItem(input: {
    variantId: string;
    qty?: number;
    delta?: number;
    pin?: string;
    addressLine1?: string;
    intent?: 'ONE_TIME' | 'SUBSCRIPTION';
    addressId?: string;
  }) {
    return this.request<{
      id: string;
      items: Array<{
        id: string;
        variantId: string;
        qty: number;
        intent: string;
        sku?: string;
        packSize?: number;
        unit?: string;
        productName?: string;
        pricePaise?: string;
      }>;
    }>('/cart', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  clearCart() {
    return this.request<{ cleared: boolean }>('/cart', { method: 'DELETE' });
  }

  createCheckoutQuote(input: {
    couponCode?: string;
    addressId?: string;
    items?: Array<{ variantId: string; qty: number }>;
  }) {
    return this.request<{
      quoteId: string;
      expiresAt: string;
      nextEligibleDate: string;
      subtotalPaise: string;
      discountPaise: string;
      taxPaise: string;
      totalPaise: string;
    }>('/checkout/quote', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  confirmCheckout(
    input: { quoteId: string; paymentMode?: 'PREPAID' | 'GATEWAY' | 'COD' },
    idempotencyKey: string
  ) {
    return this.request<{
      orderId: string;
      orderNo: string;
      serviceDate: string;
      paymentMode?: string;
      totalPaise: string;
    }>('/checkout/confirm', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(input),
    });
  }

  getSubscriptions() {
    return this.request<
      Array<{
        id: string;
        state: string;
        startDate: string;
        sku: string;
        productName: string;
        packSize: number;
        unit: string;
        pricePaise: string;
        frequency: string;
        quantity: number;
      }>
    >('/subscriptions');
  }

  createSubscription(input: {
    variantId: string;
    frequency?: 'DAILY' | 'ALTERNATE' | 'SELECTED_DAYS' | 'WEEKLY';
    weekdays?: number[];
    quantity: number;
    pin?: string;
  }) {
    return this.request<{ id: string; state: string; startDate: string }>('/subscriptions', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  setSubscriptionOverride(
    subscriptionId: string,
    serviceDate: string,
    input: { quantity: number; reason?: string }
  ) {
    return this.request<{ id: string; date: string; quantity: number }>(
      `/subscriptions/${encodeURIComponent(subscriptionId)}/overrides/${encodeURIComponent(serviceDate)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      }
    );
  }

  deleteSubscriptionOverride(subscriptionId: string, serviceDate: string) {
    return this.request<{ restored: boolean }>(
      `/subscriptions/${encodeURIComponent(subscriptionId)}/overrides/${encodeURIComponent(serviceDate)}`,
      { method: 'DELETE' }
    );
  }

  getSubscriptionCalendar(subscriptionId: string) {
    return this.request<{
      subscriptionId: string;
      days: Array<{
        serviceDate: string;
        eligible: boolean;
        effectiveQuantity: number;
        reason: string;
      }>;
    }>(`/subscriptions/${encodeURIComponent(subscriptionId)}/calendar`);
  }

  pauseSubscription(
    subscriptionId: string,
    input: { fromDate: string; toDate: string; reason?: string }
  ) {
    return this.request<{ id: string; fromDate: string; toDate: string }>(
      `/subscriptions/${encodeURIComponent(subscriptionId)}/pauses`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  }

  getOrders() {
    return this.request<
      Array<{
        id: string;
        orderNo: string;
        serviceDate: string;
        fulfillmentState: string;
        paymentState: string;
        totalPaise: string;
      }>
    >('/orders');
  }

  getWallet() {
    return this.request<{
      balancePaise: string;
      reservedPaise?: string;
      ledger: Array<{ id: string; type: string; deltaBalance: string; createdAt: string }>;
    }>('/wallet');
  }

  createPaymentIntent(input: { amountPaise: number; orderId?: string; invoiceId?: string }) {
    return this.request<{
      paymentId: string;
      provider: string;
      providerOrderId: string;
      amountPaise: string;
      currency: string;
    }>('/payments/intents', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getTickets() {
    return this.request<
      Array<{ id: string; subject: string; category: string; status: string }>
    >('/tickets');
  }

  createTicket(input: {
    subject: string;
    category?: 'MISSED_DELIVERY' | 'SPOILAGE' | 'BILL_ISSUE' | 'OTHER';
    body: string;
  }) {
    return this.request<{ id: string; subject: string; status: string }>('/tickets', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getReferrals() {
    return this.request<{
      referralCode: string | null;
      referrals: Array<{ id: string; status: string; rewardPaise: string }>;
    }>('/referrals');
  }

  applyReferral(code: string) {
    return this.request<{ id: string; status: string }>('/referrals', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  // --- Phases 2-8 Rider SDK ---

  getRiderRoutesToday() {
    return this.request<{
      businessDate: string;
      runs: Array<{
        id: string;
        runNo: string;
        routeName: string;
        serviceDate: string;
        state: string;
        manifestVersion: number;
        stops: Array<{
          deliveryId: string;
          stopSequence: number;
          state: string;
          orderNo: string;
          customerName: string;
          addressLine1: string;
          pin: string;
          landmark?: string | null;
          items: Array<{
            orderItemId: string;
            variantId: string;
            sku: string;
            requestedQty: number;
            deliveredQty: number;
          }>;
        }>;
      }>;
    }>('/rider/routes/today');
  }

  confirmDeliveryStop(
    deliveryId: string,
    input: {
      operationId: string;
      manifestVersion?: number;
      deviceAt: string;
      status: 'DELIVERED' | 'PARTIAL' | 'FAILED';
      notes?: string;
      items: Array<{
        orderItemId: string;
        deliveredQty: number;
        failedQty: number;
        reason?: string;
      }>;
    }
  ) {
    return this.request<{ idempotent: boolean; state: string; operationId: string }>(
      `/rider/deliveries/${encodeURIComponent(deliveryId)}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  }

  syncRiderOperations(
    operations: Array<{
      operationId: string;
      eventType: 'CONFIRM_DELIVERY' | 'BOTTLE_RETURN' | 'CASH_COLLECTION';
      deliveryId: string;
      deviceAt: string;
      payload: Record<string, unknown>;
    }>
  ) {
    return this.request<{
      results: Array<{
        operationId: string;
        status: 'APPLIED' | 'IDEMPOTENT' | 'CONFLICT';
        error?: string;
      }>;
    }>('/rider/sync', {
      method: 'POST',
      body: JSON.stringify({ operations }),
    });
  }
}
