package in.localshop.os.orders;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/customer/checkout")
public class CustomerCheckoutController {
    private final CheckoutService checkout;
    public CustomerCheckoutController(CheckoutService checkout) { this.checkout=checkout; }
    @PostMapping
    public OrderView checkout(@Valid @RequestBody CheckoutRequest request,
            @RequestHeader("Idempotency-Key") String key) { return checkout.checkout(request,key); }
}
