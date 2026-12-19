package in.localshop.os.notifications;

import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/customer")
public class CustomerNotificationController {
    private final NotificationService notifications;
    public CustomerNotificationController(NotificationService notifications){this.notifications=notifications;}
    @GetMapping("/notifications") public NotificationPage inbox(@RequestParam(defaultValue="0") int offset,
            @RequestParam(defaultValue="50") int limit){return notifications.customerInbox(offset,limit);}
    @PostMapping("/notifications/{id}/read") public void markRead(@PathVariable UUID id){notifications.markCustomerRead(id);}
    @PutMapping("/devices") public DeviceTokenView register(@Valid @RequestBody DeviceTokenRequest request){return notifications.registerDevice(request);}
    @DeleteMapping("/devices/{id}") public void revoke(@PathVariable UUID id){notifications.revokeDevice(id);}
}
