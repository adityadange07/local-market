package in.localshop.os.subscriptions;

import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {
    private final SubscriptionService service;
    public SubscriptionController(SubscriptionService service){this.service=service;}
    @GetMapping("/plans") public List<SubscriptionPlanView> plans(){return service.activePlans();}
    @GetMapping("/tenants/{tenantId}/current") public SubscriptionView current(@PathVariable UUID tenantId){return service.current(tenantId);}
    @GetMapping("/tenants/{tenantId}/invoices") public List<SubscriptionInvoiceView> invoices(@PathVariable UUID tenantId){return service.invoices(tenantId);}
    @PostMapping("/tenants/{tenantId}") public SubscriptionView subscribe(@PathVariable UUID tenantId,@Valid @RequestBody SubscriptionRequest request){return service.subscribe(tenantId,request);}
}
