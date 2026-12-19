package in.localshop.os.shops;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record StorePaymentSettingsRequest(
        @Pattern(regexp = "^$|^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$") String upiVpa,
        @Size(max = 120) String payeeName) { }
