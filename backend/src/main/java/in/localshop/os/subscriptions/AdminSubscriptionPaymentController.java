package in.localshop.os.subscriptions;

import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/subscription-payments")
public class AdminSubscriptionPaymentController {
    private final SubscriptionPaymentService payments;
    public AdminSubscriptionPaymentController(SubscriptionPaymentService payments){this.payments=payments;}
    @GetMapping public List<PaymentAttemptView> pending(@RequestParam(defaultValue="100") int limit){return payments.pendingManual(limit);}
    @GetMapping("/webhook-events") public List<WebhookEventView> webhookEvents(
            @RequestParam(defaultValue="FAILED") String status,@RequestParam(defaultValue="100") int limit){return payments.webhookEvents(status,limit);}
    @PostMapping("/{attemptId}/verify") public PaymentAttemptView verify(@PathVariable UUID attemptId,@Valid @RequestBody VerifyPaymentRequest request){return payments.verifyManual(attemptId,request);}
}
