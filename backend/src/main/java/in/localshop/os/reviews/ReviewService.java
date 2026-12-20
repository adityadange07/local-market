package in.localshop.os.reviews;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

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
public class ReviewService {
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contexts;
    private final TenantDatabaseContext database;
    private final TransactionTemplate tx;
    private final PermissionAuthorization permissions;
    private final Clock clock;

    public ReviewService(JdbcTemplate jdbc, TenantContextHolder contexts, TenantDatabaseContext database,
            PlatformTransactionManager manager, PermissionAuthorization permissions, Clock clock) {
        this.jdbc = jdbc; this.contexts = contexts; this.database = database;
        this.tx = new TransactionTemplate(manager); this.permissions = permissions; this.clock = clock;
    }

    public ReviewView create(UUID orderId, ReviewRequest request) {
        UUID user = userId();
        if (!permissions.hasGlobal(SecurityContextHolder.getContext().getAuthentication(), "customer.orders.read_own"))
            throw new AccessDeniedException("Customer order permission required.");
        try {
            return tx.execute(status -> inContext(user, TenantActorScope.CUSTOMER, () -> {
                List<Order> orders = jdbc.query("SELECT o.tenant_id,o.status,o.store_id FROM orders o WHERE o.id=? AND o.customer_id=?",
                        (r, n) -> new Order(r.getObject(1, UUID.class), r.getString(2), r.getObject(3, UUID.class)), orderId, user);
                if (orders.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Completed order not found.");
                Order order = orders.getFirst();
                if (!"COMPLETED".equals(order.status)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Only completed orders can be reviewed.");
                String body = request.body() == null || request.body().isBlank() ? null : request.body().trim();
                UUID id = UUID.randomUUID();
                Timestamp now = Timestamp.from(clock.instant());
                jdbc.update("INSERT INTO reviews(id,tenant_id,store_id,order_id,customer_id,rating,body,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
                        id, order.tenant, order.store, orderId, user, request.rating(), body, now, now);
                String name = inContext(null, TenantActorScope.PUBLIC,
                        () -> jdbc.queryForObject("SELECT display_name FROM stores WHERE id=?", String.class, order.store));
                return new ReviewView(id, orderId, name, request.rating(), body, now.toInstant());
            }));
        } catch (DuplicateKeyException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This order already has a review.");
        }
    }

    public ReviewView customerReview(UUID orderId) {
        UUID user = userId();
        if (!permissions.hasGlobal(SecurityContextHolder.getContext().getAuthentication(), "customer.orders.read_own"))
            throw new AccessDeniedException("Customer order permission required.");
        return tx.execute(status -> inContext(user, TenantActorScope.CUSTOMER, () -> {
            List<ReviewView> rows = jdbc.query("SELECT id,order_id,rating,body,created_at FROM reviews WHERE order_id=? AND customer_id=?",
                    (r, n) -> new ReviewView(r.getObject(1, UUID.class), r.getObject(2, UUID.class), null, r.getInt(3), r.getString(4), r.getTimestamp(5).toInstant()), orderId, user);
            if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Review not found.");
            return rows.getFirst();
        }));
    }

    public ShopReviewPage shopReviews(String slug, int offset, int limit) {
        validatePage(offset, limit);
        return tx.execute(status -> inContext(null, TenantActorScope.PUBLIC, () -> {
            List<UUID> store = jdbc.query("SELECT id FROM stores WHERE slug=? AND status='PUBLISHED'", (r, n) -> r.getObject(1, UUID.class), slug);
            if (store.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found.");
            UUID storeId = store.getFirst();
            long total = jdbc.queryForObject("SELECT count(*) FROM reviews WHERE store_id=? AND visibility='PUBLISHED'", Long.class, storeId);
            double average = jdbc.queryForObject("SELECT coalesce(avg(rating),0) FROM reviews WHERE store_id=? AND visibility='PUBLISHED'", Double.class, storeId);
            List<ReviewView> rows = jdbc.query("SELECT r.id,r.order_id,s.display_name,r.rating,r.body,r.created_at FROM reviews r JOIN stores s ON s.id=r.store_id WHERE r.store_id=? AND r.visibility='PUBLISHED' ORDER BY r.created_at DESC,r.id DESC OFFSET ? LIMIT ?",
                    (r, n) -> new ReviewView(r.getObject(1, UUID.class), r.getObject(2, UUID.class), r.getString(3), r.getInt(4), r.getString(5), r.getTimestamp(6).toInstant()), storeId, offset, limit + 1);
            boolean more = rows.size() > limit;
            if (more) rows = rows.subList(0, limit);
            return new ShopReviewPage(rows, offset, limit, more, average, total);
        }));
    }

    private <T> T inContext(UUID user, TenantActorScope scope, Supplier<T> action) {
        try (TenantContextHolder.Scope ignored = contexts.install(new TenantExecutionContext(user, null, scope))) {
            database.applyCurrent(); return action.get();
        }
    }
    private UUID userId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) throw new AccessDeniedException("Authenticated customer required.");
        try { return UUID.fromString(jwt.getSubject()); } catch (IllegalArgumentException e) { throw new AccessDeniedException("Authenticated customer required."); }
    }
    private static void validatePage(int offset, int limit) {
        if (offset < 0 || offset > 10000 || limit < 1 || limit > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "offset must be 0–10000 and limit must be 1–100.");
    }
    private record Order(UUID tenant, String status, UUID store) { }
}
