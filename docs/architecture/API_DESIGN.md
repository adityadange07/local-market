# API Design

## Conventions

Base path `/api/v1`; JSON request/response DTOs; UUID resource identifiers; ISO-8601 timestamps in UTC; currency represented as ISO currency code plus integer minor units; decimal quantities only if product requirements require weighted goods. Do not expose persistence entities. Return a consistent error body with `code`, `message`, `fieldErrors`, and `traceId`; return the same server-generated trace identifier in `X-Trace-Id`. Never leak stack traces or secrets. Map validation failures to field-level errors, malformed input to a generic client error, and unexpected failures to a generic 500. Use cursor or bounded page pagination for list endpoints, documented stable sort keys, and explicit filter allowlists. Idempotency keys are required for checkout and payment-affecting mutations where retry could duplicate effects.

OpenAPI is generated from controller contracts and security annotations, reviewed as a compatibility artifact. The backend groups version-one endpoints matching `/api/v1/**`; in local development, JSON is served at `/v3/api-docs/v1` and Swagger UI at `/swagger-ui`. Documentation endpoints are disabled by default outside the local profile. Apply bearer security per operation as controllers are implemented rather than globally, because authentication and public marketplace routes differ. Breaking changes require a new API version or a documented migration path.

## Route groups and representative contracts

| Group | Representative endpoints | Auth/authorization |
|---|---|---|
| `/auth` | `POST /otp/request`, `POST /otp/verify`, `POST /tokens/refresh`, `POST /tokens/revoke`, `/admin/mfa/enrollment/start`, `/admin/mfa/enrollment/verify`, `/admin/mfa/verify`, `/admin/mfa/recover`; local profiles only: `POST /local-account` | OTP throttled; refresh token rotation; admin role required; verified TOTP required for platform operations; local account endpoint is loopback-only and absent outside local/dev profiles |
| `/customer` | `GET/PATCH /profile`, CRUD `/addresses`, `GET/PUT /cart`, `POST /checkout`, `GET /orders`, `GET /orders/{id}`, `POST /orders/{id}/reviews`, device token registration | customer identity; order/address owner; checkout one-shop invariant |
| `/marketplace` | `GET /shops/nearby`, `GET /shops`, `GET /shops/{slug}`, `GET /shops/{slug}/products`, `GET /products/search`, `GET /products/{id}` | public approved/published data; bounded geo/search queries |
| `/seller` | `POST/GET /applications`, `GET/PUT /tenants/{tenantId}/store`, `PUT /store/address`, `/store/hours`, `/store/fulfillment`, `POST /store/publish`, product/category assignment CRUD, image upload, inventory adjustment, orders, reports, team membership | active tenant membership and permission; object tenant ownership |
| `/admin` | dashboard, shop review/approve/reject, customer search, category/plan CRUD, manual payment verify, invoice/support/analytics/audit/config | admin role plus MFA; every sensitive write audited |
| `/subscriptions` | `GET /plans`, `GET /current`, `POST /`, change/cancel, `GET /invoices`, `POST /invoices/{id}/manual-payments`, `POST /webhooks/razorpay` | seller subscription scoped to tenant; admin verify; gateway signature on webhook |

LSOS-020 shop application contracts: `POST /api/v1/seller/applications` accepts account name, display name, and normalized public slug; the server creates an onboarding tenant, draft store, and active owner membership atomically, then places the application in `PENDING_APPROVAL`. `GET /api/v1/seller/applications` returns only the caller's active owner applications. Admins with MFA and `platform.shops.read` list pending applications at `GET /api/v1/admin/shop-applications`; `POST /{tenantId}/approve` or `/reject` requires `platform.shops.review`. Rejection requires a 10–500 character reason. Review is allowed only from `PENDING_APPROVAL`; repeated review returns 409. Approval changes tenant status but leaves the store `DRAFT` until the seller completes setup and publishes it.

LSOS-021 store management is tenant-scoped under `/api/v1/seller/tenants/{tenantId}/store`: `GET/PUT` profile, `PUT /address`, `PUT /fulfillment`, `PUT /hours`, and `POST /publish`. Each tenant ID is checked against an active membership and the required tenant permission before RLS context is installed. Public `GET /api/v1/marketplace/shops/{slug}` returns the storefront only when its tenant is `APPROVED` and store is `PUBLISHED`. Hours use ISO weekdays 1–7, one same-day window per day, and an IANA timezone in fulfillment settings.

## Representative DTOs

- OTP request accepts `phone`, `purpose`, and a stable client `deviceId`; normalize Indian local numbers to E.164 and return HTTP 202 with an opaque `challengeId` and account-neutral message. Verify accepts `challengeId`, `phone`, `purpose`, six-digit `code`, and `deviceId`; invalid, expired, replayed, locked, and unknown challenges share one generic 401 response. Successful verification resolves/creates the identity according to purpose and returns a 10-minute JWT, opaque refresh token, and next action. `POST /api/v1/auth/tokens/refresh` accepts the current refresh token and rotates it; `POST /api/v1/auth/tokens/revoke` revokes its complete session family and returns 204. Replayed refresh tokens revoke that family. Never return OTP material or internal provider detail.
- JWTs use HS256 with required `iss`, `aud`, `sub`, `iat`, `exp`, and `jti` claims only. The issuer and audience are validated by the resource server; role and tenant claims are deliberately omitted and will be resolved from current database membership/permissions.
- `POST /api/v1/auth/tokens/revoke-device` requires `customer.devices.manage`; the service derives the user from the authenticated JWT rather than a client-supplied user ID. Authorization is resolved from active database grants, not token role claims. Tenant operations must use an active server-verified membership and the permission required by the action.
- Admin MFA uses TOTP enrollment (10-minute pending secret), six-digit verification, and ten one-time recovery codes. Seeds are encrypted at rest; recovery codes are hashed and audited. Successful verification returns a five-minute step-up JWT containing `amr: ["sms", "totp"]`; admin actions require both that marker and the permission grant. Recovery consumes one code and returns the same short-lived step-up token.
- `ShopSummary(id, slug, name, distance, fulfillmentOptions, categorySummary)`; `Storefront(store, address/publicLocation, hours, cataloguePage)`.
- `CartView(shop, items[{variantId, quantity, priceSnapshot, availability}], totals)`; server recalculates all prices/stock at checkout.
- `CheckoutRequest(addressId, fulfillmentMode, paymentMethod, idempotencyKey, customerNote)`; response `OrderReceipt(orderId, displayNumber, status, paymentInstruction, createdAt)`. Seller UPI details are returned only for the selected shop and are informational; no payment secret is collected.
- `OrderStatusUpdate(status, sellerNote)`; server validates allowed transition and records actor/history.
- `ManualSubscriptionPayment(amountMinor, currency, paidAt, reference, evidenceMetadata)`; pending until authorized admin verification.
- `Page<T>(items, nextCursor)` and common `ApiError` envelope.

## Validation, errors, and ownership

Validate phone normalization, identifiers, lengths, enum values, image metadata, quantities, price ranges, pagination bounds, allowed status transitions, and location radius. Checkout verifies address ownership, shop publication/approval, item ownership, current price, fulfilment support, and stock in one transaction. Seller endpoints derive tenant from session/membership and verify each resource belongs to it. Customer endpoints verify ownership of addresses, carts, orders, reviews, and device tokens. Public endpoints return only approved, published data. Admin endpoints require explicit permission; sensitive changes require reason and audit event.

OTP request limits are stored centrally with HMAC-keyed phone/IP/device subjects: one request per phone per minute, five per phone per 15 minutes, 30 per IP per 15 minutes, and 10 per device per 15 minutes. Verification has corresponding per-phone/IP/device 15-minute limits, in addition to the challenge attempt limit. All applicable bucket increments are transactional; a denied request rolls back partial bucket consumption. Resolve `X-Real-IP` only when the socket peer is in `OTP_TRUSTED_PROXY_ADDRESSES`; reverse proxies must overwrite that header. The API should not be directly reachable around the trusted proxy in production.

Refresh tokens contain a non-secret session identifier and 256-bit random secret; only SHA-256 hashes are stored. Every refresh locks the presented token/session, consumes it, and stores a replacement atomically. Reuse of a consumed token revokes all tokens in that session family. Access JWTs are stateless and may remain usable until their short expiry after logout or session revocation.

Typical status mapping: 400 invalid input; 401 missing/invalid authentication; 403 role/tenant denial; 404 absent or intentionally concealed resource; 409 stale stock/state/idempotency conflict; 422 valid shape but business rule failure; 429 rate limit; 5xx generic traceable failure. Avoid leaking whether another tenant owns an object.

## Pagination, filtering, and consistency

Bound page size (default 20, maximum 100 unless a route has a smaller cap); define deterministic ordering with a unique tie-breaker. Search filters are allowlisted; do not accept arbitrary SQL fields. Nearby queries require coordinates and bounded radius and return distance. Order lists filter by status and date within ownership scope. Return current order state plus history page. Use optimistic versioning or conditional updates for seller status changes where concurrent actors are possible.

## Webhooks

`POST /api/v1/subscriptions/webhooks/razorpay` reads raw bytes, verifies signature before accepting, persists provider event ID/payload metadata, deduplicates, responds promptly, and processes asynchronously/retryably. Store only necessary payload data with a retention policy. Browser redirects are not authoritative payment confirmation.
# Catalog API implementation (V12)

| Method | Path | Request / response | Access |
|---|---|---|---|
| GET | `/api/v1/marketplace/categories` | `CategoryView[]` of active categories | Public |
| GET | `/api/v1/marketplace/shops/{slug}/products?category=&limit=` | `ProductList` containing published product summaries | Public; only approved, published shops |
| GET | `/api/v1/seller/tenants/{tenantId}/products` | `ProductList` | Authenticated tenant member with `tenant.catalog.read` |
| POST | `/api/v1/seller/tenants/{tenantId}/products` | `ProductRequest` → `ProductView` | Authenticated tenant member with `tenant.catalog.manage` |
| PUT | `/api/v1/seller/tenants/{tenantId}/products/{productId}` | `ProductRequest` → `ProductView` | Same tenant and permission; archived products are immutable |
| POST | `/api/v1/seller/tenants/{tenantId}/products/{productId}/publish` | `ProductView` | Same tenant and permission; shop must be approved and published |
| POST | `/api/v1/seller/tenants/{tenantId}/products/{productId}/archive` | `ProductView` | Same tenant and permission |

Requests validate slug/SKU formats, positive INR minor-unit price, compare-at price not below the selling price, and active category membership. Seller listing is tenant-scoped and paginated by a bounded `limit`; public listing excludes drafts and archived products.

## Variants and inventory (V13)

| Method | Path | Request / response | Access |
|---|---|---|---|
| GET | `/api/v1/seller/tenants/{tenantId}/products/{productId}/variants` | `VariantView[]` | `tenant.catalog.read` |
| POST | `/api/v1/seller/tenants/{tenantId}/products/{productId}/variants` | `VariantRequest` → `VariantView`; initializes zero stock | `tenant.catalog.manage` |
| GET | `/api/v1/seller/tenants/{tenantId}/variants/{variantId}/inventory` | `InventoryView` | `tenant.inventory.read` |
| POST | `/api/v1/seller/tenants/{tenantId}/variants/{variantId}/inventory/adjustments` | `StockAdjustmentRequest` → `InventoryView` | `tenant.inventory.manage` |
| GET | `/api/v1/seller/tenants/{tenantId}/variants/{variantId}/inventory/movements?limit=` | `StockMovementView[]` | `tenant.inventory.read` |

Adjustment delta must be nonzero and reason nonblank (up to 240 characters). The service serializes adjustments with a row lock, rejects underflow/overflow, and commits quantity and attributable movement atomically. `409` reports an invalid stock transition; cross-tenant resources are not discoverable. Reservation and fulfillment movements are specified with checkout/order implementation.

## Product image upload (V14)

| Method | Path | Request / response | Access |
|---|---|---|---|
| GET | `/api/v1/seller/tenants/{tenantId}/products/{productId}/images` | `ProductImageView[]` | `tenant.catalog.read` |
| POST | `/api/v1/seller/tenants/{tenantId}/products/{productId}/images` | `multipart/form-data` field `file` → `ProductImageView` | `tenant.catalog.manage`; max 5 MiB |
| DELETE | `/api/v1/seller/tenants/{tenantId}/products/{productId}/images/{imageId}` | Empty response | `tenant.catalog.manage` |
| GET | `/api/v1/marketplace/shops/{shopSlug}/products/{productSlug}/images/{imageId}` | Verified image bytes | Public only when image is clean and product/store are public |

Upload content is identified from JPEG/PNG/WebP signatures; client MIME and filenames are ignored. Storage keys are generated UUIDs and are never returned. Unscanned content is private and the default scanner holds it in `PENDING_SCAN`; deployment must provide a malware-scanner adapter before public image activation. Oversize content returns `413`, unsupported signatures `415`, and unavailable/nonpublic images `404`.

Public product listing DTOs include nullable `primaryImageId` for the first clean image. Clients build the raw image route above; no storage key, scanner metadata, or private image is exposed.

## Marketplace discovery (LSOS-025)

| Method | Path | Request / response | Access |
|---|---|---|---|
| GET | `/api/v1/marketplace/shops/nearby?latitude=&longitude=&radiusMeters=&limit=&offset=` | `MarketplaceSearchPage<NearbyShopView>` with distance in meters | Public; radius 100–50,000 m |
| GET | `/api/v1/marketplace/shops/search?q=&city=&limit=&offset=` | `MarketplaceSearchPage<ShopSearchResult>` | Public; query 2–100 chars |
| GET | `/api/v1/marketplace/products/search?q=&category=&city=&limit=&offset=` | `MarketplaceSearchPage<ProductSearchResult>` | Public; query 2–100 chars |

All discovery results require an approved tenant and published store; product results also require a published product and active category. `limit` is 1–100 and `offset` 0–10,000. Search treats wildcard characters literally and sorts deterministically. Invalid coordinates, ranges, or filters return `400`; results expose only storefront fields.

## Customer addresses and cart (LSOS-026)

| Method | Path | Request / response | Access |
|---|---|---|---|
| GET | `/api/v1/customer/addresses` | `CustomerAddressView[]` | `customer.address.read` |
| POST | `/api/v1/customer/addresses` | `CustomerAddressRequest` → `CustomerAddressView` | `customer.address.write` |
| PUT | `/api/v1/customer/addresses/{addressId}` | `CustomerAddressRequest` → `CustomerAddressView` | Owner only; cross-owner result is `404` |
| DELETE | `/api/v1/customer/addresses/{addressId}` | Soft delete | Owner only |
| GET | `/api/v1/customer/cart` | `CartView` (empty view when absent) | `customer.cart.read` |
| POST | `/api/v1/customer/cart/items` | `{shopSlug, variantId, quantity}` → `CartView` | `customer.cart.write` |
| PUT | `/api/v1/customer/cart/items/{itemId}` | `{quantity}` → `CartView` | Active cart owner |
| DELETE | `/api/v1/customer/cart/items/{itemId}` | `CartView` | Active cart owner |
| DELETE | `/api/v1/customer/cart` | Abandon active cart and return empty view | `customer.cart.write` |
| GET | `/api/v1/marketplace/shops/{shopSlug}/products/{productSlug}/variants` | Active `PublicVariantView[]`, with current prices and no stock counts | Public |

Address labels/recipient/address fields are validated; optional coordinates must be a valid pair. The first saved address becomes default, and updates serialize default changes. Cart additions require an approved/published shop and active published variant; quantities are 1–100. One active cart is allowed per customer and cannot mix shops (`409` until cleared). Item prices are current product/variant prices; checkout revalidation remains mandatory.

## Checkout (LSOS-027)

| Method | Path | Request / response | Access |
|---|---|---|---|
| PUT | `/api/v1/seller/tenants/{tenantId}/store/payment-settings` | `{upiVpa, payeeName}` → `StorePaymentSettingsView` | `tenant.store.manage` |
| POST | `/api/v1/customer/checkout` | `CheckoutRequest` + `Idempotency-Key` header → `OrderView` | `customer.orders.create` |
| GET | `/api/v1/customer/orders?offset=&limit=` | `OrderPage` with current status and history | `customer.orders.read_own`; owner scope; offset 0–10000, limit 1–100 |
| GET | `/api/v1/customer/orders/{orderId}` | `OrderDetailView` | `customer.orders.read_own`; order owner only |
| POST | `/api/v1/customer/orders/{orderId}/reviews` | `{rating: 1..5, body?: string}` → `ReviewView` | `customer.orders.read_own`; own completed order; one review per order |
| GET | `/api/v1/customer/orders/{orderId}/reviews` | `ReviewView` | `customer.orders.read_own`; own review; 404 if absent |
| GET | `/api/v1/marketplace/shops/{slug}/reviews?offset=&limit=` | `ShopReviewPage` (items, average, count) | public; only approved/published shop reviews |
| GET | `/api/v1/seller/tenants/{tenantId}/orders?status=&offset=&limit=` | `OrderPage` | `tenant.orders.read`; active membership; forced tenant RLS |
| GET | `/api/v1/seller/tenants/{tenantId}/orders/{orderId}` | `OrderDetailView` | `tenant.orders.read`; order must belong to tenant |
| POST | `/api/v1/seller/tenants/{tenantId}/orders/{orderId}/transitions` | `{targetStatus, expectedVersion, note}` → `OrderDetailView` | `tenant.orders.manage`; stale version or invalid transition returns 409 |
| GET | `/api/v1/seller/tenants/{tenantId}/members` | `TeamMemberView[]` | `tenant.members.read`; active tenant |
| POST | `/api/v1/seller/tenants/{tenantId}/members` | `{phone, roleCode}` → `TeamMemberView` | `tenant.members.manage`; existing active account; role is manager/staff |
| PUT | `/api/v1/seller/tenants/{tenantId}/members/{userId}` | `{roleCode}` → `TeamMemberView` | `tenant.members.manage`; cannot change owner role |
| DELETE | `/api/v1/seller/tenants/{tenantId}/members/{userId}` | 200 empty | `tenant.members.manage`; owner cannot be removed |
| GET | `/api/v1/seller/tenants/{tenantId}/reports/sales?fromDate=&toDate=` | `SellerSalesSummary` | `tenant.reports.read`; max 91 calendar days, IST date boundaries |
| GET | `/api/v1/customer/profile` | `CustomerProfileView` | `customer.profile.read`; current user only |
| PUT | `/api/v1/customer/profile` | `{displayName, email?}` → `CustomerProfileView` | `customer.profile.write`; current user only |

## Subscription billing (LSOS-029)

| Method | Path | Request / response | Access |
|---|---|---|---|
| GET | `/api/v1/subscriptions/plans` | Active `SubscriptionPlanView[]` | Authenticated; active plans only |
| GET | `/api/v1/subscriptions/tenants/{tenantId}/current` | `SubscriptionView` | `tenant.subscriptions.read`; tenant owner scope |
| GET | `/api/v1/subscriptions/tenants/{tenantId}/invoices` | Latest 100 `SubscriptionInvoiceView[]` | `tenant.subscriptions.read`; tenant owner scope |
| POST | `/api/v1/subscriptions/tenants/{tenantId}` | `{planId}` → `SubscriptionView` in `PENDING_PAYMENT` | `tenant.subscriptions.manage`; one pending/current subscription |
| GET | `/api/v1/admin/subscription-plans` | All plan versions | MFA + `platform.plans.manage` |
| POST | `/api/v1/admin/subscription-plans` | `SubscriptionPlanRequest` → new plan version | MFA + `platform.plans.manage` |
| POST | `/api/v1/admin/subscription-plans/{planId}/deactivate` | Deactivate plan version | MFA + `platform.plans.manage` |
| GET | `/api/v1/admin/subscription-invoices?tenantId=&limit=` | Invoice list, limit 1–100 | MFA + `platform.invoices.read` |
| POST | `/api/v1/subscriptions/tenants/{tenantId}/invoices/{invoiceId}/razorpay-order` | `Idempotency-Key` → `{attemptId,gatewayOrderId,keyId,amountMinor,currency}` | `tenant.subscriptions.manage`; gateway order is created server-side |
| GET | `/api/v1/subscriptions/tenants/{tenantId}/invoices/{invoiceId}/payment-attempt` | Current `CREATING`, `PENDING`, or `AUTHORIZED` attempt | `tenant.subscriptions.read`; invoice owner only; 404 when none |
| POST | `/api/v1/subscriptions/tenants/{tenantId}/invoices/{invoiceId}/manual-payment` | `{reference}` + `Idempotency-Key` → `PaymentAttemptView` | `tenant.subscriptions.manage`; pending report only |
| POST | `/api/v1/subscriptions/webhooks/razorpay` | Raw body + Razorpay signature and event ID headers | Public ingress; HMAC signature required; deduplicated provider event |
| GET | `/api/v1/admin/subscription-payments?limit=` | Pending manual `PaymentAttemptView[]` | MFA + `platform.subscription_payments.verify` |
| POST | `/api/v1/admin/subscription-payments/{attemptId}/verify` | `{approved,reason}` → `PaymentAttemptView` | MFA + `platform.subscription_payments.verify`; approval requires amount/currency match |
| GET | `/api/v1/admin/subscription-payments/webhook-events?status=&limit=` | Sanitized webhook processing records | MFA + `platform.subscription_payments.verify` |
| GET | `/api/v1/admin/categories` | All shared categories, including inactive | MFA + `platform.categories.manage` |
| POST | `/api/v1/admin/categories` | `AdminCategoryRequest` → created category | MFA + `platform.categories.manage` |
| PUT | `/api/v1/admin/categories/{categoryId}` | `AdminCategoryRequest` → updated category | MFA + `platform.categories.manage`; active parent required; cycles rejected |
| GET | `/api/v1/admin/audit-logs?beforeCreatedAt=&beforeId=&limit=` | Latest audit records, limit 1–100 | MFA + `platform.audit.read`; cursor fields supplied together |
| GET | `/api/v1/admin/customers?phone=` | Exact normalized-phone match or latest 100 customers; numbers masked | MFA + `platform.customers.read` |
| GET | `/api/v1/admin/analytics/summary` | Bounded operational counts and current Nagpur-day order totals | MFA + `platform.analytics.read` |
| GET | `/api/v1/customer/support-tickets?limit=&offset=` | Own support tickets; limit 1–50 | `customer.support.manage` |
| POST | `/api/v1/customer/support-tickets` | `{orderId?, subject, message}` → `OPEN` ticket | `customer.support.manage`; order must belong to caller |
| GET | `/api/v1/admin/support-tickets?status=&limit=&offset=` | Bounded support queue | MFA + `platform.support.read` |
| POST | `/api/v1/admin/support-tickets/{ticketId}/status` | `{status, note}` → updated ticket | MFA + `platform.support.manage`; valid state transition and audit |

Admin category payloads contain `parentId`, `name`, `slug`, `description`, `sortOrder`, and `active`. The server validates unique slug, nonnegative order, valid parent, and acyclic hierarchy. Category deactivation preserves existing product references.

## Notifications and device registrations (LSOS-031)

| Method | Path | Request / response | Access |
|---|---|---|---|
| GET | `/api/v1/customer/notifications?offset=&limit=` | `NotificationPage`; offset 0–10000, limit 1–100 | `customer.notifications.read`; own user audience |
| POST | `/api/v1/customer/notifications/{id}/read` | Empty body → 200 | `customer.notifications.read`; own notification |
| PUT | `/api/v1/customer/devices` | `{token,platform}` → `DeviceTokenView` | `customer.devices.manage`; token encrypted at rest |
| DELETE | `/api/v1/customer/devices/{id}` | Empty body → 200 | `customer.devices.manage`; own device only |
| GET | `/api/v1/seller/tenants/{tenantId}/notifications?offset=&limit=` | `NotificationPage` | `tenant.orders.read`; tenant audience under RLS |
| POST | `/api/v1/seller/tenants/{tenantId}/notifications/{id}/read` | Empty body → 200 | `tenant.orders.read`; tenant notification |

Notifications are created in the source business transaction with a deduplicated outbox record. The scheduled delivery worker sends Expo pushes, retries transient failures, reconciles provider receipts, and deactivates invalid tokens. Delivery is at-least-once; clients deduplicate with the stable notification ID. In-app inbox access remains available independently.

Plan changes create a new version; old versions remain available for invoice and subscription history. Creating a subscription creates an open invoice but does not activate it. A signed `payment.captured` event or an MFA-authorized manual approval activates it; redirects and `payment.authorized` events do not.

`CheckoutRequest` selects `DELIVERY` or `PICKUP`, a delivery address when required, and `UPI_DIRECT` or `COD`. Checkout rejects stale/unavailable cart items, changed prices are captured at the current price, enforces minimum order and delivery radius, and reserves stock atomically. UPI Direct responses include only the shop's configured VPA/payee; COD has no gateway charge. Both create a shop-side payment status and never route order funds through the platform. The same idempotency key/body returns the original order; reusing the key with different choices returns `409`.
