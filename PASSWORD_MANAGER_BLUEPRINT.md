# Personal Password & Secrets Manager — Product Blueprint

**Version:** 0.1  
**Status:** Initial build specification  
**Primary objective:** Replace scattered Notes-app secrets with a secure, local-first vault that is pleasant for non-technical users and genuinely useful to developers.

---

## 1. Product definition

Build a private, local-first password and secrets manager with:

- Offline access on phone and laptop after the vault has been synced to that device.
- Encrypted cloud synchronization and versioned encrypted backups.
- A browser extension for password suggestions, autofill, and save/update prompts.
- A simple everyday experience and a separate Developer workspace.
- Client-side encryption: the server stores ciphertext and cannot decrypt vault entries using its database contents alone.

This is initially a **private personal deployment**, not a public multi-tenant service. Keep account data scoped by user from the beginning, but do not build team administration or public-service features in v1.

### Product principles

1. Security is part of every layer, not a final feature.
2. The everyday path should require as few actions as possible.
3. Offline access must not depend on a live API connection.
4. Never silently overwrite a conflicting edit or delete.
5. Developer features are first-class, not an afterthought.
6. Prefer understandable, auditable behavior over clever automation.

## 2. Scope

### V1 — required

**Vault and item management**

- Login credentials: title, website/domain, username, password, notes, tags, favorite.
- Secure notes.
- API keys and tokens.
- Database credentials and connection strings.
- SSH key records (private key material treated as highly sensitive).
- Wi-Fi credentials.
- Recovery codes and other custom secret fields.
- Custom fields and reusable item templates.
- Categories, tags, favorites, recent items, and fast search.
- Add, view, edit, duplicate, archive, and delete items.

**Productivity**

- Secure password and passphrase generator.
- Password visibility toggle; hidden by default.
- One-click copy for username, password, and individual fields.
- Configurable clipboard clearing where browser/platform support permits; explain that clipboard clearing cannot guarantee removal from clipboard history or other apps.
- Auto-lock after inactivity and manual lock.
- Import from a clearly documented CSV format; encrypted backup export/import.
- Human-readable formatted copy/share for an item. This is a **plaintext clipboard/export action**, not encrypted sharing. Warn before copying a whole secret record.

**Local-first and sync**

- Installable PWA with offline app shell.
- Encrypted local record store.
- Add/edit/delete while offline; queue changes for later sync.
- Automatic sync when connectivity returns.
- Conflict detection with a user choice to compare/keep either version; never silently discard one side.
- Encrypted cloud backup snapshots and retained versions.
- Sync status visible to the user: Synced / Pending / Conflict / Offline / Error.

**Browser extension**

- Chromium Manifest V3 extension.
- User-invoked credential suggestions and autofill.
- Exact-origin/domain matching; do not suggest credentials for lookalike domains.
- Detect likely registration/login forms and offer to save or update after submission.
- Generate a password from the extension during account creation.
- Do not auto-submit forms.
- Request minimum permissions; use optional host permissions or `activeTab` where feasible rather than broad all-sites access.

**Developer workspace**

- Group secrets by project/environment (for example, Project A → Development / Staging / Production).
- Templates for API token, database URL, SSH key, cloud credential, and environment variable.
- Copy one field, a selected group, or a generated `.env` snippet.
- Clearly label export/copy actions as plaintext exposure.
- No direct deployment, shell execution, or automatic injection into projects in v1.

**Local-only security insights**

- Optional checks for weak and reused passwords, computed on-device after unlock.
- User can disable this feature.
- No external breach lookup or sending passwords/hashes to third parties in v1.

### Explicitly out of scope for v1

- TOTP authenticator.
- Encrypted share links, shared vaults, teams, and permission management.
- Admin recovery, email OTP master-key recovery, recovery-key escrow, and trusted-contact recovery.
- Automated password changing on websites.
- Passkey storage/management.
- AI analysis of vault contents.
- Public SaaS onboarding, billing, and multi-tenant administration.

**Recovery warning:** Until a recovery design is added and tested, forgetting the master password can make the vault permanently inaccessible. Do not imply that account login, Google sign-in, or an email OTP can decrypt an existing vault.

## 3. UX and navigation

### Two experiences, one vault

**Everyday mode** should be the default. It uses plain language, clear labels, familiar categories, and minimal visible technical detail.

**Developer workspace** is an explicit section or mode, not a separate product or separate encryption system. It exposes project/environment grouping, structured secret fields, and `.env` helpers.

### Main navigation

1. **Vault** — search, categories, favorites, recent items, add button.
2. **Generator** — password/passphrase generation and strength feedback.
3. **Developer** — projects, environments, API keys, database credentials, SSH keys, environment sets.
4. **Security** — optional local-only weak/reused password report and device/lock settings.
5. **Settings** — sync, backup, import/export, auto-lock, appearance, account/device management.

### Key UX flows

**First run**

- Explain the difference between account sign-in and vault unlock.
- Create the master password and show a clear warning that recovery is not available in v1.
- Explain that the master password is never sent to the server.
- Create the encrypted vault and encourage the user to enable cloud backup.

**Add a credential**

- One prominent “Add item” action.
- Choose a plain-language template, with “More types” for advanced records.
- Offer password generation inline.
- Keep optional fields collapsed until requested.

**Autofill**

- Show the matching website and account before filling.
- Require a user gesture to fill.
- Never auto-submit.
- For uncertain domain matches, do not fill; explain why.

**Offline state**

- Make offline status obvious but unobtrusive.
- Continue to allow local viewing/editing when unlocked.
- Queue mutations and show pending sync count.
- Surface conflicts as tasks to resolve, not silent errors.

**Destructive actions**

- Confirm permanent deletion and bulk export.
- Use archive as the less destructive default where appropriate.
- Keep a recoverable encrypted version history for accidental edits/deletes, with retention rules.

## 4. Recommended technical architecture

Use a TypeScript monorepo so the web app, extension, API, crypto code, schemas, and sync rules share types and validation.

### Stack

| Area                   | Recommendation                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------- |
| Monorepo               | pnpm workspaces                                                                        |
| Web client             | React + TypeScript + Vite                                                              |
| Offline web app        | PWA service worker + IndexedDB                                                         |
| Local database wrapper | Dexie over IndexedDB                                                                   |
| Browser extension      | Chrome/Chromium Manifest V3 + React + TypeScript                                       |
| Backend                | Node.js + Express + TypeScript                                                         |
| Cloud database         | MongoDB                                                                                |
| API validation         | Zod schemas shared through a package                                                   |
| Encryption             | Web Crypto API for AES-GCM; maintained Argon2id WASM implementation for key derivation |
| Testing                | Vitest for unit/integration; Playwright for web E2E; extension-specific browser tests  |

Do not select a cryptographic package solely because an agent suggests it. Before adopting the Argon2id WASM dependency, review maintenance, source, release history, security advisories, license, and browser compatibility. Put crypto behind a narrow interface so the implementation can be replaced without touching business logic.

### Repository layout

```text
apps/
  web/                 # React PWA; primary vault interface
  extension/           # Chromium MV3 extension
  api/                 # Express API; auth, encrypted sync, backups
packages/
  core/                # domain models, schemas, validation
  crypto/              # key derivation, wrapping, encrypt/decrypt interfaces
  sync/                # sync protocol, conflict detection, merge helpers
  ui/                  # shared components and design tokens
  config/              # shared TypeScript/ESLint/Prettier configuration
```

### Device support

- Phone and laptop access in v1: installable PWA, subject to browser storage limitations.
- Desktop autofill: Chromium extension.
- Mobile system-wide autofill is **not** provided by a PWA. Treat native Android Autofill Framework integration as a later milestone if it becomes necessary.
- Do not claim offline data is indestructible: browser profiles can be cleared, devices can fail, and browser storage can be evicted. Encrypted cloud backups and user-controlled encrypted backup exports are important safeguards.

## 5. Encryption and key architecture

### Required model

Use envelope encryption:

1. Generate a random 256-bit Vault Encryption Key (VEK) on the client.
2. Derive a Key Encryption Key (KEK) from the user's master password with Argon2id, using a unique random salt and stored KDF parameters.
3. Encrypt/wrap the VEK with the KEK using AES-256-GCM.
4. Encrypt each vault record on the client using the VEK and a fresh unique nonce.
5. Upload only ciphertext and the minimum sync metadata needed by the server.
6. On another authorized device, download ciphertext, derive the KEK locally from the master password, unwrap the VEK, and decrypt locally.

Changing the master password should re-wrap the VEK, not require re-encrypting every record.

### Encryption requirements

- AES-256-GCM authenticated encryption.
- 96-bit nonce for AES-GCM; generate a fresh cryptographically random nonce for every encryption with a given key. Never reuse a nonce with the same key.
- Bind ciphertext to its context using authenticated additional data (AAD), including vault ID, record ID, and schema/version context, to prevent record-swapping attacks.
- Use cryptographically secure randomness from the platform API.
- Master password and plaintext VEK must never be sent to the API.
- Keep the VEK in memory only while the vault is unlocked; clear references and lock on timeout/manual lock. Do not put plaintext keys in `localStorage`, `sessionStorage`, logs, URLs, analytics, or crash reports.
- Persist only encrypted records and the wrapped VEK/KDF metadata locally.
- Treat all data read from IndexedDB or the API as untrusted and validate it before use.
- Never invent a custom cipher, KDF, or home-grown key exchange.

### KDF

Use Argon2id for master-password key derivation. Benchmark on supported devices and choose parameters consistent with current OWASP guidance and acceptable unlock latency. Store the algorithm/version and parameters with the vault metadata so parameters can be upgraded later. Do not use SHA-256 alone as a password KDF.

### What “zero knowledge” does and does not mean

The server/database should not be able to decrypt vault records from stored data alone. This protects against a database-only compromise. It does **not** protect secrets from a compromised unlocked device, malicious browser extension, XSS, compromised frontend build pipeline, or malicious application update delivered to the client. Describe the design accurately; do not market it as protection against every possible compromise.

## 6. Local-first storage and synchronization

### Local data flow

- The PWA downloads the encrypted vault after account authentication and stores encrypted records in IndexedDB.
- The user unlocks locally with the master password.
- After initial sync, viewing and editing the local vault must work without an internet connection.
- New edits are written locally first and added to an outbound sync queue.
- The sync worker uploads queued encrypted changes when online and downloads remote changes using a cursor.
- The UI reports pending, synced, conflict, and failed states.

Request persistent browser storage where supported, but do not treat it as a guarantee against user deletion or device failure.

### Record and conflict model

- Use an opaque record ID generated on the client.
- Encrypt the complete user-controlled record payload, including title, URL, username, password, notes, tags, and custom fields.
- Server-visible metadata should be minimized to what sync needs: account/vault ID, opaque record ID, ciphertext, nonce, schema version, revision/change ID, and timestamps/tombstones. Be explicit that metadata such as account identity, record count, ciphertext sizes, and access timing may still be visible.
- Use per-record revisions and optimistic concurrency.
- If two devices edit the same record from the same base revision, preserve both versions and present a conflict-resolution UI. Never silently apply last-write-wins to secrets.
- Deletions create tombstones so deleted records do not reappear from another device.
- Keep encrypted version history/backups with documented retention and restore behavior.
- Provide an encrypted manual backup export that can be stored outside the app.

## 7. Backend and API boundaries

The backend is an encrypted-data transport and account/sync service. It must never receive decrypted vault records or the master password.

Possible initial API surface:

- `POST /auth/...` — account authentication/session lifecycle (exact provider to decide before auth implementation).
- `GET /vault/metadata` — KDF parameters, salt, wrapped VEK, vault version.
- `GET /vault/changes?cursor=...` — encrypted changes since a cursor.
- `POST /vault/changes` — upload encrypted record changes/tombstones.
- `POST /vault/backups` — upload an encrypted snapshot.
- `GET /vault/backups` and `POST /vault/backups/:id/restore` — list and restore encrypted versions.

No endpoint should accept or return plaintext credential objects. Validate request sizes, shape, schema versions, ownership, and revisions. Authorize every vault operation against the authenticated account; never trust a client-supplied user ID.

### Database collections (initial concept)

- `users` — account identity and authentication metadata only.
- `vaultMetadata` — KDF salt/parameters, wrapped VEK, crypto/schema versions.
- `vaultChanges` — opaque record IDs, ciphertext, nonce, revision/change IDs, timestamps, tombstones.
- `vaultBackups` — encrypted snapshots and retention metadata.
- `sessions` — session metadata if server-managed sessions are used.

Do not store plaintext item titles, domains, usernames, passwords, notes, API keys, or private keys in database fields or logs.

## 8. Frontend, backend, extension, and infrastructure security

### Frontend/PWA

- Strict Content Security Policy; no inline script execution or unsafe dynamic code evaluation.
- Avoid `dangerouslySetInnerHTML`; render user-controlled values as text.
- No third-party analytics, session replay, advertising scripts, or remote fonts/scripts in authenticated vault screens.
- Keep dependencies small; pin and audit dependencies; review lockfile changes.
- Protect against XSS and validate all data from IndexedDB/API before rendering.
- Keep secrets out of browser storage except encrypted payloads and wrapped key material.
- Use secure, production HTTPS; never send vault data over HTTP.
- Lock on inactivity, tab visibility/device events where practical, and manual request.

### Backend

- HTTPS only; secure headers; strict CORS allowlist.
- If cookie sessions are used: `HttpOnly`, `Secure`, appropriate `SameSite`, CSRF protection, and session rotation.
- Rate-limit login, OTP-like flows if later added, and sensitive endpoints.
- Validate every request with shared schemas; enforce payload size limits.
- Apply per-user authorization on every read/write; test IDOR cases.
- Store account authentication secrets using a modern password-hashing scheme if passwords are used; this is separate from vault encryption.
- Keep secrets in environment/managed secret configuration, never committed to Git.
- Redact request bodies, authorization headers, cookies, and secret-bearing values from logs.
- No plaintext vault data in error messages, telemetry, traces, or backups.

### Browser extension

- Manifest V3.
- Minimum permissions only; avoid `<all_urls>` unless a clearly justified, user-consented design requires it.
- Prefer `activeTab` and optional host permissions where feasible.
- Keep privileged operations in the extension service worker/extension pages, not content scripts.
- Treat page DOM and messages from content scripts as untrusted.
- Never send the full vault to a content script; return only the one credential the user explicitly selected for the current origin.
- Validate the current origin and exact domain match before suggesting or filling credentials.
- Avoid `eval`, remote code, `innerHTML`, and broad externally-connectable access.
- Require a user gesture for filling; never auto-submit.
- Do not fill into HTTP pages by default; warn or refuse insecure contexts.

### Infrastructure and operational controls

- Separate development and production environments.
- No production secrets in `.env` committed to source control; include `.env.example` with placeholders.
- Restrict database network access and use least-privilege database credentials.
- Encrypt backups at the client before upload; test restore regularly.
- Enable dependency and secret scanning in CI.
- Protect source-control and deployment accounts with MFA/security keys.
- Record security events (login, new device, export, failed unlock where observable) without recording secret content.

## 9. Antigravity operating instructions

Create and maintain a root `AGENTS.md` with these rules. Also maintain the PRD, architecture decision records (ADRs), threat model, and security checklist in the repository.

1. Work one milestone at a time. Do not generate the entire application in one pass.
2. Before changing architecture, explain the proposal and its trade-offs in the plan.
3. Never invent cryptographic algorithms or key-storage shortcuts.
4. Do not implement recovery, TOTP, share links, teams, or public SaaS features unless explicitly approved later.
5. No plaintext vault data may cross the client/API boundary.
6. Add tests with each feature; do not defer all testing to the end.
7. Run lint, typecheck, unit tests, integration tests, and relevant E2E tests before marking a milestone complete.
8. Report changed files, decisions, tests run, test results, and remaining risks after each milestone.
9. Ask for review before adding a dependency that handles cryptography, authentication, sessions, or browser permissions.
10. Do not claim security based on passing unit tests alone. Keep a threat model and identify untested risks.

## 10. Milestone plan and acceptance criteria

### M0 — Requirements and threat model

Deliver:

- Final PRD and architecture diagram.
- Threat model covering database theft, server compromise, XSS, malicious extension/page, stolen unlocked device, sync conflicts, and accidental deletion.
- ADRs for auth provider, crypto library, local storage, sync protocol, hosting, and backup retention.

Acceptance:

- No unresolved ambiguity about where plaintext may exist.
- Recovery is explicitly documented as deferred.
- No production credentials or real passwords are used in development/testing.

### M1 — Repository and application shell

Deliver:

- pnpm workspace and shared TypeScript configuration.
- React PWA shell, Express API shell, extension shell, shared packages.
- CI for lint, typecheck, and tests.
- Initial design system and responsive navigation.

Acceptance:

- All apps run locally with documented commands.
- No vault secrets or crypto shortcuts are implemented yet.

### M2 — Cryptographic core (must be independently tested)

Deliver:

- Random VEK generation.
- Argon2id KEK derivation.
- VEK wrapping/unwrapping.
- AES-GCM record encryption/decryption with AAD.
- Versioned crypto metadata and migration strategy.

Acceptance:

- Round-trip tests pass.
- Wrong master password fails safely.
- Ciphertext modification, wrong nonce, and wrong AAD fail authentication.
- Nonces are generated by a cryptographically secure RNG and are never reused by application logic.
- Tests prove master password/plaintext VEK are not sent to API mocks or logged.
- Security-sensitive code receives human review before proceeding.

### M3 — Local vault and everyday UX

Deliver:

- IndexedDB/Dexie persistence of encrypted items only.
- Unlock/lock flow.
- Item templates, CRUD, search, categories, favorites, generator, clipboard handling.
- First-run warning that recovery is deferred.

Acceptance:

- App reloads with vault data still encrypted at rest.
- Vault can be unlocked without network after initial local setup.
- Locking removes in-memory access to the vault key as far as the runtime permits.
- No plaintext secret appears in IndexedDB, localStorage, logs, or network requests.

### M4 — Offline-first behavior and encrypted sync

Deliver:

- API auth/session implementation after auth ADR approval.
- Encrypted change upload/download, sync cursor, offline queue, tombstones.
- Conflict detection and resolution UI.
- Encrypted backup snapshots, manual encrypted export/import.

Acceptance:

- Create/edit/delete while offline, reconnect, and sync successfully.
- Two-device concurrent edits preserve both versions until resolved.
- Database inspection reveals ciphertext, not readable vault content.
- Backup restore is tested from a clean device/profile.

### M5 — Developer workspace and local security insights

Deliver:

- Project/environment grouping and developer templates.
- `.env` snippet generation and safe copy actions.
- Optional local-only weak/reused password report.

Acceptance:

- Developer records use the same client-side encryption boundary.
- Generated snippets are not logged or automatically written to disk.
- Security insights can be disabled and do not transmit vault contents.

### M6 — Browser extension

Deliver:

- MV3 popup, unlock state, encrypted local cache, sync integration.
- User-invoked autofill and save/update prompts.
- Minimum/optional permission model.

Acceptance:

- Exact origin matching prevents filling on lookalike domains.
- No autofill without user gesture; no auto-submit.
- Content scripts receive only the selected credential needed for the active page.
- Permission scope and data flows are documented and reviewed.

### M7 — Hardening and private deployment

Deliver:

- Security review checklist, dependency audit, XSS/CSRF/authorization tests.
- Browser and device compatibility tests.
- Deployment, backup, restore, and incident instructions.

Acceptance:

- No known critical/high findings left unresolved.
- Restore and recovery limitations are documented.
- Do not put real credentials in the vault until the user has reviewed the implementation and accepted its limitations.

## 11. Key decisions still to make before implementation

These are intentionally not guessed by the coding agent:

- Where the private API/database will be hosted.
- Which account sign-in method to use for cloud sync.
- Whether the first supported browser is Chrome only or Chromium browsers generally.
- Backup retention period and encrypted backup size limits.
- Exact Argon2id implementation and tuned parameters after dependency review and device benchmarks.
- Whether mobile system-wide autofill is worth a later native Android app.

## 12. Definition of a successful v1

A user can create a credential on one device, find and use it quickly, access it offline, sync it securely to another device, autofill it on a laptop with explicit user action, organize developer secrets by project, and restore an encrypted backup — without the backend ever receiving readable vault contents.

The application is not ready for real secrets merely because the UI works. The cryptographic core, sync behavior, browser extension permissions, and security tests must pass review first.
