package in.localshop.os.support;

import in.localshop.os.audit.AuditEventService;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SupportTicketService {

    private static final Set<String> STATUSES = Set.of("OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED");
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contextHolder;
    private final TenantDatabaseContext databaseContext;
    private final TransactionTemplate transactions;
    private final AuditEventService audit;
    private final Clock clock;

    public SupportTicketService(
            JdbcTemplate jdbc,
            TenantContextHolder contextHolder,
            TenantDatabaseContext databaseContext,
            PlatformTransactionManager transactionManager,
            AuditEventService audit,
            Clock clock) {
        this.jdbc = jdbc;
        this.contextHolder = contextHolder;
        this.databaseContext = databaseContext;
        this.transactions = new TransactionTemplate(transactionManager);
        this.audit = audit;
        this.clock = clock;
    }

    @PreAuthorize("@permissionAuthorization.hasGlobal(authentication, 'customer.support.manage')")
    public CustomerSupportTicketView create(SupportTicketCreateRequest request) {
        UUID customerId = currentUserId();
        UUID ticketId = UUID.randomUUID();
        Instant now = clock.instant();
        return transactions.execute(status -> inContext(customerId, null, TenantActorScope.CUSTOMER, () -> {
            UUID tenantId = null;
            if (request.orderId() != null) {
                List<UUID> tenants = jdbc.query("SELECT tenant_id FROM orders WHERE id = ? AND customer_id = ?",
                        (rs, row) -> rs.getObject(1, UUID.class), request.orderId(), customerId);
                if (tenants.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order was not found.");
                tenantId = tenants.getFirst();
            }
            jdbc.update("INSERT INTO support_tickets (id, customer_id, tenant_id, order_id, subject, message, "
                            + "status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)",
                    ticketId, customerId, tenantId, request.orderId(), request.subject().trim(), request.message().trim(),
                    Timestamp.from(now), Timestamp.from(now));
            return requireCustomerTicket(ticketId);
        }));
    }

    @PreAuthorize("@permissionAuthorization.hasGlobal(authentication, 'customer.support.manage')")
    public List<CustomerSupportTicketView> customerTickets(int limit, int offset) {
        if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
            throw new IllegalArgumentException("Support ticket page is out of range.");
        }
        UUID customerId = currentUserId();
        return transactions.execute(status -> inContext(customerId, null, TenantActorScope.CUSTOMER, () -> jdbc.query(
                "SELECT id, order_id, subject, message, status, resolution_note, created_at, updated_at "
                        + "FROM support_tickets WHERE customer_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                this::customerRow, customerId, limit, offset)));
    }

    @PreAuthorize("@permissionAuthorization.hasAdminPermission(authentication, 'platform.support.read')")
    public List<AdminSupportTicketView> adminTickets(String status, int limit, int offset) {
        validatePage(limit, offset);
        String normalized = normalizeStatus(status);
        UUID actor = currentUserId();
        return transactions.execute(transaction -> inContext(actor, null, TenantActorScope.PLATFORM_ADMIN, () -> jdbc.query(
                "SELECT t.id, t.customer_id, ('••••••' || right(u.phone_e164, 4)) AS masked_phone, t.tenant_id, "
                        + "t.order_id, t.subject, t.message, t.status, t.resolution_note, t.created_at, t.updated_at "
                        + "FROM support_tickets t JOIN users u ON u.id = t.customer_id "
                        + "WHERE (? IS NULL OR t.status = ?) ORDER BY t.created_at DESC, t.id DESC LIMIT ? OFFSET ?",
                this::adminRow, normalized, normalized, limit, offset)));
    }

    @PreAuthorize("@permissionAuthorization.hasAdminPermission(authentication, 'platform.support.manage')")
    public AdminSupportTicketView updateStatus(UUID ticketId, SupportTicketStatusRequest request) {
        String nextStatus = normalizeStatus(request.status());
        UUID actor = currentUserId();
        Instant now = clock.instant();
        return transactions.execute(transaction -> inContext(actor, null, TenantActorScope.PLATFORM_ADMIN, () -> {
            AdminSupportTicketView current = requireAdminTicket(ticketId);
            if (!transitionAllowed(current.status(), nextStatus)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Support ticket cannot move from "
                        + current.status() + " to " + nextStatus + ".");
            }
            boolean resolved = "RESOLVED".equals(nextStatus) || "CLOSED".equals(nextStatus);
            jdbc.update("UPDATE support_tickets SET status = ?, resolution_note = ?, updated_at = ?, "
                            + "resolved_at = ?, resolved_by = ? WHERE id = ?",
                    nextStatus, request.note().trim(), Timestamp.from(now), resolved ? Timestamp.from(now) : null,
                    resolved ? actor : null, ticketId);
            audit.recordCurrent("support.ticket.status_changed", "support_ticket", ticketId.toString(),
                    Map.of("from", current.status(), "to", nextStatus));
            return requireAdminTicket(ticketId);
        }));
    }

    private CustomerSupportTicketView requireCustomerTicket(UUID ticketId) {
        return jdbc.query("SELECT id, order_id, subject, message, status, resolution_note, created_at, updated_at "
                        + "FROM support_tickets WHERE id = ?", rs -> {
                    if (!rs.next()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Support ticket was not found.");
                    return customerRow(rs, 0);
                }, ticketId);
    }

    private AdminSupportTicketView requireAdminTicket(UUID ticketId) {
        return jdbc.query("SELECT t.id, t.customer_id, ('••••••' || right(u.phone_e164, 4)) AS masked_phone, "
                        + "t.tenant_id, t.order_id, t.subject, t.message, t.status, t.resolution_note, "
                        + "t.created_at, t.updated_at FROM support_tickets t JOIN users u ON u.id=t.customer_id "
                        + "WHERE t.id = ?", rs -> {
                    if (!rs.next()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Support ticket was not found.");
                    return adminRow(rs, 0);
                }, ticketId);
    }

    private CustomerSupportTicketView customerRow(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new CustomerSupportTicketView(rs.getObject("id", UUID.class), rs.getObject("order_id", UUID.class),
                rs.getString("subject"), rs.getString("message"), rs.getString("status"),
                rs.getString("resolution_note"), rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant());
    }

    private AdminSupportTicketView adminRow(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new AdminSupportTicketView(rs.getObject("id", UUID.class), rs.getObject("customer_id", UUID.class),
                rs.getString("masked_phone"), rs.getObject("tenant_id", UUID.class), rs.getObject("order_id", UUID.class),
                rs.getString("subject"), rs.getString("message"), rs.getString("status"),
                rs.getString("resolution_note"), rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant());
    }

    private static boolean transitionAllowed(String current, String target) {
        return switch (current) {
            case "OPEN" -> Set.of("IN_PROGRESS", "RESOLVED", "CLOSED").contains(target);
            case "IN_PROGRESS" -> Set.of("RESOLVED", "CLOSED").contains(target);
            case "RESOLVED" -> Set.of("IN_PROGRESS", "CLOSED").contains(target);
            case "CLOSED" -> false;
            default -> false;
        };
    }

    private static String normalizeStatus(String status) {
        if (status == null || status.isBlank()) return null;
        String value = status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!STATUSES.contains(value)) throw new IllegalArgumentException("Support ticket status is invalid.");
        return value;
    }

    private static void validatePage(int limit, int offset) {
        if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
            throw new IllegalArgumentException("Support ticket page is out of range.");
        }
    }

    private UUID currentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) {
            throw new org.springframework.security.access.AccessDeniedException("Authenticated user required.");
        }
        return UUID.fromString(jwt.getSubject());
    }

    private <T> T inContext(UUID userId, UUID tenantId, TenantActorScope scope, Supplier<T> action) {
        try (TenantContextHolder.Scope ignored = contextHolder.install(new TenantExecutionContext(userId, tenantId, scope))) {
            databaseContext.applyCurrent();
            return action.get();
        }
    }
}
