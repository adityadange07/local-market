CREATE UNIQUE INDEX uq_subscription_attempt_one_pending_per_invoice
    ON subscription_payment_attempts(invoice_id)
    WHERE status IN ('CREATING','PENDING','AUTHORIZED');
