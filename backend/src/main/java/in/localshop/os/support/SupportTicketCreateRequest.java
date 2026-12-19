package in.localshop.os.support;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record SupportTicketCreateRequest(
        UUID orderId,
        @NotBlank @Size(max = 150) String subject,
        @NotBlank @Size(max = 4000) String message) { }
