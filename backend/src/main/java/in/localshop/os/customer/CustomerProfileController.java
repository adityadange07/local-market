package in.localshop.os.customer;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/customer/profile")
public class CustomerProfileController {
    private final CustomerProfileService profiles;
    public CustomerProfileController(CustomerProfileService profiles) { this.profiles = profiles; }
    @GetMapping public CustomerProfileView get() { return profiles.get(); }
    @PutMapping public CustomerProfileView update(@Valid @RequestBody CustomerProfileRequest request) { return profiles.update(request); }
}
