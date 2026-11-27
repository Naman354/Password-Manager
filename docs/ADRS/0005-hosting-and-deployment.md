# ADR-0005: Hosting & Private Deployment Topology

- **Status:** Deferred (until application is functional; revisit prior to M7 / production deployment)
- **Date:** 2026-11-27
- **Deciders:** Project Owner, Lead Engineer

## Context

This is a private personal deployment (not a public multi-tenant SaaS), comprising:

- Static PWA (`apps/web`)
- Express sync/auth API (`apps/api` + Prisma ORM)
- PostgreSQL database
- Chromium/Brave MV3 extension (`apps/extension`)

Per owner decision, final hosting and deployment topology selection is **deferred until the application is functional** (`M1`–`M6` develop and test locally against local PostgreSQL + localhost HTTPS/dev servers).

## Candidate Topologies (For Later Selection Before M7)

- **Option A — Self-Hosted Single VPS:** Docker Compose + Caddy/Nginx reverse proxy (serving `apps/web` and `/api/*` on the same origin over HTTPS, optional Tailscale/VPN restriction) + private PostgreSQL.
- **Option B — Managed PaaS + Managed PostgreSQL:** Static CDN for `apps/web` + container PaaS for `apps/api` + managed PostgreSQL (requiring explicit cross-origin CORS/cookie or token alignment).

## Non-Negotiable Invariants (Active Immediately Across Local Dev & Future Prod)

1. Separate `development` and `production` environments and PostgreSQL databases.
2. Production HTTPS mandatory; HSTS, strict CSP, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer` enforced at reverse proxy/edge.
3. PostgreSQL never exposed publicly without TLS, strong credentials, and network allowlisting.
4. `DATABASE_URL`, Google OIDC client secrets, and session signing secrets supplied via environment/secret manager only; `.env` is never committed (`.env.example` contains placeholders only).
5. Local development must be configurable cleanly against same-origin proxy or explicit localhost CORS allowlist so `apps/web`, `apps/api`, and `apps/extension` remain deployable under either Option A or Option B.

## Consequences

- **Positive:** Avoids premature infrastructure lock-in while keeping `apps/api` and `apps/web` portable between same-origin VPS and split PaaS hosting.
- **Remaining decision before M7:** Final selection of Option A vs. Option B, public HTTPS vs. VPN/Tailscale access, and production off-box PostgreSQL backup strategy.
