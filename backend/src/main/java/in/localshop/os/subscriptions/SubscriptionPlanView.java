package in.localshop.os.subscriptions;

import java.util.UUID;

public record SubscriptionPlanView(UUID id,String code,int version,String name,String description,
        BillingInterval billingInterval,long priceMinor,String currency,int graceDays,boolean active) { }
