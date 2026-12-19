package in.localshop.os.subscriptions;

import java.util.UUID;
import jakarta.validation.constraints.NotNull;

public record SubscriptionRequest(@NotNull UUID planId) { }
