package in.localshop.os.tenancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

import javax.sql.DataSource;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.OctetSequenceKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import in.localshop.os.identity.JdbcOtpChallengeRepository;
import in.localshop.os.identity.IdentityAccountService;
import in.localshop.os.identity.AuthTokenService;
import in.localshop.os.identity.AdminMfaService;
import in.localshop.os.identity.AdminMfaTotp;
import in.localshop.os.identity.MfaAuthenticationException;
import in.localshop.os.audit.AuditEventService;
import in.localshop.os.audit.AuditRedactor;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.localshop.os.identity.InvalidRefreshTokenException;
import in.localshop.os.identity.OtpChallenge;
import in.localshop.os.identity.OtpChallengeService;
import in.localshop.os.identity.OtpChallengeStatus;
import in.localshop.os.identity.OtpCodeHasher;
import in.localshop.os.identity.OtpPurpose;
import in.localshop.os.identity.OtpRateLimitException;
import in.localshop.os.identity.OtpRateLimitService;
import in.localshop.os.identity.OtpVerificationResult;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.shops.ShopApplicationRequest;
import in.localshop.os.shops.ShopApplicationService;
import in.localshop.os.shops.StoreAddressRequest;
import in.localshop.os.shops.StoreFulfillmentRequest;
import in.localshop.os.shops.StoreHourRequest;
import in.localshop.os.shops.StoreHoursRequest;
import in.localshop.os.shops.StoreProfileRequest;
import in.localshop.os.shops.StoreProfileService;
import in.localshop.os.shops.StorePaymentSettingsRequest;
import in.localshop.os.shops.StorePaymentSettingsService;
import in.localshop.os.catalog.ProductCatalogService;
import in.localshop.os.catalog.ProductRequest;
import in.localshop.os.inventory.StockAdjustmentRequest;
import in.localshop.os.inventory.VariantInventoryService;
import in.localshop.os.inventory.VariantRequest;
import in.localshop.os.files.FileStorage;
import in.localshop.os.files.MalwareScanner;
import in.localshop.os.files.ProductImageService;
import in.localshop.os.marketplace.MarketplaceDiscoveryService;
import in.localshop.os.marketplace.MarketplaceVariantService;
import in.localshop.os.customer.CustomerAddressRequest;
import in.localshop.os.customer.CustomerAddressService;
import in.localshop.os.cart.AddCartItemRequest;
import in.localshop.os.cart.CustomerCartService;
import in.localshop.os.cart.UpdateCartItemRequest;
import in.localshop.os.orders.CheckoutRequest;
import in.localshop.os.orders.CheckoutService;
import in.localshop.os.orders.FulfillmentMethod;
import in.localshop.os.orders.OrderManagementService;
import in.localshop.os.orders.OrderPaymentMethod;
import in.localshop.os.orders.OrderStatus;
import in.localshop.os.orders.OrderTransitionRequest;
import in.localshop.os.notifications.NotificationEventService;
import in.localshop.os.subscriptions.BillingInterval;
import in.localshop.os.subscriptions.ManualPaymentRequest;
import in.localshop.os.subscriptions.RazorpayGatewayClient;
import in.localshop.os.subscriptions.SubscriptionPaymentService;
import in.localshop.os.subscriptions.SubscriptionPlanRequest;
import in.localshop.os.subscriptions.SubscriptionRequest;
import in.localshop.os.subscriptions.SubscriptionService;
import in.localshop.os.subscriptions.VerifyPaymentRequest;
import in.localshop.os.identity.SmsProvider;
import in.localshop.os.identity.TokenResponse;

@Testcontainers
class TenantRlsIntegrationTest {

    private static final String APP_USERNAME = "localshop_app";
    private static final String APP_PASSWORD = "localshop_app_dev_password";

    private static final UUID USER_A = UUID.fromString("10000000-0000-4000-8000-000000000001");
    private static final UUID USER_B = UUID.fromString("10000000-0000-4000-8000-000000000002");
    private static final UUID USER_C = UUID.fromString("10000000-0000-4000-8000-000000000003");
    private static final UUID PLATFORM_ADMIN = UUID.fromString("10000000-0000-4000-8000-000000000004");
    private static final UUID USER_NEW = UUID.fromString("10000000-0000-4000-8000-000000000005");

    private static final UUID TENANT_A = UUID.fromString("20000000-0000-4000-8000-000000000001");
    private static final UUID TENANT_B = UUID.fromString("20000000-0000-4000-8000-000000000002");
    private static final UUID TENANT_C = UUID.fromString("20000000-0000-4000-8000-000000000003");
    private static final UUID TENANT_NEW = UUID.fromString("20000000-0000-4000-8000-000000000004");

    private static final UUID STORE_A = UUID.fromString("30000000-0000-4000-8000-000000000001");
    private static final UUID STORE_B = UUID.fromString("30000000-0000-4000-8000-000000000002");
    private static final UUID STORE_C = UUID.fromString("30000000-0000-4000-8000-000000000003");
    private static final UUID STORE_NEW = UUID.fromString("30000000-0000-4000-8000-000000000004");

    @Container
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("postgis/postgis:16-3.5-alpine").asCompatibleSubstituteFor("postgres"))
            .withDatabaseName("localshop")
            .withUsername("localshop")
            .withPassword("migration_test_password")
            .withInitScript("db/tenant-rls-init.sql");

    private static HikariDataSource migrationDataSource;
    private static HikariDataSource runtimeDataSource;
    private static JdbcTemplate migrationJdbc;
    private static JdbcTemplate runtimeJdbc;
    private static TenantContextHolder contextHolder;
    private static TenantDatabaseContext databaseContext;
    private static TransactionTemplate transactionTemplate;

    @BeforeAll
    static void migrateSchema() {
        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .cleanDisabled(true)
                .load()
                .migrate();

        migrationDataSource = dataSource(POSTGRES.getUsername(), POSTGRES.getPassword(), 2);
        runtimeDataSource = dataSource(APP_USERNAME, APP_PASSWORD, 1);
        migrationJdbc = new JdbcTemplate(migrationDataSource);
        runtimeJdbc = new JdbcTemplate(runtimeDataSource);
        contextHolder = new TenantContextHolder();
        databaseContext = new TenantDatabaseContext(runtimeJdbc, contextHolder);
        transactionTemplate = new TransactionTemplate(new DataSourceTransactionManager(runtimeDataSource));
    }

    @AfterAll
    static void closeDataSources() {
        if (runtimeDataSource != null) {
            runtimeDataSource.close();
        }
        if (migrationDataSource != null) {
            migrationDataSource.close();
        }
    }

    @BeforeEach
    void seedTwoPrivateTenantsAndOnePublicTenant() {
        migrationJdbc.execute("TRUNCATE TABLE customer_addresses, cart_items, carts, product_images, stock_movements, inventory, product_variants, store_addresses, store_hours, store_fulfillment_settings, audit_logs, "
                + "admin_mfa_events, admin_mfa_recovery_codes, admin_mfa_credentials, refresh_tokens, auth_sessions, "
                + "otp_rate_limits, otp_challenges, products, stores, tenant_members, tenants, user_roles, users CASCADE");

        insertUser(USER_A, "+15550000001");
        insertUser(USER_B, "+15550000002");
        insertUser(USER_C, "+15550000003");
        insertUser(PLATFORM_ADMIN, "+15550000004");
        migrationJdbc.update(
                "INSERT INTO user_roles (user_id, role_id, role_scope) "
                        + "SELECT ?, id, 'GLOBAL' FROM roles WHERE code = 'PLATFORM_ADMIN'",
                PLATFORM_ADMIN);

        insertTenant(TENANT_A, "Shop A", "APPROVED", USER_A, PLATFORM_ADMIN);
        insertTenant(TENANT_B, "Shop B", "PENDING_APPROVAL", USER_B, null);
        insertTenant(TENANT_C, "Shop C", "APPROVED", USER_C, PLATFORM_ADMIN);

        insertMembership(TENANT_A, USER_A, "TENANT_OWNER");
        insertMembership(TENANT_B, USER_B, "TENANT_OWNER");
        insertMembership(TENANT_C, USER_C, "TENANT_MANAGER");

        insertStore(STORE_A, TENANT_A, "shop-a", "PUBLISHED", USER_A);
        insertStore(STORE_B, TENANT_B, "shop-b", "DRAFT", USER_B);
        insertStore(STORE_C, TENANT_C, "shop-c", "PUBLISHED", USER_C);
    }

    @Test
    void sellerCanReadOwnTenantAndPublicRowsButCannotReadPrivateTenantOrMutateOtherStore() {
        TenantExecutionContext sellerA = context(USER_A, TENANT_A, TenantActorScope.SELLER);

        assertThat(inContext(sellerA, () -> count("SELECT count(*) FROM tenants WHERE id = ?", TENANT_A)))
                .isEqualTo(1);
        assertThat(inContext(sellerA, () -> count("SELECT count(*) FROM tenants WHERE id = ?", TENANT_B)))
                .isZero();
        assertThat(inContext(sellerA, () -> count("SELECT count(*) FROM tenant_members WHERE tenant_id = ?", TENANT_B)))
                .isZero();
        assertThat(inContext(sellerA, () -> count("SELECT count(*) FROM stores WHERE id = ?", STORE_B)))
                .isZero();

        // Shop C is public, so its public store row is readable, but it is still not writable by tenant A.
        assertThat(inContext(sellerA, () -> count("SELECT count(*) FROM stores WHERE id = ?", STORE_C)))
                .isEqualTo(1);
        assertThat(inContext(sellerA, () -> runtimeJdbc.update(
                "UPDATE stores SET display_name = 'Tampered' WHERE id = ?", STORE_C)))
                .isZero();

        assertThat(inContext(sellerA, () -> count("SELECT count(*) FROM users WHERE id = ?", USER_B)))
                .isZero();
    }

    @Test
    void publicContextSeesOnlyApprovedPublishedStores() {
        TenantExecutionContext publicContext = context(null, null, TenantActorScope.PUBLIC);

        List<String> visibleSlugs = inContext(publicContext, () -> runtimeJdbc.queryForList(
                "SELECT slug FROM stores ORDER BY slug", String.class));

        assertThat(visibleSlugs).containsExactly("shop-a", "shop-c");
    }

    @Test
    void customerProfileRowsAreVisibleAndWritableOnlyByTheirOwner() {
        TenantExecutionContext customerA = context(USER_A, null, TenantActorScope.CUSTOMER);
        TenantExecutionContext customerB = context(USER_B, null, TenantActorScope.CUSTOMER);

        inContext(customerA, () -> {
            runtimeJdbc.update("INSERT INTO customer_profiles(user_id,display_name,email) VALUES(?,?,?)",
                    USER_A, "Customer A", "a@example.test");
            return null;
        });

        assertThat(inContext(customerA, () -> count("SELECT count(*) FROM customer_profiles WHERE user_id=?", USER_A)))
                .isEqualTo(1);
        assertThat(inContext(customerB, () -> count("SELECT count(*) FROM customer_profiles WHERE user_id=?", USER_A)))
                .isZero();
        assertThrows(DataAccessException.class, () -> inContext(customerB, () -> {
            runtimeJdbc.update("INSERT INTO customer_profiles(user_id,display_name) VALUES(?,?)", USER_A, "Forged");
            return null;
        }));
    }

    @Test
    void reviewRlsAllowsOwnerAndPublicShopButDeniesAnotherCustomer() {
        UUID cart = UUID.randomUUID();
        UUID order = UUID.randomUUID();
        UUID review = UUID.randomUUID();
        migrationJdbc.update("INSERT INTO carts(id,customer_id,tenant_id,store_id,status) VALUES(?,?,?,?,'ORDERED')",
                cart, USER_A, TENANT_A, STORE_A);
        migrationJdbc.update("INSERT INTO orders(id,tenant_id,store_id,customer_id,cart_id,idempotency_key,request_fingerprint,status,fulfillment_method,subtotal_minor,total_minor) " +
                        "VALUES(?,?,?,?,?,?,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','COMPLETED','PICKUP',100,100)",
                order, TENANT_A, STORE_A, USER_A, cart, "review-test-" + order);

        inContext(context(USER_A, null, TenantActorScope.CUSTOMER), () -> {
            runtimeJdbc.update("INSERT INTO reviews(id,tenant_id,store_id,order_id,customer_id,rating,body) VALUES(?,?,?,?,?,5,?)",
                    review, TENANT_A, STORE_A, order, USER_A, "Great shop");
            return null;
        });
        assertThat(inContext(context(USER_A, null, TenantActorScope.CUSTOMER),
                () -> count("SELECT count(*) FROM reviews WHERE id=?", review))).isEqualTo(1);
        assertThat(inContext(context(USER_B, null, TenantActorScope.CUSTOMER),
                () -> count("SELECT count(*) FROM reviews WHERE id=?", review))).isZero();
        assertThrows(DataAccessException.class, () -> inContext(context(USER_B, null, TenantActorScope.CUSTOMER), () -> {
            runtimeJdbc.update("INSERT INTO reviews(id,tenant_id,store_id,order_id,customer_id,rating) VALUES(?,?,?,?,?,4)",
                    UUID.randomUUID(), TENANT_A, STORE_A, order, USER_A);
            return null;
        }));
        assertThat(inContext(context(null, null, TenantActorScope.PUBLIC),
                () -> count("SELECT count(*) FROM reviews WHERE id=?", review))).isEqualTo(1);
    }

    @Test
    void onboardingCanCreateTenantOwnerAndDraftStoreOnlyForItsOwnContext() {
        TenantExecutionContext onboarding = context(USER_A, TENANT_NEW, TenantActorScope.TENANT_ONBOARDING);

        inContext(onboarding, () -> {
            runtimeJdbc.update(
                    "INSERT INTO tenants (id, account_name, status, created_by) VALUES (?, ?, 'ONBOARDING', ?)",
                    TENANT_NEW, "New Shop", USER_A);
            runtimeJdbc.update(
                    "INSERT INTO tenant_members (tenant_id, user_id, role_id, status, joined_at) "
                            + "VALUES (?, ?, ?, 'ACTIVE', NOW())",
                    TENANT_NEW, USER_A, roleId("TENANT_OWNER"));
            runtimeJdbc.update(
                    "INSERT INTO stores (id, tenant_id, display_name, slug, status, created_by) "
                            + "VALUES (?, ?, 'New Shop', 'new-shop', 'DRAFT', ?)",
                    STORE_NEW, TENANT_NEW, USER_A);
            return null;
        });

        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM tenant_members WHERE tenant_id = ? AND user_id = ?",
                Long.class, TENANT_NEW, USER_A)).isEqualTo(1);
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM stores WHERE tenant_id = ? AND status = 'DRAFT'",
                Long.class, TENANT_NEW)).isEqualTo(1);
    }

    @Test
    void onboardingCannotCreateTenantOrMembershipForAnotherIdentity() {
        TenantExecutionContext onboarding = context(USER_A, TENANT_NEW, TenantActorScope.TENANT_ONBOARDING);

        assertThrows(DataAccessException.class, () -> inContext(onboarding, () -> {
            runtimeJdbc.update(
                    "INSERT INTO tenants (id, account_name, status, created_by) VALUES (?, ?, 'ONBOARDING', ?)",
                    TENANT_B, "Forged Shop", USER_A);
            return null;
        }));

        inContext(onboarding, () -> {
            runtimeJdbc.update(
                    "INSERT INTO tenants (id, account_name, status, created_by) VALUES (?, ?, 'ONBOARDING', ?)",
                    TENANT_NEW, "New Shop", USER_A);
            return null;
        });

        assertThrows(DataAccessException.class, () -> inContext(onboarding, () -> {
            runtimeJdbc.update(
                    "INSERT INTO tenant_members (tenant_id, user_id, role_id, status, joined_at) "
                            + "VALUES (?, ?, ?, 'ACTIVE', NOW())",
                    TENANT_NEW, USER_B, roleId("TENANT_OWNER"));
            return null;
        }));
    }

    @Test
    void platformAdminCanReviewAcrossTenantsAndApprovalMakesPublishedStorePublic() {
        TenantExecutionContext admin = context(PLATFORM_ADMIN, null, TenantActorScope.PLATFORM_ADMIN);

        assertThat(inContext(admin, () -> count("SELECT count(*) FROM tenants", null))).isEqualTo(3);
        inContext(admin, () -> {
            runtimeJdbc.update(
                    "UPDATE tenants SET status = 'APPROVED', reviewed_at = NOW(), reviewed_by = ? "
                            + "WHERE id = ?",
                    PLATFORM_ADMIN, TENANT_B);
            runtimeJdbc.update("UPDATE stores SET status = 'PUBLISHED' WHERE id = ?", STORE_B);
            return null;
        });

        assertThat(inContext(context(null, null, TenantActorScope.PUBLIC),
                () -> count("SELECT count(*) FROM stores WHERE id = ?", STORE_B))).isEqualTo(1);
    }

    @Test
    void identityProvisioningCanGrantCustomerRoleButCannotSelfGrantPlatformAdmin() {
        TenantExecutionContext provisioning = context(USER_NEW, null, TenantActorScope.IDENTITY_PROVISIONING);

        inContext(provisioning, () -> {
            runtimeJdbc.update(
                    "INSERT INTO users (id, phone_e164, phone_verified_at, status) "
                            + "VALUES (?, '+15550000005', NOW(), 'ACTIVE')",
                    USER_NEW);
            runtimeJdbc.update(
                    "INSERT INTO user_roles (user_id, role_id, role_scope) "
                            + "VALUES (?, ?, 'GLOBAL')",
                    USER_NEW, roleId("CUSTOMER"));
            return null;
        });

        assertThat(inContext(context(USER_NEW, null, TenantActorScope.CUSTOMER),
                () -> count("SELECT count(*) FROM users WHERE id = ?", USER_NEW))).isEqualTo(1);
        assertThat(inContext(context(USER_NEW, null, TenantActorScope.CUSTOMER),
                () -> count("SELECT count(*) FROM users WHERE id = ?", USER_A))).isZero();

        assertThrows(DataAccessException.class, () -> inContext(provisioning, () -> {
            runtimeJdbc.update(
                    "INSERT INTO user_roles (user_id, role_id, role_scope) VALUES (?, ?, 'GLOBAL')",
                    USER_NEW, roleId("PLATFORM_ADMIN"));
            return null;
        }));
    }

    @Test
    void transactionLocalContextDoesNotLeakAcrossPooledConnections() {
        TenantExecutionContext sellerA = context(USER_A, TENANT_A, TenantActorScope.SELLER);

        assertThat(inContext(sellerA, () -> count("SELECT count(*) FROM tenant_members", null)))
                .isEqualTo(1);
        assertThat(contextHolder.current()).isEmpty();

        // The runtime pool is size one, so this query reuses the same connection after the transaction ends.
        assertThat(runtimeJdbc.queryForObject("SELECT count(*) FROM tenant_members", Long.class)).isZero();
    }

    @Test
    void runtimeLoginIsNotSuperuserBypassRoleOrProtectedTableOwner() {
        Boolean bypassesRls = runtimeJdbc.queryForObject(
                "SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user",
                Boolean.class);
        String owner = runtimeJdbc.queryForObject(
                "SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'tenants'::regclass",
                String.class);

        assertThat(bypassesRls).isFalse();
        assertThat(owner).isEqualTo("localshop");
    }

    @Test
    void otpPersistsOnlyPurposeBoundHmacAndAllowsOneSuccessfulUse() {
        AtomicReference<String> deliveredCode = new AtomicReference<>();
        OtpChallengeService service = otpService((phone, purpose, code) -> deliveredCode.set(code),
                Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneId.of("UTC")));

        UUID challengeId = service.request("+15550000006", OtpPurpose.CUSTOMER_LOGIN);
        OtpChallenge persisted = new JdbcOtpChallengeRepository(runtimeJdbc).findById(challengeId).orElseThrow();
        OtpCodeHasher hasher = hasher();

        assertThat(persisted.status()).isEqualTo(OtpChallengeStatus.SENT);
        assertThat(persisted.codeHash()).hasSize(32).isNotEqualTo(deliveredCode.get().getBytes(StandardCharsets.UTF_8));
        assertThat(hasher.matches(persisted.codeHash(), challengeId, "+15550000006", OtpPurpose.CUSTOMER_LOGIN,
                deliveredCode.get())).isTrue();
        assertThat(hasher.matches(persisted.codeHash(), challengeId, "+15550000006", OtpPurpose.SELLER_LOGIN,
                deliveredCode.get())).isFalse();
        assertThat(hasher.matches(persisted.codeHash(), UUID.randomUUID(), "+15550000006",
                OtpPurpose.CUSTOMER_LOGIN, deliveredCode.get())).isFalse();

        assertThat(service.verify(challengeId, "+15550000006", OtpPurpose.CUSTOMER_LOGIN, deliveredCode.get()))
                .isEqualTo(OtpVerificationResult.VERIFIED);
        IdentityAccountService accounts = new IdentityAccountService(
                runtimeJdbc, contextHolder, databaseContext,
                new DataSourceTransactionManager(runtimeDataSource), Clock.systemUTC());
        UUID resolvedUserId = accounts.resolveAfterVerifiedOtp("+15550000006", OtpPurpose.CUSTOMER_LOGIN).userId();
        assertThat(migrationJdbc.queryForObject("SELECT phone_verified_at IS NOT NULL FROM users WHERE id = ?",
                Boolean.class, resolvedUserId)).isTrue();
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM user_roles ur JOIN roles r ON r.id = ur.role_id "
                        + "WHERE ur.user_id = ? AND r.code = 'CUSTOMER'",
                Long.class, resolvedUserId)).isEqualTo(1);

        assertThat(accounts.resolveAfterVerifiedOtp("+15550000004", OtpPurpose.ADMIN_LOGIN).nextAction())
                .isEqualTo("ADMIN_MFA_REQUIRED");
        assertThrows(in.localshop.os.identity.IdentityAuthenticationRejectedException.class,
                () -> accounts.resolveAfterVerifiedOtp("+15550000006", OtpPurpose.ADMIN_LOGIN));
        assertThrows(in.localshop.os.identity.IdentityAuthenticationRejectedException.class,
                () -> accounts.resolveAfterVerifiedOtp("+15550000099", OtpPurpose.ADMIN_LOGIN));

        assertThat(service.verify(challengeId, "+15550000006", OtpPurpose.CUSTOMER_LOGIN, deliveredCode.get()))
                .isEqualTo(OtpVerificationResult.ALREADY_USED);
    }

    @Test
    void otpExpiresAndLocksAfterConfiguredInvalidAttempts() {
        AdjustableClock clock = new AdjustableClock(Instant.parse("2026-01-01T00:00:00Z"));
        OtpChallengeService service = otpService((phone, purpose, code) -> { }, clock);
        UUID expiringId = service.request("+15550000001", OtpPurpose.CUSTOMER_LOGIN);
        clock.advance(Duration.ofMinutes(6));
        assertThat(service.verify(expiringId, "+15550000001", OtpPurpose.CUSTOMER_LOGIN, "000000"))
                .isEqualTo(OtpVerificationResult.EXPIRED);

        clock.advance(Duration.ofMinutes(-6));
        UUID lockoutId = service.request("+15550000001", OtpPurpose.CUSTOMER_LOGIN);
        assertThat(service.verify(lockoutId, "+15550000001", OtpPurpose.CUSTOMER_LOGIN, "000000"))
                .isEqualTo(OtpVerificationResult.INVALID);
        assertThat(service.verify(lockoutId, "+15550000001", OtpPurpose.CUSTOMER_LOGIN, "000000"))
                .isEqualTo(OtpVerificationResult.LOCKED);
        assertThat(service.verify(lockoutId, "+15550000001", OtpPurpose.CUSTOMER_LOGIN, "000001"))
                .isEqualTo(OtpVerificationResult.LOCKED);
    }

    @Test
    void otpProviderFailureInvalidatesChallengeWithoutExposingItsCode() {
        OtpChallengeService service = otpService((phone, purpose, code) -> {
            throw new IllegalStateException("simulated provider outage");
        }, Clock.systemUTC());

        UUID challengeId = service.request("+15550000001", OtpPurpose.CUSTOMER_LOGIN);

        assertThat(new JdbcOtpChallengeRepository(runtimeJdbc).findById(challengeId).orElseThrow().status())
                .isEqualTo(OtpChallengeStatus.DELIVERY_FAILED);
        assertThat(service.verify(challengeId, "+15550000001", OtpPurpose.CUSTOMER_LOGIN, "123456"))
                .isEqualTo(OtpVerificationResult.NOT_DELIVERED);
    }

    @Test
    void otpRequestRateLimitsPhoneCooldownAndWindowWithoutStoringRawPhoneKeys() {
        OtpRateLimitService limits = rateLimitService();
        Instant start = Instant.parse("2026-01-01T00:00:00Z");
        String phone = "+15550000001";
        String ip = "192.0.2.10";
        String device = "device_0123456789";

        limits.checkAndConsume(OtpRateLimitService.Operation.REQUEST, phone, ip, device, start);
        assertThat(org.junit.jupiter.api.Assertions.assertThrows(OtpRateLimitException.class,
                () -> limits.checkAndConsume(OtpRateLimitService.Operation.REQUEST,
                        phone, ip, device, start.plusSeconds(30))).retryAfterSeconds()).isEqualTo(30);

        OtpCodeHasher hasher = hasher();
        byte[] phoneHash = hasher.hashRateLimitKey("REQUEST_PHONE_WINDOW", phone);
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM otp_rate_limits WHERE dimension = 'REQUEST_PHONE_WINDOW' "
                        + "AND subject_hash = ?",
                Long.class, phoneHash)).isEqualTo(1);
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM otp_rate_limits WHERE subject_hash = ?",
                Long.class, phone.getBytes(StandardCharsets.UTF_8))).isZero();

        for (int minute = 1; minute <= 4; minute++) {
            limits.checkAndConsume(OtpRateLimitService.Operation.REQUEST,
                    phone, ip, device, start.plus(Duration.ofMinutes(minute)));
        }
        assertThrows(OtpRateLimitException.class, () -> limits.checkAndConsume(
                OtpRateLimitService.Operation.REQUEST, phone, ip, device, start.plus(Duration.ofMinutes(5))));
        assertThat(migrationJdbc.queryForObject(
                "SELECT request_count FROM otp_rate_limits WHERE dimension = 'REQUEST_PHONE_WINDOW' "
                        + "AND subject_hash = ?",
                Integer.class, phoneHash)).isEqualTo(5);
    }

    @Test
    void otpIpLimitRejectionRollsBackOtherBucketConsumption() {
        OtpRateLimitService limits = rateLimitService();
        Instant now = Instant.parse("2026-01-01T00:00:00Z");
        String ip = "192.0.2.20";
        for (int index = 1; index <= 30; index++) {
            limits.checkAndConsume(OtpRateLimitService.Operation.REQUEST,
                    "+1555" + String.format("%07d", index), ip,
                    "device_" + String.format("%010d", index), now);
        }

        String rejectedPhone = "+15550000099";
        assertThrows(OtpRateLimitException.class, () -> limits.checkAndConsume(
                OtpRateLimitService.Operation.REQUEST, rejectedPhone, ip, "device_0000000099", now));
        byte[] rejectedPhoneHash = hasher().hashRateLimitKey("REQUEST_PHONE_COOLDOWN", rejectedPhone);
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM otp_rate_limits WHERE dimension = 'REQUEST_PHONE_COOLDOWN' "
                        + "AND subject_hash = ?",
                Long.class, rejectedPhoneHash)).isZero();
    }

    @Test
    void accessJwtHasMinimalClaimsAndRefreshReplayRevokesTheWholeSessionFamily() {
        AuthTokenService tokenService = authTokenService(Clock.systemUTC(), Duration.ofDays(30));
        TokenResponse issued = tokenService.issue(USER_A, "device_0123456789");
        Jwt decoded = jwtDecoder().decode(issued.accessToken());
        UUID sessionId = UUID.fromString(issued.refreshToken().substring(0, issued.refreshToken().indexOf('.')));
        byte[] refreshHash = sha256(issued.refreshToken());

        assertThat(decoded.getSubject()).isEqualTo(USER_A.toString());
        assertThat(decoded.getIssuer().toString()).isEqualTo("https://test.local");
        assertThat(decoded.getAudience()).containsExactly("local-shop-os-api");
        assertThat(decoded.getClaims().keySet()).containsExactlyInAnyOrder("iss", "aud", "sub", "iat", "exp", "jti");
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE token_hash = ?",
                Long.class, refreshHash)).isEqualTo(1);
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE token_hash = ?",
                Long.class, issued.refreshToken().getBytes(StandardCharsets.UTF_8))).isZero();

        TokenResponse rotated = tokenService.refresh(issued.refreshToken());
        assertThat(rotated.refreshToken()).isNotEqualTo(issued.refreshToken());
        assertThat(migrationJdbc.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE session_id = ? AND consumed_at IS NOT NULL "
                        + "AND replaced_by_token_id IS NOT NULL",
                Long.class, sessionId)).isEqualTo(1);

        assertThrows(InvalidRefreshTokenException.class, () -> tokenService.refresh(issued.refreshToken()));
        assertThat(migrationJdbc.queryForObject(
                "SELECT revoke_reason FROM auth_sessions WHERE id = ?", String.class, sessionId))
                .isEqualTo("REFRESH_REUSE");
        assertThrows(InvalidRefreshTokenException.class, () -> tokenService.refresh(rotated.refreshToken()));
    }

    @Test
    void logoutRevokesRefreshFamilyAndExpiredRefreshTokensCannotRotate() {
        AuthTokenService tokenService = authTokenService(Clock.systemUTC(), Duration.ofDays(30));
        TokenResponse issued = tokenService.issue(USER_A, "device_0123456789");
        UUID sessionId = UUID.fromString(issued.refreshToken().substring(0, issued.refreshToken().indexOf('.')));

        tokenService.revoke(issued.refreshToken());
        tokenService.revoke(issued.refreshToken());
        assertThat(migrationJdbc.queryForObject(
                "SELECT revoke_reason FROM auth_sessions WHERE id = ?", String.class, sessionId)).isEqualTo("LOGOUT");
        assertThrows(InvalidRefreshTokenException.class, () -> tokenService.refresh(issued.refreshToken()));

        AdjustableClock clock = new AdjustableClock(Instant.now());
        AuthTokenService shortSession = authTokenService(clock, Duration.ofSeconds(1));
        TokenResponse expiring = shortSession.issue(USER_A, "device_0123456789");
        clock.advance(Duration.ofSeconds(2));
        assertThrows(InvalidRefreshTokenException.class, () -> shortSession.refresh(expiring.refreshToken()));
    }

    @Test
    void deviceRevocationRevokesAllSessionsOnlyForThatUserAndDevice() {
        AuthTokenService tokenService = authTokenService(Clock.systemUTC(), Duration.ofDays(30));
        TokenResponse firstOnDevice = tokenService.issue(USER_A, "device_0123456789");
        TokenResponse secondOnDevice = tokenService.issue(USER_A, "device_0123456789");
        TokenResponse otherDevice = tokenService.issue(USER_A, "device_9876543210");

        var jwt = Jwt.withTokenValue("test-token")
                .header("alg", "none")
                .subject(USER_A.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .build();
        JwtAuthenticationToken deviceAuthentication = new JwtAuthenticationToken(jwt);
        deviceAuthentication.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(deviceAuthentication);
        try {
            tokenService.revokeDeviceSessions("device_0123456789");
        } finally {
            SecurityContextHolder.clearContext();
        }

        assertThrows(InvalidRefreshTokenException.class, () -> tokenService.refresh(firstOnDevice.refreshToken()));
        assertThrows(InvalidRefreshTokenException.class, () -> tokenService.refresh(secondOnDevice.refreshToken()));
        assertThat(tokenService.refresh(otherDevice.refreshToken()).refreshToken())
                .isNotEqualTo(otherDevice.refreshToken());
    }

    @Test
    void permissionEvaluatorResolvesPersistedGlobalAndTenantGrantsAndDeniesStaleMembership() {
        var jwtA = Jwt.withTokenValue("test-token")
                .header("alg", "none")
                .subject(USER_A.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .build();
        var authentication = new JwtAuthenticationToken(jwtA);
        assertThat(authentication.getPrincipal()).isInstanceOf(Jwt.class);
        authentication.setAuthenticated(true);
        PermissionAuthorization authorization = new PermissionAuthorization(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource));

        assertThat(inContext(context(USER_A, null, TenantActorScope.CUSTOMER), () -> runtimeJdbc.queryForObject(
                "SELECT count(*) FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id "
                        + "JOIN permissions p ON p.id = rp.permission_id "
                        + "WHERE ur.user_id = ? AND p.code = 'customer.devices.manage'",
                Long.class, USER_A))).isEqualTo(1L);
        assertThat(authorization.hasGlobal(authentication, "customer.devices.manage")).isTrue();
        assertThat(authorization.hasGlobal(authentication, "platform.config.manage")).isFalse();
        assertThat(authorization.hasTenant(authentication, TENANT_A, "tenant.subscriptions.manage")).isTrue();
        assertThat(authorization.hasTenant(authentication, TENANT_B, "tenant.store.manage")).isFalse();

        migrationJdbc.update(
                "UPDATE tenant_members SET status = 'SUSPENDED' WHERE tenant_id = ? AND user_id = ?",
                TENANT_A, USER_A);
        assertThat(authorization.hasTenant(authentication, TENANT_A, "tenant.store.read")).isFalse();

        var adminJwt = Jwt.withTokenValue("mfa-step-up")
                .header("alg", "none")
                .subject(PLATFORM_ADMIN.toString())
                .claim("amr", List.of("sms", "totp"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        var adminAuthentication = new JwtAuthenticationToken(adminJwt);
        adminAuthentication.setAuthenticated(true);
        assertThat(authorization.hasAdminPermission(adminAuthentication, "platform.config.manage")).isTrue();

        var adminWithoutMfaJwt = Jwt.withTokenValue("plain-admin")
                .header("alg", "none")
                .subject(PLATFORM_ADMIN.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .build();
        var adminWithoutMfa = new JwtAuthenticationToken(adminWithoutMfaJwt);
        adminWithoutMfa.setAuthenticated(true);
        assertThat(authorization.hasAdminPermission(adminWithoutMfa, "platform.config.manage")).isFalse();
    }

    @Test
    void adminMfaEnrollmentTotpReplayRecoveryAndStepUpTokenAreEnforced() {
        AdjustableClock clock = new AdjustableClock(Instant.now());
        AuthTokenService tokenService = authTokenService(clock, Duration.ofDays(30));
        byte[] encryptionKey = new byte[32];
        java.util.Arrays.fill(encryptionKey, (byte) 0x5a);
        ObjectMapper objectMapper = new ObjectMapper();
        AuditEventService auditEvents = new AuditEventService(
                runtimeJdbc, contextHolder, databaseContext, new AuditRedactor(objectMapper),
                new DataSourceTransactionManager(runtimeDataSource), clock);
        AdminMfaService mfaService = new AdminMfaService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                tokenService, auditEvents, new SecureRandom(), clock,
                Base64.getEncoder().encodeToString(encryptionKey));
        Jwt adminJwt = Jwt.withTokenValue("admin-login")
                .header("alg", "none")
                .subject(PLATFORM_ADMIN.toString())
                .issuedAt(clock.instant())
                .expiresAt(clock.instant().plusSeconds(600))
                .build();
        JwtAuthenticationToken adminAuthentication = new JwtAuthenticationToken(adminJwt, List.of());
        adminAuthentication.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(adminAuthentication);
        try {
            var enrollment = mfaService.startEnrollment(PLATFORM_ADMIN);
            byte[] seed = AdminMfaTotp.decodeSecret(enrollment.secret());
            String enrollmentCode = AdminMfaTotp.code(seed, clock.instant());
            var completed = mfaService.completeEnrollment(PLATFORM_ADMIN, enrollmentCode);
            assertThat(completed.recoveryCodes()).hasSize(10);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT secret_ciphertext FROM admin_mfa_credentials WHERE user_id = ?", byte[].class, PLATFORM_ADMIN))
                    .isNotEqualTo(seed);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM admin_mfa_recovery_codes WHERE user_id = ? AND used_at IS NULL",
                    Long.class, PLATFORM_ADMIN)).isEqualTo(10L);
            assertThat(jwtDecoder().decode(completed.stepUpSession().accessToken()).getClaimAsStringList("amr"))
                    .contains("totp");
            assertThrows(MfaAuthenticationException.class,
                    () -> mfaService.verify(PLATFORM_ADMIN, enrollmentCode));

            clock.advance(Duration.ofSeconds(30));
            String nextCode = AdminMfaTotp.code(seed, clock.instant());
            var verified = mfaService.verify(PLATFORM_ADMIN, nextCode);
            assertThat(jwtDecoder().decode(verified.accessToken()).getClaimAsStringList("amr"))
                    .containsExactly("sms", "totp");
            String recoveryCode = completed.recoveryCodes().getFirst();
            assertThat(mfaService.recover(PLATFORM_ADMIN, recoveryCode).accessToken()).isNotBlank();
            assertThrows(MfaAuthenticationException.class,
                    () -> mfaService.recover(PLATFORM_ADMIN, recoveryCode));
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM admin_mfa_events WHERE user_id = ? AND event_type = 'RECOVERY_CODE_USED'",
                    Long.class, PLATFORM_ADMIN)).isEqualTo(1L);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM audit_logs WHERE actor_user_id = ? AND action_code LIKE 'admin.mfa.%'",
                    Long.class, PLATFORM_ADMIN)).isEqualTo(6L);
            assertThrows(DataAccessException.class,
                    () -> runtimeJdbc.update("DELETE FROM audit_logs WHERE actor_user_id = ?", PLATFORM_ADMIN));
            for (int attempt = 0; attempt < 4; attempt++) {
                assertThrows(MfaAuthenticationException.class,
                        () -> mfaService.verify(PLATFORM_ADMIN, "not-a-code"));
            }
            assertThrows(MfaAuthenticationException.class,
                    () -> mfaService.verify(PLATFORM_ADMIN, AdminMfaTotp.code(seed, clock.instant())));
            clock.advance(Duration.ofMinutes(15));
            assertThat(mfaService.verify(PLATFORM_ADMIN, AdminMfaTotp.code(seed, clock.instant()))
                    .accessToken()).isNotBlank();
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void shopApplicationCreatesPrivateOwnerTenantAndAdminApprovalDoesNotPublishStore() {
        Clock clock = Clock.systemUTC();
        AuthTokenService tokenService = authTokenService(clock, Duration.ofDays(30));
        AuditEventService auditEvents = new AuditEventService(
                runtimeJdbc, contextHolder, databaseContext, new AuditRedactor(new ObjectMapper()),
                new DataSourceTransactionManager(runtimeDataSource), clock);
        ShopApplicationService applications = new ShopApplicationService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                auditEvents, clock);
        setAuthenticatedUser(USER_A, List.of());
        try {
            var submitted = applications.submit(new ShopApplicationRequest(
                    "Fresh Shop Account", "Fresh Shop", "fresh-shop"));
            assertThat(submitted.status()).isEqualTo("PENDING_APPROVAL");
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> applications.submit(new ShopApplicationRequest(
                            "Duplicate Account", "Duplicate Shop", "fresh-shop")));
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM tenant_members WHERE tenant_id = ? AND user_id = ? "
                            + "AND status = 'ACTIVE' AND role_id = (SELECT id FROM roles WHERE code = 'TENANT_OWNER')",
                    Long.class, submitted.tenantId(), USER_A)).isEqualTo(1L);
            assertThat(applications.ownApplications(20).items()).extracting("tenantId")
                    .contains(submitted.tenantId());
            assertThat(inContext(context(null, null, TenantActorScope.PUBLIC), () -> runtimeJdbc.queryForObject(
                    "SELECT count(*) FROM stores WHERE tenant_id = ?", Long.class, submitted.tenantId())))
                    .isZero();

            setAuthenticatedUser(PLATFORM_ADMIN, List.of("sms", "totp"));
            var approved = applications.approve(submitted.tenantId());
            assertThat(approved.status()).isEqualTo("APPROVED");
            assertThat(approved.reviewedAt()).isNotNull();
            assertThat(migrationJdbc.queryForObject(
                    "SELECT status FROM stores WHERE tenant_id = ?", String.class, submitted.tenantId()))
                    .isEqualTo("DRAFT");
            assertThat(inContext(context(null, null, TenantActorScope.PUBLIC), () -> runtimeJdbc.queryForObject(
                    "SELECT count(*) FROM stores WHERE tenant_id = ?", Long.class, submitted.tenantId())))
                    .isZero();
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM audit_logs WHERE object_id = ? "
                            + "AND action_code IN ('shop.application.submitted', 'shop.application.approved')",
                    Long.class, submitted.tenantId().toString())).isEqualTo(2L);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void rejectedApplicationRequiresReasonAndCannotBeReviewedTwice() {
        Clock clock = Clock.systemUTC();
        AuthTokenService tokenService = authTokenService(clock, Duration.ofDays(30));
        AuditEventService auditEvents = new AuditEventService(
                runtimeJdbc, contextHolder, databaseContext, new AuditRedactor(new ObjectMapper()),
                new DataSourceTransactionManager(runtimeDataSource), clock);
        ShopApplicationService applications = new ShopApplicationService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                auditEvents, clock);
        setAuthenticatedUser(USER_B, List.of());
        try {
            var submitted = applications.submit(new ShopApplicationRequest(
                    "Second Account", "Second Shop", "second-shop"));
            setAuthenticatedUser(PLATFORM_ADMIN, List.of("sms", "totp"));
            var rejected = applications.reject(submitted.tenantId(), "Please provide a valid business address.");
            assertThat(rejected.status()).isEqualTo("REJECTED");
            assertThat(rejected.rejectionReason()).isEqualTo("Please provide a valid business address.");
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> applications.approve(submitted.tenantId()));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void verifiedManualSubscriptionPaymentActivatesOnceAndPaysInvoice() {
        Clock clock = Clock.systemUTC();
        ObjectMapper mapper = new ObjectMapper();
        var txManager = new DataSourceTransactionManager(runtimeDataSource);
        AuditEventService auditEvents = new AuditEventService(runtimeJdbc, contextHolder, databaseContext,
                new AuditRedactor(mapper), txManager, clock);
        PermissionAuthorization permissions = new PermissionAuthorization(runtimeJdbc, contextHolder,
                databaseContext, txManager);
        SubscriptionService subscriptions = new SubscriptionService(runtimeJdbc, contextHolder, databaseContext,
                txManager, permissions, auditEvents, clock);
        NotificationEventService notificationEvents = new NotificationEventService(runtimeJdbc, mapper, clock);
        SubscriptionPaymentService payments = new SubscriptionPaymentService(runtimeJdbc, contextHolder,
                databaseContext, txManager, permissions, auditEvents, clock,
                new RazorpayGatewayClient(mapper, "", ""), mapper, notificationEvents,
                "integration-test-webhook-secret-with-32-bytes");
        try {
            setAuthenticatedUser(PLATFORM_ADMIN, List.of("sms", "totp"));
            var plan = subscriptions.createPlan(new SubscriptionPlanRequest(
                    "PILOT_MONTHLY", "Pilot monthly", "Integration test plan", BillingInterval.MONTHLY, 49900, 7));

            setAuthenticatedUser(USER_A, List.of());
            var subscription = subscriptions.subscribe(TENANT_A, new SubscriptionRequest(plan.id()));
            UUID invoiceId = migrationJdbc.queryForObject(
                    "SELECT id FROM subscription_invoices WHERE tenant_id=? AND subscription_id=?",
                    UUID.class, TENANT_A, subscription.id());
            var attempt = payments.submitManual(TENANT_A, invoiceId,
                    new ManualPaymentRequest("UPIREF123456"), "manual-payment-test-0001");
            assertThat(attempt.status()).isEqualTo("PENDING");

            setAuthenticatedUser(PLATFORM_ADMIN, List.of("sms", "totp"));
            var verified = payments.verifyManual(attempt.id(),
                    new VerifyPaymentRequest(true, "Bank statement matched."));
            assertThat(verified.status()).isEqualTo("VERIFIED");
            assertThat(migrationJdbc.queryForObject(
                    "SELECT status FROM subscription_invoices WHERE id=?", String.class, invoiceId)).isEqualTo("PAID");
            assertThat(migrationJdbc.queryForObject(
                    "SELECT status FROM subscriptions WHERE id=?", String.class, subscription.id())).isEqualTo("ACTIVE");
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM notifications WHERE tenant_id=? AND event_code='SUBSCRIPTION_ACTIVATED'",
                    Long.class, TENANT_A)).isEqualTo(1L);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM audit_logs WHERE object_type='payment_attempt' AND object_id=? "
                            + "AND action_code='subscription.payment.manual_verified'",
                    Long.class, attempt.id().toString())).isEqualTo(1L);

            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> payments.verifyManual(attempt.id(),
                            new VerifyPaymentRequest(true, "Duplicate review attempt.")));
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM notifications WHERE tenant_id=? AND event_code='SUBSCRIPTION_ACTIVATED'",
                    Long.class, TENANT_A)).isEqualTo(1L);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void sellerConfiguresStoreAndOnlyPublishesAfterAddressHoursAndFulfillmentAreComplete() throws Exception {
        Clock clock = Clock.systemUTC();
        AuditEventService auditEvents = new AuditEventService(
                runtimeJdbc, contextHolder, databaseContext, new AuditRedactor(new ObjectMapper()),
                new DataSourceTransactionManager(runtimeDataSource), clock);
        ShopApplicationService applications = new ShopApplicationService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                auditEvents, clock);
        PermissionAuthorization permissionAuthorization = new PermissionAuthorization(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource));
        StoreProfileService stores = new StoreProfileService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                permissionAuthorization, auditEvents, clock);
        ProductCatalogService catalog = new ProductCatalogService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                permissionAuthorization, auditEvents, clock);
        MarketplaceDiscoveryService discovery = new MarketplaceDiscoveryService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource));
        MarketplaceVariantService publicVariants = new MarketplaceVariantService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource));
        CustomerAddressService customerAddresses = new CustomerAddressService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                permissionAuthorization, clock);
        CustomerCartService customerCarts = new CustomerCartService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                permissionAuthorization, clock);
        StorePaymentSettingsService storePayments = new StorePaymentSettingsService(
                runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                permissionAuthorization, auditEvents, clock);
        NotificationEventService notificationEvents = new NotificationEventService(runtimeJdbc, new ObjectMapper(), clock);
        CheckoutService checkout = new CheckoutService(runtimeJdbc, contextHolder, databaseContext,
                new DataSourceTransactionManager(runtimeDataSource), permissionAuthorization, auditEvents, clock,
                notificationEvents);
        OrderManagementService orderManagement = new OrderManagementService(runtimeJdbc, contextHolder, databaseContext,
                new DataSourceTransactionManager(runtimeDataSource), permissionAuthorization, auditEvents, clock,
                notificationEvents);
        VariantInventoryService inventory = new VariantInventoryService(
                    runtimeJdbc, contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                    permissionAuthorization, auditEvents, clock);
        java.util.Map<String, byte[]> imageObjects = new java.util.concurrent.ConcurrentHashMap<>();
        FileStorage imageStorage = new FileStorage() {
            @Override public void put(String key, byte[] bytes) { imageObjects.put(key, bytes.clone()); }
            @Override public byte[] read(String key) { return imageObjects.get(key).clone(); }
            @Override public void delete(String key) { imageObjects.remove(key); }
        };
        java.util.concurrent.atomic.AtomicInteger imageScanCount = new java.util.concurrent.atomic.AtomicInteger();
        MalwareScanner imageScanner = (content, type) -> imageScanCount.incrementAndGet() == 1
                ? MalwareScanner.ScanStatus.PENDING_SCAN : MalwareScanner.ScanStatus.CLEAN;
        ProductImageService productImages = new ProductImageService(runtimeJdbc, contextHolder, databaseContext,
                new DataSourceTransactionManager(runtimeDataSource), permissionAuthorization, auditEvents,
                imageStorage, imageScanner, clock);
        setAuthenticatedUser(USER_A, List.of());
        try {
            var application = applications.submit(new ShopApplicationRequest(
                    "Nagpur Retail", "Nagpur Daily", "nagpur-daily"));
            setAuthenticatedUser(PLATFORM_ADMIN, List.of("sms", "totp"));
            applications.approve(application.tenantId());

            setAuthenticatedUser(USER_A, List.of());
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> stores.publish(application.tenantId()));
            stores.updateProfile(application.tenantId(),
                    new StoreProfileRequest("Nagpur Daily Store", "Neighborhood essentials", "nagpur-daily"));
            stores.updateAddress(application.tenantId(), new StoreAddressRequest(
                    "12 Central Avenue", null, "Near market", "Sitabuldi", "Nagpur", "Maharashtra",
                    "440012", 21.1458, 79.0882));
            stores.updateFulfillment(application.tenantId(),
                    new StoreFulfillmentRequest(true, true, 5000, 0, "Asia/Kolkata"));
            List<StoreHourRequest> weeklyHours = java.util.stream.IntStream.rangeClosed(1, 7)
                    .mapToObj(day -> new StoreHourRequest(day, java.time.LocalTime.of(9, 0),
                            java.time.LocalTime.of(18, 0), false)).toList();
            stores.updateHours(application.tenantId(), new StoreHoursRequest(weeklyHours));

            var published = stores.publish(application.tenantId());
            assertThat(published.status()).isEqualTo("PUBLISHED");
            var storefront = stores.publicStorefront("nagpur-daily");
            assertThat(storefront.displayName()).isEqualTo("Nagpur Daily Store");
            assertThat(storefront.address().postalCode()).isEqualTo("440012");
            var nearbyShops = discovery.nearby(21.1458, 79.0882, 1000, 20, 0);
            assertThat(nearbyShops.total()).isEqualTo(1);
            assertThat(nearbyShops.items()).extracting("slug").containsExactly("nagpur-daily");
            assertThat(nearbyShops.items().getFirst().distanceMeters()).isLessThan(1.0);
            assertThat(discovery.nearby(21.1458 + 99.0 / 111_195.0, 79.0882, 100, 20, 0).total())
                    .isEqualTo(1);
            assertThat(discovery.nearby(22.0, 80.0, 1000, 20, 0).items()).isEmpty();
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> discovery.nearby(91, 79, 1000, 20, 0));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> discovery.nearby(21, 79, 50_001, 20, 0));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> discovery.searchShops("x", null, 20, 0));
            assertThat(discovery.searchShops("daily", "Nagpur", 20, 0).items())
                    .extracting("slug").containsExactly("nagpur-daily");
            assertThat(storefront.address().latitude()).isCloseTo(21.1458, org.assertj.core.data.Offset.offset(0.0001));
            assertThat(storefront.fulfillment().deliveryRadiusMeters()).isEqualTo(5000);
            assertThat(storefront.hours()).hasSize(7);

            UUID groceryCategory = migrationJdbc.queryForObject(
                    "SELECT id FROM categories WHERE slug = 'groceries'", UUID.class);
            var product = catalog.create(application.tenantId(), new ProductRequest(
                    groceryCategory, "RICE-5KG", "rice-5kg", "Rice 5 kg", "Premium local rice", 12000, 15000L));
            assertThat(product.status()).isEqualTo("DRAFT");
            assertThat(catalog.publicProducts("nagpur-daily", null, 20).items()).isEmpty();
            product = catalog.publish(application.tenantId(), product.id());
            assertThat(product.status()).isEqualTo("PUBLISHED");
            UUID productId = product.id();
            var variant = inventory.createVariant(application.tenantId(), productId,
                    new VariantRequest("DEFAULT", "5 kg bag", null, null));
            assertThat(publicVariants.variants("nagpur-daily", "rice-5kg"))
                    .extracting("id").containsExactly(variant.id());
            assertThat(inventory.inventory(application.tenantId(), variant.id()).quantityOnHand()).isZero();
            var adjusted = inventory.adjust(application.tenantId(), variant.id(),
                    new StockAdjustmentRequest(12, "Initial shelf count"));
            assertThat(adjusted.quantityOnHand()).isEqualTo(12);
            assertThat(inventory.movements(application.tenantId(), variant.id(), 20))
                    .singleElement().satisfies(movement -> {
                        assertThat(movement.quantityBefore()).isZero();
                        assertThat(movement.quantityAfter()).isEqualTo(12);
                        assertThat(movement.quantityDelta()).isEqualTo(12);
                        assertThat(movement.reason()).isEqualTo("Initial shelf count");
                    });
            var executor = java.util.concurrent.Executors.newFixedThreadPool(4);
            try {
                var adjustments = java.util.stream.IntStream.range(0, 8)
                        .mapToObj(index -> executor.submit(() -> {
                            setAuthenticatedUser(USER_A, List.of());
                            try {
                                inventory.adjust(application.tenantId(), variant.id(),
                                        new StockAdjustmentRequest(1, "Concurrent count " + index));
                            } finally {
                                SecurityContextHolder.clearContext();
                            }
                        })).toList();
                for (var adjustment : adjustments) adjustment.get();
            } finally {
                executor.shutdownNow();
            }
            assertThat(inventory.inventory(application.tenantId(), variant.id()).quantityOnHand()).isEqualTo(20);
            assertThat(inventory.movements(application.tenantId(), variant.id(), 20)).hasSize(9);
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> inventory.adjust(application.tenantId(), variant.id(),
                            new StockAdjustmentRequest(-21, "Invalid stock take")));
            assertThat(inventory.inventory(application.tenantId(), variant.id()).quantityOnHand()).isEqualTo(20);
            assertThat(inventory.movements(application.tenantId(), variant.id(), 20)).hasSize(9);
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    () -> inventory.inventory(TENANT_B, variant.id()));
            assertThat(catalog.publicProducts("nagpur-daily", "groceries", 20).items())
                    .extracting("slug").containsExactly("rice-5kg");
            var productSearch = discovery.searchProducts("rice", "groceries", "Nagpur", 20, 0);
            assertThat(productSearch.total()).isEqualTo(1);
            assertThat(productSearch.items()).extracting("productSlug").containsExactly("rice-5kg");
            byte[] pngSignature = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
            var pendingImage = productImages.upload(application.tenantId(), productId, pngSignature);
            assertThat(pendingImage.scanStatus()).isEqualTo("PENDING_SCAN");
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> productImages.publicImage("nagpur-daily", "rice-5kg", pendingImage.id()));
            var cleanImage = productImages.upload(application.tenantId(), productId, pngSignature);
            assertThat(cleanImage.scanStatus()).isEqualTo("CLEAN");
            assertThat(productImages.publicImage("nagpur-daily", "rice-5kg", cleanImage.id()).content())
                    .containsExactly(pngSignature);
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    () -> productImages.sellerImages(TENANT_B, productId));

            setAuthenticatedUser(USER_C, List.of());
            var homeAddress = customerAddresses.create(new CustomerAddressRequest("Home", "Customer C", "+15550000003",
                    "10 Lake Road", null, "Near park", "Dharampeth", "Nagpur", "Maharashtra", "440010",
                    21.1458, 79.0882, true));
            assertThat(homeAddress.defaultAddress()).isTrue();
            var officeAddress = customerAddresses.create(new CustomerAddressRequest("Office", "Customer C", null,
                    "20 Market Road", "Floor 2", null, "Sitabuldi", "Nagpur", "Maharashtra", "440012",
                    null, null, false));
            assertThat(customerAddresses.list()).hasSize(2);
            officeAddress = customerAddresses.update(officeAddress.id(), new CustomerAddressRequest("Office", "Customer C",
                    null, "20 Market Road", "Floor 2", null, "Sitabuldi", "Nagpur", "Maharashtra", "440012",
                    null, null, true));
            assertThat(officeAddress.defaultAddress()).isTrue();
            assertThat(customerAddresses.list()).filteredOn(address -> address.defaultAddress()).hasSize(1);
            setAuthenticatedUser(USER_A, List.of());
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> customerAddresses.update(homeAddress.id(), new CustomerAddressRequest("Home", "Customer C",
                            "+15550000003", "10 Lake Road", null, "Near park", "Dharampeth", "Nagpur",
                            "Maharashtra", "440010", 21.1458, 79.0882, true)));

            setAuthenticatedUser(USER_C, List.of());
            var emptyCart = customerCarts.view();
            assertThat(emptyCart.id()).isNull();
            var cart = customerCarts.add(new AddCartItemRequest("nagpur-daily", variant.id(), 2));
            assertThat(cart.items()).hasSize(1);
            assertThat(cart.subtotalMinor()).isEqualTo(24000);
            UUID cartItemId = cart.items().getFirst().id();
            cart = customerCarts.updateItem(cartItemId, new UpdateCartItemRequest(3));
            assertThat(cart.subtotalMinor()).isEqualTo(36000);
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> customerCarts.updateItem(cartItemId, new UpdateCartItemRequest(101)));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> customerCarts.add(new AddCartItemRequest("nagpur-daily", variant.id(), 98)));
            var anotherProduct = catalog.create(TENANT_C, new ProductRequest(
                    groceryCategory, "SPICE-001", "spice-box", "Spice box", null, 5000, null));
            catalog.publish(TENANT_C, anotherProduct.id());
            var otherShopVariant = inventory.createVariant(TENANT_C, anotherProduct.id(),
                    new VariantRequest("STANDARD", "Standard box", null, null));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> customerCarts.add(new AddCartItemRequest("shop-c", otherShopVariant.id(), 1)));
            var checkoutRequest = new CheckoutRequest(FulfillmentMethod.PICKUP, null, OrderPaymentMethod.COD);
            var placedOrder = checkout.checkout(checkoutRequest, "checkout-test-key-0001");
            assertThat(placedOrder.shopSlug()).isEqualTo("nagpur-daily");
            assertThat(placedOrder.status()).isEqualTo("PENDING_SELLER_ACCEPTANCE");
            assertThat(placedOrder.paymentStatus()).isEqualTo("PAY_ON_DELIVERY");
            assertThat(placedOrder.subtotalMinor()).isEqualTo(36000);
            assertThat(placedOrder.items()).singleElement().satisfies(item -> {
                assertThat(item.quantity()).isEqualTo(3);
                assertThat(item.lineTotalMinor()).isEqualTo(36000);
            });
            setAuthenticatedUser(USER_B, List.of());
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> orderManagement.customerDetail(placedOrder.id()));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> orderManagement.sellerDetail(TENANT_B, placedOrder.id()));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> orderManagement.transition(TENANT_B, placedOrder.id(),
                            new OrderTransitionRequest(OrderStatus.REJECTED, 0, "Cross-tenant attempt")));
            setAuthenticatedUser(USER_C, List.of());
            assertThat(checkout.checkout(checkoutRequest, "checkout-test-key-0001").id())
                    .isEqualTo(placedOrder.id());
            setAuthenticatedUser(USER_A, List.of());
            var rejectedOrder = orderManagement.transition(application.tenantId(), placedOrder.id(),
                    new OrderTransitionRequest(OrderStatus.REJECTED, 0, "Item unavailable"));
            assertThat(rejectedOrder.order().status()).isEqualTo("REJECTED");
            assertThat(rejectedOrder.version()).isEqualTo(1);
            assertThat(rejectedOrder.history()).extracting("status")
                    .containsExactly(OrderStatus.PENDING_SELLER_ACCEPTANCE, OrderStatus.REJECTED);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM notifications WHERE order_id=? AND event_code='ORDER_STATUS_CHANGED' "
                            + "AND recipient_user_id=?", Integer.class, placedOrder.id(), USER_C)).isEqualTo(1);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), variant.id())).isZero();
            setAuthenticatedUser(USER_C, List.of());
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> checkout.checkout(new CheckoutRequest(FulfillmentMethod.PICKUP, null,
                            OrderPaymentMethod.UPI_DIRECT), "checkout-test-key-0001"));
            setAuthenticatedUser(USER_A, List.of());
            assertThat(storePayments.update(application.tenantId(),
                    new StorePaymentSettingsRequest("nagpurdaily@upi", "Nagpur Daily Store")).upiVpa())
                    .isEqualTo("nagpurdaily@upi");
            setAuthenticatedUser(USER_C, List.of());
            customerCarts.add(new AddCartItemRequest("nagpur-daily", variant.id(), 1));
            var upiDeliveryOrder = checkout.checkout(new CheckoutRequest(FulfillmentMethod.DELIVERY,
                    homeAddress.id(), OrderPaymentMethod.UPI_DIRECT), "checkout-upi-delivery-0001");
            assertThat(upiDeliveryOrder.paymentStatus()).isEqualTo("AWAITING_DIRECT_PAYMENT");
            assertThat(upiDeliveryOrder.sellerUpiVpa()).isEqualTo("nagpurdaily@upi");
            assertThat(upiDeliveryOrder.sellerPayeeName()).isEqualTo("Nagpur Daily Store");
            assertThat(upiDeliveryOrder.deliveryAddress()).contains("10 Lake Road", "440010");
            assertThat(migrationJdbc.queryForObject(
                    "SELECT platform_collected FROM payment_records WHERE order_id=?", Boolean.class,
                    upiDeliveryOrder.id())).isFalse();
            setAuthenticatedUser(USER_A, List.of());
            var accepted = orderManagement.transition(application.tenantId(), upiDeliveryOrder.id(),
                    new OrderTransitionRequest(OrderStatus.ACCEPTED, 0, null));
            var preparing = orderManagement.transition(application.tenantId(), upiDeliveryOrder.id(),
                    new OrderTransitionRequest(OrderStatus.PREPARING, accepted.version(), null));
            var readyForDispatch = orderManagement.transition(application.tenantId(), upiDeliveryOrder.id(),
                    new OrderTransitionRequest(OrderStatus.READY, preparing.version(), null));
            var dispatched = orderManagement.transition(application.tenantId(), upiDeliveryOrder.id(),
                    new OrderTransitionRequest(OrderStatus.OUT_FOR_DELIVERY, readyForDispatch.version(), null));
            var completed = orderManagement.transition(application.tenantId(), upiDeliveryOrder.id(),
                    new OrderTransitionRequest(OrderStatus.COMPLETED, dispatched.version(), null));
            assertThat(completed.order().status()).isEqualTo("COMPLETED");
            assertThat(completed.version()).isEqualTo(5);
            assertThat(completed.history()).extracting("status").containsExactly(
                    OrderStatus.PENDING_SELLER_ACCEPTANCE, OrderStatus.ACCEPTED, OrderStatus.PREPARING,
                    OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.COMPLETED);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM stock_movements WHERE tenant_id=? AND product_variant_id=? "
                            + "AND movement_type='SALE' AND reason='Fulfilled order'",
                    Integer.class, application.tenantId(), variant.id())).isEqualTo(1);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT quantity_on_hand FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), variant.id())).isEqualTo(19);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM notifications WHERE order_id=? AND event_code='ORDER_STATUS_CHANGED' "
                            + "AND recipient_user_id=?", Integer.class, upiDeliveryOrder.id(), USER_C)).isEqualTo(5);
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> orderManagement.transition(application.tenantId(), upiDeliveryOrder.id(),
                            new OrderTransitionRequest(OrderStatus.ACCEPTED, 4, "Stale update")));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> orderManagement.transition(application.tenantId(), upiDeliveryOrder.id(),
                            new OrderTransitionRequest(OrderStatus.ACCEPTED, completed.version(), "Reopen order")));
            assertThat(orderManagement.sellerDetail(application.tenantId(), upiDeliveryOrder.id()).version())
                    .isEqualTo(completed.version());
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM order_status_history WHERE tenant_id=? AND order_id=?",
                    Integer.class, application.tenantId(), upiDeliveryOrder.id())).isEqualTo(6);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM stock_movements WHERE tenant_id=? AND product_variant_id=? "
                            + "AND movement_type='SALE' AND reason='Fulfilled order'",
                    Integer.class, application.tenantId(), variant.id())).isEqualTo(1);
            setAuthenticatedUser(USER_C, List.of());
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), variant.id())).isZero();
            setAuthenticatedUser(USER_A, List.of());
            stores.updateFulfillment(application.tenantId(),
                    new StoreFulfillmentRequest(true, true, 5000, 15000, "Asia/Kolkata"));
            setAuthenticatedUser(USER_C, List.of());
            var belowMinimumCart = customerCarts.add(new AddCartItemRequest("nagpur-daily", variant.id(), 1));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> checkout.checkout(new CheckoutRequest(FulfillmentMethod.PICKUP, null, OrderPaymentMethod.COD),
                            "checkout-below-minimum-01"));
            assertThat(customerCarts.view().id()).isEqualTo(belowMinimumCart.id());
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), variant.id())).isZero();
            setAuthenticatedUser(USER_A, List.of());
            stores.updateFulfillment(application.tenantId(),
                    new StoreFulfillmentRequest(true, true, 5000, 0, "Asia/Kolkata"));
            setAuthenticatedUser(USER_C, List.of());
            customerCarts.clear();
            var farAddress = customerAddresses.create(new CustomerAddressRequest("Out of area", "Customer C", null,
                    "99 Outer Road", null, null, "Outer locality", "Nagpur", "Maharashtra", "440099",
                    21.2058, 79.0882, false));
            var outOfAreaCart = customerCarts.add(new AddCartItemRequest("nagpur-daily", variant.id(), 1));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> checkout.checkout(new CheckoutRequest(FulfillmentMethod.DELIVERY,
                            farAddress.id(), OrderPaymentMethod.COD), "checkout-outside-radius-01"));
            assertThat(customerCarts.view().id()).isEqualTo(outOfAreaCart.id());
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), variant.id())).isZero();
            UUID addressWithoutCoordinatesId = officeAddress.id();
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> checkout.checkout(new CheckoutRequest(FulfillmentMethod.DELIVERY,
                            addressWithoutCoordinatesId, OrderPaymentMethod.COD), "checkout-no-coordinates-01"));
            assertThat(customerCarts.view().id()).isEqualTo(outOfAreaCart.id());
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), variant.id())).isZero();
            customerCarts.clear();
            assertThat(customerCarts.view().id()).isNull();
            assertThat(customerCarts.add(new AddCartItemRequest("shop-c", otherShopVariant.id(), 1)).shopSlug())
                    .isEqualTo("shop-c");
            customerCarts.clear();
            customerAddresses.delete(officeAddress.id());
            assertThat(customerAddresses.list()).hasSize(2);

            setAuthenticatedUser(USER_A, List.of());
            var raceProduct = catalog.create(application.tenantId(), new ProductRequest(
                    groceryCategory, "OATS-1KG", "oats-1kg", "Oats 1 kg", null, 20000, null));
            catalog.publish(application.tenantId(), raceProduct.id());
            var raceVariant = inventory.createVariant(application.tenantId(), raceProduct.id(),
                    new VariantRequest("DEFAULT", "1 kg pack", null, null));
            inventory.adjust(application.tenantId(), raceVariant.id(), new StockAdjustmentRequest(5, "Race test stock"));
            setAuthenticatedUser(USER_C, List.of());
            customerCarts.add(new AddCartItemRequest("nagpur-daily", raceVariant.id(), 3));
            setAuthenticatedUser(USER_B, List.of());
            customerCarts.add(new AddCartItemRequest("nagpur-daily", raceVariant.id(), 3));
            var ready = new java.util.concurrent.CountDownLatch(2);
            var start = new java.util.concurrent.CountDownLatch(1);
            var checkoutPool = java.util.concurrent.Executors.newFixedThreadPool(2);
            try {
                var customerCheckout = checkoutPool.submit(() -> {
                    setAuthenticatedUser(USER_C, List.of());
                    ready.countDown();
                    start.await();
                    try {
                        checkout.checkout(new CheckoutRequest(FulfillmentMethod.PICKUP, null, OrderPaymentMethod.COD),
                                "checkout-race-user-c-01");
                        return true;
                    } catch (org.springframework.web.server.ResponseStatusException expected) {
                        return false;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                });
                var otherCustomerCheckout = checkoutPool.submit(() -> {
                    setAuthenticatedUser(USER_B, List.of());
                    ready.countDown();
                    start.await();
                    try {
                        checkout.checkout(new CheckoutRequest(FulfillmentMethod.PICKUP, null, OrderPaymentMethod.COD),
                                "checkout-race-user-b-01");
                        return true;
                    } catch (org.springframework.web.server.ResponseStatusException expected) {
                        return false;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                });
                assertThat(ready.await(10, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
                start.countDown();
                assertThat(List.of(customerCheckout.get(), otherCustomerCheckout.get()))
                        .containsExactlyInAnyOrder(true, false);
            } finally {
                checkoutPool.shutdownNow();
            }
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), raceVariant.id())).isEqualTo(3);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM order_items WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), raceVariant.id())).isEqualTo(1);
            UUID contestedOrderId = migrationJdbc.queryForObject(
                    "SELECT o.id FROM orders o JOIN order_items oi ON oi.tenant_id=o.tenant_id AND oi.order_id=o.id "
                            + "WHERE oi.tenant_id=? AND oi.product_variant_id=?",
                    UUID.class, application.tenantId(), raceVariant.id());
            UUID contestedCustomerId = migrationJdbc.queryForObject(
                    "SELECT customer_id FROM orders WHERE id=?", UUID.class, contestedOrderId);
            var transitionReady = new java.util.concurrent.CountDownLatch(2);
            var transitionStart = new java.util.concurrent.CountDownLatch(1);
            var transitionPool = java.util.concurrent.Executors.newFixedThreadPool(2);
            try {
                var firstTransition = transitionPool.submit(() -> {
                    setAuthenticatedUser(USER_A, List.of());
                    transitionReady.countDown();
                    transitionStart.await();
                    try {
                        orderManagement.transition(application.tenantId(), contestedOrderId,
                                new OrderTransitionRequest(OrderStatus.ACCEPTED, 0, null));
                        return true;
                    } catch (org.springframework.web.server.ResponseStatusException expected) {
                        return false;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                });
                var secondTransition = transitionPool.submit(() -> {
                    setAuthenticatedUser(USER_A, List.of());
                    transitionReady.countDown();
                    transitionStart.await();
                    try {
                        orderManagement.transition(application.tenantId(), contestedOrderId,
                                new OrderTransitionRequest(OrderStatus.ACCEPTED, 0, null));
                        return true;
                    } catch (org.springframework.web.server.ResponseStatusException expected) {
                        return false;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                });
                assertThat(transitionReady.await(10, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
                transitionStart.countDown();
                assertThat(List.of(firstTransition.get(), secondTransition.get()))
                        .containsExactlyInAnyOrder(true, false);
            } finally {
                transitionPool.shutdownNow();
            }
            setAuthenticatedUser(USER_A, List.of());
            var acceptedRaceOrder = orderManagement.sellerDetail(application.tenantId(), contestedOrderId);
            assertThat(acceptedRaceOrder.order().status()).isEqualTo("ACCEPTED");
            assertThat(acceptedRaceOrder.version()).isEqualTo(1);
            assertThat(acceptedRaceOrder.history()).extracting("status")
                    .containsExactly(OrderStatus.PENDING_SELLER_ACCEPTANCE, OrderStatus.ACCEPTED);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM notifications WHERE order_id=? AND event_code='ORDER_STATUS_CHANGED' "
                            + "AND recipient_user_id=?", Integer.class, contestedOrderId, contestedCustomerId)).isEqualTo(1);

            setAuthenticatedUser(USER_A, List.of());
            var retryProduct = catalog.create(application.tenantId(), new ProductRequest(
                    groceryCategory, "SOAP-4PK", "soap-4pk", "Soap 4 pack", null, 9000, null));
            catalog.publish(application.tenantId(), retryProduct.id());
            var retryVariant = inventory.createVariant(application.tenantId(), retryProduct.id(),
                    new VariantRequest("DEFAULT", "4 bars", null, null));
            inventory.adjust(application.tenantId(), retryVariant.id(), new StockAdjustmentRequest(4, "Retry test stock"));
            setAuthenticatedUser(USER_C, List.of());
            customerCarts.clear();
            customerCarts.add(new AddCartItemRequest("nagpur-daily", retryVariant.id(), 2));
            var retryReady = new java.util.concurrent.CountDownLatch(2);
            var retryStart = new java.util.concurrent.CountDownLatch(1);
            var retryPool = java.util.concurrent.Executors.newFixedThreadPool(2);
            try {
                var firstRetry = retryPool.submit(() -> {
                    setAuthenticatedUser(USER_C, List.of());
                    retryReady.countDown();
                    retryStart.await();
                    try {
                        return checkout.checkout(new CheckoutRequest(FulfillmentMethod.PICKUP, null,
                                OrderPaymentMethod.COD), "checkout-same-customer-race-01").id();
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                });
                var secondRetry = retryPool.submit(() -> {
                    setAuthenticatedUser(USER_C, List.of());
                    retryReady.countDown();
                    retryStart.await();
                    try {
                        return checkout.checkout(new CheckoutRequest(FulfillmentMethod.PICKUP, null,
                                OrderPaymentMethod.COD), "checkout-same-customer-race-01").id();
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                });
                assertThat(retryReady.await(10, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
                retryStart.countDown();
                assertThat(firstRetry.get()).isEqualTo(secondRetry.get());
            } finally {
                retryPool.shutdownNow();
            }
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), retryVariant.id())).isEqualTo(2);
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM order_items WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), retryVariant.id())).isEqualTo(1);

            setAuthenticatedUser(USER_C, List.of());
            customerCarts.add(new AddCartItemRequest("nagpur-daily", retryVariant.id(), 1));
            var rollbackCart = customerCarts.view();
            NotificationEventService failingNotificationEvents = new NotificationEventService(
                    runtimeJdbc, new ObjectMapper(), clock) {
                @Override
                public void orderPlaced(UUID tenant, UUID order) {
                    throw new IllegalStateException("Simulated notification persistence failure.");
                }
            };
            CheckoutService failingCheckout = new CheckoutService(runtimeJdbc, contextHolder, databaseContext,
                    new DataSourceTransactionManager(runtimeDataSource), permissionAuthorization, auditEvents, clock,
                    failingNotificationEvents);
            assertThrows(IllegalStateException.class,
                    () -> failingCheckout.checkout(new CheckoutRequest(FulfillmentMethod.PICKUP, null,
                            OrderPaymentMethod.COD), "checkout-notice-failure-01"));
            assertThat(customerCarts.view().id()).isEqualTo(rollbackCart.id());
            assertThat(migrationJdbc.queryForObject(
                    "SELECT count(*) FROM orders WHERE cart_id=?", Integer.class, rollbackCart.id())).isZero();
            assertThat(migrationJdbc.queryForObject(
                    "SELECT reserved_quantity FROM inventory WHERE tenant_id=? AND product_variant_id=?",
                    Integer.class, application.tenantId(), retryVariant.id())).isEqualTo(2);

            setAuthenticatedUser(USER_A, List.of());
            var duplicateSku = new ProductRequest(
                    groceryCategory, "RICE-5KG", "basmati-5kg", "Basmati rice", null, 15000, null);
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> catalog.create(application.tenantId(), duplicateSku));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    () -> catalog.update(TENANT_B, productId, duplicateSku));
            catalog.archive(application.tenantId(), productId);
            assertThat(catalog.publicProducts("nagpur-daily", null, 20).items())
                    .extracting("slug").containsExactly("oats-1kg", "soap-4pk");
            assertThat(discovery.searchProducts("rice", null, null, 20, 0).items()).isEmpty();
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> productImages.publicImage("nagpur-daily", "rice-5kg", cleanImage.id()));

            setAuthenticatedUser(USER_A, List.of());
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    () -> stores.updateProfile(TENANT_B,
                            new StoreProfileRequest("Unauthorized Shop", null, "unauthorized-shop")));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private static void setAuthenticatedUser(UUID userId, List<String> authenticationMethods) {
        var builder = Jwt.withTokenValue("test-" + userId)
                .header("alg", "none")
                .subject(userId.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600));
        if (!authenticationMethods.isEmpty()) {
            builder.claim("amr", authenticationMethods);
        }
        JwtAuthenticationToken authentication = new JwtAuthenticationToken(builder.build());
        authentication.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    private OtpRateLimitService rateLimitService() {
        return new OtpRateLimitService(runtimeJdbc, hasher(), new DataSourceTransactionManager(runtimeDataSource));
    }

    private AuthTokenService authTokenService(Clock clock, Duration refreshTtl) {
        byte[] rawKey = "test-jwt-signing-secret-with-at-least-32-bytes".getBytes(StandardCharsets.UTF_8);
        SecretKey key = new SecretKeySpec(rawKey, "HmacSHA256");
        OctetSequenceKey jwk = new OctetSequenceKey.Builder(key)
                .keyUse(KeyUse.SIGNATURE)
                .algorithm(JWSAlgorithm.HS256)
                .build();
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(jwk)));
        return new AuthTokenService(runtimeJdbc, encoder, new SecureRandom(), clock,
                contextHolder, databaseContext, new DataSourceTransactionManager(runtimeDataSource),
                Duration.ofMinutes(10), refreshTtl, "https://test.local", "local-shop-os-api");
    }

    private static JwtDecoder jwtDecoder() {
        byte[] rawKey = "test-jwt-signing-secret-with-at-least-32-bytes".getBytes(StandardCharsets.UTF_8);
        return NimbusJwtDecoder.withSecretKey(new SecretKeySpec(rawKey, "HmacSHA256"))
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
    }

    private static byte[] sha256(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private OtpChallengeService otpService(SmsProvider provider, Clock clock) {
        return new OtpChallengeService(new JdbcOtpChallengeRepository(runtimeJdbc), provider, hasher(),
                new SecureRandom(), clock, Duration.ofMinutes(5), 2);
    }

    private static OtpCodeHasher hasher() {
        return new OtpCodeHasher("test-only-secret-with-at-least-32-bytes".getBytes(StandardCharsets.UTF_8));
    }

    private <T> T inContext(TenantExecutionContext context, Supplier<T> operation) {
        try (TenantContextHolder.Scope ignored = contextHolder.install(context)) {
            return transactionTemplate.execute(status -> {
                databaseContext.applyCurrent();
                return operation.get();
            });
        }
    }

    private Long count(String sql, UUID id) {
        if (id == null) {
            return runtimeJdbc.queryForObject(sql, Long.class);
        }
        return runtimeJdbc.queryForObject(sql, Long.class, id);
    }

    private UUID roleId(String code) {
        return migrationJdbc.queryForObject("SELECT id FROM roles WHERE code = ?", UUID.class, code);
    }

    private void insertUser(UUID id, String phone) {
        migrationJdbc.update(
                "INSERT INTO users (id, phone_e164, phone_verified_at, status) VALUES (?, ?, NOW(), 'ACTIVE')",
                id, phone);
        migrationJdbc.update(
                "INSERT INTO user_roles (user_id, role_id, role_scope) "
                        + "SELECT ?, id, 'GLOBAL' FROM roles WHERE code = 'CUSTOMER'",
                id);
    }

    private void insertTenant(UUID id, String name, String status, UUID createdBy, UUID reviewer) {
        if (reviewer == null) {
            migrationJdbc.update(
                    "INSERT INTO tenants (id, account_name, status, created_by) VALUES (?, ?, ?, ?)",
                    id, name, status, createdBy);
            return;
        }
        migrationJdbc.update(
                "INSERT INTO tenants (id, account_name, status, reviewed_at, reviewed_by, created_by) "
                        + "VALUES (?, ?, ?, NOW(), ?, ?)",
                id, name, status, reviewer, createdBy);
    }

    private void insertMembership(UUID tenantId, UUID userId, String roleCode) {
        migrationJdbc.update(
                "INSERT INTO tenant_members (tenant_id, user_id, role_id, status, joined_at) "
                        + "VALUES (?, ?, ?, 'ACTIVE', NOW())",
                tenantId, userId, roleId(roleCode));
    }

    private void insertStore(UUID id, UUID tenantId, String slug, String status, UUID createdBy) {
        migrationJdbc.update(
                "INSERT INTO stores (id, tenant_id, display_name, slug, status, created_by) "
                        + "VALUES (?, ?, ?, ?, ?, ?)",
                id, tenantId, slug, slug, status, createdBy);
    }

    private static TenantExecutionContext context(UUID userId, UUID tenantId, TenantActorScope scope) {
        return new TenantExecutionContext(userId, tenantId, scope);
    }

    private static HikariDataSource dataSource(String username, String password, int poolSize) {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(POSTGRES.getJdbcUrl());
        config.setUsername(username);
        config.setPassword(password);
        config.setMaximumPoolSize(poolSize);
        config.setMinimumIdle(poolSize);
        config.setPoolName("tenant-rls-test-" + username);
        return new HikariDataSource(config);
    }

    private static final class AdjustableClock extends Clock {
        private Instant instant;

        private AdjustableClock(Instant instant) {
            this.instant = instant;
        }

        private void advance(Duration duration) {
            instant = instant.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("UTC");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }
}
