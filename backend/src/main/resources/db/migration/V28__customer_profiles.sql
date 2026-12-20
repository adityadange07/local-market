CREATE TABLE customer_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
    display_name VARCHAR(120) NOT NULL,
    email VARCHAR(254),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_customer_profiles_name CHECK (length(btrim(display_name)) BETWEEN 1 AND 120),
    CONSTRAINT ck_customer_profiles_email CHECK (email IS NULL OR email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

ALTER TABLE customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_profiles_select_self ON customer_profiles FOR SELECT
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer');
CREATE POLICY customer_profiles_insert_self ON customer_profiles FOR INSERT
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer');
CREATE POLICY customer_profiles_update_self ON customer_profiles FOR UPDATE
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer')
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::UUID
        AND current_setting('app.actor_scope', true) = 'customer');
GRANT SELECT, INSERT, UPDATE ON customer_profiles TO localshop_runtime;
