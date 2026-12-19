ALTER TABLE subscription_invoices ADD CONSTRAINT uq_subscription_invoices_tenant_id UNIQUE (tenant_id,id);

CREATE TABLE subscription_payment_attempts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    subscription_id UUID NOT NULL,
    invoice_id UUID NOT NULL,
    method VARCHAR(12) NOT NULL,
    status VARCHAR(12) NOT NULL,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    idempotency_key VARCHAR(128) NOT NULL,
    provider_order_id VARCHAR(64),
    provider_payment_id VARCHAR(64),
    manual_reference VARCHAR(100),
    submitted_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    verified_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    verification_note VARCHAR(240),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    verified_at TIMESTAMPTZ,
    CONSTRAINT fk_payment_attempt_subscription FOREIGN KEY (tenant_id,subscription_id)
        REFERENCES subscriptions(tenant_id,id) ON DELETE RESTRICT,
    CONSTRAINT fk_payment_attempt_invoice FOREIGN KEY (tenant_id,invoice_id)
        REFERENCES subscription_invoices(tenant_id,id) ON DELETE RESTRICT,
    CONSTRAINT uq_payment_attempt_idempotency UNIQUE (tenant_id,idempotency_key),
    CONSTRAINT ck_payment_attempt_method CHECK (method IN ('RAZORPAY','MANUAL')),
    CONSTRAINT ck_payment_attempt_status CHECK (status IN ('CREATING','PENDING','AUTHORIZED','VERIFIED','FAILED','REJECTED')),
    CONSTRAINT ck_payment_attempt_amount CHECK (amount_minor > 0 AND currency='INR'),
    CONSTRAINT ck_payment_attempt_method_fields CHECK (
        (method='RAZORPAY' AND manual_reference IS NULL) OR
        (method='MANUAL' AND provider_order_id IS NULL AND provider_payment_id IS NULL AND manual_reference IS NOT NULL)),
    CONSTRAINT ck_payment_attempt_verified CHECK (
        (status='VERIFIED' AND verified_at IS NOT NULL AND
            ((method='MANUAL' AND verified_by IS NOT NULL) OR (method='RAZORPAY' AND verified_by IS NULL))) OR
        (status<>'VERIFIED' AND verified_at IS NULL AND verified_by IS NULL))
);
CREATE UNIQUE INDEX uq_payment_attempt_provider_order ON subscription_payment_attempts(provider_order_id) WHERE provider_order_id IS NOT NULL;
CREATE UNIQUE INDEX uq_payment_attempt_provider_payment ON subscription_payment_attempts(provider_payment_id) WHERE provider_payment_id IS NOT NULL;
CREATE UNIQUE INDEX uq_payment_attempt_manual_reference ON subscription_payment_attempts(tenant_id,manual_reference)
    WHERE manual_reference IS NOT NULL;
CREATE INDEX ix_payment_attempt_invoice_status ON subscription_payment_attempts(tenant_id,invoice_id,status,created_at DESC);

CREATE TABLE webhook_events (
    id UUID PRIMARY KEY,
    provider VARCHAR(24) NOT NULL,
    provider_event_id VARCHAR(128) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    processing_status VARCHAR(16) NOT NULL DEFAULT 'RECEIVED',
    signature_verified BOOLEAN NOT NULL,
    sanitized_payload JSONB NOT NULL,
    processing_error VARCHAR(240),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    CONSTRAINT uq_webhook_provider_event UNIQUE (provider,provider_event_id),
    CONSTRAINT ck_webhook_provider CHECK (provider IN ('RAZORPAY')),
    CONSTRAINT ck_webhook_status CHECK (processing_status IN ('RECEIVED','PROCESSED','IGNORED','FAILED')),
    CONSTRAINT ck_webhook_signature CHECK (signature_verified),
    CONSTRAINT ck_webhook_processed CHECK ((processing_status IN ('PROCESSED','IGNORED')) = (processed_at IS NOT NULL)),
    CONSTRAINT ck_webhook_payload_object CHECK (jsonb_typeof(sanitized_payload)='object')
);
CREATE INDEX ix_webhook_events_pending ON webhook_events(received_at,id) WHERE processing_status IN ('RECEIVED','FAILED');

ALTER TABLE subscription_payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_payment_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_attempts_tenant_read ON subscription_payment_attempts FOR SELECT USING (
    tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller');
CREATE POLICY payment_attempts_tenant_insert ON subscription_payment_attempts FOR INSERT WITH CHECK (
    tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller'
    AND status IN ('CREATING','PENDING') AND verified_by IS NULL AND verified_at IS NULL);
CREATE POLICY payment_attempts_tenant_update_creating ON subscription_payment_attempts FOR UPDATE
    USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller' AND status='CREATING')
    WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller' AND status IN ('PENDING','FAILED'));
CREATE POLICY payment_attempts_admin_read ON subscription_payment_attempts FOR SELECT USING (
    current_setting('app.actor_scope',true)='platform_admin');
CREATE POLICY payment_attempts_admin_update ON subscription_payment_attempts FOR UPDATE
    USING (current_setting('app.actor_scope',true)='platform_admin')
    WITH CHECK (current_setting('app.actor_scope',true)='platform_admin');
CREATE POLICY payment_attempts_system_read ON subscription_payment_attempts FOR SELECT USING (
    current_setting('app.actor_scope',true)='system');
CREATE POLICY payment_attempts_system_update ON subscription_payment_attempts FOR UPDATE
    USING (current_setting('app.actor_scope',true)='system') WITH CHECK (current_setting('app.actor_scope',true)='system');

ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_events FORCE ROW LEVEL SECURITY;
CREATE POLICY webhook_events_system_all ON webhook_events FOR ALL
    USING (current_setting('app.actor_scope',true)='system')
    WITH CHECK (current_setting('app.actor_scope',true)='system');
CREATE POLICY webhook_events_admin_read ON webhook_events FOR SELECT
    USING (current_setting('app.actor_scope',true)='platform_admin');

CREATE POLICY subscriptions_system_update ON subscriptions FOR UPDATE
    USING (current_setting('app.actor_scope',true)='system') WITH CHECK (current_setting('app.actor_scope',true)='system');
CREATE POLICY subscriptions_system_read ON subscriptions FOR SELECT USING (current_setting('app.actor_scope',true)='system');
CREATE POLICY subscription_invoices_system_update ON subscription_invoices FOR UPDATE
    USING (current_setting('app.actor_scope',true)='system') WITH CHECK (current_setting('app.actor_scope',true)='system');
CREATE POLICY subscription_invoices_system_read ON subscription_invoices FOR SELECT USING (current_setting('app.actor_scope',true)='system');

GRANT SELECT,INSERT,UPDATE ON subscription_payment_attempts TO localshop_runtime;
GRANT SELECT,INSERT,UPDATE ON webhook_events TO localshop_runtime;
