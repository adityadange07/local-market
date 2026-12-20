package in.localshop.os.customer;

import java.time.Clock;
import java.sql.Timestamp;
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
public class CustomerProfileService {
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contexts;
    private final TenantDatabaseContext database;
    private final TransactionTemplate tx;
    private final PermissionAuthorization permissions;
    private final Clock clock;

    public CustomerProfileService(JdbcTemplate jdbc, TenantContextHolder contexts, TenantDatabaseContext database,
            PlatformTransactionManager manager, PermissionAuthorization permissions, Clock clock) {
        this.jdbc = jdbc; this.contexts = contexts; this.database = database; this.tx = new TransactionTemplate(manager);
        this.permissions = permissions; this.clock = clock;
    }

    public CustomerProfileView get() {
        UUID user = require("customer.profile.read");
        return tx.execute(status -> inContext(user, () -> {
            String phone = jdbc.queryForObject("SELECT phone_e164 FROM users WHERE id=?", String.class, user);
            List<CustomerProfileView> profiles = jdbc.query("SELECT display_name,email FROM customer_profiles WHERE user_id=?",
                    (r, n) -> new CustomerProfileView(user, r.getString(1), r.getString(2), phone), user);
            return profiles.isEmpty() ? new CustomerProfileView(user, "", null, phone) : profiles.getFirst();
        }));
    }

    public CustomerProfileView update(CustomerProfileRequest request) {
        UUID user = require("customer.profile.write");
        String name = request.displayName().trim();
        String email = request.email() == null || request.email().isBlank() ? null : request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (name.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Display name is required.");
        return tx.execute(status -> inContext(user, () -> {
            Timestamp now = Timestamp.from(clock.instant());
            jdbc.update("INSERT INTO customer_profiles(user_id,display_name,email,created_at,updated_at) VALUES(?,?,?,?,?) " +
                    "ON CONFLICT(user_id) DO UPDATE SET display_name=EXCLUDED.display_name,email=EXCLUDED.email,updated_at=EXCLUDED.updated_at",
                    user, name, email, now, now);
            String phone = jdbc.queryForObject("SELECT phone_e164 FROM users WHERE id=?", String.class, user);
            return new CustomerProfileView(user, name, email, phone);
        }));
    }

    private UUID require(String permission) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!permissions.hasGlobal(authentication, permission)) throw new AccessDeniedException("Customer profile permission required.");
        if (!(authentication.getPrincipal() instanceof Jwt jwt)) throw new AccessDeniedException("Authenticated customer required.");
        return UUID.fromString(jwt.getSubject());
    }
    private <T> T inContext(UUID user, Supplier<T> action) {
        try (TenantContextHolder.Scope ignored = contexts.install(new TenantExecutionContext(user, null, TenantActorScope.CUSTOMER))) { database.applyCurrent(); return action.get(); }
    }
}
