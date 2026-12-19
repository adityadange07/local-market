package in.localshop.os.shops;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

import in.localshop.os.audit.AuditEventService;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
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
public class StorePaymentSettingsService {
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contextHolder;
    private final TenantDatabaseContext databaseContext;
    private final TransactionTemplate transactions;
    private final PermissionAuthorization permissions;
    private final AuditEventService audit;
    private final Clock clock;

    public StorePaymentSettingsService(JdbcTemplate jdbc, TenantContextHolder contextHolder,
            TenantDatabaseContext databaseContext, PlatformTransactionManager transactionManager,
            PermissionAuthorization permissions, AuditEventService audit, Clock clock) {
        this.jdbc = jdbc;
        this.contextHolder = contextHolder;
        this.databaseContext = databaseContext;
        this.transactions = new TransactionTemplate(transactionManager);
        this.permissions = permissions;
        this.audit = audit;
        this.clock = clock;
    }

    @PreAuthorize("@permissionAuthorization.hasTenant(authentication, #p0, 'tenant.store.read')")
    public StorePaymentSettingsView get(UUID tenantId) {
        UUID userId = requirePermission(tenantId, "tenant.store.read");
        return transactions.execute(status -> sellerContext(userId, tenantId, () -> load(tenantId)));
    }

    @PreAuthorize("@permissionAuthorization.hasTenant(authentication, #p0, 'tenant.store.manage')")
    public StorePaymentSettingsView update(UUID tenantId, StorePaymentSettingsRequest request) {
        UUID userId = requirePermission(tenantId, "tenant.store.manage");
        Instant now = clock.instant();
        return transactions.execute(status -> sellerContext(userId, tenantId, () -> {
            UUID storeId = jdbc.queryForObject("SELECT id FROM stores WHERE tenant_id = ?", UUID.class, tenantId);
            String vpa = blankToNull(request.upiVpa());
            String payee = vpa == null ? null : blankToNull(request.payeeName());
            jdbc.update("INSERT INTO store_payment_settings (tenant_id, store_id, upi_vpa, payee_name, updated_by, updated_at) "
                            + "VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (tenant_id, store_id) DO UPDATE SET "
                            + "upi_vpa = EXCLUDED.upi_vpa, payee_name = EXCLUDED.payee_name, "
                            + "updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at",
                    tenantId, storeId, vpa, payee, userId, Timestamp.from(now));
            audit.recordCurrent("shop.payment_settings.updated", "store", storeId.toString(),
                    java.util.Map.of("upiEnabled", vpa != null));
            return load(tenantId);
        }));
    }

    private StorePaymentSettingsView load(UUID tenantId) {
        List<StorePaymentSettingsView> rows = jdbc.query("SELECT ps.upi_vpa, ps.payee_name, ps.updated_at "
                        + "FROM stores s LEFT JOIN store_payment_settings ps ON ps.tenant_id = s.tenant_id "
                        + "AND ps.store_id = s.id WHERE s.tenant_id = ?", (rs, row) -> {
                    Timestamp updated = rs.getTimestamp("updated_at");
                    return new StorePaymentSettingsView(rs.getString("upi_vpa"), rs.getString("payee_name"),
                            updated == null ? null : updated.toInstant());
                }, tenantId);
        return rows.isEmpty() ? new StorePaymentSettingsView(null, null, null) : rows.getFirst();
    }

    private UUID requirePermission(UUID tenantId, String permission) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!permissions.hasTenant(authentication, tenantId, permission)) {
            throw new AccessDeniedException("Active tenant permission required.");
        }
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) {
            throw new AccessDeniedException("Authenticated seller required.");
        }
        try { return UUID.fromString(jwt.getSubject()); }
        catch (IllegalArgumentException exception) { throw new AccessDeniedException("Authenticated seller required."); }
    }

    private <T> T sellerContext(UUID userId, UUID tenantId, Supplier<T> action) {
        TenantExecutionContext context = new TenantExecutionContext(userId, tenantId, TenantActorScope.SELLER);
        try (TenantContextHolder.Scope ignored = contextHolder.install(context)) {
            databaseContext.applyCurrent();
            return action.get();
        }
    }

    private static String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
