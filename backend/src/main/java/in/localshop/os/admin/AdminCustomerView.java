package in.localshop.os.admin;

import java.time.Instant;
import java.util.UUID;

public record AdminCustomerView(UUID id, String maskedPhone, String status, Instant createdAt) { }
