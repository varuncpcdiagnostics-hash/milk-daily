-- Complete Phases 2-8 Tables (Carts, Quotes, Exceptions, Stock Reservations, Delivery Items/Events, Bottles, Cash, Payments, Webhooks, Refunds, Referrals, Memberships, Devices, Notifications)
CREATE TABLE "carts" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "address_id" UUID NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'ACTIVE',
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "carts_customer_id_state_idx" ON "carts"("customer_id", "state");

CREATE TABLE "cart_items" (
    "id" UUID NOT NULL,
    "cart_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "qty" INTEGER NOT NULL,
    "intent" TEXT NOT NULL DEFAULT 'ONE_TIME',
    "schedule_json" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cart_items_qty_pos" CHECK ("qty" > 0),
    CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "quotes" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "address_id" UUID NOT NULL,
    "totals_json" JSONB NOT NULL,
    "price_version" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_exceptions" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "order_item_id" UUID,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "resolved_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "order_exceptions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "order_exceptions_status_order_id_idx" ON "order_exceptions"("status", "order_id");

CREATE TABLE "stock_reservations" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "qty" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'ACTIVE',
    "expiry_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "stock_reservations_qty_pos" CHECK ("qty" > 0)
);
CREATE UNIQUE INDEX "stock_reservations_order_item_id_batch_id_key" ON "stock_reservations"("order_item_id", "batch_id");

CREATE TABLE "delivery_items" (
    "id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "delivered_qty" INTEGER NOT NULL DEFAULT 0,
    "failed_qty" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT,
    CONSTRAINT "delivery_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "delivery_items_nonneg" CHECK ("delivered_qty" >= 0 AND "failed_qty" >= 0)
);
CREATE UNIQUE INDEX "delivery_items_delivery_id_order_item_id_key" ON "delivery_items"("delivery_id", "order_item_id");

CREATE TABLE "delivery_events" (
    "id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "operation_id" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload_json" JSONB NOT NULL,
    "device_at" TIMESTAMPTZ NOT NULL,
    "server_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "delivery_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "delivery_events_operation_id_key" ON "delivery_events"("operation_id");

CREATE TABLE "bottle_transactions" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "delivery_id" UUID,
    "variant_id" UUID NOT NULL,
    "qty_delta" INTEGER NOT NULL,
    "deposit_paise" BIGINT NOT NULL DEFAULT 0,
    "state" TEXT NOT NULL DEFAULT 'RECORDED',
    "reference" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bottle_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cash_collections" (
    "id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "operation_id" TEXT NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "receipt_no" TEXT NOT NULL,
    "collector_id" UUID NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING_SETTLEMENT',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cash_collections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cash_collections_amount_pos" CHECK ("amount_paise" > 0)
);
CREATE UNIQUE INDEX "cash_collections_operation_id_key" ON "cash_collections"("operation_id");
CREATE UNIQUE INDEX "cash_collections_receipt_no_key" ON "cash_collections"("receipt_no");

CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "order_id" UUID,
    "invoice_id" UUID,
    "provider" TEXT NOT NULL,
    "provider_order_id" TEXT NOT NULL,
    "provider_payment_id" TEXT,
    "amount_paise" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "state" TEXT NOT NULL DEFAULT 'CREATED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payments_amount_pos" CHECK ("amount_paise" > 0)
);
CREATE UNIQUE INDEX "payments_provider_order_id_key" ON "payments"("provider_order_id");
CREATE UNIQUE INDEX "payments_provider_payment_id_key" ON "payments"("provider_payment_id");

CREATE TABLE "payment_webhooks" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "payload_digest" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ,
    "status" TEXT NOT NULL DEFAULT 'PROCESSED',
    CONSTRAINT "payment_webhooks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_webhooks_provider_event_id_key" ON "payment_webhooks"("provider", "event_id");

CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "order_id" UUID,
    "amount_paise" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "provider_ref" TEXT,
    "approved_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "refunds_amount_pos" CHECK ("amount_paise" > 0)
);
CREATE UNIQUE INDEX "refunds_provider_ref_key" ON "refunds"("provider_ref");

CREATE TABLE "referrals" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "referrer_id" UUID NOT NULL,
    "referred_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reward_paise" BIGINT NOT NULL DEFAULT 5000,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "referrals_no_self" CHECK ("referrer_id" <> "referred_id")
);
CREATE UNIQUE INDEX "referrals_referred_id_key" ON "referrals"("referred_id");

CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "name_key" TEXT NOT NULL,
    "price_paise" BIGINT NOT NULL,
    "duration_days" INTEGER NOT NULL,
    "benefits_json" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customer_memberships" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "customer_memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "device_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "device_tokens_token_key" ON "device_tokens"("token");

CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "template_key" TEXT NOT NULL,
    "params_json" JSONB NOT NULL,
    "channel" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'QUEUED',
    "sent_at" TIMESTAMPTZ,
    "dedupe_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "notifications_dedupe_key_key" ON "notifications"("dedupe_key");
