package in.localshop.os.catalog;

import in.localshop.os.audit.AuditEventService;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminCategoryService {

    private final JdbcTemplate jdbc;
    private final TenantContextHolder contextHolder;
    private final TenantDatabaseContext databaseContext;
    private final TransactionTemplate transactions;
    private final PermissionAuthorization permissions;
    private final AuditEventService audit;

    public AdminCategoryService(
            JdbcTemplate jdbc,
            TenantContextHolder contextHolder,
            TenantDatabaseContext databaseContext,
            PlatformTransactionManager transactionManager,
            PermissionAuthorization permissions,
            AuditEventService audit) {
        this.jdbc = jdbc;
        this.contextHolder = contextHolder;
        this.databaseContext = databaseContext;
        this.transactions = new TransactionTemplate(transactionManager);
        this.permissions = permissions;
        this.audit = audit;
    }

    @PreAuthorize("@permissionAuthorization.hasAdminPermission(authentication, 'platform.categories.manage')")
    public List<AdminCategoryView> list() {
        UUID actor = requireAdmin();
        return transactions.execute(status -> inAdminContext(actor, () -> jdbc.query(
                "SELECT id, parent_id, name, slug, description, sort_order, is_active "
                        + "FROM categories ORDER BY sort_order, name, id",
                (rs, row) -> new AdminCategoryView(rs.getObject("id", UUID.class),
                        rs.getObject("parent_id", UUID.class), rs.getString("name"), rs.getString("slug"),
                        rs.getString("description"), rs.getInt("sort_order"), rs.getBoolean("is_active")))));
    }

    @PreAuthorize("@permissionAuthorization.hasAdminPermission(authentication, 'platform.categories.manage')")
    public AdminCategoryView create(AdminCategoryRequest request) {
        UUID actor = requireAdmin();
        UUID id = UUID.randomUUID();
        try {
            return transactions.execute(status -> inAdminContext(actor, () -> {
                validateParent(request.parentId(), id);
                jdbc.update("INSERT INTO categories (id, parent_id, name, slug, description, sort_order, is_active) "
                                + "VALUES (?, ?, ?, ?, ?, ?, ?)", id, request.parentId(), request.name().trim(),
                        request.slug().trim(), blankToNull(request.description()), request.sortOrder(), request.active());
                audit.recordCurrent("catalog.category.created", "category", id.toString(),
                        Map.of("slug", request.slug().trim(), "active", request.active()));
                return requireCategory(id);
            }));
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Category URL is already in use.");
        }
    }

    @PreAuthorize("@permissionAuthorization.hasAdminPermission(authentication, 'platform.categories.manage')")
    public AdminCategoryView update(UUID categoryId, AdminCategoryRequest request) {
        UUID actor = requireAdmin();
        try {
            return transactions.execute(status -> inAdminContext(actor, () -> {
                AdminCategoryView before = requireCategory(categoryId);
                validateParent(request.parentId(), categoryId);
                if (request.parentId() != null && isDescendant(categoryId, request.parentId())) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Category hierarchy cannot contain a cycle.");
                }
                jdbc.update("UPDATE categories SET parent_id = ?, name = ?, slug = ?, description = ?, "
                                + "sort_order = ?, is_active = ?, updated_at = NOW() WHERE id = ?",
                        request.parentId(), request.name().trim(), request.slug().trim(),
                        blankToNull(request.description()), request.sortOrder(), request.active(), categoryId);
                audit.recordCurrent("catalog.category.updated", "category", categoryId.toString(),
                        Map.of("active", request.active(), "slug", request.slug().trim()));
                return requireCategory(categoryId);
            }));
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Category URL is already in use.");
        }
    }

    private boolean isDescendant(UUID ancestorId, UUID candidateParentId) {
        Boolean descendant = jdbc.queryForObject(
                "WITH RECURSIVE descendants(id) AS (SELECT id FROM categories WHERE parent_id = ? "
                        + "UNION SELECT c.id FROM categories c JOIN descendants d ON c.parent_id = d.id) "
                        + "SELECT EXISTS (SELECT 1 FROM descendants WHERE id = ?)",
                Boolean.class, ancestorId, candidateParentId);
        return Boolean.TRUE.equals(descendant);
    }

    private void validateParent(UUID parentId, UUID categoryId) {
        if (parentId == null) return;
        if (parentId.equals(categoryId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A category cannot be its own parent.");
        }
        Boolean exists = jdbc.query("SELECT is_active FROM categories WHERE id = ?", rs ->
                rs.next() && rs.getBoolean(1), parentId);
        if (!Boolean.TRUE.equals(exists)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose an active parent category.");
        }
    }

    private AdminCategoryView requireCategory(UUID categoryId) {
        return jdbc.query("SELECT id, parent_id, name, slug, description, sort_order, is_active "
                        + "FROM categories WHERE id = ?", rs -> {
                    if (!rs.next()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Category was not found.");
                    return new AdminCategoryView(rs.getObject("id", UUID.class), rs.getObject("parent_id", UUID.class),
                            rs.getString("name"), rs.getString("slug"), rs.getString("description"),
                            rs.getInt("sort_order"), rs.getBoolean("is_active"));
                }, categoryId);
    }

    private UUID requireAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!permissions.hasAdminPermission(authentication, "platform.categories.manage")
                || !(authentication.getPrincipal() instanceof Jwt jwt)) {
            throw new AccessDeniedException("MFA-verified platform administrator required.");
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

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
