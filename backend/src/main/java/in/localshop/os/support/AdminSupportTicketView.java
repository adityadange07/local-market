package in.localshop.os.support;

import java.time.Instant;
import java.util.UUID;

public record AdminSupportTicketView(
        UUID id,
        UUID customerId,
        String maskedPhone,
        UUID tenantId,
        UUID orderId,
        String subject,
        String message,
        String status,
        String resolutionNote,
        Instant createdAt,
        Instant updatedAt) { }
