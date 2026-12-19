package in.localshop.os.notifications;

import java.time.Instant;
import java.util.UUID;
import com.fasterxml.jackson.databind.JsonNode;

public record NotificationView(UUID id,String eventCode,String title,String message,JsonNode payload,
        Instant createdAt,Instant readAt) { }
