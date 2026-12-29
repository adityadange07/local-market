# Implementation Tickets — First 30

These tickets are intentionally scoped as independently reviewable slices. Estimates are developer hours. P0 means pilot-blocking foundation/vertical slice; P1 means needed soon after core. API DTO shapes remain subject to the approved API design. “Definition of Done” for every ticket: reviewed change, relevant tests passing, documentation/API updated as applicable, no secret/PII leakage, and acceptance evidence recorded.

## LSOS-001 — Repo foundation and contribution conventions

- **Epic:** Developer Platform. **Description:** Establish root repository conventions, branch/commit/PR guidance, ignore rules, and ownership of docs. **Business value:** Makes work reproducible and reviewable.
- **Technical requirements:** Choose formatting/lint baseline and supported tool versions; document scripts without installing dependencies. **Affected modules:** Repository/docs. **Database:** None. **API:** None. **UI:** None.
- **Implementation steps:** Add root README/contribution guide; define naming and quality gates; add safe ignore patterns; link docs. **Dependencies:** None.
- **Tests:** Validate documented commands/paths and ignore patterns; clean status contains no generated secrets. **Acceptance criteria:** A new contributor can identify project layout, workflow, and checks. **DoD:** Shared definition above plus guide reviewed.
- **Priority:** P0. **Estimate:** 8 h.

## LSOS-002 — Monorepo structure and application placeholders

- **Epic:** Developer Platform. **Description:** Create `backend/`, `web/`, `mobile/`, `infrastructure/`, `docs/`, `scripts/` layout and concise module ownership notes. **Business value:** Separates deployable concerns while enabling shared planning.
- **Technical requirements:** Keep modules independently buildable; no speculative features. **Affected modules:** Repository. **Database/API/UI:** Empty scaffolding only; no schema, endpoints, or screens.
- **Implementation steps:** Create folders/readmes; add root navigation; document ownership and generated-output locations. **Dependencies:** LSOS-001.
- **Tests:** Verify expected paths and no accidental binaries. **Acceptance criteria:** All planned areas have clear owners and can be initialized independently. **DoD:** Shared definition; structure matches architecture docs.
- **Priority:** P0. **Estimate:** 8 h.

## LSOS-003 — Local Docker Compose services

- **Epic:** Developer Platform. **Description:** Provide repeatable local PostgreSQL 16/PostGIS and Redis services. **Business value:** Gives developers production-relevant database behavior.
- **Technical requirements:** Health checks, persistent local volume, non-production credentials, private network, documented lifecycle. **Affected modules:** Infrastructure/backend. **Database:** PostgreSQL/PostGIS service only. **API/UI:** None.
- **Implementation steps:** Add Compose config; configure health checks and ports; document start/stop/reset and local-only secrets. **Dependencies:** LSOS-002.
- **Tests:** Start services, verify health and PostGIS extension, restart with volume. **Acceptance criteria:** Fresh developer can start dependencies and connect locally. **DoD:** Shared definition; no production secrets/default exposure.
- **Priority:** P0. **Estimate:** 8 h.

## LSOS-004 — CI build and static checks

- **Epic:** Developer Platform. **Description:** Add GitHub Actions baseline for changed application modules. **Business value:** Finds regressions before merge.
- **Technical requirements:** Cache safely; fail on lint/type/compile/test errors; no production secret requirement. **Affected modules:** CI and all apps. **Database/API/UI:** No schema or behavior changes.
- **Implementation steps:** Add workflow; configure Java/Node toolchains after project manifests exist; publish concise test artifacts. **Dependencies:** LSOS-002.
- **Tests:** Validate workflow syntax and run on a sample branch/PR. **Acceptance criteria:** Required checks report status and cannot pass on failing compile/lint. **DoD:** Shared definition; documented checks.
- **Priority:** P0. **Estimate:** 8 h.

## LSOS-005 — Backend Spring Boot module skeleton

- **Epic:** Backend Foundation. **Description:** Create Java 21/Spring Boot 3 application with package-by-feature structure and environment configuration. **Business value:** Establishes backend base without mixing business rules into controllers.
- **Technical requirements:** Health endpoint, profiles, centralized config, constructor injection, feature packages, no schema auto-create. **Affected modules:** Backend/common. **Database:** Connection configuration only. **API:** Health endpoint. **UI:** None.
- **Implementation steps:** Initialize build; add module packages and app entrypoint; configure health/readiness; add config validation. **Dependencies:** LSOS-002, LSOS-003.
- **Tests:** Context starts with test profile; health check responds; missing required production config fails safely. **Acceptance criteria:** Application starts locally and has no business logic in controllers. **DoD:** Shared definition; Java version fixed/documented.
- **Priority:** P0. **Estimate:** 12 h.

## LSOS-006 — Flyway baseline and PostgreSQL/PostGIS setup

- **Epic:** Backend Foundation. **Description:** Establish migration execution and schema validation behavior. **Business value:** Prevents environment-dependent schema drift.
- **Technical requirements:** Flyway owns DDL; production Hibernate validate; migration naming/order; PostGIS extension availability documented. **Affected modules:** Backend/infrastructure. **Database:** Baseline/extension bootstrap only, no speculative domain tables. **API/UI:** None.
- **Implementation steps:** Configure Flyway; add minimal baseline migration if required; disable create/update; document migration workflow. **Dependencies:** LSOS-003, LSOS-005.
- **Tests:** Migrate clean Testcontainers PostgreSQL; verify extension and Hibernate validation. **Acceptance criteria:** Repeated clean setup produces expected schema state. **DoD:** Shared definition; no auto-DDL production.
- **Priority:** P0. **Estimate:** 12 h.

## LSOS-007 — Shared API error and validation contract

- **Epic:** Backend Foundation. **Description:** Define API error envelope, validation handling, trace IDs, and generic server error mapping. **Business value:** Clients can handle failures consistently without information leaks.
- **Technical requirements:** Stable code/message/fieldErrors/traceId; no stack traces or sensitive rejected values. **Affected modules:** Backend/common. **Database:** None. **API:** Common error DTO and exception mapping. **UI:** Contract only.
- **Implementation steps:** Add DTO and handler; map validation/auth/not-found/conflict/unexpected cases; correlate logs. **Dependencies:** LSOS-005.
- **Tests:** MVC tests for status/body mapping and redaction. **Acceptance criteria:** Invalid input and unexpected failure return stable, safe responses. **DoD:** Shared definition; API docs updated.
- **Priority:** P0. **Estimate:** 8 h.

## LSOS-008 — OpenAPI configuration and API conventions

- **Epic:** Backend Foundation. **Description:** Publish versioned API documentation and security/error conventions. **Business value:** Allows web/mobile work against an explicit contract.
- **Technical requirements:** OpenAPI generation, auth schemes, DTO schemas, no entity exposure, stable `/api/v1` base. **Affected modules:** Backend/API. **Database:** None. **API:** OpenAPI endpoint/artifact. **UI:** Contract consumption guidance.
- **Implementation steps:** Configure generator; document error and pagination schemas; add CI contract artifact. **Dependencies:** LSOS-005, LSOS-007.
- **Tests:** Generate/validate OpenAPI and check representative endpoint schema. **Acceptance criteria:** API spec is accessible in dev and reproducible in CI. **DoD:** Shared definition; design doc linked.
- **Priority:** P1. **Estimate:** 8 h.

## LSOS-009 — Identity/domain migration design approval

- **Epic:** Identity and Tenancy. **Description:** Review/finalize initial identity, role, tenant, store, and RLS model before DDL. **Business value:** Avoids costly identity and tenant migration rework.
- **Technical requirements:** Decide UUID policy, scoped roles, tenant context, composite ownership, public/admin paths. **Affected modules:** Architecture/backend. **Database:** Design only. **API/UI:** Confirm auth and onboarding contracts.
- **Implementation steps:** Review DATABASE_DESIGN and SECURITY docs; capture decisions/open items; approve migration sequence and policy tests. **Dependencies:** Phase 0, LSOS-006.
- **Tests:** Model review against tenant attack cases; validate all required ownership relationships represented. **Acceptance criteria:** No unresolved decision blocks foundational tables. **DoD:** Signed decision record linked from docs.
- **Priority:** P0. **Estimate:** 8 h.

## LSOS-010 — Users, roles, permissions schema migration

- **Epic:** Identity and Tenancy. **Description:** Add identity and global RBAC core tables. **Business value:** Enables secure authentication and authorization.
- **Technical requirements:** Normalized phone, account status, role/permission keys, timestamps, constraints and indexes. **Affected modules:** Identity. **Database:** `users`, `roles`, `permissions`, `user_roles`, `role_permissions`. **API/UI:** None yet.
- **Implementation steps:** Write migration; map entities/repositories; add seed mechanism only for stable system roles. **Dependencies:** LSOS-009.
- **Tests:** PostgreSQL migration/constraints/repository tests; duplicate normalized phone rejected. **Acceptance criteria:** Identity/RBAC schema migrates cleanly and enforces unique grants. **DoD:** Shared definition; migration forward-only.
- **Priority:** P0. **Estimate:** 12 h.

## LSOS-011 — Tenants, memberships, and stores schema migration

- **Epic:** Identity and Tenancy. **Description:** Add shop tenant, membership, and store ownership model. **Business value:** Establishes the shop as the MVP isolation boundary.
- **Technical requirements:** One store per tenant in MVP; tenant/user membership unique; composite ownership keys. **Affected modules:** Tenancy/shops. **Database:** `tenants`, `tenant_members`, `stores`. **API/UI:** None.
- **Implementation steps:** Add ordered migration; map relationships; add repository ownership methods. **Dependencies:** LSOS-010.
- **Tests:** FK/unique constraints and tenant/store relationship tests. **Acceptance criteria:** A user can belong to tenant and each tenant has at most one MVP store. **DoD:** Shared definition; design contract aligned.
- **Priority:** P0. **Estimate:** 12 h.

## LSOS-012 — Tenant context and RLS enforcement foundation

- **Epic:** Identity and Tenancy. **Description:** Set transaction-local tenant context and enforce RLS for tenant tables. **Business value:** Prevents cross-shop data exposure.
- **Technical requirements:** Context derived from authenticated active membership; transaction-local setting; safe pool cleanup; explicit admin policy. **Affected modules:** Tenancy/security. **Database:** RLS policies for initial tenant tables. **API:** Request context integration. **UI:** None.
- **Implementation steps:** Add tenant resolver/filter; set context in transaction; configure DB roles/policies; document job/admin access. **Dependencies:** LSOS-011.
- **Tests:** Correct tenant sees own rows; wrong/missing context denied; rollback/pool reuse does not leak context. **Acceptance criteria:** RLS works with app role and normal requests. **DoD:** Shared definition; threat test evidence.
- **Priority:** P0. **Estimate:** 16 h.

## LSOS-013 — Tenant isolation integration test fixtures

- **Epic:** Identity and Tenancy. **Description:** Create reusable multi-tenant Testcontainers fixtures and adversarial API tests. **Business value:** Makes isolation a regression gate.
- **Technical requirements:** Real PostgreSQL/RLS, tenant A/B, customer/seller/admin principals. **Affected modules:** Test infrastructure/security. **Database/API/UI:** Test-only.
- **Implementation steps:** Add builders/fixtures; seed independent tenants; cover direct ID and membership cases; wire CI. **Dependencies:** LSOS-012.
- **Tests:** Cross-tenant reads/writes, customer ownership, admin audit, pooled connection reuse. **Acceptance criteria:** Tests fail on a deliberately bypassed ownership/RLS check. **DoD:** Shared definition; no real PII.
- **Priority:** P0. **Estimate:** 12 h.

## LSOS-014 — OTP provider interface and secure OTP storage

- **Epic:** Identity and Tenancy. **Description:** Create SMS provider port and secure short-lived OTP challenge persistence. **Business value:** Supports Indian SMS vendor selection without coupling login domain to vendor.
- **Technical requirements:** Hash OTP with server secret, purpose/expiry/attempt state, provider abstraction, secrets externalized. **Affected modules:** Identity/notifications. **Database:** OTP challenge table/fields finalized with retention. **API/UI:** Internal provider contract only.
- **Implementation steps:** Define port and fake provider; implement challenge service; store keyed hash; configure expiry and clock. **Dependencies:** LSOS-010.
- **Tests:** Hash verification, expiry, single use, provider failure and no plaintext persistence/logging. **Acceptance criteria:** OTP cannot be recovered from DB/logs; provider can be swapped. **DoD:** Shared definition; vendor remains configurable.
- **Priority:** P0. **Estimate:** 12 h.

## LSOS-015 — OTP request/verify endpoints and throttling

- **Epic:** Identity and Tenancy. **Description:** Expose OTP request/verify flow with abuse controls and safe account creation policy. **Business value:** Enables customer/seller login.
- **Technical requirements:** Phone normalization, purpose binding, generic responses, resend/per-phone/IP/device limits, atomic single-use. **Affected modules:** Identity/API. **Database:** Challenge status/attempt fields. **API:** `POST /auth/otp/request`, `POST /auth/otp/verify`. **UI:** Auth contract.
- **Implementation steps:** Add DTOs/validation; connect provider port; implement limits and success user resolution; document abuse metrics. **Dependencies:** LSOS-014.
- **Tests:** valid/invalid/expired/replay, throttling, provider outage, enumeration-safe response. **Acceptance criteria:** OTP login succeeds once and cannot be brute-forced/replayed under configured policy. **DoD:** Shared definition; rate limits observable.
- **Priority:** P0. **Estimate:** 16 h.

## LSOS-016 — JWT access and rotating refresh sessions

- **Epic:** Identity and Tenancy. **Description:** Issue access tokens and maintain revocable refresh-token families. **Business value:** Provides persistent secure sessions across clients.
- **Technical requirements:** JWT issuer/audience/expiry; hashed refresh secrets; rotation/reuse detection; web/mobile storage contract. **Affected modules:** Identity/security. **Database:** Refresh session/token family table. **API:** refresh/revoke endpoints. **UI:** Auth lifecycle contract.
- **Implementation steps:** Add signing config; persist hash/family; implement refresh rotation and logout/device revocation; document clients. **Dependencies:** LSOS-015.
- **Tests:** expiration, refresh rotation, replay revocation, logout, malformed token. **Acceptance criteria:** Reused refresh token revokes family; access token claims are minimal. **DoD:** Shared definition; keys never committed.
- **Priority:** P0. **Estimate:** 16 h.

## LSOS-017 — Role and permission authorization policies

- **Epic:** Identity and Tenancy. **Description:** Add deny-by-default permission evaluation for customer, seller, and admin actions. **Business value:** Restricts privileged operations to authorized actors.
- **Technical requirements:** Route and service checks; tenant membership role; admin permission keys; no authority from client fields. **Affected modules:** Identity/security/all API. **Database:** Role grants/seed definitions. **API:** Security annotations/policies. **UI:** Role-aware navigation contract.
- **Implementation steps:** Define initial role matrix; implement authorization service; protect sample endpoints; document permission additions. **Dependencies:** LSOS-010, LSOS-016.
- **Tests:** Each role permitted/denied; disabled membership; service method direct invocation denial. **Acceptance criteria:** Unmapped endpoints/actions are inaccessible by default. **DoD:** Shared definition; matrix documented.
- **Priority:** P0. **Estimate:** 12 h.

Status: **Implemented**. Spring method security and a database-backed `PermissionAuthorization` evaluator are in place for global and active tenant grants. The device-session revocation route and service both require the customer device permission; service user identity comes from the authenticated security context. Automated tests cover permitted/denied global and tenant grants and suspended membership.

## LSOS-018 — Admin MFA flow

- **Epic:** Identity and Tenancy. **Description:** Require second factor for admin sessions and sensitive changes. **Business value:** Reduces impact of compromised admin credentials.
- **Technical requirements:** MFA enrollment/recovery policy decision, challenge expiry, rate limit, step-up verification; avoid logging secrets. **Affected modules:** Identity/admin. **Database:** MFA credential/recovery metadata protected. **API:** Admin MFA endpoints. **UI:** Admin enrollment/login challenge.
- **Implementation steps:** Select TOTP or equivalent; implement enrollment/verification; gate admin authorization until verified; add recovery procedure. **Dependencies:** LSOS-016, LSOS-017.
- **Tests:** valid/invalid/expired/replay, non-MFA token denied admin route, recovery audit. **Acceptance criteria:** Admin functions unavailable until MFA complete. **DoD:** Shared definition; operator recovery documented.
- **Priority:** P1. **Estimate:** 16 h.

Status: **Implemented**. MVP uses encrypted TOTP seeds, database-enforced step replay prevention, ten hashed one-time recovery codes, and a restricted MFA event log. Elevated admin access is represented by a five-minute step-up JWT and checked through `PermissionAuthorization.hasAdminPermission`.

## LSOS-019 — Audit event model and sensitive-action logging

- **Epic:** Identity and Tenancy. **Description:** Record actor, scope, action, object, time, correlation, and redacted change summary. **Business value:** Supports accountability and incident response.
- **Technical requirements:** Append-only insert path, access control, PII redaction, transaction policy defined per action. **Affected modules:** Audit/common/admin. **Database:** `audit_logs`. **API:** Admin audit read contract later. **UI:** None.
- **Implementation steps:** Add schema/service; define event catalog; instrument approval/payment/role mutations as they arrive. **Dependencies:** LSOS-010, LSOS-017.
- **Tests:** required actions emit one event; no secret fields; unauthorized read blocked. **Acceptance criteria:** Sensitive mutation is traceable to actor and tenant. **DoD:** Shared definition; retention owner noted.
- **Priority:** P1. **Estimate:** 12 h.

Status: **Implemented**. V9 adds forced-RLS, append-only audit storage; `AuditEventService` records the current actor and correlation ID in the business transaction, `AuditRedactor` bounds and sanitizes JSON summaries, and audit reads require an MFA-verified platform permission. MFA lifecycle actions now emit shared audit records. Future approval/payment/order/team mutations will call this service as those modules are implemented.

## LSOS-020 — Seller onboarding and shop approval APIs

- **Epic:** Shop Operations. **Description:** Let seller apply and admin approve/reject with recorded reason. **Business value:** Brings pilot shops onto a controlled marketplace.
- **Technical requirements:** Application status state machine; duplicate/application rules; approval permission and audit. **Affected modules:** Shops/tenancy/admin. **Database:** Application/status/review metadata. **API:** Seller application; admin review endpoints. **UI:** Seller status/admin queue contract.
- **Implementation steps:** Add domain/service/repository; define transition rules; expose DTOs; audit decisions. **Dependencies:** LSOS-011, LSOS-017, LSOS-019.
- **Tests:** valid transitions, unauthorized review, duplicate application, unpublished before approval. **Acceptance criteria:** Approved shop may proceed; rejected shop remains non-public with reason. **DoD:** Shared definition; API docs/tests updated.
- **Priority:** P0. **Estimate:** 20 h.

Status: **Implemented**. Seller submission atomically creates the tenant, draft store, and owner membership; it transitions to pending review. Admin review is MFA/permission gated, records rejection reasons, audits the decision, and rejects stale/repeated transitions. Tests cover private pending state, approval without publication, and rejection behavior.

## LSOS-021 — Store profile, address, hours, and fulfillment APIs

- **Epic:** Shop Operations. **Description:** Manage public shop profile and seller-defined pickup/delivery availability. **Business value:** Gives customers accurate local shop information and fulfilment choices.
- **Technical requirements:** Tenant-owned profile; normalized public slug; PostGIS point/address separation; hours/fulfilment validation. **Affected modules:** Shops/marketplace. **Database:** Store address, hours, fulfillment settings; geography index. **API:** Seller store CRUD and public summary. **UI:** Seller setup/storefront contract.
- **Implementation steps:** Add migrations/entities; ownership-checked services; validate hours and coordinates; expose DTOs. **Dependencies:** LSOS-020.
- **Tests:** slug uniqueness, geo constraints, tenant denial, public visibility state. **Acceptance criteria:** Seller config is scoped and public only after approval/publish. **DoD:** Shared definition; migration and OpenAPI reviewed.
- **Priority:** P0. **Estimate:** 16 h.

Status: **Implemented**. V11 adds tenant-owned address, schedule, and fulfillment tables with PostGIS indexing and RLS. Seller APIs resolve active tenant permissions before entering tenant context; public storefront reads require approved and published state. Publishing validates the complete weekly schedule and fulfillment configuration.

## LSOS-022 — Category and product schema/API

- **Epic:** Catalogue. **Description:** Let sellers create and manage categorized products and prices. **Business value:** Establishes the offer catalog customers browse.
- **Technical requirements:** DTO-only, active/public state, currency/minor units, tenant-scoped SKU, price validation. **Affected modules:** Catalog/shops. **Database:** `categories`, `products`; product ownership constraints. **API:** Seller product/category assignment CRUD; public DTO groundwork. **UI:** Seller catalogue contract.
- **Implementation steps:** Finalize category policy; add migrations/entities; implement service/repository/controller; add filters/pagination. **Dependencies:** LSOS-011, LSOS-021.
- **Tests:** tenant SKU uniqueness, price validation, hidden product public denial, tenant access. **Acceptance criteria:** Seller can create/update/archive own product and assign active category. **DoD:** Shared definition; OpenAPI and tests.
- **Priority:** P0. **Estimate:** 24 h.

## LSOS-023 — Variants, inventory, and stock movements

- **Epic:** Catalogue. **Description:** Track sellable variants, available quantity, and attributable adjustments. **Business value:** Reduces unavailable orders and gives sellers stock accountability.
- **Technical requirements:** Transactional stock changes; nonnegative invariant; immutable movement history; checkout concurrency design. **Affected modules:** Catalog/inventory/orders. **Database:** `product_variants`, `inventory`, `stock_movements`. **API:** Seller adjustment and availability endpoints. **UI:** Variant/stock editor contract.
- **Implementation steps:** Decide reservation/decrement semantics; add schema and constraints; implement adjustment service with actor/reason; expose APIs. **Dependencies:** LSOS-022.
- **Tests:** concurrent adjustment, underflow prevention, tenant isolation, movement audit completeness. **Acceptance criteria:** Every stock change has one attributable movement and quantity remains valid. **DoD:** Shared definition; concurrency strategy documented.
- **Priority:** P0. **Estimate:** 24 h.

## LSOS-024 — Secure product image upload flow

- **Epic:** Catalogue. **Description:** Upload and associate product media using storage adapter. **Business value:** Makes storefront catalogue useful and trustworthy.
- **Technical requirements:** File type/signature/size checks, generated keys, authorization, public/private separation, malware scan capability. **Affected modules:** Files/catalog. **Database:** `product_images` metadata. **API:** Presigned/direct upload flow selected in design. **UI:** Seller image upload state.
- **Implementation steps:** Choose initial object storage adapter; implement upload policy and metadata; link to product; add cleanup for abandoned uploads. **Dependencies:** LSOS-022.
- **Tests:** spoofed MIME/extension, oversize, unauthorized tenant, inaccessible private object. **Acceptance criteria:** Only valid authorized media can be attached and public serving follows publish state. **DoD:** Shared definition; storage credentials protected.
- **Priority:** P1. **Estimate:** 16 h.

## LSOS-025 — Marketplace search and nearby shop APIs

- **Epic:** Marketplace. **Description:** Expose bounded search and geospatial discovery for approved shops/products. **Business value:** Connects local customers to relevant shops.
- **Technical requirements:** PostGIS radius/distance; allowlisted filters, deterministic pagination, published/active predicates. **Affected modules:** Marketplace/shops/catalog. **Database:** GiST and query indexes. **API:** `/marketplace/shops/nearby`, shops/products search. **UI:** Discovery/search contract.
- **Implementation steps:** Implement repository queries; set radius/page limits; return distance and summary DTO; capture query metrics. **Dependencies:** LSOS-021, LSOS-022.
- **Tests:** radius boundary, ordering, inactive visibility, pagination, query plan on pilot data. **Acceptance criteria:** Results are limited to approved/published entities and bounded by request limits. **DoD:** Shared definition; performance baseline recorded.
- **Priority:** P0. **Estimate:** 20 h.

## LSOS-026 — Customer address, cart, and cart item APIs

- **Epic:** Checkout. **Description:** Let customers maintain owned addresses and a cart scoped to one shop. **Business value:** Prepares a safe checkout journey.
- **Technical requirements:** Address ownership, active cart/shop rule, cart revalidation, product/variant scope. **Affected modules:** Customer/cart/catalog. **Database:** `customer_addresses`, `carts`, `cart_items`. **API:** Customer address CRUD and cart read/update. **UI:** Web/mobile cart contract.
- **Implementation steps:** Define one-active-cart policy; add migrations/services; enforce same-shop items; expose DTOs. **Dependencies:** LSOS-015, LSOS-022.
- **Tests:** forged address, mixed shop add, inactive item, quantity bounds, tenant/shop mismatch. **Acceptance criteria:** Cart cannot contain more than one shop and only customer can mutate it. **DoD:** Shared definition; cart policy documented.
- **Priority:** P0. **Estimate:** 20 h.

## LSOS-027 — Single-shop checkout and inventory-safe order creation

- **Epic:** Orders. **Description:** Convert a valid cart to an order with payment choice and stock consistency. **Business value:** Core marketplace transaction without platform fund custody.
- **Technical requirements:** Transactional price/stock/address/fulfillment revalidation; idempotency; order item snapshots; UPI/COD records; seller receives payment directly. **Affected modules:** Orders/inventory/customer. **Database:** Orders/items/payment record/status initial row. **API:** `POST /customer/checkout`. **UI:** Checkout/receipt contracts.
- **Implementation steps:** Resolve stock reservation/decrement and cancellation policy; implement transaction and unique idempotency key; return seller payment instructions when UPI. **Dependencies:** LSOS-023, LSOS-026.
- **Tests:** final-unit concurrency, stale price, retry, invalid address, UPI/COD, mixed shop, failure rollback. **Acceptance criteria:** At most one order reserves each available unit; retry returns same result; platform never collects order funds. **DoD:** Shared definition; load/concurrency evidence.
- **Priority:** P0. **Estimate:** 28 h.

## LSOS-028 — Seller order management and status history

- **Epic:** Orders. **Description:** Let seller view own orders and move through approved order statuses. **Business value:** Enables seller-managed fulfilment and customer tracking.
- **Technical requirements:** State machine, optimistic concurrency, actor/time history, delivery/pickup fields. **Affected modules:** Orders/seller/notifications. **Database:** `order_status_history`, order status/version. **API:** Seller list/detail/status update; customer history/detail. **UI:** Seller order queue/detail and customer tracking.
- **Implementation steps:** Agree status/cancel policy; implement transitions/ownership; emit notification event; paginate results. **Dependencies:** LSOS-027.
- **Tests:** illegal/duplicate/concurrent transitions, cross-tenant read/update, history append-only. **Acceptance criteria:** Seller can update only own order; customer sees current state/history. **DoD:** Shared definition; transitions documented.
- **Priority:** P0. **Estimate:** 20 h.

## LSOS-029 — Subscription plans and invoice domain/API

- **Epic:** Subscription Billing. **Description:** Create configurable plans, tenant subscriptions, and immutable invoices. **Business value:** Establishes platform recurring revenue records.
- **Technical requirements:** Monthly/annual intervals; currency/minor units; lifecycle state and policy; immutable invoice snapshots; no customer order coupling. **Affected modules:** Subscriptions/tenancy/admin. **Database:** Plans, subscriptions, invoices. **API:** Plan list/current subscription/invoice endpoints. **UI:** Seller billing/admin plan contracts.
- **Implementation steps:** Resolve plan versioning and grace behavior; add schema/services; generate invoice number/snapshot; expose scoped APIs. **Dependencies:** LSOS-011, LSOS-017, LSOS-019.
- **Tests:** tenant scoping, price snapshot immutability, plan changes, duplicate current subscription policy. **Acceptance criteria:** Admin configures plans and tenant sees its subscription/invoices only. **DoD:** Shared definition; open billing decisions tracked.
- **Priority:** P0. **Estimate:** 20 h.

## LSOS-030 — Razorpay and manual subscription payment verification

- **Epic:** Subscription Billing. **Description:** Accept gateway events and manually verified offline subscription payments. **Business value:** Supports chosen payment options while preserving payment integrity.
- **Technical requirements:** Signature on raw webhook, durable event inbox, event dedup/retries, provider idempotency, amount/currency check, admin verification and audit. **Affected modules:** Subscriptions/payments/admin. **Database:** Payment attempts and webhook events. **API:** Razorpay webhook, manual payment submission/verification. **UI:** Seller payment status/admin verification.
- **Implementation steps:** Integrate Razorpay adapter/test mode; persist/verify/process events; create manual pending record and admin action; add reconciliation state. **Dependencies:** LSOS-029.
- **Tests:** invalid/duplicate/out-of-order webhook, retry after crash, redirect-only rejection, manual pending/admin verify, amount mismatch. **Acceptance criteria:** Only signature-verified gateway event or admin-verified manual receipt activates; replay is harmless. **DoD:** Shared definition; credentials secret-managed; audit trail reviewed.
- **Priority:** P0. **Estimate:** 24 h.

## Dependency map and parallelization

Primary chain: `001 → 002 → 003/005 → 006 → 007/008 → 009 → 010 → 011 → 012 → 013`; then `014 → 015 → 016 → 017 → 020 → 021 → 022 → 023 → 025`; checkout chain `015 + 022 → 026 → 027 → 028`; billing chain `017 + 011 → 019/029 → 030`.

After DTOs are agreed, web/mobile shells and design components can progress alongside backend tickets; these first 30 tickets focus primarily on platform and vertical-slice APIs. `018` may proceed after session/RBAC foundations. `024` can proceed alongside inventory once product ownership is stable. Keep shared migrations, tenant/auth, checkout, and subscription state transitions serialized. Subsequent tickets cover notification delivery, dashboards, full Android journeys, E2E, security/performance, deployment, and pilot operations as laid out in `DEVELOPMENT_PHASES.md`.
# LSOS-022 status

**Implemented:** V12 category/product schema and seed data, tenant-isolated seller product CRUD and lifecycle APIs, active category and public storefront product reads, DTO validation, security route configuration, and PostGIS-backed tenant RLS integration coverage. Focused backend suite passed on 2026-11-03.

# LSOS-023 status

**Implemented:** V13 adds tenant-scoped variants, per-variant nonnegative inventory, and immutable attributable stock movements. Seller APIs create/list variants, read balances/history, and make reasoned stock adjustments. Adjustments use `SELECT ... FOR UPDATE` and update balance plus movement atomically; underflow and integer overflow are rejected. Checkout reservations/decrements remain in LSOS-027. PostGIS integration coverage verifies initial zero stock, adjustment history, underflow rollback, and cross-tenant denial.

# LSOS-024 status

**Implemented:** V14 adds tenant-scoped product-image metadata with generated UUID object keys, content signature/type, size, SHA-256, scan state, ordering, and creator. Direct multipart uploads are limited to 5 MiB and JPEG/PNG/WebP signatures. Storage is behind `FileStorage` with a path-constrained local adapter; the scanner is pluggable and defaults to `PENDING_SCAN`. Public bytes require a clean scan and approved/published shop/product state under RLS. Integration and unit tests cover media visibility, signature rejection, oversize files, and tenant denial. Production requires object-storage and scanner adapters before public activation.

# LSOS-025 status

**Implemented:** Public nearby shop discovery uses PostGIS `ST_DWithin` and distance ordering; shop and product search support escaped substring queries, optional city/category filters, bounded pagination, deterministic ordering, and approved/published visibility predicates. Integration coverage verifies distance ordering/bounds, city and text filters, and exclusion of archived products. The GiST location index is reused; full-text indexes/cache are deferred pending a pilot-data query-plan baseline.

# LSOS-026 status

**Implemented:** V15 adds customer-owned soft-deletable addresses with optional coordinates and a unique active default, plus RLS-protected one-active-shop carts and cart items. V16 exposes active variants only for public products. Customer APIs manage addresses and a single-shop cart; quantities are bounded, tenant/product/variant ownership is enforced, shop switching returns `409`, prices are read live, and cart/address mutations serialize per customer. PostGIS integration coverage exercises address ownership/defaults, active variant discovery, cart price totals, quantity changes, single-shop enforcement, and clearing.

# LSOS-027 status

**Implemented:** V17 adds idempotent single-shop orders, immutable item/address snapshots, UPI Direct/COD records, initial status history, seller UPI settings, and stock reservations. Checkout revalidates shop/product/variant/price/fulfillment/address/minimum order, locks inventory rows, reserves all quantities, creates the order/payment/history records, and marks the cart ordered in one transaction. UPI instructions are shop-directed; database constraints prohibit platform collection.

**Implemented:** LSOS-028 adds seller order queues, detail and status transition APIs plus customer order history/detail. Forced RLS scopes reads and updates; persisted permissions gate seller actions; optimistic versions reject stale updates. Rejection releases reservations and completion consumes stock with immutable sale movements. Cancellation is deliberately unavailable until the customer/seller policy is decided. Automated tests were not run in this continuation.

**Implemented:** LSOS-029 adds versioned monthly/annual INR subscription plans, tenant pending subscriptions, immutable invoice snapshots, admin plan management, tenant subscription/invoice reads, and MFA-gated admin invoice review. Subscription creation remains `PENDING_PAYMENT`; LSOS-030 will activate only after verified payment. GST treatment, plan upgrade/downgrade timing, and cancellation/refund policy remain open decisions. Tests were not run in this continuation.

**Implemented:** LSOS-030 adds server-created Razorpay orders, idempotent manual transfer reports, MFA-gated manual verification with audit, raw-body HMAC webhook verification, deduplicated sanitized webhook records, amount/currency checks, and activation only after capture or manual approval. Failed webhook records are available to authorized admins. Backend compile passed with tests skipped; automated payment/webhook tests were not run.

## LSOS-031 — In-app notifications and device registrations

- **Epic:** Notifications. **Description:** Add tenant/user inboxes, source-event notifications, device registration, and a transactional push outbox. **Business value:** Keeps customers and sellers informed without coupling order or billing transactions to a delivery provider.
- **Technical requirements:** Immutable notification content; one-way read state; tenant/customer RLS; idempotent outbox; AES-GCM encrypted device token at rest; API never returns raw device tokens. **Affected modules:** Notifications/orders/subscriptions/customer. **Database:** `notifications`, `notification_outbox`, `device_tokens`. **API:** Customer/seller inbox and read; customer device register/revoke.
- **Implementation steps:** Add schema/RLS; add inbox and encrypted device APIs; enqueue order/subscription events transactionally; document dispatch worker boundary. **Dependencies:** LSOS-012, LSOS-027, LSOS-028, LSOS-030.
- **Tests:** RLS owner/tenant isolation, read idempotency, outbox atomicity/deduplication, AES-GCM/hash storage, invalid tokens, rollback on notification failure. **Acceptance criteria:** Orders and payment activation create one inbox/outbox event atomically; users see only own notifications; token values never persist in plaintext. **Definition of Done:** Migration/API/docs complete; tests and provider delivery are tracked separately.
- **Priority:** P0. **Estimated hours:** 16.

**Implemented:** V21 adds user/tenant notification inboxes, transactional outbox records, AES-GCM-protected Expo device token registration/revocation, and order/subscription event integration. In-app routes are available. Outbox dispatch/retry and Expo receipt reconciliation remain LSOS-032.

## LSOS-032 — Push delivery worker and Expo receipt reconciliation

- **Epic:** Notifications. **Description:** Deliver queued outbox messages to active Expo devices with bounded retries and receipt cleanup. **Business value:** Enables timely mobile order/subscription updates.
- **Technical requirements:** `FOR UPDATE SKIP LOCKED` claiming, decrypt only at send boundary, batched provider calls, exponential backoff, invalid-token deactivation, privacy-safe logs, metrics. **Affected modules:** Notifications/mobile/operations. **Database:** Outbox delivery state/attempts and provider receipts if needed. **API/UI:** No public mutation; operational metrics and mobile push handling.
- **Implementation steps:** Define provider adapter/configuration; add scheduled worker; send push payloads; process receipts and token invalidation; configure retention/alerts. **Dependencies:** LSOS-031.
- **Tests:** concurrent workers, provider timeout/rate limit, retry/dead-letter, invalid token, duplicate send, no plaintext token logs. **Acceptance criteria:** Delivery is retryable and idempotent, with terminal provider errors deactivating invalid devices. **Priority:** P1. **Estimated hours:** 20.

**Implemented:** V22 adds expiring delivery leases, bounded retry/dead states, and Expo receipt records. The scheduled worker claims rows with `SKIP LOCKED`, decrypts tokens only at send time, batches Expo requests, retries transport/rate-limit failures with backoff, reconciles receipts, and deactivates unregistered devices. Delivery is at-least-once; clients receive the stable notification ID to deduplicate. Backend compile passed with tests skipped; automated provider/worker tests were not run.

## LSOS-033 — Seller web foundation and operations workspace

- **Epic:** Seller Web. **Description:** Create the React/TypeScript/Vite/Material UI seller application and connect seller authentication, shop onboarding, order operations, and subscription billing to existing APIs. **Business value:** Gives pilot shops one responsive workspace to manage orders and platform billing.
- **Technical requirements:** Typed API DTOs; OTP login and refresh rotation; tab-scoped session storage; tenant selection from seller applications; server-enforced authorization; order queue pagination/filtering and optimistic status transitions; Razorpay checkout with server-created orders; payment attempt recovery.
- **Affected modules:** `web/`, seller order and subscription APIs. **Database:** V23 enforces one creating/pending/authorized payment attempt per invoice. **API:** Seller applications, orders, subscription plans/current/invoices, payment attempt status, Razorpay order, and manual reference routes. **UI:** Login, onboarding, order queue/detail, billing.
- **Implementation steps:** Initialize web shell and theme; add typed auth/API client; build onboarding and tenant selection; connect order queue and status transitions; add plans/invoices and payment recovery; document local setup.
- **Dependencies:** LSOS-020, LSOS-028, LSOS-030.
- **Tests:** Build/typecheck once dependencies are available; component tests for OTP/errors and order state; API integration for tenant switching and status transitions; payment retry, manual pending lock, and duplicate invoice attempt cases.
- **Acceptance criteria:** A seller can authenticate, apply for a shop, select an owned shop, inspect and transition its orders, select a subscription, and continue a pending Razorpay checkout or see a pending manual report. Cross-tenant access remains denied by the API.
- **Definition of Done:** UI and API contract documented, no secrets in the bundle, responsive loading/empty/error states, relevant checks pass.
- **Priority:** P0. **Estimated hours:** 32.

**Implemented:** Responsive seller workspace now includes OTP auth, shop onboarding/selection, order queue/detail/status history, subscription plans/invoices, and Razorpay/manual payment handling. V23 adds invoice-scoped pending-attempt uniqueness and a read endpoint; Razorpay resumes the existing provider order and manual reports remain pending until admin verification. Frontend dependencies were not installed and the web build was not run in this continuation.

## LSOS-034 — Seller catalogue and inventory workspace

- **Epic:** Seller Web and Catalogue. **Description:** Connect the seller workspace to existing product, category, variant, and inventory APIs. **Business value:** Lets pilot shops maintain their own published product catalogue and stock.
- **Technical requirements:** Tenant-scoped typed API integration; product draft create/edit/publish/archive; category selection; variant creation; stock adjustment reason and signed quantity delta; recent movement visibility; INR minor-unit conversion; loading, empty, and error states.
- **Affected modules:** `web/` seller dashboard, catalogue and inventory APIs. **Database:** No change; uses V12–V13 schema. **API:** Existing seller products, category list, variant, inventory, adjustment, and stock-movement endpoints. **UI:** Catalogue table, product form, variant/inventory drawer.
- **Implementation steps:** Add DTO contracts; build product list and form; wire publish/archive actions; add variant form; display available/reserved stock and recent movements; submit auditable quantity adjustments; add dashboard navigation.
- **Dependencies:** LSOS-022, LSOS-023, LSOS-033.
- **Tests:** Typecheck/build when dependencies are available; API integration for tenant scoping and product validation; UI cases for empty category/product lists, stock below reservations, and successful adjustments.
- **Acceptance criteria:** A seller can create/edit a draft, publish or archive products, create a variant, inspect stock, and adjust stock with a reason; API permissions and database constraints remain authoritative.
- **Definition of Done:** Typed contracts match backend DTOs, no JPA/API entity leakage, responsive error/loading/empty states, docs updated, relevant checks pass.
- **Priority:** P0. **Estimated hours:** 24.

**Implemented:** Seller navigation now includes a catalogue page for product CRUD lifecycle actions, category selection, variant creation, inventory levels, adjustment reason capture, and recent stock movements. The page uses existing tenant-scoped APIs and V12–V13 database constraints. Web dependencies are not installed; the frontend build was not run.

## LSOS-035 — Seller store profile and fulfillment settings

- **Epic:** Seller Web and Shop Operations. **Description:** Connect seller settings UI to the existing store profile, address, hours, fulfillment, payment settings, and publish APIs. **Business value:** Lets approved pilot shops complete public storefront and seller-managed fulfillment setup.
- **Technical requirements:** Typed tenant-scoped DTOs; profile/slug validation; address and PostGIS coordinates; exactly seven ISO weekdays with same-day hours; IANA timezone; delivery radius and minimum-order validation; shop-controlled pickup/delivery; direct-to-shop UPI details; publish only after admin approval and required setup.
- **Affected modules:** `web/` seller dashboard and shops APIs. **Database:** No change; uses V11 store tables. **API:** Existing store profile, address, fulfillment, hours, payment settings, and publish routes. **UI:** Store settings tabs for profile, address, fulfillment, opening hours, and UPI.
- **Implementation steps:** Add store DTOs; build load/save flows per settings section; provide validation and feedback; gate publish on approval/completion and confirm before publication; add navigation and documentation.
- **Dependencies:** LSOS-020, LSOS-021, LSOS-033.
- **Tests:** Frontend typecheck/build when dependencies are available; API integration for slug collision, invalid coordinates/time windows/radius, unapproved publish, and incomplete publish; UI loading/validation/error cases.
- **Acceptance criteria:** Seller can update each section, maintain exactly seven hours entries, configure seller-run delivery/pickup and UPI Direct, and publish an approved shop only after address, fulfillment, and hours are complete.
- **Definition of Done:** Contracts match backend, tenant ownership remains server enforced, publish visibility is clearly confirmed, validation/error states and docs are complete.
- **Priority:** P0. **Estimated hours:** 20.

**Implemented:** Store settings now cover public profile, address/location, fulfillment, weekly hours, direct UPI details, and guarded shop publication using the existing seller APIs. Publishing is disabled until approval and required settings are complete and requires confirmation. Frontend dependencies remain uninstalled; web build was not run.

## LSOS-036 — Seller product image management

- **Epic:** Seller Web and Catalogue. **Description:** Connect product image list/upload/delete APIs to the seller catalogue drawer. **Business value:** Gives shops a way to add inspected product photos to their public catalogue.
- **Technical requirements:** Multipart upload without a manually set content type; browser-side 5 MiB guard; JPEG/PNG/WebP selection; backend signature verification and malware scan remain authoritative; show scan status; render public image bytes only for clean images on published products; tenant-scoped deletion.
- **Affected modules:** `web/` API client/catalogue, image API and storage adapter. **Database:** No change; uses V14 `product_images`. **API:** Seller image list/upload/delete and public clean image download. **UI:** Image status list, upload action, published image preview, confirmed delete.
- **Implementation steps:** Extend API client multipart and empty response handling; add image DTO; load image metadata with product details; add upload validation and progress/busy state; render clean published images; add confirmed deletion and safety status copy.
- **Dependencies:** LSOS-024, LSOS-033, LSOS-034.
- **Tests:** Typecheck/build when dependencies are available; API coverage for spoofed MIME, oversize and rejected scan; UI cases for pending scan, clean/published preview, upload errors, and deletion.
- **Acceptance criteria:** Seller can upload supported images under 5 MiB, see scan status, and delete owned images; no image is publicly fetched from seller UI unless it is clean and product/store are public.
- **Definition of Done:** Multipart boundary is browser-generated, server-side validation remains authoritative, storage keys never reach the UI, docs updated, relevant checks pass.
- **Priority:** P1. **Estimated hours:** 12.

**Implemented:** Seller product details now list scan statuses, accept JPEG/PNG/WebP uploads up to 5 MiB, show clean public thumbnails for published products, and confirm image deletion. The typed client now supports multipart requests and empty success bodies. Scanner status remains visible because unscanned files are not public. Frontend build was not run; web dependencies remain uninstalled.

## LSOS-037 — Public marketplace discovery and shop storefront

- **Epic:** Customer Marketplace. **Description:** Add public marketplace search/discovery and shareable shop storefront routes to the web application. **Business value:** Makes approved Nagpur shops and their published products discoverable without customer sign-in.
- **Technical requirements:** Public API DTOs only; nearby radius and pagination bounds; explicit browser location opt-in with Nagpur center fallback; shop/product search with city/category filters; URL-safe `/shop/{slug}` route; storefront hours/address/fulfillment; product variant prices; no stock counts or tenant-only data.
- **Affected modules:** `web/` routing and marketplace pages; existing public marketplace APIs. **Database:** No change. **API:** Nearby, shop search, product search, categories, public storefront, published products, public variants. **UI:** Discovery home, search results, public shop page, product options dialog.
- **Implementation steps:** Add public DTOs; route root and `/shop/{slug}` separately from `/seller`; build nearby/search views; build store header and product catalogue; add product variant detail and direct share links; document routes.
- **Dependencies:** LSOS-021, LSOS-022, LSOS-025, LSOS-033.
- **Tests:** Typecheck/build when dependencies are available; API-backed cases for empty results, pagination, category/search filters, missing/unpublished shop, public data visibility; UI cases for geolocation denial and responsive layouts.
- **Acceptance criteria:** Visitor can discover nearby shops, search shops/products, open a shareable storefront, filter products, and inspect options and fulfillment details; APIs expose only approved/published marketplace data.
- **Definition of Done:** No private seller data or inventory counts in public UI, clear loading/empty/error states, route fallback works when opened directly, docs updated, relevant checks pass.
- **Priority:** P0. **Estimated hours:** 28.

**Implemented:** Root web route now shows a Nagpur-centric nearby marketplace with optional location, shop/product search, and categories. `/shop/{slug}` renders the public storefront, products, hours, fulfillment details, and product variant prices. Seller workspace remains at `/seller`. Customer authentication and checkout are not included in this read-only discovery slice; frontend build was not run because dependencies are not installed.

## LSOS-038 — Customer web sign-in, cart, checkout, and order tracking

- **Epic:** Customer Ordering. **Description:** Connect public shop product choices to customer OTP sign-in, one-shop cart, customer-owned addresses, checkout, and order history. **Business value:** Completes an end-to-end web ordering path while preserving direct-to-shop payment and seller-managed fulfillment.
- **Technical requirements:** `CUSTOMER_LOGIN` OTP; customer session on protected routes; validated local return paths; one-shop cart; item quantity bounds; customer address ownership; delivery/pickup based on store settings; UPI Direct/COD; checkout idempotency key retained across retry; order history/status and seller UPI instructions. No platform order payment collection.
- **Affected modules:** `web/` customer auth/portal/storefront; existing auth, customer address/cart, checkout, and order APIs. **Database:** No change; uses V2, V15–V18. **API:** OTP request/verify, customer addresses/cart/checkout/orders, public shop fulfillment. **UI:** Customer login, cart/checkout, address dialog, order receipt/history, add-to-cart controls.
- **Implementation steps:** Add customer OTP page; mount customer routes; add cart and address contracts; add variant-to-cart action and login return; implement cart quantity/removal; configure address/fulfillment/payment; submit idempotent checkout; show direct-payment guidance and order tracking.
- **Dependencies:** LSOS-015, LSOS-016, LSOS-026, LSOS-027, LSOS-028, LSOS-037.
- **Tests:** Typecheck/build when dependencies are available; OTP customer role and session cases; cart owner/single-shop behavior; address ownership and validation; final-stock checkout race, delivery/pickup, UPI/COD, retry after lost response; order history tenant/customer isolation.
- **Acceptance criteria:** A visitor can sign in as a customer, add an available variant, manage a one-shop cart, save an address, place a delivery or pickup order using UPI Direct or COD, and see order status. Payment details clearly say the customer pays the shop directly.
- **Definition of Done:** API authorization remains authoritative, checkout requires idempotency, no stock is claimed by public APIs, all journeys have loading/error/empty states, docs and acceptance checks updated.
- **Priority:** P0. **Estimated hours:** 36.

**Implemented:** Storefront variants can be added to the customer cart. Customer OTP login, customer addresses, cart quantity/removal, delivery/pickup and UPI Direct/COD selection, idempotent checkout, receipt, and order history/status views are connected to existing APIs. Customer order funds go directly to the shop. Frontend build was not run because dependencies are not installed.

## LSOS-039 — Platform administrator OTP identity resolution

- **Epic:** Admin Web and Identity. **Description:** Add a distinct OTP purpose for existing platform administrators. **Business value:** Provides an authentication boundary for platform operations without granting administrator access through customer or seller login.
- **Technical requirements:** Admin OTP must not create identities; only active users with the global `PLATFORM_ADMIN` role qualify; successful OTP resolves to `ADMIN_MFA_REQUIRED`; existing OTP storage, expiry, rate limiting, and generic request response remain in force.
- **Affected modules:** Backend identity and tests. **Database:** No schema change. **API:** Existing OTP request/verify accepts `ADMIN_LOGIN`. **UI:** Admin sign-in is a dependent ticket.
- **Implementation steps:** Add purpose; enforce global admin role during verified identity resolution; add integration coverage for allowed admin, customer denial, and unknown user denial.
- **Dependencies:** LSOS-014–018. **Test cases:** Existing-admin success; active non-admin denial; unknown-phone denial without account creation; other OTP purposes unchanged.
- **Acceptance criteria:** Only a pre-provisioned global platform administrator can receive an admin session, and that session is explicitly marked as requiring MFA.
- **Definition of Done:** Existing DTO validation and OTP abuse controls apply; role is resolved server-side; docs and regression coverage are updated.
- **Priority:** P0. **Estimated hours:** 8.

**Implemented:** `ADMIN_LOGIN` is a distinct OTP purpose. Identity resolution rejects unknown users and non-platform roles, checks the persisted global platform-admin grant, and marks successful admin authentication as requiring MFA. No migration or client-provided role is used.

## LSOS-040 — Admin web authentication and MFA gate

- **Epic:** Admin Web and Identity. **Description:** Add an admin-only sign-in route and require TOTP enrollment or step-up verification before exposing administration. **Business value:** Makes platform operations accessible through a dedicated, MFA-protected web entry point.
- **Technical requirements:** `/admin` uses `ADMIN_LOGIN`; reject unexpected next actions; call existing MFA enrollment/verify APIs; keep the short-lived step-up access token in the current tab session; show one-time recovery codes once; do not store or log TOTP secrets beyond the active setup screen.
- **Affected modules:** Web auth, session provider, admin route. **Database/API:** Existing OTP and admin MFA contracts only. **UI:** Admin sign-in, authenticator setup/verification, recovery code display.
- **Implementation steps:** Add admin OTP mode to login; create admin route; implement enrollment and verification states; replace access token with step-up token; surface safe errors and sign-out.
- **Dependencies:** LSOS-039 and LSOS-018. **Test cases:** Typecheck/build; admin purpose sent; enrollment and returning-admin verification; recovery codes displayed after enrollment; protected workspaces unavailable before step-up.
- **Acceptance criteria:** The admin route cannot enter its ready state until the backend returns an MFA step-up token.
- **Definition of Done:** Uses server-side permission enforcement; recovery codes are shown only after successful enrollment; responsive loading/error states and documentation are complete.
- **Priority:** P0. **Estimated hours:** 16.

**Implemented:** `/admin` now has a dedicated OTP login using `ADMIN_LOGIN`, then enrolls TOTP or verifies an existing authenticator. The step-up token replaces the current access token, and one-time recovery codes are shown after enrollment.

## LSOS-041 — Admin shop application review queue

- **Epic:** Admin Web and Shop Operations. **Description:** Connect the admin workspace to pending shop applications and existing approve/reject APIs. **Business value:** Lets platform operators review pilot shops before storefront publication.
- **Technical requirements:** Load at most 50 pending applications; display submitted account/store/slug/time; approval and rejection use server-authoritative routes; rejection requires 10–500 characters; handle stale state and MFA step-up expiry; refresh queue after mutation.
- **Affected modules:** Web admin; existing backend admin/shop services. **Database/API:** No schema/API changes. **UI:** Loading, empty, error, approve/reject, and success states.
- **Implementation steps:** Add typed queue view; connect list and action endpoints; validate rejection reason; handle 403 by returning to MFA verification; update after action.
- **Dependencies:** LSOS-020, LSOS-019, LSOS-040. **Test cases:** Typecheck/build; empty queue; approval success; reject validation and success; stale transition error; expired step-up prompt.
- **Acceptance criteria:** An MFA-verified admin can approve or reject a pending application with a recorded reason, and repeated/stale operations show a recoverable error.
- **Definition of Done:** Audit and authorization remain in backend; no UI-supplied permission claims; responsive queue and state feedback; docs updated.
- **Priority:** P0. **Estimated hours:** 16.

**Implemented:** The MFA-gated admin workspace now lists pending applications, supports approval and reasoned rejection, and reloads after each decision. A 403 prompts step-up verification again; the existing backend remains the source of authorization and audit records.

## LSOS-042 — Admin subscription plan management

- **Epic:** Admin Web and Subscription Billing. **Description:** Manage versioned monthly and annual subscription plans through existing admin APIs. **Business value:** Lets platform operators configure seller pricing without changing existing invoice snapshots.
- **Technical requirements:** List all versions and active state; create plan versions with code/name/description/interval/INR amount/grace days; deactivate active versions with confirmation; convert rupees to minor units; recover from expired MFA step-up.
- **Affected modules:** Web admin/subscriptions. **Database/API:** Existing subscription plan routes; no schema changes. **UI:** Plan list, create version dialog, deactivate confirmation.
- **Implementation steps:** Add plan DTO/request; list plans; validate and submit creation; show immutable version semantics; deactivate and refresh; return to MFA verification on authorization expiry.
- **Dependencies:** LSOS-029, LSOS-030, LSOS-040. **Test cases:** Typecheck/build; empty/list states; price conversion; monthly/annual creation; deactivate confirmation; 403 step-up recovery.
- **Acceptance criteria:** Admins can create a new plan version and deactivate an existing active plan; prior subscriptions remain unchanged.
- **Definition of Done:** Backend validation and audit remain authoritative; currency uses minor units; responsive form and error states; docs updated.
- **Priority:** P0. **Estimated hours:** 12.

**Implemented:** Admin can list plan versions, create monthly/annual versions using INR to minor-unit conversion, and deactivate plans with confirmation. The existing API keeps prior subscription snapshots intact.

## LSOS-043 — Admin subscription payment and webhook review

- **Epic:** Admin Web and Subscription Billing. **Description:** Let admins review pending manual subscription payment reports and inspect failed gateway event metadata. **Business value:** Supports reliable offline reconciliation and operational visibility into payment delivery failures.
- **Technical requirements:** Read bounded queues; verify/reject manual reports with an 8–240 character reason; never activate from UI redirect state; avoid displaying webhook signatures or raw processing errors; handle stale decisions and MFA expiry.
- **Affected modules:** Web admin/subscriptions. **Database/API:** Existing admin payment and webhook event APIs. **UI:** Pending report queue, decision dialog, failed event metadata list.
- **Implementation steps:** Add typed DTO; fetch pending attempts and failed events; require reasoned confirmation; show safe event metadata; refresh after resolution.
- **Dependencies:** LSOS-030, LSOS-040. **Test cases:** Typecheck/build; no pending reports; verify/reject transitions; invalid reason; webhook event display redaction; stale state; step-up expiry.
- **Acceptance criteria:** Admin can explicitly verify or reject an offline report; only the backend records a verified payment, and failed webhook event status is visible without raw secrets.
- **Definition of Done:** Audit and signature handling remain server-side; UI exposes no customer order payment action; responsive states and docs are complete.
- **Priority:** P0. **Estimated hours:** 16.

**Implemented:** The admin workspace now lists pending manual reports and failed gateway event metadata, and requires a reason to verify or reject a report. Webhook signatures and raw processing errors are not rendered.

## LSOS-044 — Admin subscription invoice lookup

- **Epic:** Admin Web and Subscription Billing. **Description:** Provide read-only platform invoice lookup with optional tenant and status filters. **Business value:** Helps support and reconciliation staff answer subscription billing questions without modifying financial records.
- **Technical requirements:** Use the bounded admin invoice endpoint; optional UUID tenant filter; client status filters for OPEN/PAID/VOID; display invoice number, plan version context available in the DTO, amount, issue/due/paid times; no mutation actions.
- **Affected modules:** Web admin/subscriptions. **Database/API:** Existing admin invoice endpoint only. **UI:** Filter form, status filter, invoice list, loading/empty/error states.
- **Implementation steps:** Reuse invoice DTO; add tenant UUID validation; call bounded list; present money and dates; handle MFA expiry.
- **Dependencies:** LSOS-029, LSOS-040. **Test cases:** Typecheck/build; invalid tenant UUID; empty/all/filter states; amount formatting; authorization expiry.
- **Acceptance criteria:** Admin can find invoices for a tenant or review the latest bounded set without changing invoice/subscription state.
- **Definition of Done:** API enforces permission and page limit; UI remains read-only; docs updated.
- **Priority:** P1. **Estimated hours:** 8.

**Implemented:** The admin workspace now provides read-only invoice lookup with tenant UUID and status filters, INR formatting, and issue/due/paid timestamps.

## LSOS-045 — Admin audit log API and viewer

- **Epic:** Admin Web and Audit. **Description:** Expose the existing MFA-protected audit query as a bounded API and connect it to the admin workspace. **Business value:** Gives operators searchable evidence for sensitive platform changes.
- **Technical requirements:** Cursor pagination by `(createdAt, id)`; page size at most 100; enforce `platform.audit.read` with a valid MFA step-up token; append-only data and server-redacted summaries; no filters that bypass authorization.
- **Affected modules:** Backend audit/security, web admin. **Database:** No change. **API:** `GET /api/v1/admin/audit-logs?beforeCreatedAt=&beforeId=&limit=`. **UI:** Event list, redacted summary, load older.
- **Implementation steps:** Add controller delegating to `AuditEventService`; permit authenticated routing while retaining service permission; add audit DTO; render newest-first and pass last row as next cursor.
- **Dependencies:** LSOS-019, LSOS-040. **Test cases:** Backend compile; web build; bounded limit and partial cursor validation from service; unauthorized/no-MFA denial; pagination ordering.
- **Acceptance criteria:** Only an MFA-verified admin with audit permission can load bounded recent events and continue with a stable cursor.
- **Definition of Done:** Read-only, tenant scope and redaction maintained; secrets never displayed; error and empty states included; docs updated.
- **Priority:** P1. **Estimated hours:** 12.

**Implemented:** Added the bounded `/api/v1/admin/audit-logs` controller over the existing MFA-gated service and an admin viewer with cursor-based “load older” pagination and redacted summaries.

## LSOS-046 — Admin marketplace category management

- **Epic:** Admin Web and Catalogue. **Description:** Add platform management for the shared category hierarchy. **Business value:** Keeps seller and customer discovery taxonomy relevant while retaining product references safely.
- **Technical requirements:** MFA + `platform.categories.manage`; list active/inactive; create/update name, unique slug, optional active parent, description, sort order and active state; reject self/cyclic/inactive parents; do not hard-delete; audit every mutation; grant runtime only select/insert/update.
- **Affected modules:** Backend catalogue/security/audit, Flyway, web admin. **Database:** V24 category write grants only. **API:** Admin list/create/update. **UI:** Category tree list, create/edit, activate/deactivate confirmation.
- **Implementation steps:** Add DTO and service/controller; validate parent and cycles; add transactional audit events; migrate runtime privileges; add admin category screen and route.
- **Dependencies:** LSOS-022, LSOS-019, LSOS-040. **Test cases:** Backend compile; web build; duplicate slug; inactive/missing parent; cycle rejection; category changes audited; existing products retained on deactivation.
- **Acceptance criteria:** MFA-verified admins can maintain the category tree; sellers can assign active categories; products keep valid references when a category is deactivated.
- **Definition of Done:** No hard delete; API permission and database privileges are least-privilege; migration and API docs updated.
- **Priority:** P1. **Estimated hours:** 20.

**Implemented:** V24 grants runtime category insert/update. Added permission-gated admin list/create/update APIs with uniqueness, parent activity, and recursive cycle checks plus transactional audit events. The admin UI supports category create/edit and confirmed activation/deactivation without deletion.

## LSOS-047 — Admin customer lookup

- **Epic:** Admin Web and Customer Support. **Description:** Add a bounded, read-only lookup for customer accounts using an exact phone number or latest-account list. **Business value:** Helps support operators identify an account without exposing unnecessary personal data.
- **Technical requirements:** Require MFA + `platform.customers.read`; exact normalized-phone search only; latest 100 CUSTOMER-role accounts when unfiltered; mask all but the final four digits; return ID, status, creation time only; no customer mutation in this slice.
- **Affected modules:** Backend admin/security, web admin. **Database:** No change. **API:** `GET /api/v1/admin/customers?phone=`. **UI:** Exact phone search and bounded recent list.
- **Implementation steps:** Add DTO/service/controller; apply platform-admin transaction context and role filter; add web customer lookup; document data minimization.
- **Dependencies:** LSOS-017, LSOS-040. **Test cases:** Backend compile; web build; exact phone normalization; non-customer exclusion; masked output; latest-100 bound; no-MFA denial.
- **Acceptance criteria:** An authorized support/admin operator can find customer accounts without seeing full phone numbers, addresses, or order contents.
- **Definition of Done:** RLS and permission checks are server-side; returned PII is minimized; responsive loading/empty/error states and docs are complete.
- **Priority:** P1. **Estimated hours:** 12.

**Implemented:** Added a permission-gated customer lookup limited to CUSTOMER-role users, exact normalized phone matching, newest 100 results, and masked numbers. The admin screen exposes no address or order details.

## LSOS-048 — Admin operations overview

- **Epic:** Admin Web and Analytics. **Description:** Add a bounded operational summary for the Nagpur pilot. **Business value:** Helps operators monitor shop onboarding, customer activity, order flow, subscriptions, and payment exceptions.
- **Technical requirements:** MFA + `platform.analytics.read`; use server-side aggregate SQL under platform-admin context; calculate “today” in `Asia/Kolkata`; report customer count, approved/pending shops, published products, orders/gross value placed today, live subscriptions, pending manual payments, and failed webhooks; avoid customer PII.
- **Affected modules:** Backend admin/analytics, web admin. **Database:** No change. **API:** `GET /api/v1/admin/analytics/summary`. **UI:** Responsive metric cards with date and explicit gross order value wording.
- **Implementation steps:** Add summary DTO/service/controller; apply permission and database context; add cards and refresh state; update API docs.
- **Dependencies:** LSOS-020, 025, 027, 029, 030, 040. **Test cases:** Backend compile; web build; Nagpur day boundary; empty database; statuses counted correctly; no-MFA denial.
- **Acceptance criteria:** Admin receives non-PII operational counts, and order value is clearly distinguished from platform subscription revenue.
- **Definition of Done:** Aggregations are bounded and indexed, no public endpoint exposes totals, API and UI docs are updated.
- **Priority:** P1. **Estimated hours:** 12.

**Implemented:** Added a permission-gated summary for customer/shop/catalogue counts, Nagpur-day order totals, subscription counts, pending manual payments, and failed webhooks. The UI labels placed order value as gross shop sales and not platform revenue.

## LSOS-049 — Customer support ticket data and APIs

- **Epic:** Customer Support. **Description:** Add a minimal support request lifecycle linked optionally to a customer order. **Business value:** Provides a structured channel for pilot customer issues and auditable admin resolution.
- **Technical requirements:** Customer can create/read own tickets; optional order must belong to customer and tenant is derived server-side; status is OPEN/IN_PROGRESS/RESOLVED/CLOSED; bounded list (50); admin read/manage require MFA permissions; status changes need an 8–1000 character note and audit event; terminal tickets require resolution metadata; no hard deletes.
- **Affected modules:** Backend support, identity permissions, Flyway, RLS/audit. **Database:** V25 `support_tickets` and `customer.support.manage`. **API:** Customer create/list and admin list/status update. **UI:** Follow-on ticket.
- **Implementation steps:** Add table/FKs/checks/indexes/RLS/grants; add DTO/service/controllers; validate order ownership, admin transitions and audit; add security route; document status/retention assumptions.
- **Dependencies:** LSOS-017, 019, 027. **Test cases:** Backend compile; customer ownership and forged order denial; tenant RLS; bounded paging; invalid transition; note validation; audit and resolution fields.
- **Acceptance criteria:** Customers can create a case linked only to their own order; admins/support roles with required MFA permission can move cases through the defined lifecycle; resolution is recorded.
- **Definition of Done:** Status rules and retention assumption documented; all reads are scoped; no PII appears in logs; migration/API docs updated.
- **Priority:** P1. **Estimated hours:** 20.

**Implemented:** V25 adds forced-RLS support tickets with customer ownership and an optional server-derived order/tenant link. Added bounded customer/admin list APIs, order ownership validation, restricted status transitions with resolution notes, and transactional audit events. MVP assumes no attachments or message thread; ticket content is retained with account records pending an explicit retention policy.

## LSOS-050 — Customer help and admin support workspace

- **Epic:** Customer Support Web. **Description:** Connect customer support request/history and the admin case queue to LSOS-049. **Business value:** Completes a basic feedback and incident channel for the Nagpur pilot.
- **Technical requirements:** Customer sees own requests, may optionally link one of their orders, and sees admin notes/status; admin queue is permission/MFA gated, bounded and filterable by status; every transition requires a customer-visible note; status actions follow backend state machine.
- **Affected modules:** Web customer/admin, support API. **Database/API:** Uses V25 support endpoints. **UI:** Customer support form/history and admin queue/status dialog.
- **Implementation steps:** Add support DTOs; load customer tickets and orders; create a request with optional owned order; show status/reply; add admin queue, status filter, transition actions, note validation and refresh.
- **Dependencies:** LSOS-049, LSOS-038, LSOS-040. **Test cases:** Web build; empty/loading/error states; order link selection; ticket submit/history; status filter; status transition note validation; MFA expiry.
- **Acceptance criteria:** Customer can file and follow an issue; support admin can progress/resolve/close it and the customer sees the recorded note.
- **Definition of Done:** Ticket ownership and transitions stay server-enforced; no seller access to unrelated customer cases; docs and responsive states complete.
- **Priority:** P1. **Estimated hours:** 20.

**Implemented:** Customer web now submits general or order-linked requests and displays ticket history/status/notes. The admin workspace filters the bounded support queue and records status transitions with notes.

## LSOS-051 — Repair local admin OTP sign-in

- **Epic:** Authentication and Local Development. **Description:** Enable the OTP endpoint under local profiles and align the OTP database constraint with the existing `ADMIN_LOGIN` purpose. **Business value:** Lets the operator exercise the admin sign-in flow locally without configuring an SMS vendor.
- **Technical requirements:** Restrict console OTP delivery to `local` and `dev` profiles; never use that provider in a deployed profile; preserve OTP HMAC storage; allow `ADMIN_LOGIN` in the challenge constraint.
- **Affected modules:** Backend identity, Flyway, Vite development proxy. **Database:** V26 expands `ck_otp_purpose`. **API:** Existing OTP request/verify routes. **UI:** No screen change; proxy `/api` to backend port 8082 by default.
- **Implementation steps:** Add a local-only SMS provider; update the persisted purpose constraint; route Vite API calls to the local backend by default; document local OTP visibility and profile restriction.
- **Dependencies:** LSOS-014, LSOS-039. **Test cases:** Backend compiles; migration applies; local admin OTP request returns 202; OTP code appears only in local backend output.
- **Acceptance criteria:** Under a local profile, an admin OTP request is accepted and delivered through the development console provider; production profiles have no development provider.
- **Definition of Done:** Migration applies cleanly; the admin OTP request no longer returns 403 or a schema constraint 500; no development OTP code is returned by an API response.
- **Priority:** P1. **Estimated hours:** 2.

**Implemented:** Added the local-only console SMS provider and V26 constraint update. Local OTP codes appear in backend output.

## LSOS-052 — Local development role accounts

- **Epic:** Authentication and Local Development. **Description:** Add local-only username/password sign-in for admin, seller, and customer development identities. **Business value:** Lets the team exercise each web role without a live SMS provider.
- **Technical requirements:** Enable only under `local`/`dev` profiles; accept requests only from loopback; issue existing short-lived JWT and refresh tokens; keep admin MFA step-up; create synthetic customer identities only for local seller/customer accounts.
- **Affected modules:** Backend identity/security, web auth. **Database:** No migration; local identities use existing user and role tables. **API:** `POST /api/v1/auth/local-account`. **UI:** Local credential form on admin, seller, and customer sign-in pages in Vite dev mode.
- **Implementation steps:** Resolve a role-scoped local user; create seller/customer identities through identity-provisioning RLS scope; validate the shared local password; issue existing tokens; add local UI forms and profile documentation.
- **Dependencies:** LSOS-014, LSOS-039, LSOS-051. **Test cases:** Wrong password rejected; each role resolves to its expected account; seller can open onboarding; admin still requires MFA; route unavailable outside local/dev; remote requests rejected.
- **Acceptance criteria:** `admin`, `seller`, and `customer` can sign into their matching local web areas with `Test@123`; local auth remains unavailable in production.
- **Definition of Done:** Backend compiles, web build passes, manual local sign-in reaches each role workspace, and docs clearly mark all credentials as development-only.
- **Priority:** P1. **Estimated hours:** 6.

**Implemented:** Added loopback-only `/api/v1/auth/local-account` for the three local identities. Seller and customer identities are created through identity-provisioning RLS scope; the admin account uses the provisioned platform-admin user. All roles receive the existing token contract, and admin operations still require MFA.

## LSOS-053 — Expo Android customer app foundation

- **Epic:** Customer Android. **Description:** Initialize the Expo Router TypeScript client with Local Shop OS identity, navigation, design tokens, typed marketplace access, and a Nagpur discovery home screen. **Business value:** Establishes the Android customer application and lets the pilot validate public shop discovery on-device.
- **Technical requirements:** Android-first Expo app; package `in.localshop.os.customer`; typed API client; configurable API base URL; clear loading, empty, and error states; no client-side business authorization.
- **Affected modules:** Mobile app, root ignore rules, mobile docs. **Database:** None. **API:** Public `GET /api/v1/marketplace/shops/search`. **UI:** Home with Nagpur shop results; Explore route placeholder.
- **Implementation steps:** Scaffold Expo Router; set app identity; add tokens and typed API; implement the home list and retry states; document emulator/device API host configuration.
- **Dependencies:** Backend marketplace discovery; mobile authentication remains a later ticket. **Test cases:** TypeScript check; Expo bundle; empty results; API error and retry; Android emulator host URL.
- **Acceptance criteria:** Customer can open the app and see published Nagpur shops from the backend or a useful empty/error state.
- **Definition of Done:** Expo source/config committed, API URL documented, TypeScript check passes, no scaffold example copy remains on the primary route.
- **Priority:** P1. **Estimated hours:** 12.

**Implemented:** Expo customer project now includes a Nagpur discovery home with live marketplace search, loading/empty/error/retry states, a typed API client, Android package identity, and emulator/physical-device API configuration. `npm run typecheck` and `npx expo export --platform android` pass.

## LSOS-054 — Customer mobile OTP authentication

- **Epic:** Customer Android. **Description:** Add mobile OTP sign-in and sign-out, persistent session refresh, and a customer account screen. **Business value:** Gives customers a secure identity for upcoming address, cart, and order journeys.
- **Technical requirements:** Call existing customer OTP request/verify APIs; store only the refresh token in Expo SecureStore on native; keep access tokens in memory; rotate refresh token on app startup; use a stable random device identifier; do not store tokens in plain async storage.
- **Affected modules:** Mobile app/auth, API client, Expo SecureStore. **Database:** None. **API:** Existing customer OTP and refresh/revoke endpoints. **UI:** Login modal, account screen, home account entry.
- **Implementation steps:** Add secure token storage and refresh bootstrap; provide typed OTP calls; implement phone/code screens and validation; add account sign-in/out states; move auth routes into a root stack above public tabs.
- **Dependencies:** LSOS-053, LSOS-014. **Test cases:** TypeScript check; Android and web bundle; OTP request/verify; malformed/expired code; refresh on restart; logout/revoke; empty and failure states.
- **Acceptance criteria:** A customer can request and verify OTP, reopen the app with a rotated refresh session, and sign out; public discovery remains accessible.
- **Definition of Done:** Refresh token uses platform secure storage on Android; access token is memory-only; no seller/admin privileges are exposed to customer screens.
- **Priority:** P1. **Estimated hours:** 12.

**Implemented:** Added SecureStore-backed refresh-token persistence, one-time refresh rotation on startup, OTP request/verification, customer account sign-in/out UI, and stack routes over public marketplace tabs. Mobile TypeScript check passes; Expo Android and web development bundles compile.

## LSOS-055 — Mobile shop and product discovery

- **Epic:** Customer Android. **Description:** Add shop/product search and public shop storefront/catalogue screens. **Business value:** Lets Nagpur customers find a store and see its available catalogue from Android.
- **Technical requirements:** Use existing public marketplace search/storefront/catalogue endpoints; encode search terms and slugs; show loading, empty, and recoverable error states; no authentication required for public content.
- **Affected modules:** Mobile discovery and shop routes, API contracts. **Database:** None. **API:** `GET /marketplace/shops/search`, `/products/search`, `/shops/{slug}`, `/shops/{slug}/products`. **UI:** Explore results and shop storefront/catalogue.
- **Implementation steps:** Add typed DTOs; implement shop/product search in Explore; add dynamic shop storefront route; display fulfillment and product details; connect home cards to shop pages.
- **Dependencies:** LSOS-053, marketplace API. **Test cases:** TypeScript check; Android/web bundle; no-result state; search failure/retry; shop details and empty catalogue; URL encoding.
- **Acceptance criteria:** Customer can search a shop or product, open the relevant shop, and browse published products.
- **Definition of Done:** Public requests work without sign-in, route parameters are encoded, and all async screens have loading/error/empty states.
- **Priority:** P1. **Estimated hours:** 10.

**Implemented:** Explore now searches shops and products in Nagpur; home and search results open a public storefront with published products, fulfillment methods, and loading/error/empty states. Mobile TypeScript check and Android bundle export pass.

## LSOS-056 — Mobile product variants and cart

- **Epic:** Customer Android. **Description:** Let an authenticated customer choose a product variant, add it to the one-shop cart, and adjust or remove cart lines. **Business value:** Turns catalogue browsing into a ready-to-check-out basket while preserving the one-shop order rule.
- **Technical requirements:** Use public variant lookup; customer JWT for cart calls; enforce seller/shop pairing via API; render server-calculated prices and subtotal; show sign-in/loading/empty/error states.
- **Affected modules:** Mobile storefront, cart route, auth API client. **Database:** None. **API:** Public product variants; customer cart GET/POST/PUT/DELETE. **UI:** Variant picker, add-to-cart feedback, cart quantity stepper and subtotal.
- **Implementation steps:** Add authenticated fetch methods and DTOs; add variant selection; post cart item; add cart screen and quantity/remove actions; expose cart entry points.
- **Dependencies:** LSOS-054, LSOS-055, cart backend. **Test cases:** TypeScript check; Android bundle; unauthenticated sign-in flow; add from a store; reject mixing shops; update/remove; empty cart; totals use server values.
- **Acceptance criteria:** Customer can add a selected variant, view its cart, change quantity, remove an item, and see the server subtotal.
- **Definition of Done:** Cart mutations require JWT; API owns price/inventory validation; customer sees clear busy and recovery states.
- **Priority:** P1. **Estimated hours:** 10.

**Implemented:** Storefronts load public variant choices and add the selected option to the authenticated cart. Customers can open the cart, adjust quantities, remove lines, and see the backend subtotal. Mobile TypeScript check and Android bundle export pass.

## LSOS-057 — Mobile checkout and order confirmation

- **Epic:** Customer Android. **Description:** Place one-shop orders for seller-managed delivery or pickup, using UPI Direct or COD. **Business value:** Completes the customer purchase flow without platform commission or platform-operated delivery.
- **Technical requirements:** Read cart, shop fulfillment and saved addresses from APIs; require a delivery address only for delivery; include an idempotency key; send only supported payment methods; display seller UPI details after successful order where available.
- **Affected modules:** Mobile checkout/cart, API client. **Database:** None. **API:** Customer cart, addresses, checkout. **UI:** Delivery/pickup selection, address selection, UPI Direct/COD, order confirmation.
- **Implementation steps:** Add typed address/order contracts; load checkout requirements; validate fulfillment/address selection; submit with stable retry key; show success and seller payment instructions.
- **Dependencies:** LSOS-054, LSOS-056, checkout/order backend. **Test cases:** TypeScript check; Android bundle; empty cart; pickup; delivery with/without address; COD; UPI response; checkout retry; unavailable shop fulfillment.
- **Acceptance criteria:** Customer can place a pickup or delivery order for one shop and receives an order confirmation; delivery requires a saved address.
- **Definition of Done:** Server recalculates price/stock and enforces the one-shop rule; client includes idempotency; customer pays the seller directly.
- **Priority:** P1. **Estimated hours:** 12.

**Implemented:** Added delivery/pickup and saved-address selection, UPI Direct/COD choice, idempotent checkout request, and order confirmation with seller UPI instructions. Mobile TypeScript check passes.

## LSOS-058 — Customer mobile address management

- **Epic:** Customer Android. **Description:** Add, edit, remove, and select customer delivery addresses. **Business value:** Makes shop-managed delivery usable without requiring customers to create addresses on the web.
- **Technical requirements:** Use owner-scoped address APIs; validate required recipient/address/PIN fields; support default address; do not collect coordinates unless the customer explicitly provides them.
- **Affected modules:** Mobile customer account, address route, checkout. **Database:** None. **API:** Customer addresses GET/POST/PUT/DELETE. **UI:** Saved address list, add/edit form, default selection, checkout address refresh.
- **Implementation steps:** Add address DTO and API calls; build list and form; add edit/remove confirmations; expose account entry; refresh checkout when returning from address management.
- **Dependencies:** LSOS-054, LSOS-057, customer address backend. **Test cases:** TypeScript check; Android bundle; create/edit/delete; invalid PIN; optional phone; default selection; empty list; delivery checkout after adding an address.
- **Acceptance criteria:** Customer can maintain multiple saved addresses and use one for a delivery checkout.
- **Definition of Done:** Server enforces ownership and address validity; app handles loading, empty, success, and error states.
- **Priority:** P1. **Estimated hours:** 8.

**Implemented:** Added customer address list and create/edit/remove flows, default-address selection, input validation, and checkout refresh when returning from the address screen.

## LSOS-059 — Customer mobile order history and tracking

- **Epic:** Customer Android. **Description:** Show the authenticated customer's orders and order status history. **Business value:** Customers can check what they purchased and follow seller-managed fulfillment after checkout.
- **Technical requirements:** Use owner-scoped customer order APIs; display server-calculated totals, payment method, fulfillment method, and ordered status events; show explicit loading, unauthenticated, empty, and retry states.
- **Affected modules:** Mobile customer orders, checkout confirmation, API contracts. **Database:** None. **API:** Customer `GET /orders` and `GET /orders/{orderId}`. **UI:** Order list and order detail with status timeline.
- **Implementation steps:** Add typed order page/detail contracts; build order history and detail routes; link account and home to history; connect successful checkout to order detail.
- **Dependencies:** LSOS-054, LSOS-057, customer order API. **Test cases:** TypeScript check; Android export; signed-out state; empty orders; API failure and retry; list navigation; order item and status history rendering; checkout tracking link.
- **Acceptance criteria:** A customer can open their order history, view an order's items and current status, and see the status timeline; successful checkout links directly to the new order.
- **Definition of Done:** Customer data stays behind customer authentication and backend ownership checks; the Android bundle compiles.
- **Priority:** P1. **Estimated hours:** 8.

**Implemented:** Added authenticated order history and detail screens with payment, fulfillment, line items, totals, delivery address, direct UPI details, and status timeline. Checkout confirmation opens order tracking. Mobile TypeScript check and Android export pass.

## LSOS-060 — Customer mobile notification inbox

- **Epic:** Customer Android. **Description:** Show customer in-app notifications and let the customer mark messages as read. **Business value:** Customers can find order and account updates even after dismissing a push alert.
- **Technical requirements:** Use authenticated owner-scoped notification APIs; show unread state, timestamp and message; update read state only after server confirmation; never expose push device tokens.
- **Affected modules:** Mobile notification route, account screen, API contracts/client. **Database:** None. **API:** Customer `GET /notifications` and `POST /notifications/{id}/read`. **UI:** Inbox list, sign-in, empty, loading, error/retry states.
- **Implementation steps:** Add notification DTOs; implement inbox and read action; add account navigation; verify the Android route and API helper.
- **Dependencies:** LSOS-054, LSOS-031. **Test cases:** TypeScript check; Android export; sign-out, empty inbox, loaded unread/read states, mark-read failure, retry, encoded notification ID.
- **Acceptance criteria:** Signed-in customer can view their own notifications and mark them read; errors remain recoverable and read state follows server success.
- **Definition of Done:** App uses authenticated APIs; no device token is returned or stored by this feature; Android bundle compiles.
- **Priority:** P1. **Estimated hours:** 6.

**Implemented:** Added an authenticated customer notification inbox with read/unread presentation, server-confirmed mark-read, refresh, and loading/empty/error states. Linked it from the account screen. Mobile TypeScript check and Android export pass.

## LSOS-061 — Android push registration and notification routing

- **Epic:** Customer Android. **Description:** Register a signed-in Android device for Expo push, revoke its registration on sign-out, and route notification taps to order tracking or the inbox. **Business value:** Delivers timely order updates while retaining the in-app inbox as the durable source.
- **Technical requirements:** Request permission on physical Android devices; use the EAS project ID; send only Expo token and platform to the owner-scoped API; store registration ID securely; revoke before token sign-out; never log or expose device tokens.
- **Affected modules:** Mobile auth, push lifecycle, Expo config, API client. **Database:** None. **API:** Customer `PUT /devices`, `DELETE /devices/{id}`. **UI:** Permission prompt from OS, foreground notification presentation, tap route.
- **Implementation steps:** Add Expo Notifications; register after auth; persist server registration ID in SecureStore; revoke on sign-out; handle notification responses; document required EAS project ID.
- **Dependencies:** LSOS-054, LSOS-060, LSOS-031. **Test cases:** TypeScript check; Android export; permission denied; no EAS project ID; token registration; sign-out revocation; order and generic notification taps; web does not attempt Android registration.
- **Acceptance criteria:** A permitted signed-in Android device registers its Expo token; sign-out revokes it; taps open the relevant order or inbox; missing project configuration or permission does not block app use.
- **Definition of Done:** Expo token uses backend encrypted registration; registration ID uses SecureStore; no raw token reaches logs or UI; checks pass.
- **Priority:** P1. **Estimated hours:** 6.

**Implemented:** Added physical Android permission/token registration, secure server registration ID storage, best-effort token revocation on sign-out, foreground display, and order/inbox notification tap routing. Configure `extra.eas.projectId` in the EAS build profile before producing a native release; missing configuration leaves the in-app inbox available. Mobile TypeScript check and Android export pass.

## LSOS-062 — Seller web notification inbox

- **Epic:** Seller Web. **Description:** Add the selected shop's tenant-scoped notification inbox and read actions. **Business value:** Sellers can review order and subscription updates from the operations workspace.
- **Technical requirements:** Use seller JWT and tenant-specific endpoints; reload on tenant switch; mark read only after API success; no raw device token handling.
- **Affected modules:** Seller dashboard, notifications feature, web API contracts. **Database:** None. **API:** Seller `GET /tenants/{tenantId}/notifications` and `POST /tenants/{tenantId}/notifications/{id}/read`. **UI:** Responsive inbox with unread chips, refresh, and recoverable errors.
- **Implementation steps:** Add DTOs and inbox page; add navigation entry; validate tenant switch and empty/loading/error states.
- **Dependencies:** LSOS-033, LSOS-031. **Test cases:** Web typecheck/build; tenant path encoding; empty and loaded inbox; mark-read success/failure; API retry.
- **Acceptance criteria:** Seller can see notifications belonging to the selected shop and mark them read; backend remains responsible for tenant authorization.
- **Definition of Done:** UI uses existing API only, no cross-tenant data cached across selection, build passes.
- **Priority:** P1. **Estimated hours:** 5.

**Implemented:** Added a tenant-specific seller inbox, unread state, server-confirmed read action, retry and refresh controls, and dashboard navigation. Web typecheck/build pass.

## LSOS-063 — Customer order review API and RLS

- **Epic:** Reviews. **Description:** Let customers review a completed order once and expose published shop reviews publicly. **Business value:** Adds purchase-verified customer feedback to local shop discovery.
- **Technical requirements:** Rating 1–5; optional 1,000-character comment; only own completed orders; one review per order; forced RLS; public access only for approved and published shops; average and count are server-calculated.
- **Affected modules:** Reviews, orders, marketplace, Flyway, API/database documentation. **Database:** V27 `reviews` plus unique, FK, check and store/time indexes. **API:** Customer `POST /orders/{orderId}/reviews`; public `GET /marketplace/shops/{slug}/reviews`.
- **Implementation steps:** Add RLS migration; add validated request/response DTOs; implement ownership and completion checks; implement paginated public aggregate; document contracts.
- **Dependencies:** LSOS-027/028 and tenant RLS. **Test cases:** Backend compile; migration startup; own completed order accepted; foreign/incomplete order rejected; duplicate rejected; public hidden/unpublished boundary; bounds validation.
- **Acceptance criteria:** A customer can submit one review after completion; only published shop reviews are public; review averages and counts match visible reviews.
- **Definition of Done:** Migration and API compile; owner and public visibility are enforced by DB RLS; DTOs do not expose persistence rows.
- **Priority:** P1. **Estimated hours:** 8.

**Implemented:** Added V27 forced-RLS review storage and customer submission/public shop review APIs. Reviews require the caller's completed order, one per order, and public reads are limited to approved/published shops. Backend package compile passed (`mvn -q -DskipTests package`); automated migration/RLS tests were not run.

## LSOS-064 — Customer review submission and storefront display

- **Epic:** Reviews. **Description:** Let customers rate completed orders and show public shop reviews on Android and web storefronts. **Business value:** Makes verified local customer feedback visible during shop discovery.
- **Technical requirements:** 1–5 star selection and optional <=1,000 character comment; show existing submitted review; only show submission after completed status; public rendering uses published review API with average/count.
- **Affected modules:** Mobile order detail/storefront, web public storefront, API contracts. **Database:** None. **API:** Customer `GET/POST /orders/{orderId}/reviews`; public `GET /marketplace/shops/{slug}/reviews`.
- **Implementation steps:** Add own-review lookup; build mobile rating form; load reviews in mobile and web storefronts; show loading-safe summary and comments.
- **Dependencies:** LSOS-063. **Test cases:** TypeScript/build; completed order submit; prior review display; validation/error; anonymous storefront list; zero reviews; average/count render.
- **Acceptance criteria:** Customer can submit one review from a completed order; storefronts display public review count, average, rating, and optional comment.
- **Definition of Done:** Review ownership and eligibility are server-enforced; public display never fetches customer data outside published review DTOs; builds pass.
- **Priority:** P1. **Estimated hours:** 8.

**Implemented:** Added own-review lookup and completed-order rating/comment form in Android order tracking; mobile and web shop pages show public review summaries and comments. Builds pass.

## LSOS-065 — Seller team API and web workspace

- **Epic:** Seller operations. **Description:** Allow a shop owner to add existing verified accounts as manager or staff, change their role, and remove their membership. **Business value:** Lets pilot shops delegate catalogue, inventory, and order work without sharing owner credentials.
- **Technical requirements:** Owner-only `tenant.members.manage`; only existing active phone-verified accounts; role allowlist excludes owner; cannot remove or change owner; record audit events; tenant RLS; removal is soft status transition.
- **Affected modules:** Seller team API, auth security matcher, seller dashboard, docs. **Database:** Existing `tenant_members` role/status model. **API:** Tenant team GET/POST/PUT/DELETE. **UI:** Team list, add by phone, role selector, remove confirmation.
- **Implementation steps:** Add tenant-scoped service/controller and DTOs; resolve target account only inside authorized service flow; audit changes; add web page and navigation; document invitation requirement.
- **Dependencies:** LSOS-011, LSOS-013, LSOS-033. **Test cases:** Backend compile; web typecheck/build; cross-tenant denial; manager cannot manage team; unknown account rejected; owner protected; role changes and soft removal.
- **Acceptance criteria:** Shop owner can add a registered account as manager/staff, change the role, or remove it; removed users lose seller access; every mutation is audited.
- **Definition of Done:** No client-selected tenant is trusted without membership permission; no owner change/removal path; builds pass.
- **Priority:** P1. **Estimated hours:** 10.

**Implemented:** Added tenant-scoped owner-only team APIs and responsive dashboard controls. Existing verified accounts can be added as manager/staff; role change and soft removal are audited. Owner membership is protected. Backend package and web build checks pass.

## LSOS-066 — Seller business reports

- **Epic:** Seller operations. **Description:** Show completed order sales by date and top-selling products for a chosen range. **Business value:** Helps local shops understand completed business without presenting order value as platform revenue.
- **Technical requirements:** Tenant reports permission; IST boundaries; inclusive date range 1–91 days; count only orders with completed status history; aggregate snapshots; bounded top ten.
- **Affected modules:** Reporting backend and seller dashboard. **Database:** None. **API:** `GET /seller/tenants/{tenantId}/reports/sales?fromDate=&toDate=`. **UI:** Date filters, gross sales, completed orders, average order, daily visualization, top products.
- **Implementation steps:** Add validated service/DTO; query tenant-scoped completed status and immutable order item snapshots; build report cards and daily bars; document gross-sales semantics.
- **Dependencies:** LSOS-028, seller dashboard. **Test cases:** Backend compile; web typecheck/build; cross-tenant denial; date bounds; no-order state; totals match completed-only orders; product rank.
- **Acceptance criteria:** Authorized seller sees completed sales and top products within the selected IST date range; pending and rejected orders are excluded.
- **Definition of Done:** All reads are tenant scoped and bounded; report numbers derive from backend completed status events; build passes.
- **Priority:** P1. **Estimated hours:** 8.

**Implemented:** Added a tenant-scoped completed-sales API with IST date filtering and top ten products, plus responsive seller report cards and daily bars. Backend package and web typecheck/build pass.

## LSOS-067 — Customer profile API and Android editor

- **Epic:** Customer Android. **Description:** Store and edit customer display name and optional email while keeping the verified phone read-only. **Business value:** Gives customer checkout and account journeys a named profile without weakening phone-based identity.
- **Technical requirements:** Separate profile table; user ID from JWT only; forced RLS self-only; name 1–120 chars; optional valid email; no user-provided phone changes.
- **Affected modules:** Customer API/profile, Flyway, mobile account/profile. **Database:** V28 `customer_profiles`. **API:** `GET/PUT /api/v1/customer/profile`. **UI:** Profile name/email editor and read-only verified number.
- **Implementation steps:** Add migration and customer profile service/controller; validate and upsert profile; add Android profile route and account link; document owner scope.
- **Dependencies:** LSOS-054, identity. **Test cases:** Backend compile; mobile typecheck/Android export; empty profile; save/reload; invalid name/email; cross-user denial; phone immutable.
- **Acceptance criteria:** Signed-in customer can save and retrieve name/email; verified phone is returned read-only and cannot be changed through the API.
- **Definition of Done:** Ownership comes from authenticated JWT and RLS; migration managed by Flyway; builds pass.
- **Priority:** P1. **Estimated hours:** 6.

**Implemented:** Added V28 customer profile storage, owner-scoped GET/PUT APIs, and an Android profile editor linked from Account. Backend package and Android typecheck/export pass.

## LSOS-068 — Customer Android support requests

- **Epic:** Customer Android. **Description:** Let customers open general support requests and view their ticket status and resolution notes. **Business value:** Gives Android pilot users a clear support path for platform/account issues.
- **Technical requirements:** Authenticated customer owner APIs; subject max 150; message max 4000; existing support status and note fields; explain shop-managed order issues should go to the shop.
- **Affected modules:** Mobile support route, account navigation, API contracts. **Database:** None. **API:** Customer `GET/POST /api/v1/customer/support-tickets`. **UI:** Support form, ticket history, status, resolution note, loading/error/empty states.
- **Implementation steps:** Add ticket DTO; build support form and list; add account entry; handle server validation and reload.
- **Dependencies:** LSOS-054, LSOS-049. **Test cases:** TypeScript check and Android export; submit validation; ticket load/empty; create success; API failure/retry; status/resolution display.
- **Acceptance criteria:** Signed-in customer can submit a general support issue and review its current status and admin resolution note.
- **Definition of Done:** API owns customer identity and validation; app makes support scope clear; Android bundle builds.
- **Priority:** P1. **Estimated hours:** 4.

**Implemented:** Added an authenticated Android help/support route with bounded subject/message form, ticket history, status and resolution notes, and account navigation. Mobile typecheck and Android export pass.

## LSOS-069 — Public product photo rendering

- **Epic:** Marketplace and customer Android. **Description:** Show approved clean product photos in public shop catalogues on web and Android. **Business value:** Gives customers a clearer product selection experience and helps shops present their catalogue.
- **Technical requirements:** Return only the first clean image ID in product DTO; expose bytes only through existing public route after product/store approval; lazy-load web images; use text fallback when absent.
- **Affected modules:** Catalogue DTO/query, public web storefront, customer mobile storefront. **Database:** None. **API:** Extend public/seller `ProductView` with nullable `primaryImageId`; existing public image byte route.
- **Implementation steps:** Add lateral clean-image lookup to product queries; update DTO/contracts; render web and Android thumbnails; document public filtering.
- **Dependencies:** LSOS-024, LSOS-055, product image storage/scan. **Test cases:** Backend compile; web build; Android typecheck/export; no image fallback; pending image hidden; clean published image displayed; unpublished image route returns 404.
- **Acceptance criteria:** Customer sees the first clean image on the public shop catalogue; products without a clean photo remain usable with a text placeholder.
- **Definition of Done:** No raw storage key or scan details reach clients; image request uses existing publication gate; all three clients compile.
- **Priority:** P1. **Estimated hours:** 5.

**Implemented:** Added a nullable clean primary image ID to product DTOs and rendered public product photos in web/Android shop pages with a no-photo fallback. Backend package, web build, and Android export pass.

## LSOS-070 — Refresh RLS test fixtures and profile/review coverage

- **Epic:** Security and quality. **Description:** Keep database integration fixtures compatible with the evolving schema and verify tenant isolation for customer profiles and reviews. **Business value:** Prevents later schema additions from breaking the security suite and gives confidence that private customer data and reviews obey ownership and publication rules.
- **Technical requirements:** Fixture cleanup must remove dependent rows safely; profile rows are readable/writable only by their customer; a customer can read their review, another customer cannot, and a public shop can expose an eligible published review.
- **Affected modules:** Backend tenancy integration tests. **Database:** No production schema changes. **API:** None. **UI:** None.
- **Implementation steps:** Update fixture cleanup to handle newer foreign key dependencies; add profile owner RLS coverage; add review owner/public visibility coverage; run full backend suite.
- **Dependencies:** LSOS-053, LSOS-067. **Test cases:** Full Maven backend suite; customer profile owner isolation; review owner isolation and approved shop public visibility.
- **Acceptance criteria:** Full backend suite passes with all tests, including PostGIS-backed RLS integration tests; private customer rows remain inaccessible across tenants.
- **Definition of Done:** Fixture and regression tests are committed, and suite results are recorded.
- **Priority:** P1. **Estimated hours:** 3.

**Implemented:** Updated the RLS integration fixture cleanup for current foreign key dependencies and added customer profile and review visibility cases. `mvn -q test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-071 — Allow secure public stock availability checks

- **Epic:** Checkout and tenant security. **Description:** Permit the checkout database scope to read stock only for publicly available catalog items so it can validate and reserve inventory. **Business value:** Customers can complete orders while inventory mutation and seller-only inventory views stay tenant protected.
- **Technical requirements:** Add a forward-only migration with an RLS SELECT policy for public/customer scopes; require active variants, published products and stores, and approved tenants. Preserve seller policies and update privilege boundaries.
- **Affected modules:** Database, checkout. **Database:** V29 adds `inventory_select_public`. **API:** No contract change. **UI:** None.
- **Implementation steps:** Add migration and migration notes; extend the PostgreSQL integration scenario to place an order and verify status, payment, snapshots, reservation, idempotent replay, and conflicting key reuse.
- **Dependencies:** LSOS-027, LSOS-070. **Test cases:** PostGIS-backed checkout path, stock reservation, idempotency, invalid key reuse, seller inventory access remains intact.
- **Acceptance criteria:** A valid customer cart can check out; retries with identical key/body return the original order without another reservation; changed body with the same key returns conflict; unpublished inventory remains hidden.
- **Definition of Done:** Migration and integration coverage pass with the backend suite.
- **Priority:** P0. **Estimated hours:** 4.

**Implemented:** Added the active published inventory SELECT policy and routed the transactional seller order notice through the system-scoped notification writer. The PostGIS checkout scenario now verifies order details, stock reservation, idempotent replay, and changed-payload conflict. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-072 — Verify concurrent checkout stock reservations

- **Epic:** Checkout reliability. **Description:** Exercise two customers checking out more units than the same shop has in stock at the same time. **Business value:** Prevents overselling when multiple Nagpur customers order limited local stock concurrently.
- **Technical requirements:** Use PostGIS-backed integration coverage, independent customer contexts, concurrent requests, and assertions for successful order count and persisted reservation quantity.
- **Affected modules:** Backend checkout and inventory integration tests. **Database:** No schema changes. **API:** No contract changes. **UI:** None.
- **Implementation steps:** Seed a published product with five units; create two three-unit carts; synchronize checkout starts; verify one order succeeds and one fails; verify exactly three units are reserved and only one order item exists.
- **Dependencies:** LSOS-071. **Test cases:** Two simultaneous customer checkouts compete for five units; confirm no oversell and no duplicate order item.
- **Acceptance criteria:** Exactly one checkout succeeds, one is rejected for insufficient available stock, and persisted reservations never exceed on-hand quantity.
- **Definition of Done:** Concurrency test passes under PostGIS and the full backend suite remains green.
- **Priority:** P0. **Estimated hours:** 3.

**Implemented:** Added synchronized concurrent checkout coverage with separate customer security contexts. Exactly one of two three-unit orders succeeds against five units; three units are reserved and one order item is created. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-073 — Verify concurrent same-key checkout retries

- **Epic:** Checkout reliability. **Description:** Ensure simultaneous retries from one customer using the same idempotency key resolve to one order. **Business value:** Network retries and rapid repeated taps cannot create duplicate orders or reserve stock more than once.
- **Technical requirements:** Run two synchronized checkout requests with the same authenticated customer, cart, request body, and idempotency key against PostGIS; compare response order IDs and persisted order/reservation state.
- **Affected modules:** Backend checkout integration tests. **Database:** No schema changes. **API:** No contract changes. **UI:** None.
- **Implementation steps:** Seed four units; create one two-unit cart; start two identical checkout calls; assert both return the same order ID, one order item is stored, and exactly two units are reserved.
- **Dependencies:** LSOS-071, LSOS-072. **Test cases:** Concurrent exact replay; order uniqueness; one-time inventory reservation.
- **Acceptance criteria:** Both requests return one identical order ID, one order item is persisted, and reserved quantity equals the cart request once.
- **Definition of Done:** PostGIS concurrency scenario and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 2.

**Implemented:** Added a synchronized two-thread retry test with the same user and idempotency key. Both responses resolve to one order, with one order item and two units reserved. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-074 — Verify checkout rollback on notification failure

- **Epic:** Checkout transaction integrity. **Description:** Ensure order creation, stock reservation, and cart transition roll back together if transactional notification persistence fails. **Business value:** Customers are never left with an order or unavailable stock when the order event cannot be recorded.
- **Technical requirements:** Inject a notification event failure in PostGIS integration coverage and inspect persisted order, inventory, and cart state after the transaction fails.
- **Affected modules:** Checkout and notification integration tests. **Database:** No schema changes. **API:** No contract changes. **UI:** None.
- **Implementation steps:** Create an active cart with available stock; inject a failing event writer; assert the exception; verify no order exists for the cart, reserved quantity is unchanged, and the cart remains active.
- **Dependencies:** LSOS-071, LSOS-073. **Test cases:** Downstream notification failure after order and reservation writes; transaction atomicity.
- **Acceptance criteria:** Failed notification write leaves no order, no extra reservation, and the original active cart remains retryable.
- **Definition of Done:** PostGIS rollback scenario and full backend suite pass.
- **Priority:** P0. **Estimated hours:** 2.

**Implemented:** Added a failing notification event writer to the PostGIS checkout scenario and verified that order creation and reservation roll back while the cart remains active. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-075 — Verify UPI Direct delivery checkout and VPA validation

- **Epic:** Checkout and direct payments. **Description:** Cover delivery checkout paid directly to the shop by UPI and repair the PostgreSQL VPA constraint so valid seller settings persist. **Business value:** Completes the chosen seller-collected payment path without routing customer funds through the platform.
- **Technical requirements:** Store configured seller VPA/payee snapshot on the order payment; snapshot customer delivery address; keep `platform_collected=false`; align DTO and database VPA bounds with PostgreSQL regex limits using a forward-only migration.
- **Affected modules:** Checkout, seller payment settings, Flyway. **Database:** V30 adjusts VPA constraint. **API:** Existing contracts. **UI:** None.
- **Implementation steps:** Add a valid seller VPA; check out a customer delivery cart using UPI Direct; assert payment status, payee details, delivery snapshot, and platform collection flag; update regex bounds consistently.
- **Dependencies:** LSOS-027, LSOS-071. **Test cases:** VPA constraint and service update; UPI Direct delivery; unsupported/missing VPA conflict retained; delivery address snapshot; platform never collects order funds.
- **Acceptance criteria:** Valid VPA saves successfully; UPI Direct order returns awaiting-direct-payment with seller payee details and address; persisted payment record remains non-platform-collected.
- **Definition of Done:** V30 migrates in PostGIS Testcontainers and complete backend suite passes.
- **Priority:** P0. **Estimated hours:** 3.

**Implemented:** Added V30 to replace the unsupported PostgreSQL regex bound and aligned DTO validation. Integration coverage verifies UPI Direct delivery, seller payee snapshot, customer address snapshot, and `platform_collected=false`. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-076 — Reject delivery checkout outside the shop radius

- **Epic:** Checkout and fulfilment. **Description:** Verify that a delivery address beyond the shop's configured service radius is rejected without consuming the cart or stock. **Business value:** Shops can honour their delivery boundary while customers retain a retryable cart.
- **Technical requirements:** Use PostGIS geography distance calculation with the published store address and configured radius; assert transaction state after rejection.
- **Affected modules:** Checkout and customer address integration tests. **Database:** No schema changes. **API:** No contract changes. **UI:** None.
- **Implementation steps:** Add a customer address over five kilometres from the test shop; add a stocked product to the cart; attempt delivery checkout; verify conflict, active cart, and unchanged reserved quantity.
- **Dependencies:** LSOS-071, LSOS-075. **Test cases:** Address inside radius accepted; address outside radius rejected; rejected order does not reserve stock or change cart state.
- **Acceptance criteria:** Out-of-radius delivery cannot create an order; existing cart remains active and inventory reservation count is unchanged.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 2.

**Implemented:** Added a PostGIS address beyond the configured five-kilometre radius and verified delivery checkout fails while retaining the active cart and unchanged inventory reservation. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-077 — Reject delivery checkout without address coordinates

- **Epic:** Checkout and fulfilment. **Description:** Require a geocoded customer address for delivery checkout while continuing to allow coordinate-free addresses for pickup. **Business value:** Avoids accepting delivery orders whose serviceability cannot be determined.
- **Technical requirements:** Exercise an address with null latitude/longitude against the PostGIS `ST_DWithin` delivery check and assert rejected transaction state.
- **Affected modules:** Checkout and customer address integration tests. **Database:** No schema changes. **API:** No contract changes. **UI:** None.
- **Implementation steps:** Reuse a saved address without coordinates; create a stocked active cart; attempt delivery checkout; verify rejection, active cart, and unchanged reservation.
- **Dependencies:** LSOS-075, LSOS-076. **Test cases:** Coordinate-free delivery is rejected; saved cart and stock remain intact.
- **Acceptance criteria:** Checkout rejects delivery when address coordinates are absent; no order is created, no stock is reserved, and the cart remains active.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 1.

**Implemented:** Added a delivery attempt using the saved coordinate-free office address and verified checkout rejection, cart retention, and unchanged stock reservation. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-078 — Enforce shop minimum order at checkout

- **Epic:** Checkout and fulfilment. **Description:** Verify that checkout rejects an order below the shop's configured minimum and leaves the cart retryable. **Business value:** Sellers can configure a minimum basket size without losing customer selections or reserving stock on rejected attempts.
- **Technical requirements:** Read the tenant-scoped minimum from store fulfillment settings inside the checkout transaction; compare against overflow-safe subtotal before creating order or reserving stock.
- **Affected modules:** Checkout and seller fulfillment integration tests. **Database:** No schema changes. **API:** No contract changes. **UI:** None.
- **Implementation steps:** Raise the shop minimum above a one-item cart total; attempt pickup COD checkout; verify rejection, active cart, and unchanged reservation; lower minimum and continue checkout scenario.
- **Dependencies:** LSOS-071, LSOS-077. **Test cases:** Below-minimum checkout rejected before write; minimum configuration restored; no order or stock mutation on rejection.
- **Acceptance criteria:** A cart below configured minimum cannot create an order or reserve inventory; seller can change minimum and customer retains the cart.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 2.

**Implemented:** Added a below-minimum pickup checkout case that verifies the active cart and inventory remain unchanged. Reset the fulfillment minimum to continue the rest of the scenario. `mvn -q -f backend/pom.xml test` passed: 40 tests, 0 failures, 0 errors.

## LSOS-079 — Release reservations and notify on seller rejection

- **Epic:** Seller order lifecycle. **Description:** Verify a seller rejection releases the order's reserved stock and records a customer order-status notification and immutable history entry. **Business value:** Rejected orders return stock to availability and customers receive a reliable status update.
- **Technical requirements:** Use the versioned seller transition service with tenant authorization, atomically update order/version, release each item reservation, append history, and create notification/outbox records under database RLS.
- **Affected modules:** Order management, inventory, notifications, PostGIS integration tests. **Database:** No schema changes. **API:** Existing seller transition contract. **UI:** None.
- **Implementation steps:** Create a COD order with reserved inventory; reject it at version zero; verify rejected state/version/history, one customer notification, and zero remaining reservation.
- **Dependencies:** LSOS-028, LSOS-071. **Test cases:** Seller rejects pending order; reservation release; append-only status history; customer notification; same-tenant authorization.
- **Acceptance criteria:** Rejection commits status, history, and notification atomically and restores the full reserved quantity.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 3.

**Implemented:** Added rejection/version/history/notification assertions and discovered the order status notification write was denied under seller RLS. `OrderManagementService` now routes the transactional customer notification/outbox write through the system scope, then restores seller context for audit. Full backend suite passed: 40 tests, 0 failures, 0 errors.

## LSOS-080 — Consume inventory on completed delivery

- **Epic:** Seller order lifecycle. **Description:** Verify the complete delivery transition sequence consumes reserved inventory once, records a sale movement, and notifies the customer at every status change. **Business value:** Keeps stock and sales records accurate when seller-managed deliveries are completed.
- **Technical requirements:** Apply optimistic expected-version transitions through accepted, preparing, ready, out-for-delivery, and completed; atomically decrement on-hand and reserved quantities and insert immutable sale movement.
- **Affected modules:** Order management, inventory, notifications, PostGIS integration tests. **Database:** No schema changes. **API:** Existing seller transition contract. **UI:** None.
- **Implementation steps:** Create a UPI Direct delivery order; apply all allowed transitions with returned versions; assert terminal status/history, exact stock balance, one sale movement, and five customer status notifications.
- **Dependencies:** LSOS-028, LSOS-079. **Test cases:** Full delivery lifecycle; optimistic version progression; one-time inventory consumption; append-only history; customer notification/outbox creation.
- **Acceptance criteria:** Completed delivery leaves reserved quantity zero, decrements on-hand by ordered quantity exactly once, and persists every status transition and corresponding customer notification.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 3.

**Implemented:** Added the full delivery lifecycle and verified six history entries, version 5, one sale movement, on-hand reduced from 20 to 19, reservations released to zero, and five customer status notifications. Full backend suite passed: 40 tests, 0 failures, 0 errors.

## LSOS-081 — Reject stale and terminal order transitions

- **Epic:** Seller order lifecycle. **Description:** Verify optimistic concurrency rejects an outdated expected version and the state machine prevents reopening a completed order. **Business value:** Stops stale dashboard actions from overwriting current order state or causing inventory to be consumed twice.
- **Technical requirements:** Use the real tenant-authorized transition service and PostGIS database; assert version/history and sale movement remain unchanged after both conflicts.
- **Affected modules:** Order management integration tests. **Database:** No schema changes. **API:** Existing versioned transition contract. **UI:** None.
- **Implementation steps:** Complete delivery to version five; submit a transition with version four; submit an otherwise current transition from COMPLETED; verify both return conflict and persisted state remains terminal.
- **Dependencies:** LSOS-080. **Test cases:** Stale expected version; disallowed terminal transition; history remains six entries; sale movement remains one.
- **Acceptance criteria:** Both invalid transitions are rejected, order stays completed at version five, and no additional status event or stock movement is written.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 2.

**Implemented:** Added stale-version and completed-order reopening rejection assertions, then verified version/history and sale movement are unchanged. Full backend suite passed: 40 tests, 0 failures, 0 errors.

## LSOS-082 — Serialize simultaneous seller order transitions

- **Epic:** Seller order lifecycle. **Description:** Verify two seller dashboard requests racing with the same expected order version can commit at most one transition. **Business value:** Prevents duplicated status changes, customer notifications, and downstream fulfilment side effects under rapid or concurrent requests.
- **Technical requirements:** Use two independent request threads and seller security contexts against one PostGIS order; synchronize start; validate committed order version, status history, and customer notification count.
- **Affected modules:** Order management and notification integration tests. **Database:** No schema changes. **API:** Existing versioned transition contract. **UI:** None.
- **Implementation steps:** Create an order; launch two ACCEPTED transitions at expected version zero; assert one success and one conflict; verify version one, one transition history row, and one customer notification.
- **Dependencies:** LSOS-079, LSOS-081. **Test cases:** Concurrent same-version transition race; single winning update; deduplicated status side effects.
- **Acceptance criteria:** Exactly one transition succeeds; persisted status/version/history advance once; exactly one customer status notification exists.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 2.

**Implemented:** Added synchronized concurrent transition requests with the same expected version and verified one success, one conflict, a single state/history advancement, and one customer notification. Full backend suite passed: 40 tests, 0 failures, 0 errors.

## LSOS-083 — Enforce customer and seller order ownership

- **Epic:** Tenant and order security. **Description:** Verify customer order details and seller order operations remain scoped to the authenticated owner and tenant. **Business value:** Prevents cross-customer order disclosure and cross-shop order changes.
- **Technical requirements:** Exercise customer detail and seller detail/transition services through real RLS contexts; cross-owner lookups return not-found without exposing order data.
- **Affected modules:** Order management and tenant integration tests. **Database:** No schema changes. **API:** Existing order endpoints. **UI:** None.
- **Implementation steps:** Place a shop A order; authenticate customer B and seller B; assert customer detail, seller detail, and seller transition all fail as not found; restore valid context and confirm the order can still be retried/rejected.
- **Dependencies:** LSOS-070, LSOS-081. **Test cases:** Cross-customer detail denial; cross-tenant seller detail denial; cross-tenant seller transition denial; valid owner action remains possible.
- **Acceptance criteria:** Customer B and seller B cannot infer or mutate shop A's order; valid customer and seller flows remain unaffected.
- **Definition of Done:** PostGIS integration case and complete backend suite pass.
- **Priority:** P0. **Estimated hours:** 2.

**Implemented:** Added cross-customer detail, cross-tenant seller detail, and transition rejection assertions before valid owner actions. Full backend suite passed: 40 tests, 0 failures, 0 errors.

## LSOS-084 — Verify manual subscription payment activation and RLS boundaries

- **Epic:** Subscription billing and payment security. **Description:** Exercise a seller subscription, manual payment submission, and MFA-protected admin verification through PostgreSQL with tenant RLS enabled. **Business value:** Confirms a verified subscription payment closes the invoice, activates the shop subscription, and emits one deduplicated activation notification.
- **Technical requirements:** Integration coverage for seller invoice reads/payment submission, admin verification, invoice/subscription state changes, activation notification, audit event, and duplicate verification rejection. Ensure seller invoice checks do not use row locks requiring an UPDATE RLS policy; the unique pending-attempt index and conditional state transitions enforce payment concurrency.
- **Affected modules:** Subscription plans, subscriptions, payment verification, notifications, and tenant integration tests. **Database:** No schema changes. **API:** Existing subscription/payment contracts. **UI:** None.
- **Implementation steps:** Create a monthly plan; subscribe tenant A; submit a manual payment; verify as an MFA-authenticated platform admin; assert paid/active state, one activation notice, one audit record, and rejection of a second verification.
- **Dependencies:** LSOS-058, LSOS-059, LSOS-063. **Test cases:** Seller payment attempt visibility; payment verification; one-time invoice/subscription transition; notification RLS; duplicate review conflict.
- **Acceptance criteria:** A valid admin verification marks the invoice PAID, subscription ACTIVE, and records exactly one activation notice; repeated verification cannot create additional side effects.
- **Definition of Done:** Focused PostGIS integration test and full backend suite pass.
- **Priority:** P0. **Estimated hours:** 3.

**Implemented:** Added a complete subscription-to-manual-payment integration scenario. Fixed seller invoice lookup to respect read-only invoice/subscription RLS, and wrote activation notification under the system database scope while restoring the caller scope for audit logging. Focused test and full backend suite passed: 41 tests, 0 failures, 0 errors.
