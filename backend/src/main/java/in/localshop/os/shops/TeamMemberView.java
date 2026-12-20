package in.localshop.os.shops;

import java.time.Instant;
import java.util.UUID;

public record TeamMemberView(UUID userId, String phone, String roleCode, String status, Instant joinedAt) { }
