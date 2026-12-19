package in.localshop.os.shops;

import java.util.UUID;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/seller/tenants/{tenantId}/store/payment-settings")
public class SellerPaymentSettingsController {
    private final StorePaymentSettingsService settings;

    public SellerPaymentSettingsController(StorePaymentSettingsService settings) { this.settings = settings; }

    @GetMapping
    public StorePaymentSettingsView get(@PathVariable UUID tenantId) { return settings.get(tenantId); }

    @PutMapping
    public StorePaymentSettingsView update(@PathVariable UUID tenantId,
            @Valid @RequestBody StorePaymentSettingsRequest request) {
        return settings.update(tenantId, request);
    }
}
