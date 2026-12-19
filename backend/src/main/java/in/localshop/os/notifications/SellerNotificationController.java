package in.localshop.os.notifications;

import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/seller/tenants/{tenantId}/notifications")
public class SellerNotificationController {
    private final NotificationService notifications;
    public SellerNotificationController(NotificationService notifications){this.notifications=notifications;}
    @GetMapping public NotificationPage inbox(@PathVariable UUID tenantId,@RequestParam(defaultValue="0") int offset,
            @RequestParam(defaultValue="50") int limit){return notifications.sellerInbox(tenantId,offset,limit);}
    @PostMapping("/{id}/read") public void markRead(@PathVariable UUID tenantId,@PathVariable UUID id){notifications.markSellerRead(tenantId,id);}
}
