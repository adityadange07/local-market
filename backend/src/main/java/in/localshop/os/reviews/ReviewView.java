package in.localshop.os.reviews;

import java.time.Instant;
import java.util.UUID;

public record ReviewView(UUID id, UUID orderId, String shopName, int rating, String body, Instant createdAt) { }
