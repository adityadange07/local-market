package in.localshop.os.support;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/support-tickets")
public class AdminSupportTicketController {

    private final SupportTicketService supportTickets;

    public AdminSupportTicketController(SupportTicketService supportTickets) {
        this.supportTickets = supportTickets;
    }

    @GetMapping
    public List<AdminSupportTicketView> list(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "50") int limit,
            @RequestParam(defaultValue = "0") int offset) {
        return supportTickets.adminTickets(status, limit, offset);
    }

    @PostMapping("/{ticketId}/status")
    public AdminSupportTicketView updateStatus(
            @PathVariable UUID ticketId,
            @Valid @RequestBody SupportTicketStatusRequest request) {
        return supportTickets.updateStatus(ticketId, request);
    }
}
