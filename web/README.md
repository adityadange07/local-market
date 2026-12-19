# Local Shop OS — Seller Web

React, TypeScript, Vite, and Material UI seller dashboard. The initial vertical slices support seller OTP login, shop application selection/onboarding, store settings and publication, product images and inventory, order queue/status transitions, and subscription/invoice management.

## Run locally

```sh
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:8080`; set `VITE_API_PROXY_TARGET` to override. Production should serve the SPA and API on one origin behind Nginx. No access token is placed in a URL or persistent local storage; the current MVP keeps the auth session in tab-scoped `sessionStorage` and rotates access tokens through the refresh API.

The public marketplace is served at `/`, shareable shop storefronts use `/shop/{slug}`, and the seller workspace is at `/seller`.

## Structure

```text
src/app/       providers and seller app shell
src/api/       typed contracts and HTTP/auth client
src/features/  auth, onboarding, store settings, catalogue/images/inventory, orders, billing
src/shared/    shared loading/error/status components
src/theme/     Material UI theme
```

API authorization remains authoritative; UI visibility is not a security boundary. Push delivery is not configured in this web slice. See [API design](../docs/architecture/API_DESIGN.md) and [security architecture](../docs/architecture/SECURITY_ARCHITECTURE.md).
