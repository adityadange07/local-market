package in.localshop.os.subscriptions;

import java.time.Instant;
import java.util.UUID;

public record SubscriptionInvoiceView(UUID id,String invoiceNumber,String planName,BillingInterval billingInterval,
        Instant periodStart,Instant periodEnd,long amountMinor,String currency,String status,Instant issuedAt,Instant dueAt,Instant paidAt) { }
