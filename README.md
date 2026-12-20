# Local Shop OS

Subscription-based hyperlocal marketplace SaaS for local shops in India. The initial pilot targets 10–20 shops in Nagpur, Maharashtra.

## Product rules

- Shops pay a monthly or annual subscription; customer orders carry 0% platform commission.
- Customers pay shops directly by seller-managed UPI or COD. Local Shop OS does not hold or settle customer order funds.
- Sellers manage their own pickup and delivery.
- Each order belongs to one shop. Each shop has a shareable storefront URL and can appear in the shared marketplace.
- The MVP tenant boundary is one shop, with multiple users able to belong to a tenant.

## Project status

This is an active implementation project. Backend modules and Flyway migrations, seller/admin/public web, and the Android-first Expo customer app are present. Customer checkout/orders/reviews/profile, seller operations/reporting/team, admin workflows, subscription billing, and notifications have implementation slices. Recent commits record work through LSOS-067.

Compilation and client bundle checks have passed for several slices, but the full automated integration/RLS/E2E/security/performance suites and production launch gates are not complete. The project is not production-ready. Review the [complete HTML project guide](docs/PROJECT_GUIDE.html) for product, architecture, feature status, local setup, and open decisions.

## Technology direction

- Backend: Java 21, Spring Boot 3, Spring Security, Spring Data JPA, PostgreSQL 16/PostGIS, Redis, Flyway.
- Web: React, TypeScript, Vite, Material UI.
- Android: React Native, TypeScript, Expo.
- Operations: Docker/Compose, Nginx, Ubuntu 24.04, GitHub Actions, Prometheus, Grafana.

## Documentation

- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md), [business model](docs/product/BUSINESS_MODEL.md), and [MVP scope](docs/product/MVP_SCOPE.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md), [database design](docs/architecture/DATABASE_DESIGN.md), [API design](docs/architecture/API_DESIGN.md), and [security architecture](docs/architecture/SECURITY_ARCHITECTURE.md)
- [Development roadmap](docs/development/DEVELOPMENT_ROADMAP.md), [phases](docs/development/DEVELOPMENT_PHASES.md), [implementation tickets](docs/development/IMPLEMENTATION_TICKETS.md), [sprint plan](docs/development/SPRINT_PLAN.md), and [Codex workflow](docs/development/CODEX_WORKFLOW.md)
- [Test strategy](docs/testing/TEST_STRATEGY.md), [acceptance criteria](docs/testing/ACCEPTANCE_CRITERIA.md), [deployment plan](docs/deployment/DEPLOYMENT_PLAN.md), and [production readiness](docs/deployment/PRODUCTION_READINESS.md)

## Local development

Use the documented local defaults in [Compose setup](infrastructure/compose/README.md) and [backend setup](backend/README.md). Web defaults to port 5173; configure the Vite proxy to match the backend port. For a concise application tour and commands, open [docs/PROJECT_GUIDE.html](docs/PROJECT_GUIDE.html) in a browser.

## Starting implementation

Work from the first ready ticket in `docs/development/IMPLEMENTATION_TICKETS.md`. Resolve its dependencies and acceptance criteria before adding application code. Keep the initial architecture a modular monolith; use Flyway for database changes and DTOs at API boundaries.
