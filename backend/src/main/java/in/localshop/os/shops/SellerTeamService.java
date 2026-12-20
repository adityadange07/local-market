package in.localshop.os.shops;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import in.localshop.os.audit.AuditEventService;
import in.localshop.os.identity.OtpPhoneNormalizer;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SellerTeamService {
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contexts;
    private final TenantDatabaseContext database;
    private final TransactionTemplate tx;
    private final PermissionAuthorization permissions;
    private final AuditEventService audit;
    private final OtpPhoneNormalizer phones;
    private final Clock clock;

    public SellerTeamService(JdbcTemplate jdbc, TenantContextHolder contexts, TenantDatabaseContext database,
            PlatformTransactionManager manager, PermissionAuthorization permissions, AuditEventService audit,
            OtpPhoneNormalizer phones, Clock clock) {
        this.jdbc = jdbc; this.contexts = contexts; this.database = database; this.tx = new TransactionTemplate(manager);
        this.permissions = permissions; this.audit = audit; this.phones = phones; this.clock = clock;
    }

    public List<TeamMemberView> list(UUID tenant) {
        require("tenant.members.read", tenant);
        UUID actor = userId();
        return tx.execute(status -> inContext(actor, tenant, TenantActorScope.SELLER, () -> {
            List<Member> members = jdbc.query("SELECT tm.user_id,r.code,tm.status,tm.joined_at FROM tenant_members tm JOIN roles r ON r.id=tm.role_id WHERE tm.tenant_id=? ORDER BY r.code,tm.created_at,tm.user_id",
                    (r, n) -> new Member(r.getObject(1, UUID.class), r.getString(2), r.getString(3), r.getTimestamp(4) == null ? null : r.getTimestamp(4).toInstant()), tenant);
            return members.stream().map(member -> inContext(actor, tenant, TenantActorScope.IDENTITY_AUTHENTICATION,
                    () -> new TeamMemberView(member.userId, jdbc.queryForObject("SELECT phone_e164 FROM users WHERE id=?", String.class, member.userId), member.role, member.status, member.joinedAt))).toList();
        }));
    }

    public TeamMemberView add(UUID tenant, TeamMemberRequest request) {
        require("tenant.members.manage", tenant);
        UUID actor = userId();
        String phone;
        try { phone = phones.normalize(request.phone()); }
        catch (RuntimeException invalid) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid phone number."); }
        try {
            return tx.execute(status -> inContext(actor, tenant, TenantActorScope.SELLER, () -> {
                UUID memberId = inContext(actor, tenant, TenantActorScope.IDENTITY_AUTHENTICATION, () -> {
                    List<UUID> ids = jdbc.query("SELECT id FROM users WHERE phone_e164=? AND status='ACTIVE'", (r, n) -> r.getObject(1, UUID.class), phone);
                    if (ids.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Ask this person to sign in once before adding them to the team.");
                    return ids.getFirst();
                });
                if (memberId.equals(actor)) throw new ResponseStatusException(HttpStatus.CONFLICT, "You are already the shop owner.");
                Timestamp now = Timestamp.from(clock.instant());
                List<String> existing = jdbc.query("SELECT status FROM tenant_members WHERE tenant_id=? AND user_id=?", (r, n) -> r.getString(1), tenant, memberId);
                if (existing.isEmpty()) {
                    jdbc.update("INSERT INTO tenant_members(tenant_id,user_id,role_id,role_scope,status,invited_by,joined_at,updated_by,created_at,updated_at) SELECT ?,?,id,'TENANT','ACTIVE',?,?,?, ?,? FROM roles WHERE code=?",
                            tenant, memberId, actor, now, actor, now, now, request.roleCode());
                } else {
                    if ("ACTIVE".equals(existing.getFirst())) throw new ResponseStatusException(HttpStatus.CONFLICT, "This person is already on the team.");
                    jdbc.update("UPDATE tenant_members SET role_id=(SELECT id FROM roles WHERE code=?),status='ACTIVE',invited_by=?,joined_at=?,updated_by=?,updated_at=? WHERE tenant_id=? AND user_id=?",
                            request.roleCode(), actor, now, actor, now, tenant, memberId);
                }
                audit.recordCurrent("tenant.member.added", "tenant_member", memberId.toString(), Map.of("role", request.roleCode()));
                return new TeamMemberView(memberId, phone, request.roleCode(), "ACTIVE", now.toInstant());
            }));
        } catch (DuplicateKeyException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This person is already on the team.");
        }
    }

    public TeamMemberView changeRole(UUID tenant, UUID memberId, String roleCode) {
        require("tenant.members.manage", tenant);
        if (!roleCode.equals("TENANT_MANAGER") && !roleCode.equals("TENANT_STAFF")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role must be TENANT_MANAGER or TENANT_STAFF.");
        UUID actor = userId();
        return tx.execute(status -> inContext(actor, tenant, TenantActorScope.SELLER, () -> {
            Member current = current(tenant, memberId);
            if (current.userId.equals(actor) || current.role.equals("TENANT_OWNER")) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "The shop owner role cannot be changed here.");
            Timestamp now = Timestamp.from(clock.instant());
            jdbc.update("UPDATE tenant_members SET role_id=(SELECT id FROM roles WHERE code=?),updated_by=?,updated_at=? WHERE tenant_id=? AND user_id=?", roleCode, actor, now, tenant, memberId);
            audit.recordCurrent("tenant.member.role_changed", "tenant_member", memberId.toString(), Map.of("from", current.role, "to", roleCode));
            return view(actor, tenant, current, roleCode, current.status, current.joinedAt);
        }));
    }

    public void remove(UUID tenant, UUID memberId) {
        require("tenant.members.manage", tenant);
        UUID actor = userId();
        tx.execute(status -> inContext(actor, tenant, TenantActorScope.SELLER, () -> {
            Member current = current(tenant, memberId);
            if (current.userId.equals(actor) || current.role.equals("TENANT_OWNER")) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "The shop owner cannot be removed here.");
            jdbc.update("UPDATE tenant_members SET status='REMOVED',updated_by=?,updated_at=? WHERE tenant_id=? AND user_id=?",
                    actor, Timestamp.from(clock.instant()), tenant, memberId);
            audit.recordCurrent("tenant.member.removed", "tenant_member", memberId.toString(), Map.of("role", current.role));
            return null;
        }));
    }

    private TeamMemberView view(UUID actor, UUID tenant, Member member, String role, String state, java.time.Instant joined) {
        String phone = inContext(actor, tenant, TenantActorScope.IDENTITY_AUTHENTICATION,
                () -> jdbc.queryForObject("SELECT phone_e164 FROM users WHERE id=?", String.class, member.userId));
        return new TeamMemberView(member.userId, phone, role, state, joined);
    }
    private Member current(UUID tenant, UUID user) {
        List<Member> rows = jdbc.query("SELECT tm.user_id,r.code,tm.status,tm.joined_at FROM tenant_members tm JOIN roles r ON r.id=tm.role_id WHERE tm.tenant_id=? AND tm.user_id=?",
                (r, n) -> new Member(r.getObject(1, UUID.class), r.getString(2), r.getString(3), r.getTimestamp(4) == null ? null : r.getTimestamp(4).toInstant()), tenant, user);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Team member not found.");
        return rows.getFirst();
    }
    private void require(String permission, UUID tenant) {
        if (!permissions.hasTenant(SecurityContextHolder.getContext().getAuthentication(), tenant, permission)) throw new AccessDeniedException("Tenant team permission required.");
    }
    private UUID userId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) throw new AccessDeniedException("Authenticated seller required.");
        try { return UUID.fromString(jwt.getSubject()); } catch (IllegalArgumentException e) { throw new AccessDeniedException("Authenticated seller required."); }
    }
    private <T> T inContext(UUID user, UUID tenant, TenantActorScope scope, Supplier<T> action) {
        try (TenantContextHolder.Scope ignored = contexts.install(new TenantExecutionContext(user, tenant, scope))) { database.applyCurrent(); return action.get(); }
    }
    private record Member(UUID userId, String role, String status, java.time.Instant joinedAt) { }
}
