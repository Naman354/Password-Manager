# Security Verification Checklist (M0–M7)

**Status:** Active M0 Baseline  
**Purpose:** Operational verification gate complementing [THREAT_MODEL.md](./THREAT_MODEL.md) and [AGENTS.md](../AGENTS.md). Passing unit tests alone never proves security; every relevant check below must be verified with tests, inspection, or documented review before closing its milestone.

---

## M0 — Requirements, Architecture & Threat Model (Current Gate)

- [x] `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/THREAT_MODEL.md`, and `docs/ADRS/0001`–`0006` written and consistent.
- [x] Plaintext boundary unambiguous (client RAM only while unlocked; zero plaintext on backend, PostgreSQL, `localStorage`, `sessionStorage`, IndexedDB, `chrome.storage`, or logs).
- [x] Master-password recovery explicitly documented as out of scope / deferred in v1.
- [x] Online-write, offline-read full vault sync and `expectedRevision` stale-write protection documented without offline queues, cursors, or tombstones.
- [x] Unresolved security-critical decisions tracked and flagged before their target milestones (see M2 crypto audit, M4/M6 auth & MV3 UX, M7 deployment).
- [x] Git repository initialized with `.gitignore` and `.env.example` (no `.env` or real credentials).

## M1 — Repository & Application Shell

- [ ] `pnpm` workspace builds cleanly (`apps/web`, `apps/api`, `apps/extension`, `packages/*`).
- [ ] Strict CSP headers configured on `apps/web` (no `'unsafe-inline'`, no `'unsafe-eval'`).
- [ ] Express security headers, strict CORS allowlist, payload size limits, and request-body/auth-header log redaction active in `apps/api`.
- [ ] MV3 manifest in `apps/extension` uses minimal permissions only (no `<all_urls>`).
- [ ] CI runs lint, typecheck, unit/integration tests, and secret/dependency scanning.

## M2 — Cryptographic Core (`packages/crypto`)

- [ ] Pre-M2 Argon2id WASM dependency audit completed and approved by owner.
- [ ] Desktop + mobile + Brave/Chromium unlock latency benchmarks completed and Argon2id parameters documented.
- [ ] Round-trip AES-256-GCM + Argon2id tests pass (VEK wrapping + record encryption + backup encryption).
- [ ] Wrong master password, modified ciphertext, wrong 96-bit nonce, and swapped/modified AAD (`vaultId`, `recordId`, `schemaVersion`, `kdfParams`) all fail authentication.
- [ ] Nonces verified generated via CSPRNG (`crypto.getRandomValues`) and never reused.
- [ ] Non-extractable `CryptoKey` (`extractable: false`) verified for unwrapped VEK where supported.
- [ ] Automated test proves master password, KEK, and plaintext VEK never touch API mocks or logs.

## M3 — Local Vault & Everyday UX

- [ ] IndexedDB (Dexie) inspection confirms only ciphertext, wrapped VEK, KDF metadata, and `lastSyncedAt` are persisted.
- [ ] `localStorage`, `sessionStorage`, cookies, URLs, and console logs contain zero plaintext secrets or keys.
- [ ] Offline read/search/copy works without network; write/edit/delete/import controls are disabled offline.
- [ ] Manual lock and inactivity auto-lock clear in-memory VEK references and immediately lock UI.
- [ ] First-run flow clearly warns that recovery is unavailable in v1 and Google sign-in cannot decrypt the vault.
- [ ] Plaintext copy/export actions show exposure warnings; clipboard timer notes OS clipboard history limitations.

## M4 — Google OIDC Auth, Authoritative Sync & Backups

- [ ] Google OIDC PKCE (`S256`) verifies signature, `iss`, `aud`, `exp`, `nonce`, `email_verified`, and allowlisted `sub`/`email`.
- [ ] Non-allowlisted Google accounts rejected (`403`).
- [ ] Every vault & backup endpoint authorizes strictly against server-verified `session.userId`; IDOR tests pass.
- [ ] Online writes enforce atomic `expectedRevision` in PostgreSQL; concurrent stale write returns `409 Conflict` and triggers full cache refresh without overwriting newer data.
- [ ] Reconnect performs 4-step full sync (fetch `GET /vault`, Zod validate, atomic Dexie/`chrome.storage.local` replace, update `lastSyncedAt`).
- [ ] PostgreSQL inspection confirms zero plaintext credentials in `vault_records`, `vault_backups`, `vaults`, or `JSONB` columns.
- [ ] Encrypted cloud backups (10 recent snapshots retained) and `.vaultbackup.json` export/restore tested end-to-end on a clean profile.

## M5 — Developer Workspace & Local Insights

- [ ] Developer workspace records share the exact same `packages/crypto` envelope encryption boundary.
- [ ] `.env` snippet copy actions warn clearly of plaintext exposure and never write files automatically to disk or logs.
- [ ] Local weak/reused password checks run strictly client-side after unlock, can be disabled, and make zero external network requests.

## M6 — Chromium & Brave MV3 Extension

- [ ] Minimum permissions verified (`activeTab` + optional host permissions; no unapproved `<all_urls>`).
- [ ] MV3 service-worker VEK lifecycle reviewed and tested (including idle suspension behavior).
- [ ] Google OIDC PKCE flow (`launchWebAuthFlow` or approved handshake) tested on both **Chromium/Chrome** and **Brave**.
- [ ] Content scripts never receive VEK or full vault; only the single user-selected credential for exact verified origin.
- [ ] Lookalike domains and insecure `http://` pages refused by default; explicit user gesture required; never auto-submits forms.
- [ ] Full encrypted vault cache refresh + `lastSyncedAt` + offline read-only autofill tested in extension.

## M7 — Hardening & Private Deployment

- [ ] Deployment ADR (`0005`) finalized (VPS vs. managed PaaS; public HTTPS vs. VPN/Tailscale).
- [ ] Security tests executed: XSS injection payloads, CSRF (if cookies used), IDOR, rate limiting, CSP verification, dependency audit (`pnpm audit`).
- [ ] Full browser compatibility matrix passed on **Chrome/Chromium** and **Brave** (plus mobile PWA).
- [ ] Restore runbook and residual risks reviewed and accepted by owner before any real credentials enter the vault.
