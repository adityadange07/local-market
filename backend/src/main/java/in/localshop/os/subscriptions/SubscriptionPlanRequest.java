package in.localshop.os.subscriptions;

import jakarta.validation.constraints.*;

public record SubscriptionPlanRequest(@NotBlank @Pattern(regexp="[A-Z][A-Z0-9_]{1,47}") String code,
        @NotBlank @Size(max=120) String name, @Size(max=500) String description,
        @NotNull BillingInterval billingInterval, @Positive long priceMinor,
        @Min(0) @Max(30) int graceDays) { }
