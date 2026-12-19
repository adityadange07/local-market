package in.localshop.os.orders;

import java.util.UUID;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;

public record CheckoutRequest(@NotNull FulfillmentMethod fulfillmentMethod, UUID addressId,
        @NotNull OrderPaymentMethod paymentMethod) {
    @AssertTrue(message = "A delivery address is required only for delivery orders.")
    public boolean addressMatchesFulfillment() {
        return fulfillmentMethod == null || (fulfillmentMethod == FulfillmentMethod.DELIVERY) == (addressId != null);
    }
}
