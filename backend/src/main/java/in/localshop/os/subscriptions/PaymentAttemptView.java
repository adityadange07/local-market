package in.localshop.os.subscriptions;

import java.time.Instant;
import java.util.UUID;

public record PaymentAttemptView(UUID id,UUID tenantId,UUID invoiceId,String method,String status,long amountMinor,
        String currency,String reference,String providerOrderId,Instant createdAt) { }
