package in.localshop.os.shops;

import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/seller/tenants/{tenantId}/members")
public class SellerTeamController {
    private final SellerTeamService team;
    public SellerTeamController(SellerTeamService team) { this.team = team; }
    @GetMapping public List<TeamMemberView> list(@PathVariable UUID tenantId) { return team.list(tenantId); }
    @PostMapping public TeamMemberView add(@PathVariable UUID tenantId, @Valid @RequestBody TeamMemberRequest request) { return team.add(tenantId, request); }
    @PutMapping("/{userId}") public TeamMemberView changeRole(@PathVariable UUID tenantId, @PathVariable UUID userId, @Valid @RequestBody TeamRoleRequest request) { return team.changeRole(tenantId, userId, request.roleCode()); }
    @DeleteMapping("/{userId}") public void remove(@PathVariable UUID tenantId, @PathVariable UUID userId) { team.remove(tenantId, userId); }
}
