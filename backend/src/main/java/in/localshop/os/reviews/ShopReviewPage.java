package in.localshop.os.reviews;

import java.util.List;

public record ShopReviewPage(List<ReviewView> items, int offset, int limit, boolean hasMore,
        double averageRating, long totalReviews) { }
