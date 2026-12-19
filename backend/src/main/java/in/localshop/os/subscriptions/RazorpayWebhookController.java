package in.localshop.os.subscriptions;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/subscriptions/webhooks/razorpay")
public class RazorpayWebhookController {
    private final SubscriptionPaymentService payments;
    public RazorpayWebhookController(SubscriptionPaymentService payments){this.payments=payments;}
    @PostMapping public ResponseEntity<Void> receive(@RequestHeader("X-Razorpay-Signature") String signature,
            @RequestHeader("X-Razorpay-Event-Id") String eventId,@RequestBody byte[] rawBody){
        payments.acceptWebhook(signature,eventId,rawBody);return ResponseEntity.ok().build();
    }
}
