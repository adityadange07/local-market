package in.localshop.os.reviews;

import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/customer/orders")
public class CustomerReviewController {
    private final ReviewService reviews;
    public CustomerReviewController(ReviewService reviews) { this.reviews = reviews; }
    @GetMapping("/{orderId}/reviews")
    public ReviewView get(@PathVariable UUID orderId) { return reviews.customerReview(orderId); }
    @PostMapping("/{orderId}/reviews")
    public ReviewView create(@PathVariable UUID orderId, @Valid @RequestBody ReviewRequest request) { return reviews.create(orderId, request); }
}
