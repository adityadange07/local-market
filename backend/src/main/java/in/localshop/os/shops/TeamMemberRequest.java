package in.localshop.os.shops;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record TeamMemberRequest(
        @NotBlank @Pattern(regexp="^\\+?[0-9 ()-]{10,20}$") String phone,
        @NotBlank @Pattern(regexp="^(TENANT_MANAGER|TENANT_STAFF)$") String roleCode) { }
