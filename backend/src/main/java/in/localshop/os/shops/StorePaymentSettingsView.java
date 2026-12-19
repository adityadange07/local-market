package in.localshop.os.shops;

import java.time.Instant;

public record StorePaymentSettingsView(String upiVpa, String payeeName, Instant updatedAt) { }
