package in.localshop.os.reviews;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/marketplace/shops/{slug}/reviews")
public class PublicShopReviewController {
    private final ReviewService reviews;
    public PublicShopReviewController(ReviewService reviews) { this.reviews = reviews; }
    @GetMapping
    public ShopReviewPage list(@PathVariable String slug, @RequestParam(defaultValue = "0") int offset,
            @RequestParam(defaultValue = "20") int limit) { return reviews.shopReviews(slug, offset, limit); }
}
