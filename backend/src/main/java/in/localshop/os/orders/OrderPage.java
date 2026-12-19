package in.localshop.os.orders;

import java.util.List;

public record OrderPage(List<OrderDetailView> items, int offset, int limit, boolean hasMore) { }
