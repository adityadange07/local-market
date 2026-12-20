package in.localshop.os.reporting;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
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
public class SellerReportService {
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kolkata");
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contexts;
    private final TenantDatabaseContext database;
    private final TransactionTemplate tx;
    private final PermissionAuthorization permissions;
    private final Clock clock;

    public SellerReportService(JdbcTemplate jdbc, TenantContextHolder contexts, TenantDatabaseContext database,
            PlatformTransactionManager manager, PermissionAuthorization permissions, Clock clock) {
        this.jdbc = jdbc; this.contexts = contexts; this.database = database; this.tx = new TransactionTemplate(manager);
        this.permissions = permissions; this.clock = clock;
    }

    public SellerSalesSummary summary(UUID tenant, LocalDate fromDate, LocalDate toDate) {
        requireTenant(tenant);
        LocalDate end = toDate == null ? LocalDate.now(clock.withZone(BUSINESS_ZONE)) : toDate;
        LocalDate start = fromDate == null ? end.minusDays(29) : fromDate;
        if (start.isAfter(end) || start.plusDays(90).isBefore(end)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a date range of 1–91 days.");
        Timestamp from = Timestamp.from(start.atStartOfDay(BUSINESS_ZONE).toInstant());
        Timestamp until = Timestamp.from(end.plusDays(1).atStartOfDay(BUSINESS_ZONE).toInstant());
        UUID actor = userId();
        return tx.execute(status -> inContext(actor, tenant, () -> {
            List<SellerSalesSummary.DailySales> days = jdbc.query("SELECT (h.created_at AT TIME ZONE 'Asia/Kolkata')::date AS sales_date,count(DISTINCT o.id),coalesce(sum(o.total_minor),0) " +
                            "FROM order_status_history h JOIN orders o ON o.tenant_id=h.tenant_id AND o.id=h.order_id " +
                            "WHERE h.tenant_id=? AND h.status='COMPLETED' AND h.created_at>=? AND h.created_at<? " +
                            "GROUP BY sales_date ORDER BY sales_date",
                    (r, n) -> new SellerSalesSummary.DailySales(r.getObject(1, LocalDate.class), r.getLong(2), r.getLong(3)), tenant, from, until);
            long count = days.stream().mapToLong(SellerSalesSummary.DailySales::completedOrders).sum();
            long gross = days.stream().mapToLong(SellerSalesSummary.DailySales::grossSalesMinor).sum();
            List<SellerSalesSummary.TopProduct> top = jdbc.query("SELECT i.product_name_snapshot,sum(i.quantity)::bigint,sum(i.line_total_minor)::bigint " +
                            "FROM order_items i JOIN orders o ON o.tenant_id=i.tenant_id AND o.id=i.order_id " +
                            "JOIN order_status_history h ON h.tenant_id=o.tenant_id AND h.order_id=o.id AND h.status='COMPLETED' " +
                            "WHERE i.tenant_id=? AND h.created_at>=? AND h.created_at<? " +
                            "GROUP BY i.product_name_snapshot ORDER BY sum(i.quantity) DESC,sum(i.line_total_minor) DESC,i.product_name_snapshot LIMIT 10",
                    (r, n) -> new SellerSalesSummary.TopProduct(r.getString(1), r.getLong(2), r.getLong(3)), tenant, from, until);
            return new SellerSalesSummary(start, end, count, gross, count == 0 ? 0 : gross / count, days, top);
        }));
    }

    private void requireTenant(UUID tenant) {
        if (!permissions.hasTenant(SecurityContextHolder.getContext().getAuthentication(), tenant, "tenant.reports.read")) throw new AccessDeniedException("Tenant reports permission required.");
    }
    private UUID userId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) throw new AccessDeniedException("Authenticated seller required.");
        try { return UUID.fromString(jwt.getSubject()); } catch (IllegalArgumentException e) { throw new AccessDeniedException("Authenticated seller required."); }
    }
    private <T> T inContext(UUID user, UUID tenant, Supplier<T> action) {
        try (TenantContextHolder.Scope ignored = contexts.install(new TenantExecutionContext(user, tenant, TenantActorScope.SELLER))) { database.applyCurrent(); return action.get(); }
    }
}
