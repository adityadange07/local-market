package in.localshop.os.subscriptions;

import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/subscription-invoices")
public class AdminSubscriptionInvoiceController {
    private final SubscriptionService service;
    public AdminSubscriptionInvoiceController(SubscriptionService service){this.service=service;}
    @GetMapping public List<SubscriptionInvoiceView> list(@RequestParam(required=false) UUID tenantId,
            @RequestParam(defaultValue="100") int limit){return service.adminInvoices(tenantId,limit);}
}
