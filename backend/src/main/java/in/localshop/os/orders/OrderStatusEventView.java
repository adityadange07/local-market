package in.localshop.os.orders;

import java.time.Instant;

public record OrderStatusEventView(OrderStatus status, String note, Instant createdAt) { }
