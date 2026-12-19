package in.localshop.os.orders;

import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/seller/tenants/{tenantId}/orders")
public class SellerOrderController {
    private final OrderManagementService orders;
    public SellerOrderController(OrderManagementService orders) { this.orders = orders; }

    @GetMapping
    public OrderPage list(@PathVariable UUID tenantId, @RequestParam(required = false) OrderStatus status,
            @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
        return orders.sellerList(tenantId, status, offset, limit);
    }
    @GetMapping("/{orderId}")
    public OrderDetailView detail(@PathVariable UUID tenantId, @PathVariable UUID orderId) {
        return orders.sellerDetail(tenantId, orderId);
    }
    @PostMapping("/{orderId}/transitions")
    public OrderDetailView transition(@PathVariable UUID tenantId, @PathVariable UUID orderId,
            @Valid @RequestBody OrderTransitionRequest request) {
        return orders.transition(tenantId, orderId, request);
    }
}
