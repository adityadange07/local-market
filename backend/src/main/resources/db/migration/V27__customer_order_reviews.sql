CREATE TABLE reviews (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    store_id UUID NOT NULL,
    order_id UUID NOT NULL,
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    rating SMALLINT NOT NULL,
    body VARCHAR(1000),
    visibility VARCHAR(12) NOT NULL DEFAULT 'PUBLISHED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_reviews_order FOREIGN KEY (tenant_id, order_id)
        REFERENCES orders (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_reviews_store FOREIGN KEY (tenant_id, store_id)
        REFERENCES stores (tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT uq_reviews_order UNIQUE (order_id),
    CONSTRAINT ck_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT ck_reviews_body CHECK (body IS NULL OR (length(btrim(body)) BETWEEN 1 AND 1000)),
    CONSTRAINT ck_reviews_visibility CHECK (visibility IN ('PUBLISHED', 'HIDDEN'))
);

CREATE INDEX ix_reviews_store_created ON reviews (store_id, created_at DESC, id DESC);
CREATE INDEX ix_reviews_customer_created ON reviews (customer_id, created_at DESC, id DESC);

ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY reviews_select_owner_or_public ON reviews FOR SELECT USING (
    (customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer')
    OR (visibility = 'PUBLISHED' AND current_setting('app.actor_scope', true) = 'public'
        AND EXISTS (SELECT 1 FROM stores s JOIN tenants t ON t.id = s.tenant_id
            WHERE s.tenant_id = reviews.tenant_id AND s.id = reviews.store_id AND s.status = 'PUBLISHED' AND t.status = 'APPROVED'))
);
CREATE POLICY reviews_insert_customer_completed_order ON reviews FOR INSERT WITH CHECK (
    customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID
    AND current_setting('app.actor_scope', true) = 'customer'
    AND EXISTS (SELECT 1 FROM orders o WHERE o.tenant_id = reviews.tenant_id AND o.id = reviews.order_id
        AND o.customer_id = reviews.customer_id AND o.status = 'COMPLETED')
);
GRANT SELECT, INSERT ON reviews TO localshop_runtime;
