package in.localshop.os.subscriptions;

import java.time.Instant;
import java.util.UUID;

public record SubscriptionView(UUID id,UUID tenantId,UUID planId,String planName,String status,
        Instant periodStart,Instant periodEnd,Instant gracePeriodEnd,boolean cancelAtPeriodEnd) { }
