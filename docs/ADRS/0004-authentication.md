# ADR-0004: Account Authentication & Session Architecture

- **Status:** Accepted (Google OIDC with PKCE + allowlist; extension & cookie/token mechanics detailed before M4/M6)
- **Date:** 2026-11-27
- **Deciders:** Project Owner, Lead Engineer

## Context

The blueprint distinguishes **account authentication** (proving identity to `apps/api` to access sync/backup endpoints) from **vault unlock** (deriving the KEK locally from the master password to unwrap the VEK). Per owner decision, v1 uses **Google OIDC with PKCE**, restricted to an explicitly allowlisted account, while keeping master-password vault unlocking completely separate.

## Decision

1. **Google OIDC with Authorization Code Flow + PKCE:**
   - Authenticate users to `apps/api` via Google OIDC using **Authorization Code + PKCE (`S256`)**, verifying ID token signature (Google JWKS), `iss`, `aud`, `exp`, `nonce`, and `email_verified === true`.
   - **Strict Single-Owner Allowlist:** Configure `ALLOWED_GOOGLE_EMAIL` and/or `ALLOWED_GOOGLE_SUB` in server environment variables. Any Google account not matching the allowlist is rejected with `403 Forbidden` (no open public signup).
   - Store verified `email` and immutable `oidcSubject` (`sub`) in PostgreSQL `users`.
2. **Complete Separation from Vault Unlock:**
   - Google OIDC tokens and app sessions grant access **only** to the encrypted vault API (`GET /vault`, online writes, `vault_backups`).
   - The master password is **never** sent to Google or `apps/api`, and signing in with Google **cannot** decrypt the vault or reset/recover a forgotten master password. Onboarding and settings screens must state this explicitly.
3. **Session & Device Management (PostgreSQL + Prisma):**
   - On successful OIDC verification, `apps/api` records/updates a `devices` row and creates a `sessions` row storing a cryptographic hash (`tokenHash`) of the session token, expiration, and revocation state.
   - Every vault API endpoint authorizes strictly against `session.userId` (never a client-supplied user ID).
   - Sessions support per-device revocation (`devices`/`sessions`), short lifetimes/sliding rotation, and security event logging (`security_events`).
4. **Open Implementation Details to Finalize Before M4 / M6:**
   - **PWA session transport (`apps/web`):** `HttpOnly`, `Secure`, `SameSite=Lax`/`Strict` cookie + CSRF token vs. short-lived bearer/refresh token (dependent on whether web and API share an origin at deployment, ADR-0005).
   - **MV3 extension OIDC flow (`apps/extension`):** Chromium + **Brave** compatibility for `chrome.identity.launchWebAuthFlow` with Google OIDC PKCE (note: `chrome.identity.getAuthToken` is Chrome-specific and unreliable in Brave/unpacked Chromium builds, so `launchWebAuthFlow` + PKCE or explicit extension-link handshake with `apps/api` must be verified on Brave before M6).

## Consequences

- **Positive:** No account passwords to store or rate-limit on the backend; strong phishing-resistant MFA inherited from the owner's Google account; clean device/session revocation in PostgreSQL.
- **Negative / Trade-offs:** Sync login and online writes depend on Google OIDC availability (offline read cache continues to work without network/OIDC); Brave compatibility with Google OIDC redirect URIs in MV3 must be tested explicitly.
