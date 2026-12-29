# Flyway migrations

Place versioned, forward-only Flyway SQL migrations here. `V1` verifies PostGIS is provisioned; `V2` creates global identity/RBAC tables and seeds immutable MVP role and permission codes; `V3` creates tenants, memberships, and stores; `V4` enables and forces RLS with fail-closed tenant/user context policies; `V5` creates purpose-bound OTP challenge storage with a keyed digest and bounded verification state; `V6` stores HMAC-keyed distributed request-limit counters; `V7` creates refresh-token session families and revocation state; `V8` stores encrypted admin TOTP credentials, hashed recovery codes, and restricted MFA events; `V9` creates append-only, redacted authorization audit events; `V10` adds shop application permissions and onboarding visibility/transition policies; `V11` adds tenant-scoped store addresses, hours, fulfillment settings, and public-read RLS policies. Hibernate validates mappings only. Migration sequencing and RLS expectations are in [DATABASE_DESIGN.md](../../../../../docs/architecture/DATABASE_DESIGN.md) and [IDENTITY_TENANCY_DECISIONS.md](../../../../../../docs/architecture/IDENTITY_TENANCY_DECISIONS.md).
# Version 12 — Catalog categories and products

`V12__catalog_categories_and_products.sql` seeds the global active category taxonomy and creates tenant/store-owned products. Product prices use integer INR minor units; SKUs and slugs are unique within a tenant. Product lifecycle is `DRAFT`, `PUBLISHED`, or `ARCHIVED`. Row-level security permits tenant-scoped seller access and exposes published products only for approved tenants with published stores. The migration grants the runtime role the minimum catalog table privileges.

# Version 13 — Product variants and inventory

`V13__product_variants_and_inventory.sql` adds tenant-owned product variants, nonnegative on-hand inventory, and append-only stock movements. Adjustments lock the inventory row and insert one attributable movement in the same transaction. Checkout reservations and order-driven stock changes are intentionally deferred to LSOS-027.

# Version 14 — Product image metadata

`V14__product_images.sql` records generated object keys, verified image type, size, digest, scan state, ordering, and actor. Forced RLS restricts seller reads/writes to their tenant; public reads require a clean scan result and a published product/store under an approved tenant. Object bytes live behind the `FileStorage` adapter, not in PostgreSQL.

# Versions 15–16 — Customer addresses and carts

`V15__customer_addresses_and_carts.sql` adds owner-scoped customer addresses, one active single-shop cart per customer, and cart items constrained to the cart tenant and product variant. `V16__public_product_variant_reads.sql` permits public/customer reads of active variants only when their product, store, and tenant are public. Both migrations force RLS and grant only the runtime operations required by the APIs.

# Version 17 — Checkout and stock reservations

`V17__checkout_orders_and_reservations.sql` adds seller UPI settings, immutable order snapshots, payment method records, initial status history, idempotency constraints, and inventory reservations. Checkout reserves stock under row locks in the same transaction that creates the order and moves the cart to `ORDERED`. Order payment records are constrained to UPI Direct or COD and cannot represent funds collected by the platform.

# Version 18 — Seller order workflow

`V18__seller_order_workflow.sql` adds optimistic order versions, permits append-only seller status history, indexes tenant order queues, and records fulfilled sales as stock movements. Rejection releases reserved stock; completion consumes both reserved and on-hand quantities.

# Version 19 — Subscription plans and invoices

`V19__subscription_plans_and_invoices.sql` adds versioned INR monthly/annual plans, one pending/current subscription per tenant, period and grace metadata, and immutable invoice snapshots with controlled OPEN-to-PAID/VOID state transitions. RLS separates tenant reads from MFA-authorized platform plan and invoice operations.

# Version 20 — Subscription payment attempts and webhooks

`V20__subscription_payment_attempts_and_webhooks.sql` adds idempotent Razorpay/manual attempts and a signature-verified provider event inbox. Tenant RLS permits sellers to initiate attempts and review only their shop's records; platform MFA permissions gate manual verification and webhook diagnostics; system scope processes verified gateway captures. Webhook payloads store only selected payment fields, never the raw request.

# Version 21 — Notifications and device registrations

`V21__notifications_and_devices.sql` adds user/tenant inbox notifications, a transactional delivery outbox, and RLS-owned device token records. Notification content is immutable and only `read_at` may change; device tokens are stored encrypted and indexed by a one-way hash. Order and subscription event creation writes inbox/outbox records atomically.

# Version 22 — Notification delivery leases and receipts

`V22__notification_delivery_leases_and_receipts.sql` adds expiring worker leases, bounded attempt states, terminal/no-device states, and Expo ticket receipt storage. System-scoped RLS grants let concurrent workers claim with `SKIP LOCKED`, resolve active users/devices, and deactivate provider-invalid tokens.

# Version 23 — Single pending subscription payment attempt

`V23__one_pending_payment_attempt_per_invoice.sql` permits at most one creating, pending, or authorized payment attempt per invoice. The seller API can read that attempt to resume checkout or show manual verification status.

# Version 24 — Admin category management

`V24__admin_category_management.sql` grants the least runtime privileges needed for MFA-authorized platform category create/update operations. Categories remain shared, global data; API validation protects parent hierarchy and public catalogue selection.

# Version 25 — Customer support tickets

`V25__customer_support_tickets.sql` adds owner-scoped customer requests with optional order/tenant references, a small status lifecycle, resolution notes, forced RLS, and bounded queue indexes. Customers can insert/read their own tickets; platform operations can review and update through permission-gated APIs.

# Version 26 — Admin login OTP purpose

`V26__admin_login_otp_purpose.sql` allows the existing `ADMIN_LOGIN` OTP flow in the persisted challenge table, matching the application enum and admin sign-in API.

# Version 30 — UPI VPA PostgreSQL regex compatibility

`V30__upi_vpa_regex_compatibility.sql` replaces a VPA constraint repetition bound that PostgreSQL's POSIX regex engine cannot compile. The supported format now aligns with the `VARCHAR(270)` column: a 2–205 character local part and 2–64 character domain. The request DTO enforces the same bounds.

# Version 29 — Public inventory availability reads

`V29__public_inventory_availability_reads.sql` lets public/customer database scopes read inventory only for active variants of published products at published stores in approved tenants. This supports public availability checks and checkout reservation validation; seller inventory mutations and tenant-specific APIs remain seller-scoped.
