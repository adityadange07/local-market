CREATE TABLE notifications (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    audience VARCHAR(8) NOT NULL,
    recipient_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    order_id UUID,
    event_code VARCHAR(64) NOT NULL,
    dedupe_key VARCHAR(160) NOT NULL UNIQUE,
    title VARCHAR(120) NOT NULL,
    message VARCHAR(240) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    CONSTRAINT fk_notifications_order FOREIGN KEY (tenant_id,order_id)
        REFERENCES orders(tenant_id,id) ON DELETE RESTRICT,
    CONSTRAINT ck_notifications_audience CHECK (
        (audience='USER' AND recipient_user_id IS NOT NULL) OR
        (audience='TENANT' AND recipient_user_id IS NULL)),
    CONSTRAINT ck_notifications_payload CHECK (jsonb_typeof(payload)='object'),
    CONSTRAINT ck_notifications_text CHECK (length(btrim(title))>0 AND length(btrim(message))>0)
);
CREATE INDEX ix_notifications_user_inbox ON notifications(recipient_user_id,created_at DESC,id DESC) WHERE audience='USER';
CREATE INDEX ix_notifications_tenant_inbox ON notifications(tenant_id,created_at DESC,id DESC) WHERE audience='TENANT';

CREATE FUNCTION protect_notification_content() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.id,NEW.tenant_id,NEW.audience,NEW.recipient_user_id,NEW.order_id,NEW.event_code,NEW.dedupe_key,
        NEW.title,NEW.message,NEW.payload,NEW.created_at) IS DISTINCT FROM
       (OLD.id,OLD.tenant_id,OLD.audience,OLD.recipient_user_id,OLD.order_id,OLD.event_code,OLD.dedupe_key,
        OLD.title,OLD.message,OLD.payload,OLD.created_at) OR
       (OLD.read_at IS NOT NULL AND NEW.read_at IS DISTINCT FROM OLD.read_at) THEN
        RAISE EXCEPTION 'notification content is immutable' USING ERRCODE='55000';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_notifications_immutable BEFORE UPDATE ON notifications
    FOR EACH ROW EXECUTE FUNCTION protect_notification_content();

CREATE TABLE notification_outbox (
    id UUID PRIMARY KEY,
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE RESTRICT,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    order_id UUID,
    audience VARCHAR(8) NOT NULL,
    recipient_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    event_code VARCHAR(64) NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'PENDING',
    attempt_count SMALLINT NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_error VARCHAR(240),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_notification_outbox_recipient UNIQUE(notification_id,audience,recipient_user_id),
    CONSTRAINT fk_notification_outbox_order FOREIGN KEY (tenant_id,order_id)
        REFERENCES orders(tenant_id,id) ON DELETE RESTRICT,
    CONSTRAINT ck_notification_outbox_audience CHECK (
        (audience='USER' AND recipient_user_id IS NOT NULL) OR (audience='TENANT' AND recipient_user_id IS NULL)),
    CONSTRAINT ck_notification_outbox_status CHECK (status IN ('PENDING','RETRY','SENT','DEAD')),
    CONSTRAINT ck_notification_outbox_attempts CHECK (attempt_count BETWEEN 0 AND 20)
);
CREATE INDEX ix_notification_outbox_pending ON notification_outbox(next_attempt_at,created_at,id)
    WHERE status IN ('PENDING','RETRY');

CREATE TABLE device_tokens (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    provider VARCHAR(12) NOT NULL DEFAULT 'EXPO',
    platform VARCHAR(8) NOT NULL,
    token_hash CHAR(64) NOT NULL,
    encrypted_token BYTEA NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_device_tokens_hash UNIQUE(token_hash),
    CONSTRAINT ck_device_tokens_provider CHECK (provider='EXPO'),
    CONSTRAINT ck_device_tokens_platform CHECK (platform IN ('ANDROID','IOS')),
    CONSTRAINT ck_device_tokens_hash CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT ck_device_tokens_encrypted CHECK (octet_length(encrypted_token) BETWEEN 29 AND 600)
);
CREATE INDEX ix_device_tokens_user_active ON device_tokens(user_id,updated_at DESC) WHERE is_active;

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY notifications_user_select ON notifications FOR SELECT USING (
    audience='USER' AND recipient_user_id=NULLIF(current_setting('app.user_id',true),'')::UUID
    AND current_setting('app.actor_scope',true)='customer');
CREATE POLICY notifications_tenant_select ON notifications FOR SELECT USING (
    audience='TENANT' AND tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID
    AND current_setting('app.actor_scope',true)='seller');
CREATE POLICY notifications_user_update ON notifications FOR UPDATE
    USING (audience='USER' AND recipient_user_id=NULLIF(current_setting('app.user_id',true),'')::UUID
        AND current_setting('app.actor_scope',true)='customer')
    WITH CHECK (audience='USER' AND recipient_user_id=NULLIF(current_setting('app.user_id',true),'')::UUID
        AND current_setting('app.actor_scope',true)='customer');
CREATE POLICY notifications_tenant_update ON notifications FOR UPDATE
    USING (audience='TENANT' AND tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID
        AND current_setting('app.actor_scope',true)='seller')
    WITH CHECK (audience='TENANT' AND tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID
        AND current_setting('app.actor_scope',true)='seller');
CREATE POLICY notifications_customer_insert ON notifications FOR INSERT WITH CHECK (
    current_setting('app.actor_scope',true)='customer' AND audience='TENANT' AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id=notifications.order_id AND o.tenant_id=notifications.tenant_id
          AND o.customer_id=NULLIF(current_setting('app.user_id',true),'')::UUID));
CREATE POLICY notifications_seller_insert ON notifications FOR INSERT WITH CHECK (
    current_setting('app.actor_scope',true)='seller' AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id=notifications.order_id AND o.tenant_id=notifications.tenant_id
          AND o.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID
          AND ((notifications.audience='USER' AND notifications.recipient_user_id=o.customer_id)
            OR (notifications.audience='TENANT' AND notifications.recipient_user_id IS NULL))));
CREATE POLICY notifications_system_insert ON notifications FOR INSERT
    WITH CHECK (current_setting('app.actor_scope',true) IN ('system','platform_admin'));
CREATE POLICY notifications_system_select ON notifications FOR SELECT
    USING (current_setting('app.actor_scope',true)='system');

ALTER TABLE notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_outbox_system_all ON notification_outbox FOR ALL
    USING (current_setting('app.actor_scope',true)='system') WITH CHECK (current_setting('app.actor_scope',true)='system');
CREATE POLICY notification_outbox_customer_insert ON notification_outbox FOR INSERT WITH CHECK (
    current_setting('app.actor_scope',true)='customer' AND audience='TENANT' AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id=notification_outbox.order_id AND o.tenant_id=notification_outbox.tenant_id
          AND o.customer_id=NULLIF(current_setting('app.user_id',true),'')::UUID));
CREATE POLICY notification_outbox_seller_insert ON notification_outbox FOR INSERT WITH CHECK (
    current_setting('app.actor_scope',true)='seller' AND tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID
    AND EXISTS (SELECT 1 FROM orders o WHERE o.id=notification_outbox.order_id AND o.tenant_id=notification_outbox.tenant_id
        AND ((audience='USER' AND recipient_user_id=o.customer_id) OR (audience='TENANT' AND recipient_user_id IS NULL))));
CREATE POLICY notification_outbox_admin_insert ON notification_outbox FOR INSERT WITH CHECK (
    current_setting('app.actor_scope',true) IN ('platform_admin','system'));

ALTER TABLE device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_tokens FORCE ROW LEVEL SECURITY;
CREATE POLICY device_tokens_owner_select ON device_tokens FOR SELECT
    USING (user_id=NULLIF(current_setting('app.user_id',true),'')::UUID AND current_setting('app.actor_scope',true)='customer');
CREATE POLICY device_tokens_owner_insert ON device_tokens FOR INSERT
    WITH CHECK (user_id=NULLIF(current_setting('app.user_id',true),'')::UUID AND current_setting('app.actor_scope',true)='customer');
CREATE POLICY device_tokens_owner_update ON device_tokens FOR UPDATE
    USING (user_id=NULLIF(current_setting('app.user_id',true),'')::UUID AND current_setting('app.actor_scope',true)='customer')
    WITH CHECK (user_id=NULLIF(current_setting('app.user_id',true),'')::UUID AND current_setting('app.actor_scope',true)='customer');
CREATE POLICY device_tokens_system_select ON device_tokens FOR SELECT
    USING (current_setting('app.actor_scope',true)='system');

GRANT SELECT,INSERT,UPDATE ON notifications TO localshop_runtime;
REVOKE UPDATE ON notifications FROM localshop_runtime;
GRANT UPDATE(read_at) ON notifications TO localshop_runtime;
GRANT SELECT,INSERT,UPDATE ON notification_outbox TO localshop_runtime;
GRANT SELECT,INSERT,UPDATE ON device_tokens TO localshop_runtime;
