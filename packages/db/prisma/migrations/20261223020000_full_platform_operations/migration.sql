-- Full Platform Operations Migration (Subscriptions, Orders, Procurement/QC/Stock, Routes/Delivery, Wallets/Finance, Marketing/Support)
CREATE TYPE "SubscriptionFrequency" AS ENUM ('DAILY', 'ALTERNATE', 'SELECTED_DAYS', 'WEEKLY');
CREATE TYPE "SubscriptionState" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "OrderFulfillmentState" AS ENUM ('PLANNED', 'LOCKED', 'ALLOCATED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'PARTIAL', 'FAILED', 'CANCELLED');
CREATE TYPE "PaymentState" AS ENUM ('UNPAID', 'AUTHORIZED', 'PAID', 'PARTIALLY_PAID', 'FAILED', 'EXPIRED', 'REFUNDED', 'PARTIALLY_REFUNDED');
CREATE TYPE "PurchaseOrderState" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'SENT', 'PARTIAL_RECEIPT', 'CLOSED', 'CANCELLED');
CREATE TYPE "QualityState" AS ENUM ('QUARANTINED', 'RELEASED', 'REJECTED', 'EXPIRED');
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "address_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "state" "SubscriptionState" NOT NULL DEFAULT 'ACTIVE',
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "billing_mode" "BillingMode" NOT NULL DEFAULT 'PREPAID',
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscriptions_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "subscriptions_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "addresses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "subscriptions_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "subscriptions_customer_id_state_idx" ON "subscriptions"("customer_id", "state");

CREATE TABLE "subscription_schedules" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_until" DATE,
    "frequency" "SubscriptionFrequency" NOT NULL,
    "anchor_date" DATE NOT NULL,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "subscription_schedules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_schedules_qty_pos" CHECK ("quantity" > 0),
    CONSTRAINT "subscription_schedules_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "subscription_schedules_subscription_id_effective_from_idx" ON "subscription_schedules"("subscription_id", "effective_from");

CREATE TABLE "subscription_pauses" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "subscription_pauses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_pauses_range_valid" CHECK ("from_date" <= "to_date"),
    CONSTRAINT "subscription_pauses_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "subscription_pauses_subscription_id_from_date_to_date_idx" ON "subscription_pauses"("subscription_id", "from_date", "to_date");

CREATE TABLE "subscription_overrides" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "subscription_overrides_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_overrides_qty_nonneg" CHECK ("quantity" >= 0),
    CONSTRAINT "subscription_overrides_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "subscription_overrides_subscription_id_service_date_key" ON "subscription_overrides"("subscription_id", "service_date");

CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "address_id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "grouping_key" TEXT NOT NULL,
    "order_no" TEXT NOT NULL,
    "fulfillment_state" "OrderFulfillmentState" NOT NULL DEFAULT 'PLANNED',
    "payment_state" "PaymentState" NOT NULL DEFAULT 'UNPAID',
    "subtotal_paise" BIGINT NOT NULL DEFAULT 0,
    "discount_paise" BIGINT NOT NULL DEFAULT 0,
    "tax_paise" BIGINT NOT NULL DEFAULT 0,
    "fee_paise" BIGINT NOT NULL DEFAULT 0,
    "total_paise" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "orders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "orders_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "addresses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "orders_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "orders_org_id_order_no_key" ON "orders"("org_id", "order_no");
CREATE UNIQUE INDEX "orders_grouping_key_key" ON "orders"("grouping_key");
CREATE INDEX "orders_hub_id_service_date_idx" ON "orders"("hub_id", "service_date");

CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "subscription_id" UUID,
    "service_date" DATE NOT NULL,
    "source_key" TEXT NOT NULL,
    "requested_qty" INTEGER NOT NULL,
    "delivered_qty" INTEGER NOT NULL DEFAULT 0,
    "unit_price_paise" BIGINT NOT NULL,
    "discount_paise" BIGINT NOT NULL DEFAULT 0,
    "tax_paise" BIGINT NOT NULL DEFAULT 0,
    "total_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_items_delivered_le_req" CHECK ("delivered_qty" <= "requested_qty"),
    CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "order_items_source_key_key" ON "order_items"("source_key");

CREATE TABLE "suppliers" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "supplier_code" TEXT NOT NULL,
    "contact_json" JSONB,
    "terms_days" INTEGER NOT NULL DEFAULT 15,
    "license_ref" TEXT,
    "state" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "suppliers_org_id_supplier_code_key" ON "suppliers"("org_id", "supplier_code");

CREATE TABLE "purchase_orders" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "po_no" TEXT NOT NULL,
    "state" "PurchaseOrderState" NOT NULL DEFAULT 'DRAFT',
    "total_paise" BIGINT NOT NULL DEFAULT 0,
    "expected_date" DATE NOT NULL,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_orders_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "purchase_orders_org_id_po_no_key" ON "purchase_orders"("org_id", "po_no");

CREATE TABLE "purchase_items" (
    "id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "ordered_qty" INTEGER NOT NULL,
    "received_qty" INTEGER NOT NULL DEFAULT 0,
    "unit_cost_paise" BIGINT NOT NULL,
    "tax_paise" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "purchase_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "purchase_items_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "purchase_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "stock_batches" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "lot_no" TEXT NOT NULL,
    "manufactured_on" DATE NOT NULL,
    "expires_on" DATE NOT NULL,
    "quality_state" "QualityState" NOT NULL DEFAULT 'QUARANTINED',
    "cost_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "stock_batches_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "stock_batches_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_batches_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "stock_batches_variant_id_supplier_id_lot_no_key" ON "stock_batches"("variant_id", "supplier_id", "lot_no");
CREATE INDEX "stock_batches_expires_on_idx" ON "stock_batches"("expires_on");

CREATE TABLE "quality_checks" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "checked_by" UUID NOT NULL,
    "checked_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fat_pct" DOUBLE PRECISION,
    "snf_pct" DOUBLE PRECISION,
    "temperature_c" DOUBLE PRECISION,
    "method" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "reviewed_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "quality_checks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "quality_checks_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "stock_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "stock_balances" (
    "id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "on_hand" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "stock_balances_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "stock_balances_nonneg" CHECK ("reserved" >= 0 AND "reserved" <= "on_hand"),
    CONSTRAINT "stock_balances_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_balances_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "stock_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "stock_balances_hub_id_batch_id_key" ON "stock_balances"("hub_id", "batch_id");

CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "delta_on_hand" INTEGER NOT NULL,
    "delta_reserved" INTEGER NOT NULL DEFAULT 0,
    "reference_type" TEXT NOT NULL,
    "reference_id" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "stock_movements_source_key_key" ON "stock_movements"("source_key");

CREATE TABLE "delivery_agents" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "employee_code" TEXT NOT NULL,
    "state" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "delivery_agents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "delivery_agents_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "delivery_agents_user_id_key" ON "delivery_agents"("user_id");

CREATE TABLE "routes" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "hub_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "routes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "routes_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "routes_hub_id_code_key" ON "routes"("hub_id", "code");

CREATE TABLE "route_runs" (
    "id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "run_no" TEXT NOT NULL,
    "agent_id" UUID,
    "state" TEXT NOT NULL DEFAULT 'PLANNED',
    "manifest_version" INTEGER NOT NULL DEFAULT 1,
    "started_at" TIMESTAMPTZ,
    "closed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "route_runs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "route_runs_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "route_runs_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "delivery_agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "route_runs_route_id_service_date_run_no_key" ON "route_runs"("route_id", "service_date", "run_no");

CREATE TABLE "deliveries" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "stop_sequence" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "arrived_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "failure_code" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "deliveries_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "route_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "deliveries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "deliveries_order_id_key" ON "deliveries"("order_id");
CREATE INDEX "deliveries_run_id_stop_sequence_idx" ON "deliveries"("run_id", "stop_sequence");

CREATE TABLE "wallets" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "balance_paise" BIGINT NOT NULL DEFAULT 0,
    "reserved_paise" BIGINT NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "wallets_available_nonneg" CHECK (("balance_paise" - "reserved_paise") >= 0),
    CONSTRAINT "wallets_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "wallets_customer_id_key" ON "wallets"("customer_id");

CREATE TABLE "wallet_ledger" (
    "id" UUID NOT NULL,
    "wallet_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "delta_balance" BIGINT NOT NULL,
    "delta_reserved" BIGINT NOT NULL DEFAULT 0,
    "source_key" TEXT NOT NULL,
    "reference_type" TEXT NOT NULL,
    "reference_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "wallet_ledger_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "wallet_ledger_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "wallet_ledger_source_key_key" ON "wallet_ledger"("source_key");

CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "invoice_no" TEXT NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "subtotal_paise" BIGINT NOT NULL,
    "tax_paise" BIGINT NOT NULL DEFAULT 0,
    "discount_paise" BIGINT NOT NULL DEFAULT 0,
    "total_paise" BIGINT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'ISSUED',
    "due_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invoices_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "invoices_org_id_invoice_no_key" ON "invoices"("org_id", "invoice_no");

CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "account_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "accounts_org_id_account_code_key" ON "accounts"("org_id", "account_code");

CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "journal_no" TEXT NOT NULL,
    "posting_date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "journal_entries_source_key_key" ON "journal_entries"("source_key");

CREATE TABLE "journal_lines" (
    "id" UUID NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "debit_paise" BIGINT NOT NULL DEFAULT 0,
    "credit_paise" BIGINT NOT NULL DEFAULT 0,
    "customer_id" UUID,
    "supplier_id" UUID,
    CONSTRAINT "journal_lines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "journal_lines_nonneg" CHECK ("debit_paise" >= 0 AND "credit_paise" >= 0),
    CONSTRAINT "journal_lines_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "journal_lines_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "min_order_paise" BIGINT NOT NULL DEFAULT 0,
    "max_discount_paise" BIGINT NOT NULL DEFAULT 0,
    "total_limit" INTEGER NOT NULL DEFAULT 100,
    "per_user_limit" INTEGER NOT NULL DEFAULT 1,
    "valid_from" DATE NOT NULL,
    "valid_until" DATE NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "coupons_org_id_code_key" ON "coupons"("org_id", "code");

CREATE TABLE "tickets" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "order_id" UUID,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "priority" "TicketPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
    "assigned_to" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tickets_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "tickets_assigned_to_status_idx" ON "tickets"("assigned_to", "status");

CREATE TABLE "ticket_messages" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ticket_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
