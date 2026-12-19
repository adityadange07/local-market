ALTER TABLE inventory ADD COLUMN reserved_quantity INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inventory ADD CONSTRAINT ck_inventory_reserved CHECK (
    reserved_quantity >= 0 AND reserved_quantity <= quantity_on_hand
);
CREATE INDEX ix_inventory_available ON inventory (tenant_id, product_variant_id)
    WHERE quantity_on_hand > reserved_quantity;
REVOKE UPDATE ON inventory FROM localshop_runtime;
GRANT UPDATE (quantity_on_hand, reserved_quantity, updated_at) ON inventory TO localshop_runtime;

CREATE FUNCTION protect_customer_inventory_reservation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('app.actor_scope', true) = 'customer'
       AND (NEW.quantity_on_hand <> OLD.quantity_on_hand OR NEW.reserved_quantity < OLD.reserved_quantity) THEN
        RAISE EXCEPTION 'customer checkout may only reserve available stock' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_customer_inventory_reservation
    BEFORE UPDATE ON inventory FOR EACH ROW EXECUTE FUNCTION protect_customer_inventory_reservation();

CREATE POLICY inventory_customer_reserve_update ON inventory FOR UPDATE
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer'
        AND EXISTS (
            SELECT 1 FROM product_variants v JOIN products p ON p.id = v.product_id AND p.tenant_id = v.tenant_id
            JOIN stores s ON s.id = p.store_id AND s.tenant_id = p.tenant_id
            JOIN tenants t ON t.id = s.tenant_id
            WHERE v.id = inventory.product_variant_id AND v.tenant_id = inventory.tenant_id
              AND v.is_active AND p.status = 'PUBLISHED' AND s.status = 'PUBLISHED' AND t.status = 'APPROVED'
        ))
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer'
        AND reserved_quantity <= quantity_on_hand);

ALTER TABLE carts ADD CONSTRAINT uq_carts_customer_id UNIQUE (customer_id, id);

CREATE TABLE store_payment_settings (
    tenant_id UUID NOT NULL,
    store_id UUID NOT NULL,
    upi_vpa VARCHAR(270),
    payee_name VARCHAR(120),
    updated_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, store_id),
    CONSTRAINT fk_store_payment_settings_store FOREIGN KEY (tenant_id, store_id)
        REFERENCES stores (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT ck_store_payment_settings_vpa CHECK (
        upi_vpa IS NULL OR upi_vpa ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$'
    ),
    CONSTRAINT ck_store_payment_settings_payee CHECK (payee_name IS NULL OR length(btrim(payee_name)) > 0)
);

ALTER TABLE store_payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_payment_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY store_payment_settings_select_seller_or_public ON store_payment_settings FOR SELECT
    USING ((tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
            AND current_setting('app.actor_scope', true) = 'seller')
        OR current_setting('app.actor_scope', true) = 'platform_admin'
        OR EXISTS (SELECT 1 FROM stores s JOIN tenants t ON t.id = s.tenant_id
            WHERE s.id = store_payment_settings.store_id AND s.tenant_id = store_payment_settings.tenant_id
              AND s.status = 'PUBLISHED' AND t.status = 'APPROVED'));
CREATE POLICY store_payment_settings_insert_seller ON store_payment_settings FOR INSERT
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'seller');
CREATE POLICY store_payment_settings_update_seller ON store_payment_settings FOR UPDATE
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'seller')
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'seller');
GRANT SELECT, INSERT, UPDATE ON store_payment_settings TO localshop_runtime;

CREATE TABLE orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    store_id UUID NOT NULL,
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    cart_id UUID NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    request_fingerprint CHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_SELLER_ACCEPTANCE',
    fulfillment_method VARCHAR(12) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    subtotal_minor BIGINT NOT NULL,
    total_minor BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_orders_store FOREIGN KEY (tenant_id, store_id)
        REFERENCES stores (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_orders_cart_customer FOREIGN KEY (customer_id, cart_id)
        REFERENCES carts (customer_id, id) ON DELETE RESTRICT,
    CONSTRAINT uq_orders_tenant_id UNIQUE (tenant_id, id),
    CONSTRAINT uq_orders_cart UNIQUE (cart_id),
    CONSTRAINT uq_orders_idempotency UNIQUE (customer_id, idempotency_key),
    CONSTRAINT ck_orders_fingerprint CHECK (request_fingerprint ~ '^[0-9a-f]{64}$'),
    CONSTRAINT ck_orders_status CHECK (status IN (
        'PENDING_SELLER_ACCEPTANCE', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY',
        'COMPLETED', 'REJECTED', 'CANCELLED'
    )),
    CONSTRAINT ck_orders_fulfillment CHECK (fulfillment_method IN ('DELIVERY', 'PICKUP')),
    CONSTRAINT ck_orders_currency CHECK (currency = 'INR'),
    CONSTRAINT ck_orders_amount CHECK (subtotal_minor > 0 AND total_minor = subtotal_minor)
);

CREATE INDEX ix_orders_customer_created ON orders (customer_id, created_at DESC, id DESC);
CREATE INDEX ix_orders_tenant_status_created ON orders (tenant_id, status, created_at DESC, id DESC);

CREATE TABLE order_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    order_id UUID NOT NULL,
    product_variant_id UUID NOT NULL,
    product_slug_snapshot VARCHAR(100) NOT NULL,
    product_name_snapshot VARCHAR(180) NOT NULL,
    variant_code_snapshot VARCHAR(64) NOT NULL,
    variant_name_snapshot VARCHAR(120) NOT NULL,
    quantity SMALLINT NOT NULL,
    unit_price_minor BIGINT NOT NULL,
    line_total_minor BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_order_items_order FOREIGN KEY (tenant_id, order_id)
        REFERENCES orders (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_order_items_variant FOREIGN KEY (tenant_id, product_variant_id)
        REFERENCES product_variants (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT uq_order_items_order_variant UNIQUE (order_id, product_variant_id),
    CONSTRAINT ck_order_items_quantity CHECK (quantity BETWEEN 1 AND 100),
    CONSTRAINT ck_order_items_price CHECK (unit_price_minor > 0),
    CONSTRAINT ck_order_items_total CHECK (line_total_minor = unit_price_minor * quantity)
);

CREATE INDEX ix_order_items_order ON order_items (tenant_id, order_id, id);

CREATE TABLE order_address_snapshots (
    tenant_id UUID NOT NULL,
    order_id UUID NOT NULL,
    recipient_name VARCHAR(120) NOT NULL,
    recipient_phone VARCHAR(16),
    address_line1 VARCHAR(180) NOT NULL,
    address_line2 VARCHAR(180),
    landmark VARCHAR(120),
    locality VARCHAR(120) NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    postal_code VARCHAR(6) NOT NULL,
    location GEOGRAPHY(POINT,4326),
    PRIMARY KEY (tenant_id, order_id),
    CONSTRAINT fk_order_address_order FOREIGN KEY (tenant_id, order_id)
        REFERENCES orders (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT ck_order_address_postal CHECK (postal_code ~ '^[0-9]{6}$')
);

CREATE TABLE payment_records (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    order_id UUID NOT NULL,
    method VARCHAR(16) NOT NULL,
    status VARCHAR(32) NOT NULL,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    seller_upi_vpa VARCHAR(270),
    seller_payee_name VARCHAR(120),
    platform_collected BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_payment_records_order FOREIGN KEY (tenant_id, order_id)
        REFERENCES orders (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT uq_payment_records_order UNIQUE (order_id),
    CONSTRAINT ck_payment_records_method CHECK (method IN ('UPI_DIRECT', 'COD')),
    CONSTRAINT ck_payment_records_status CHECK (status IN ('AWAITING_DIRECT_PAYMENT', 'PAY_ON_DELIVERY')),
    CONSTRAINT ck_payment_records_amount CHECK (amount_minor > 0 AND currency = 'INR'),
    CONSTRAINT ck_payment_records_upi CHECK (
        (method = 'UPI_DIRECT' AND seller_upi_vpa IS NOT NULL)
        OR (method = 'COD' AND seller_upi_vpa IS NULL AND seller_payee_name IS NULL)
    ),
    CONSTRAINT ck_payment_records_platform CHECK (NOT platform_collected)
);

CREATE TABLE order_status_history (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    order_id UUID NOT NULL,
    status VARCHAR(32) NOT NULL,
    actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    note VARCHAR(240),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_order_status_history_order FOREIGN KEY (tenant_id, order_id)
        REFERENCES orders (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT ck_order_status_history_status CHECK (status IN (
        'PENDING_SELLER_ACCEPTANCE', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY',
        'COMPLETED', 'REJECTED', 'CANCELLED'
    ))
);

CREATE INDEX ix_order_status_history_order ON order_status_history (tenant_id, order_id, created_at, id);
CREATE FUNCTION reject_order_status_history_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'order status history is immutable' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER trg_order_status_history_immutable
    BEFORE UPDATE OR DELETE ON order_status_history FOR EACH ROW EXECUTE FUNCTION reject_order_status_history_mutation();

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;
CREATE POLICY orders_select_customer_or_seller ON orders FOR SELECT
    USING ((customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID
            AND current_setting('app.actor_scope', true) = 'customer')
        OR (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
            AND current_setting('app.actor_scope', true) = 'seller')
        OR current_setting('app.actor_scope', true) = 'platform_admin');
CREATE POLICY orders_insert_customer ON orders FOR INSERT
    WITH CHECK (customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer'
        AND status = 'PENDING_SELLER_ACCEPTANCE');
CREATE POLICY orders_update_seller ON orders FOR UPDATE
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'seller')
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'seller');
CREATE POLICY orders_update_admin ON orders FOR UPDATE
    USING (current_setting('app.actor_scope', true) = 'platform_admin')
    WITH CHECK (current_setting('app.actor_scope', true) = 'platform_admin');

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;
CREATE POLICY order_items_select_owner ON order_items FOR SELECT USING (EXISTS (
    SELECT 1 FROM orders o WHERE o.id = order_items.order_id AND o.tenant_id = order_items.tenant_id));
CREATE POLICY order_items_insert_customer ON order_items FOR INSERT WITH CHECK (
    current_setting('app.actor_scope', true) = 'customer' AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id = order_items.order_id AND o.tenant_id = order_items.tenant_id
          AND o.customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID
          AND o.status = 'PENDING_SELLER_ACCEPTANCE'));

ALTER TABLE order_address_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_address_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY order_address_select_owner ON order_address_snapshots FOR SELECT USING (EXISTS (
    SELECT 1 FROM orders o WHERE o.id = order_address_snapshots.order_id
      AND o.tenant_id = order_address_snapshots.tenant_id));
CREATE POLICY order_address_insert_customer ON order_address_snapshots FOR INSERT WITH CHECK (
    current_setting('app.actor_scope', true) = 'customer' AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id = order_address_snapshots.order_id
          AND o.tenant_id = order_address_snapshots.tenant_id
          AND o.customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID));

ALTER TABLE payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_records FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_records_select_owner ON payment_records FOR SELECT USING (EXISTS (
    SELECT 1 FROM orders o WHERE o.id = payment_records.order_id AND o.tenant_id = payment_records.tenant_id));
CREATE POLICY payment_records_insert_customer ON payment_records FOR INSERT WITH CHECK (
    current_setting('app.actor_scope', true) = 'customer' AND NOT platform_collected AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id = payment_records.order_id
          AND o.tenant_id = payment_records.tenant_id
          AND o.customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID));

ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history FORCE ROW LEVEL SECURITY;
CREATE POLICY order_status_history_select_owner ON order_status_history FOR SELECT USING (EXISTS (
    SELECT 1 FROM orders o WHERE o.id = order_status_history.order_id AND o.tenant_id = order_status_history.tenant_id));
CREATE POLICY order_status_history_insert_customer ON order_status_history FOR INSERT WITH CHECK (
    current_setting('app.actor_scope', true) = 'customer' AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id = order_status_history.order_id
          AND o.tenant_id = order_status_history.tenant_id
          AND o.customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID));

GRANT SELECT, INSERT, UPDATE ON orders TO localshop_runtime;
GRANT SELECT, INSERT ON order_items, order_address_snapshots, payment_records, order_status_history TO localshop_runtime;
