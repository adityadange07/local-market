CREATE TABLE subscription_plans (
    id UUID PRIMARY KEY,
    code VARCHAR(48) NOT NULL,
    version INTEGER NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(500),
    billing_interval VARCHAR(12) NOT NULL,
    price_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    grace_days SMALLINT NOT NULL DEFAULT 7,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_subscription_plans_code_version UNIQUE (code,version),
    CONSTRAINT ck_subscription_plans_code CHECK (code ~ '^[A-Z][A-Z0-9_]{1,47}$'),
    CONSTRAINT ck_subscription_plans_interval CHECK (billing_interval IN ('MONTHLY','ANNUAL')),
    CONSTRAINT ck_subscription_plans_price CHECK (price_minor > 0 AND currency='INR'),
    CONSTRAINT ck_subscription_plans_grace CHECK (grace_days BETWEEN 0 AND 30),
    CONSTRAINT ck_subscription_plans_version CHECK (version > 0),
    CONSTRAINT ck_subscription_plans_name CHECK (length(btrim(name)) > 0)
);
CREATE INDEX ix_subscription_plans_active ON subscription_plans (billing_interval,price_minor) WHERE is_active;
CREATE UNIQUE INDEX uq_subscription_plans_one_active_version ON subscription_plans(code) WHERE is_active;

CREATE FUNCTION protect_subscription_plan_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.id,NEW.code,NEW.version,NEW.name,NEW.description,NEW.billing_interval,NEW.price_minor,
        NEW.currency,NEW.grace_days,NEW.created_by,NEW.created_at) IS DISTINCT FROM
       (OLD.id,OLD.code,OLD.version,OLD.name,OLD.description,OLD.billing_interval,OLD.price_minor,
        OLD.currency,OLD.grace_days,OLD.created_by,OLD.created_at)
       OR OLD.is_active IS FALSE OR NEW.is_active IS TRUE THEN
        RAISE EXCEPTION 'subscription plan versions are immutable; create a new version' USING ERRCODE='55000';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_subscription_plan_version_immutable BEFORE UPDATE ON subscription_plans
    FOR EACH ROW EXECUTE FUNCTION protect_subscription_plan_version();

CREATE TABLE subscriptions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL,
    current_period_start TIMESTAMPTZ NOT NULL,
    current_period_end TIMESTAMPTZ NOT NULL,
    grace_period_end TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_subscriptions_status CHECK (status IN ('PENDING_PAYMENT','ACTIVE','PAST_DUE','GRACE','CANCELLED','EXPIRED')),
    CONSTRAINT ck_subscriptions_period CHECK (current_period_end > current_period_start),
    CONSTRAINT uq_subscriptions_tenant_id UNIQUE (tenant_id,id)
);
CREATE UNIQUE INDEX uq_subscriptions_one_live_per_tenant ON subscriptions(tenant_id)
    WHERE status IN ('PENDING_PAYMENT','ACTIVE','PAST_DUE','GRACE');
CREATE INDEX ix_subscriptions_status_period ON subscriptions(status,current_period_end);

CREATE SEQUENCE subscription_invoice_number_seq START 1;

CREATE TABLE subscription_invoices (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    subscription_id UUID NOT NULL,
    invoice_number VARCHAR(32) NOT NULL UNIQUE,
    plan_name_snapshot VARCHAR(120) NOT NULL,
    billing_interval_snapshot VARCHAR(12) NOT NULL,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    due_at TIMESTAMPTZ NOT NULL,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_subscription_invoices_subscription FOREIGN KEY (tenant_id,subscription_id)
        REFERENCES subscriptions(tenant_id,id) ON DELETE RESTRICT,
    CONSTRAINT ck_subscription_invoice_interval CHECK (billing_interval_snapshot IN ('MONTHLY','ANNUAL')),
    CONSTRAINT ck_subscription_invoice_period CHECK (period_end > period_start AND due_at >= issued_at),
    CONSTRAINT ck_subscription_invoice_amount CHECK (amount_minor > 0 AND currency='INR'),
    CONSTRAINT ck_subscription_invoice_status CHECK (status IN ('OPEN','PAID','VOID')),
    CONSTRAINT ck_subscription_invoice_paid CHECK ((status='PAID') = (paid_at IS NOT NULL)),
    CONSTRAINT uq_subscription_invoice_period UNIQUE (subscription_id,period_start)
);
CREATE INDEX ix_subscription_invoices_tenant_created ON subscription_invoices(tenant_id,issued_at DESC,id DESC);

CREATE FUNCTION reject_subscription_invoice_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.id,NEW.tenant_id,NEW.subscription_id,NEW.invoice_number,NEW.plan_name_snapshot,
        NEW.billing_interval_snapshot,NEW.period_start,NEW.period_end,NEW.amount_minor,NEW.currency,
        NEW.issued_at,NEW.due_at,NEW.created_at) IS DISTINCT FROM
       (OLD.id,OLD.tenant_id,OLD.subscription_id,OLD.invoice_number,OLD.plan_name_snapshot,
        OLD.billing_interval_snapshot,OLD.period_start,OLD.period_end,OLD.amount_minor,OLD.currency,
        OLD.issued_at,OLD.due_at,OLD.created_at) THEN
        RAISE EXCEPTION 'subscription invoice snapshots are immutable' USING ERRCODE='55000';
    END IF;
    IF OLD.status <> 'OPEN' OR NEW.status NOT IN ('PAID','VOID') OR NEW.status=OLD.status THEN
        RAISE EXCEPTION 'invalid subscription invoice state transition' USING ERRCODE='55000';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_subscription_invoice_immutable BEFORE UPDATE OR DELETE ON subscription_invoices
    FOR EACH ROW EXECUTE FUNCTION reject_subscription_invoice_mutation();

ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans FORCE ROW LEVEL SECURITY;
CREATE POLICY subscription_plans_read ON subscription_plans FOR SELECT USING (
    is_active OR current_setting('app.actor_scope',true)='platform_admin'
    OR (current_setting('app.actor_scope',true)='seller' AND EXISTS (
        SELECT 1 FROM subscriptions s WHERE s.plan_id=subscription_plans.id
          AND s.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID)));
CREATE POLICY subscription_plans_admin_insert ON subscription_plans FOR INSERT WITH CHECK (
    current_setting('app.actor_scope',true)='platform_admin');
CREATE POLICY subscription_plans_admin_update ON subscription_plans FOR UPDATE
    USING (current_setting('app.actor_scope',true)='platform_admin')
    WITH CHECK (current_setting('app.actor_scope',true)='platform_admin');

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions FORCE ROW LEVEL SECURITY;
CREATE POLICY subscriptions_owner_read ON subscriptions FOR SELECT USING (
    (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller')
    OR current_setting('app.actor_scope',true)='platform_admin');
CREATE POLICY subscriptions_owner_insert ON subscriptions FOR INSERT WITH CHECK (
    (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller')
    OR current_setting('app.actor_scope',true)='platform_admin');
CREATE POLICY subscriptions_admin_update ON subscriptions FOR UPDATE
    USING (current_setting('app.actor_scope',true)='platform_admin')
    WITH CHECK (current_setting('app.actor_scope',true)='platform_admin');

ALTER TABLE subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_invoices FORCE ROW LEVEL SECURITY;
CREATE POLICY subscription_invoices_owner_read ON subscription_invoices FOR SELECT USING (
    (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller')
    OR current_setting('app.actor_scope',true)='platform_admin');
CREATE POLICY subscription_invoices_owner_insert ON subscription_invoices FOR INSERT WITH CHECK (
    tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::UUID AND current_setting('app.actor_scope',true)='seller'
    AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.id=subscription_invoices.subscription_id
        AND s.tenant_id=subscription_invoices.tenant_id));
CREATE POLICY subscription_invoices_admin_insert ON subscription_invoices FOR INSERT WITH CHECK (
    current_setting('app.actor_scope',true)='platform_admin');
CREATE POLICY subscription_invoices_admin_update ON subscription_invoices FOR UPDATE
    USING (current_setting('app.actor_scope',true)='platform_admin')
    WITH CHECK (current_setting('app.actor_scope',true)='platform_admin');

GRANT SELECT,INSERT,UPDATE ON subscription_plans TO localshop_runtime;
GRANT SELECT,INSERT,UPDATE ON subscriptions TO localshop_runtime;
GRANT SELECT,INSERT,UPDATE ON subscription_invoices TO localshop_runtime;
GRANT USAGE,SELECT ON SEQUENCE subscription_invoice_number_seq TO localshop_runtime;
