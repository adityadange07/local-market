INSERT INTO permissions (id, code, description)
VALUES ('00000000-0000-4000-8000-000000000139', 'customer.support.manage', 'Create and read own support tickets.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code = 'CUSTOMER' AND p.code = 'customer.support.manage'
ON CONFLICT DO NOTHING;

CREATE TABLE support_tickets (
    id UUID PRIMARY KEY,
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    tenant_id UUID REFERENCES tenants(id) ON DELETE RESTRICT,
    order_id UUID,
    subject VARCHAR(150) NOT NULL,
    message VARCHAR(4000) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    resolution_note VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_support_order FOREIGN KEY (tenant_id, order_id)
        REFERENCES orders(tenant_id, id) ON DELETE RESTRICT,
    CONSTRAINT ck_support_order_tenant_pair CHECK ((order_id IS NULL) = (tenant_id IS NULL)),
    CONSTRAINT ck_support_status CHECK (status IN ('OPEN','IN_PROGRESS','RESOLVED','CLOSED')),
    CONSTRAINT ck_support_content CHECK (length(btrim(subject)) > 0 AND length(btrim(message)) > 0),
    CONSTRAINT ck_support_resolution CHECK (
        (status IN ('RESOLVED','CLOSED') AND resolved_at IS NOT NULL AND resolved_by IS NOT NULL
            AND resolution_note IS NOT NULL AND length(btrim(resolution_note)) >= 8)
        OR (status IN ('OPEN','IN_PROGRESS') AND resolved_at IS NULL AND resolved_by IS NULL)
    )
);

CREATE INDEX ix_support_customer_created ON support_tickets(customer_id, created_at DESC, id DESC);
CREATE INDEX ix_support_status_created ON support_tickets(status, created_at DESC, id DESC);
CREATE INDEX ix_support_tenant_created ON support_tickets(tenant_id, created_at DESC, id DESC)
    WHERE tenant_id IS NOT NULL;

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY support_tickets_select_owner_or_platform ON support_tickets FOR SELECT
    USING ((customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID
            AND current_setting('app.actor_scope', true) = 'customer')
        OR current_setting('app.actor_scope', true) = 'platform_admin');
CREATE POLICY support_tickets_insert_owner ON support_tickets FOR INSERT
    WITH CHECK (customer_id = NULLIF(current_setting('app.user_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer');
CREATE POLICY support_tickets_update_platform ON support_tickets FOR UPDATE
    USING (current_setting('app.actor_scope', true) = 'platform_admin')
    WITH CHECK (current_setting('app.actor_scope', true) = 'platform_admin');

GRANT SELECT, INSERT, UPDATE ON support_tickets TO localshop_runtime;
