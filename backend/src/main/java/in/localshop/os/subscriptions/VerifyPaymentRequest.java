package in.localshop.os.subscriptions;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record VerifyPaymentRequest(boolean approved,@NotBlank @Size(min=8,max=240) String reason) { }
