package in.localshop.os.shops;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record TeamRoleRequest(@NotBlank @Pattern(regexp="^(TENANT_MANAGER|TENANT_STAFF)$") String roleCode) { }
