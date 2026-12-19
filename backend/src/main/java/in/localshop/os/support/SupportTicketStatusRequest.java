package in.localshop.os.support;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record SupportTicketStatusRequest(
        @NotBlank @Pattern(regexp = "OPEN|IN_PROGRESS|RESOLVED|CLOSED") String status,
        @NotBlank @Size(min = 8, max = 1000) String note) { }
