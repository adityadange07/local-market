# Local Shop OS — Seller Web

React, TypeScript, Vite, and Material UI marketplace and operations web app. It includes public shop discovery/storefronts, customer OTP ordering and order tracking, and seller onboarding, store settings, catalogue/inventory, order operations, and billing.

## Run locally

```sh
npm install
npm run dev
```

Vite proxies `/api` to the Local Shop OS backend at `http://localhost:8082`; set `VITE_API_PROXY_TARGET` to override. Production should serve the SPA and API on one origin behind Nginx. No access token is placed in a URL or persistent local storage; the current MVP keeps the auth session in tab-scoped `sessionStorage` and rotates access tokens through the refresh API.

In Vite development mode, the admin, seller, and customer sign-in pages offer loopback-only local accounts (`admin`, `seller`, and `customer`, each with password `Test@123`). These accounts use local-only backend identities and are unavailable in production builds or non-local backend profiles.

The public marketplace is served at `/`, shareable shop storefronts use `/shop/{slug}`, customer login/cart/orders use `/customer/login`, `/customer/cart`, and `/customer/orders`, and the seller workspace is at `/seller`.

## Structure

```text
src/app/       providers and seller app shell
src/api/       typed contracts and HTTP/auth client
src/features/  marketplace, customer auth/cart/checkout/orders, seller onboarding/settings/catalogue/orders/billing
src/shared/    shared loading/error/status components
src/theme/     Material UI theme
```

API authorization remains authoritative; UI visibility is not a security boundary. Push delivery is not configured in this web slice. See [API design](../docs/architecture/API_DESIGN.md) and [security architecture](../docs/architecture/SECURITY_ARCHITECTURE.md).
