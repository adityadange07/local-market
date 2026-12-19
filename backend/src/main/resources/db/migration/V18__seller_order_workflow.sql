ALTER TABLE orders ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

ALTER TABLE stock_movements DROP CONSTRAINT ck_stock_movement_type;
ALTER TABLE stock_movements ADD CONSTRAINT ck_stock_movement_type
    CHECK (movement_type IN ('ADJUSTMENT', 'SALE'));

CREATE POLICY order_status_history_insert_seller ON order_status_history FOR INSERT WITH CHECK (
    current_setting('app.actor_scope', true) = 'seller'
    AND tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::UUID
    AND EXISTS (SELECT 1 FROM orders o WHERE o.id = order_status_history.order_id
        AND o.tenant_id = order_status_history.tenant_id));

CREATE INDEX ix_orders_tenant_created ON orders (tenant_id, created_at DESC, id DESC);
