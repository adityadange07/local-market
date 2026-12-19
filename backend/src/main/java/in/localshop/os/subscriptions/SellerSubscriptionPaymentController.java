package in.localshop.os.subscriptions;

import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/subscriptions/tenants/{tenantId}/invoices/{invoiceId}")
public class SellerSubscriptionPaymentController {
    private final SubscriptionPaymentService payments;
    public SellerSubscriptionPaymentController(SubscriptionPaymentService payments){this.payments=payments;}
    @GetMapping("/payment-attempt") public PaymentAttemptView currentAttempt(@PathVariable UUID tenantId,@PathVariable UUID invoiceId){return payments.currentAttempt(tenantId,invoiceId);}
    @PostMapping("/razorpay-order") public RazorpayOrderView razorpay(@PathVariable UUID tenantId,@PathVariable UUID invoiceId,
            @RequestHeader("Idempotency-Key") String key){return payments.createRazorpayOrder(tenantId,invoiceId,key);}
    @PostMapping("/manual-payment") public PaymentAttemptView manual(@PathVariable UUID tenantId,@PathVariable UUID invoiceId,
            @Valid @RequestBody ManualPaymentRequest request,@RequestHeader("Idempotency-Key") String key){return payments.submitManual(tenantId,invoiceId,request,key);}
}
