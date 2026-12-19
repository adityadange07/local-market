package in.localshop.os.subscriptions;

import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/subscription-plans")
public class AdminSubscriptionPlanController {
    private final SubscriptionService service;
    public AdminSubscriptionPlanController(SubscriptionService service){this.service=service;}
    @GetMapping public List<SubscriptionPlanView> list(){return service.adminPlans();}
    @PostMapping public SubscriptionPlanView create(@Valid @RequestBody SubscriptionPlanRequest request){return service.createPlan(request);}
    @PostMapping("/{planId}/deactivate") public SubscriptionPlanView deactivate(@PathVariable UUID planId){return service.deactivatePlan(planId);}
}
