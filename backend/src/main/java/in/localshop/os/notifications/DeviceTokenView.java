package in.localshop.os.notifications;

import java.time.Instant;
import java.util.UUID;

public record DeviceTokenView(UUID id,DevicePlatform platform,boolean active,Instant lastSeenAt) { }
