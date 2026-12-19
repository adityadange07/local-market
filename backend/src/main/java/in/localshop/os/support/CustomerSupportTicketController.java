package in.localshop.os.support;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/customer/support-tickets")
public class CustomerSupportTicketController {

    private final SupportTicketService supportTickets;

    public CustomerSupportTicketController(SupportTicketService supportTickets) {
        this.supportTickets = supportTickets;
    }

    @GetMapping
    public List<CustomerSupportTicketView> list(
            @RequestParam(defaultValue = "50") int limit,
            @RequestParam(defaultValue = "0") int offset) {
        return supportTickets.customerTickets(limit, offset);
    }

    @PostMapping
    public CustomerSupportTicketView create(@Valid @RequestBody SupportTicketCreateRequest request) {
        return supportTickets.create(request);
    }
}
