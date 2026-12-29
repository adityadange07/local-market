ALTER TABLE store_payment_settings
    DROP CONSTRAINT ck_store_payment_settings_vpa;

-- PostgreSQL's POSIX regex engine limits a repetition bound to 255. The
-- application column is VARCHAR(270), so cap the local part at 205 chars:
-- 205 + '@' + 64-char domain = 270 chars maximum.
ALTER TABLE store_payment_settings
    ADD CONSTRAINT ck_store_payment_settings_vpa CHECK (
        upi_vpa IS NULL OR upi_vpa ~ '^[A-Za-z0-9._-]{2,205}@[A-Za-z0-9.-]{2,64}$'
    );
