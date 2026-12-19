package in.localshop.os.orders;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
public record OrderView(UUID id, String status, String shopSlug, String shopName,
        FulfillmentMethod fulfillmentMethod, OrderPaymentMethod paymentMethod, String paymentStatus,
        long subtotalMinor, String sellerUpiVpa, String sellerPayeeName,
        String deliveryAddress, List<OrderItemView> items, Instant createdAt) { }
