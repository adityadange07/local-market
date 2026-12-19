package in.localshop.os.subscriptions;

import java.time.Instant;
import java.util.UUID;

public record WebhookEventView(UUID id,String providerEventId,String eventType,String processingStatus,
        String processingError,Instant receivedAt,Instant processedAt) { }
