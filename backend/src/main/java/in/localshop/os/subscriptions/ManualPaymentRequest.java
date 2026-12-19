package in.localshop.os.subscriptions;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record ManualPaymentRequest(@NotBlank @Pattern(regexp="[A-Za-z0-9/-]{6,100}") String reference) { }
