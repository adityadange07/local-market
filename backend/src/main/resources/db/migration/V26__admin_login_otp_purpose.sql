ALTER TABLE otp_challenges DROP CONSTRAINT ck_otp_purpose;

ALTER TABLE otp_challenges
    ADD CONSTRAINT ck_otp_purpose CHECK (purpose IN (
        'CUSTOMER_LOGIN', 'SELLER_LOGIN', 'SELLER_REGISTRATION', 'ADMIN_LOGIN'
    ));
