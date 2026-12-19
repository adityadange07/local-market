package in.localshop.os.orders;

import java.util.List;

public record OrderDetailView(OrderView order, long version, List<OrderStatusEventView> history) { }
