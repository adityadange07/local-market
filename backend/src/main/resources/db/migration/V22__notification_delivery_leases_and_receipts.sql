ALTER TABLE notification_outbox ADD COLUMN lease_until TIMESTAMPTZ;
ALTER TABLE notification_outbox ADD COLUMN sent_at TIMESTAMPTZ;
ALTER TABLE notification_outbox DROP CONSTRAINT ck_notification_outbox_status;
ALTER TABLE notification_outbox ADD CONSTRAINT ck_notification_outbox_status
    CHECK (status IN ('PENDING','RETRY','IN_FLIGHT','SENT','DEAD','SKIPPED'));
ALTER TABLE notification_outbox ADD CONSTRAINT ck_notification_outbox_lease
    CHECK ((status='IN_FLIGHT') = (lease_until IS NOT NULL));
ALTER TABLE notification_outbox ADD CONSTRAINT ck_notification_outbox_sent
    CHECK ((status IN ('SENT','SKIPPED')) = (sent_at IS NOT NULL));
DROP INDEX ix_notification_outbox_pending;
CREATE INDEX ix_notification_outbox_pending ON notification_outbox(next_attempt_at,created_at,id)
    WHERE status IN ('PENDING','RETRY','IN_FLIGHT');

CREATE TABLE notification_push_receipts (
    id UUID PRIMARY KEY,
    outbox_id UUID NOT NULL REFERENCES notification_outbox(id) ON DELETE RESTRICT,
    token_hash CHAR(64) NOT NULL,
    provider_ticket_id VARCHAR(128),
    status VARCHAR(8) NOT NULL DEFAULT 'PENDING',
    error_code VARCHAR(64),
    error_message VARCHAR(240),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    checked_at TIMESTAMPTZ,
    CONSTRAINT ck_push_receipt_hash CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT ck_push_receipt_status CHECK (status IN ('PENDING','OK','ERROR')),
    CONSTRAINT ck_push_receipt_checked CHECK ((status='PENDING') = (checked_at IS NULL))
);
CREATE INDEX ix_push_receipts_pending ON notification_push_receipts(created_at,id) WHERE status='PENDING';
CREATE UNIQUE INDEX uq_push_receipt_provider_ticket ON notification_push_receipts(provider_ticket_id) WHERE provider_ticket_id IS NOT NULL;

CREATE POLICY users_system_select ON users FOR SELECT USING (current_setting('app.actor_scope',true)='system');
CREATE POLICY tenant_members_system_select ON tenant_members FOR SELECT USING (current_setting('app.actor_scope',true)='system');
CREATE POLICY device_tokens_system_update ON device_tokens FOR UPDATE
    USING (current_setting('app.actor_scope',true)='system') WITH CHECK (current_setting('app.actor_scope',true)='system');

ALTER TABLE notification_push_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_push_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_push_receipts_system_all ON notification_push_receipts FOR ALL
    USING (current_setting('app.actor_scope',true)='system')
    WITH CHECK (current_setting('app.actor_scope',true)='system');
GRANT SELECT,INSERT,UPDATE ON notification_push_receipts TO localshop_runtime;
