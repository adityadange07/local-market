package in.localshop.os.orders;

import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/customer/orders")
public class CustomerOrderController {
    private final OrderManagementService orders;
    public CustomerOrderController(OrderManagementService orders) { this.orders = orders; }
    @GetMapping
    public OrderPage list(@RequestParam(defaultValue = "0") int offset,
            @RequestParam(defaultValue = "50") int limit) { return orders.customerList(offset, limit); }
    @GetMapping("/{orderId}")
    public OrderDetailView detail(@PathVariable UUID orderId) { return orders.customerDetail(orderId); }
}
