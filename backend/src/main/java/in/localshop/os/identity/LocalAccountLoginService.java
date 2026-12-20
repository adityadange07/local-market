package in.localshop.os.identity;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;

import in.localshop.os.common.error.ApiErrorCode;
import in.localshop.os.common.error.ApiException;
import in.localshop.os.tenancy.TenantActorScope;
import in.localshop.os.tenancy.TenantContextHolder;
import in.localshop.os.tenancy.TenantDatabaseContext;
import in.localshop.os.tenancy.TenantExecutionContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Loopback-only development accounts. Never activate this service in a deployed profile. */
@Service
@Profile({"local", "dev"})
public class LocalAccountLoginService {

    private final String password;
    private final String customerPhone;
    private final String sellerPhone;
    private final JdbcTemplate jdbcTemplate;
    private final TenantContextHolder contextHolder;
    private final TenantDatabaseContext databaseContext;
    private final TransactionTemplate transactionTemplate;
    private final AuthTokenService authTokenService;
    private final Clock clock;

    public LocalAccountLoginService(
            @Value("${localshop.local-account.password:Test@123}") String password,
            @Value("${localshop.local-account.customer-phone:+19995550001}") String customerPhone,
            @Value("${localshop.local-account.seller-phone:+19995550002}") String sellerPhone,
            JdbcTemplate jdbcTemplate,
            TenantContextHolder contextHolder,
            TenantDatabaseContext databaseContext,
            PlatformTransactionManager transactionManager,
            AuthTokenService authTokenService,
            Clock clock) {
        this.password = password;
        this.customerPhone = customerPhone;
        this.sellerPhone = sellerPhone;
        this.jdbcTemplate = jdbcTemplate;
        this.contextHolder = contextHolder;
        this.databaseContext = databaseContext;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.authTokenService = authTokenService;
        this.clock = clock;
    }

    public TokenResponse login(LocalAccountLoginRequest request) {
        if (!matches(password, request.password())) {
            throw rejected();
        }
        UUID userId = switch (request.username()) {
            case "admin" -> findPlatformAdminUser();
            case "customer" -> findOrCreateCustomer(customerPhone);
            case "seller" -> findOrCreateCustomer(sellerPhone);
            default -> null;
        };
        if (userId == null) {
            throw rejected();
        }
        return authTokenService.issue(userId, request.deviceId());
    }

    private UUID findOrCreateCustomer(String phone) {
        return transactionTemplate.execute(status -> {
            UUID candidateId = UUID.randomUUID();
            TenantExecutionContext provisioning = new TenantExecutionContext(
                    candidateId, null, TenantActorScope.IDENTITY_PROVISIONING);
            try (TenantContextHolder.Scope ignored = contextHolder.install(provisioning)) {
                databaseContext.applyCurrent();
                List<UUID> inserted = jdbcTemplate.query(
                        "INSERT INTO users (id, phone_e164, phone_verified_at, status) "
                                + "VALUES (?, ?, ?, 'ACTIVE') ON CONFLICT (phone_e164) DO NOTHING RETURNING id",
                        (resultSet, rowNumber) -> resultSet.getObject(1, UUID.class),
                        candidateId, phone, Timestamp.from(clock.instant()));
                if (!inserted.isEmpty()) {
                    jdbcTemplate.update(
                            "INSERT INTO user_roles (user_id, role_id, role_scope) "
                                    + "SELECT ?, id, 'GLOBAL' FROM roles WHERE code = 'CUSTOMER'",
                            candidateId);
                    return candidateId;
                }
            }
            TenantExecutionContext authentication = new TenantExecutionContext(
                    null, null, TenantActorScope.IDENTITY_AUTHENTICATION);
            try (TenantContextHolder.Scope ignored = contextHolder.install(authentication)) {
                databaseContext.applyCurrent();
                List<UUID> existing = jdbcTemplate.query(
                        "SELECT id FROM users WHERE phone_e164 = ? AND status = 'ACTIVE'",
                        (resultSet, rowNumber) -> resultSet.getObject(1, UUID.class), phone);
                return existing.isEmpty() ? null : existing.getFirst();
            }
        });
    }

    private UUID findPlatformAdminUser() {
        return transactionTemplate.execute(status -> {
            TenantExecutionContext context = new TenantExecutionContext(
                    UUID.randomUUID(), null, TenantActorScope.PLATFORM_ADMIN);
            try (TenantContextHolder.Scope ignored = contextHolder.install(context)) {
                databaseContext.applyCurrent();
                List<UUID> users = jdbcTemplate.query(
                        "SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id "
                                + "JOIN roles r ON r.id = ur.role_id "
                                + "WHERE r.code = 'PLATFORM_ADMIN' AND ur.role_scope = 'GLOBAL' "
                                + "AND u.status = 'ACTIVE' ORDER BY u.created_at LIMIT 1",
                        (resultSet, rowNumber) -> resultSet.getObject(1, UUID.class));
                return users.isEmpty() ? null : users.getFirst();
            }
        });
    }

    private static boolean matches(String expected, String actual) {
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8), actual.getBytes(StandardCharsets.UTF_8));
    }

    private static ApiException rejected() {
        return new ApiException(HttpStatus.UNAUTHORIZED, ApiErrorCode.UNAUTHORIZED,
                "The local account credentials are invalid or unavailable.");
    }
}
