package in.localshop.os.admin;

import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class AdminAnalyticsService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kolkata");
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contextHolder;
    private final TenantDatabaseContext databaseContext;
    private final TransactionTemplate transactions;
    private final PermissionAuthorization permissions;
    private final Clock clock;

    public AdminAnalyticsService(
            JdbcTemplate jdbc,
            TenantContextHolder contextHolder,
            TenantDatabaseContext databaseContext,
            PlatformTransactionManager transactionManager,
            PermissionAuthorization permissions,
            Clock clock) {
        this.jdbc = jdbc;
        this.contextHolder = contextHolder;
        this.databaseContext = databaseContext;
        this.transactions = new TransactionTemplate(transactionManager);
        this.permissions = permissions;
        this.clock = clock;
    }

    @PreAuthorize("@permissionAuthorization.hasAdminPermission(authentication, 'platform.analytics.read')")
    public AdminAnalyticsSummary summary() {
        UUID actor = requireAdmin();
        LocalDate date = LocalDate.now(clock.withZone(BUSINESS_ZONE));
        Instant start = date.atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant end = date.plusDays(1).atStartOfDay(BUSINESS_ZONE).toInstant();
        return transactions.execute(status -> inAdminContext(actor, () -> {
            long customers = count("SELECT count(*) FROM users u WHERE EXISTS ("
                    + "SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id "
                    + "WHERE ur.user_id=u.id AND r.code='CUSTOMER')");
            long approvedShops = count("SELECT count(*) FROM tenants WHERE status='APPROVED'");
            long pendingApplications = count("SELECT count(*) FROM tenants WHERE status='PENDING_APPROVAL'");
            long publishedProducts = count("SELECT count(*) FROM products p JOIN stores s ON s.id=p.store_id "
                    + "AND s.tenant_id=p.tenant_id JOIN tenants t ON t.id=p.tenant_id "
                    + "WHERE p.status='PUBLISHED' AND s.status='PUBLISHED' AND t.status='APPROVED'");
            long ordersToday = jdbc.queryForObject("SELECT count(*) FROM orders WHERE created_at >= ? AND created_at < ?",
                    Long.class, Timestamp.from(start), Timestamp.from(end));
            Long orderValue = jdbc.queryForObject("SELECT COALESCE(sum(total_minor),0) FROM orders "
                    + "WHERE created_at >= ? AND created_at < ?", Long.class, Timestamp.from(start), Timestamp.from(end));
            long liveSubscriptions = count("SELECT count(*) FROM subscriptions WHERE status IN ('ACTIVE','GRACE')");
            long pendingPayments = count("SELECT count(*) FROM subscription_payment_attempts "
                    + "WHERE method='MANUAL' AND status='PENDING'");
            long failedWebhooks = count("SELECT count(*) FROM webhook_events WHERE processing_status='FAILED'");
            return new AdminAnalyticsSummary(date, customers, approvedShops, pendingApplications, publishedProducts,
                    ordersToday, orderValue == null ? 0 : orderValue, liveSubscriptions, pendingPayments, failedWebhooks);
        }));
    }

    private long count(String sql) {
        Long value = jdbc.queryForObject(sql, Long.class);
        return value == null ? 0 : value;
    }

    private UUID requireAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!permissions.hasAdminPermission(authentication, "platform.analytics.read")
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
}
