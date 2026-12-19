package in.localshop.os.admin;

import in.localshop.os.identity.OtpPhoneNormalizer;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class AdminCustomerService {

    private final JdbcTemplate jdbc;
    private final TenantContextHolder contextHolder;
    private final TenantDatabaseContext databaseContext;
    private final TransactionTemplate transactions;
    private final PermissionAuthorization permissions;
    private final OtpPhoneNormalizer phoneNormalizer;

    public AdminCustomerService(
            JdbcTemplate jdbc,
            TenantContextHolder contextHolder,
            TenantDatabaseContext databaseContext,
            PlatformTransactionManager transactionManager,
            PermissionAuthorization permissions,
            OtpPhoneNormalizer phoneNormalizer) {
        this.jdbc = jdbc;
        this.contextHolder = contextHolder;
        this.databaseContext = databaseContext;
        this.transactions = new TransactionTemplate(transactionManager);
        this.permissions = permissions;
        this.phoneNormalizer = phoneNormalizer;
    }

    @PreAuthorize("@permissionAuthorization.hasAdminPermission(authentication, 'platform.customers.read')")
    public List<AdminCustomerView> list(String phone) {
        UUID actor = requireAdmin();
        String normalizedPhone = phone == null || phone.isBlank() ? null : phoneNormalizer.normalize(phone);
        return transactions.execute(status -> inAdminContext(actor, () -> {
            String query = "SELECT u.id, u.phone_e164, u.status, u.created_at FROM users u "
                    + "WHERE EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id "
                    + "WHERE ur.user_id = u.id AND r.code = 'CUSTOMER') "
                    + (normalizedPhone == null ? "ORDER BY u.created_at DESC, u.id DESC LIMIT ?"
                            : "AND u.phone_e164 = ? ORDER BY u.created_at DESC, u.id DESC LIMIT ?");
            return normalizedPhone == null
                    ? jdbc.query(query, (rs, row) -> view(rs.getObject("id", UUID.class),
                            rs.getString("phone_e164"), rs.getString("status"), rs.getTimestamp("created_at").toInstant()), 100)
                    : jdbc.query(query, (rs, row) -> view(rs.getObject("id", UUID.class),
                            rs.getString("phone_e164"), rs.getString("status"), rs.getTimestamp("created_at").toInstant()),
                            normalizedPhone, 100);
        }));
    }

    private UUID requireAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!permissions.hasAdminPermission(authentication, "platform.customers.read")
                || !(authentication.getPrincipal() instanceof Jwt jwt)) {
            throw new AccessDeniedException("MFA-verified administrator permission required.");
        }
        return UUID.fromString(jwt.getSubject());
    }

    private <T> T inAdminContext(UUID actor, Supplier<T> action) {
        try (TenantContextHolder.Scope ignored = contextHolder.install(
                new TenantExecutionContext(actor, null, TenantActorScope.PLATFORM_ADMIN))) {
            databaseContext.applyCurrent();
            return action.get();
        }
    }

    private static AdminCustomerView view(UUID id, String phone, String status, java.time.Instant createdAt) {
        String visible = phone == null ? "" : phone.substring(Math.max(0, phone.length() - 4));
        return new AdminCustomerView(id, "••••••" + visible, status, createdAt);
    }
}
