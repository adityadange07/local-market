package in.localshop.os.customer;

import java.util.UUID;

public record CustomerProfileView(UUID userId, String displayName, String email, String phoneE164) { }
