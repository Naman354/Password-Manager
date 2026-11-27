# Threat Model — Personal Password & Secrets Manager (v1)

**Status:** M0 Baseline (PostgreSQL + Prisma; Full Encrypted Vault Sync; Google OIDC PKCE)  
**Scope:** Local-first React PWA (`apps/web`), Chromium/Brave MV3 Extension (`apps/extension`), Express API (`apps/api`), PostgreSQL + Prisma persistence, and client cryptographic core (`packages/crypto`).

---

## 1. System Assets & Trust Boundaries

### Critical Assets

1. **Master Password** (user memory; never persisted anywhere).
2. **Key Encryption Key (KEK)** (derived transiently via Argon2id during unlock/password change; discarded immediately after wrapping/unwrapping VEK).
3. **Vault Encryption Key (VEK)** (256-bit random symmetric key; exists in plaintext in client memory **only** while unlocked).
4. **Plaintext Vault Records** (logins, API keys, DB URLs, SSH private keys, Wi-Fi secrets, recovery codes, notes).
5. **Authentication Credentials, Device Records & Sessions** (Google OIDC PKCE tokens and app session/device records for API access — strictly separate from vault decryption).
6. **Encrypted Vault Cache & Backups** (ciphertext records, wrapped VEK, KDF parameters, versioned backup snapshots).

### Trust Boundaries

- **Boundary A (Client Memory vs. Persistent Client Storage):** Plaintext VEK and decrypted records may exist in volatile JS memory only while unlocked. IndexedDB / `chrome.storage.local` hold **only** an encrypted read cache (ciphertext payloads, wrapped VEK, KDF metadata, and `lastSyncedAt`).
- **Boundary B (Client vs. Network/API/Database):** Only TLS-protected ciphertext, opaque record IDs, nonces, AAD/schema metadata, record revisions, and account/device auth metadata may cross to `apps/api` and PostgreSQL.
- **Boundary C (Extension Service Worker vs. Content Script / Web Page DOM):** Content scripts share execution boundaries with untrusted web pages and must never hold the VEK, full vault, or unrequested credentials.

### Explicit What "Zero-Knowledge" Does Not Cover

Client-side envelope encryption protects stored data against a **database-only** or **passive server storage** compromise. It does **not** protect secrets against:

- Compromised unlocked client OS/device.
- XSS executing on the web app origin while unlocked.
- A malicious browser extension with host access to the web app or target login pages.
- A compromised frontend build pipeline or malicious app/extension update served to the user.

Additionally, **master-password recovery is explicitly deferred in v1**: forgetting the master password renders encrypted vault data permanently inaccessible unless an unlocked device or verified backup path exists.

---

## 2. Threat Scenarios & Mitigations

### Threat 1: Database Theft (PostgreSQL Dump / Unauthorized Read Access)

- **Attack vector:** Attacker obtains a PostgreSQL dump, WAL archive, storage snapshot, or read-only database credentials.
- **Impact if unmitigated:** Complete exposure of all stored secrets.
- **Mitigations:**
  - Envelope encryption: records encrypted client-side with AES-256-GCM using a 256-bit random VEK; VEK wrapped with KEK derived via Argon2id (unique random salt, OWASP-aligned parameters, AAD-bound metadata).
  - Server/PostgreSQL never receives master password, KEK, or plaintext VEK.
  - Complete user-controlled record payload (including title, domain/URL, username, password, notes, tags, developer fields) encrypted inside `vault_records.ciphertext`; record IDs are opaque client-generated UUIDs; no plaintext fields in relational columns or `JSONB`.
  - Least-privilege DB role and restricted network access.
- **Residual risks & gaps:**
  - **Metadata leakage:** Relational tables still reveal account identity, registered device count/labels, record count, ciphertext sizes, update timestamps, and backup cadence.
  - **Offline brute-force against weak master password:** An attacker with `vaults` metadata (`kdfSalt`, `kdfParams`, `wrappedVek`) can attempt offline password guessing. Mitigated by strong Argon2id tuning (ADR-0001) and user master-password strength guidance; not eliminable if the user chooses a weak password.

---

### Threat 2: Backend / Server Compromise (API Host or Hosting Provider Compromised)

- **Attack vector:** Attacker gains root/runtime control of `apps/api` or the web static hosting origin.
- **Impact if unmitigated:**
  - Cannot directly decrypt existing PostgreSQL ciphertext from stored DB contents alone.
  - **Can** serve malicious JavaScript to future web app loads to exfiltrate the master password or VEK upon next unlock.
  - **Can** tamper with, replay, swap, omit, or delete encrypted records/backups, or serve an older vault snapshot (rollback).
- **Mitigations:**
  - **Tampering & record-swapping defense:** AES-256-GCM authentication tag + AAD binding (`vaultId`, `recordId`, `schemaVersion` on records; `vaultId`, `cryptoVersion`, KDF params on wrapped VEK; `vaultId`, `backupId`, `backupVersion` on backups) detects modified or swapped ciphertext on the client.
  - **Strict Zod validation & schema versioning** on client before replacing the local cache.
  - **Independent user-controlled encrypted exports:** Users can export `.vaultbackup.json` backups outside the hosted server to survive malicious server deletion.
  - **Operational controls:** Separate dev/prod, MFA/hardware keys on source control and hosting, pinned dependencies, immutable/reproducible builds.
- **Residual risks & gaps:**
  - **Malicious frontend update (web threat):** Standard web PWAs trust the origin serving their bundle on each update. A compromised web origin remains a fundamental trust limit of browser-delivered apps.
  - **Omission / rollback / availability risk:** Because the client replaces its local cache with the server's `GET /vault` response on sync, a compromised server could withhold records or serve an older state (mitigated operationally via offline `.vaultbackup.json` exports).

---

### Threat 3: Cross-Site Scripting (XSS) in the Web App

- **Attack vector:** Attacker injects executable script into the PWA via imported CSV/JSON data, malformed record fields, third-party script supply chain, or DOM sinks.
- **Impact if unmitigated:** Script running in the PWA origin while unlocked can read the in-memory VEK, decrypt all local records, and exfiltrate them.
- **Mitigations:**
  - Strict Content Security Policy (CSP): `script-src 'self'`, no `'unsafe-inline'`, no `'unsafe-eval'` (`'wasm-unsafe-eval'` permitted only if strictly required by the audited Argon2id WASM module), strict `connect-src`.
  - No `dangerouslySetInnerHTML` or raw HTML rendering; treat all record fields and imported data as plain text.
  - No third-party analytics, session replay, ads, or remote scripts/fonts in authenticated views.
  - Treat IndexedDB and API payloads as untrusted; validate strictly with Zod before rendering.
  - Pin dependencies, audit lockfile diffs, enable dependency vulnerability scanning in CI.
  - Auto-lock on inactivity to minimize the unlocked window.
- **Residual risks & gaps:**
  - Any successful XSS while the vault is unlocked compromises unlocked secrets; CSP and safe rendering reduce likelihood, while short auto-lock reduces exposure window.

---

### Threat 4: Malicious Browser Extension or Malicious Web Page

Two distinct threat directions exist:

#### 4a. Malicious Third-Party Extension Installed in User's Browser

- **Attack vector:** Another installed extension with `<all_urls>` or access to the PWA tab reads DOM secrets or intercepts form fills on target sites.
- **Mitigations & residual risk:** Browser isolation prevents our app from blocking extensions granted host permissions by the user. Mitigations are operational (run vault in a clean browser profile, avoid untrusted extensions) and UX-level (mask passwords by default, short auto-lock).

#### 4b. Malicious / Phishing Web Page Attacking Our MV3 Extension

- **Attack vector:** Lookalike domain (`g00gle.com`), deceptive subdomain, invisible/off-screen form fields, cross-origin iframe, HTTP downgrade, or forged window messages attempting to extract credentials from our extension.
- **Mitigations:**
  - Manifest V3 with minimal permissions (`activeTab`, optional host permissions; avoid `<all_urls>`).
  - Keep VEK and decrypted vault strictly inside the extension service worker / extension pages; content scripts receive **only** the single credential explicitly selected by the user for that tab.
  - Strict **exact-origin / exact-domain** verification in the service worker before offering or filling credentials; refuse lookalikes and warn/refuse insecure `http://` contexts by default.
  - Require explicit **user gesture** for every autofill; **never** auto-submit forms.
  - Treat page DOM and all messages from content scripts as untrusted; avoid `eval`, `innerHTML`, and broad `externally_connectable`.
  - Explicitly test extension behavior in **Brave** (verifying Brave Shields, `chrome.identity` OIDC PKCE flow, and content-script messaging).
- **Residual risks & gaps:**
  - If the legitimate origin itself is compromised via XSS, autofilled credentials into that origin's DOM can be read by the page script.

---

### Threat 5: Stolen or Physically Accessed Unlocked Device

- **Attack vector:** Laptop or phone is stolen, lost, or briefly accessed while the OS is unlocked and/or the vault is unlocked in a browser tab or extension.
- **Impact if unmitigated:** Attacker reads visible cached records, exports the vault, inspects browser memory, or reads clipboard contents.
- **Mitigations:**
  - Configurable inactivity auto-lock and manual one-click lock; clear in-memory VEK references on lock.
  - Lock on tab/visibility/suspend events where platform APIs permit.
  - Require master password re-entry for unlock and sensitive actions (e.g., manual bulk export, master password change).
  - Optional clipboard auto-clear timer, paired with an explicit warning that clipboard clearing cannot purge OS clipboard history or third-party clipboard managers.
  - Never persist plaintext VEK or plaintext secrets in `localStorage`, `sessionStorage`, IndexedDB, `chrome.storage`, or logs.
- **Residual risks & gaps:**
  - JavaScript cannot guarantee deterministic zeroing of freed RAM strings/buffers before GC.
  - An unlocked OS session with dev tools open while the vault is unlocked exposes in-memory state. Users must rely on OS-level full-disk encryption and screen lock.

---

### Threat 6: Stale Cache Overwrites & Concurrent Online Edits

- **Attack vector:** Device A goes offline with revision `N` cached, Device B updates or deletes the record online to revision `N+1`, and later a stale tab on Device A attempts to write/delete based on `N`—or a reconnecting device retains a locally cached copy of a deleted record.
- **Impact if unmitigated:** Silent overwrite of newer server credentials ("last-write-wins" data loss) or stale local cache continuing to display deleted records after reconnect.
- **Mitigations:**
  - **Online-only writes:** Offline devices cannot modify, delete, or import records, eliminating offline write divergence and queued replay attacks.
  - **Backend-authoritative atomic optimistic concurrency:** Every online `PUT/DELETE` sends `expectedRevision`. PostgreSQL executes an atomic conditional update/delete inside a transaction (`WHERE id = $1 AND vault_id = $2 AND revision = $3`). Mismatches return `409 Conflict`; stale writes are **never** applied.
  - **Transactional full-vault refresh on reconnect:** On reconnect or after a `409 Conflict`, the client fetches the complete active encrypted vault (`GET /vault`), validates it with Zod, replaces the local cache in one atomic transaction, and updates `lastSyncedAt`. Deleted records are absent from the authoritative response and are cleanly removed from the local cache without tombstones.
  - **Visible sync freshness:** UI displays `lastSyncedAt` and current connectivity/sync state (`Offline (read-only)` vs. `Synced`).
- **Residual risks & gaps:**
  - Users attempting an edit from a stale tab receive a `409` refresh prompt and must re-enter/confirm their edit against the refreshed record (intentional trade-off to eliminate CRDT/merge complexity while guaranteeing no silent overwrites).

---

### Threat 7: Accidental Deletion & Browser Storage Eviction

- **Attack vector:** User accidentally deletes a credential/SSH key while online, performs an unwanted import/overwrite, clears browser site data, or browser evicts IndexedDB under storage pressure.
- **Impact if unmitigated:** Permanent loss of critical credentials (especially dangerous because v1 has no master-password recovery).
- **Mitigations:**
  - Use **Archive** (soft state inside encrypted record) as the default non-destructive action; require explicit confirmation for permanent deletion and bulk export.
  - Maintain **10 recent client-encrypted backup snapshots** (`vault_backups` in PostgreSQL) independently of sync (ADR-0006) allowing authoritative point-in-time restore.
  - Manual **encrypted backup export/import** (`.vaultbackup.json`) stored offline outside the app.
  - Request `navigator.storage.persist()` in the PWA (tested in Chromium and Brave); if local IndexedDB is ever evicted, no offline writes were lost because all writes are committed online to PostgreSQL—re-authenticating and syncing restores the local cache.
- **Residual risks & gaps:**
  - If a user permanently deletes a record online, rotates past the 10 retained cloud snapshots, and has no offline export, the record cannot be recovered.
  - Pre-password-change snapshots remain wrapped under the master password active when they were created (must be clearly warned during master-password rotation).

---

## 3. Summary Risk Matrix (M0 Baseline)

| Threat                 | Primary Control                                                   | Residual Risk                                            | Verification Plan                                |
| ---------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------ |
| DB theft               | Client AES-256-GCM + Argon2id envelope encryption                 | Metadata visible; weak master password offline guessable | M2 crypto tests; M4 PostgreSQL inspection test   |
| Server compromise      | Client encryption + AAD/auth tag + offline exports                | Malicious web bundle on future load; rollback/omission   | M2 tamper/AAD tests; M7 build/deploy checklist   |
| XSS                    | Strict CSP, text-only React rendering, Zod validation             | Unlocked in-memory VEK exposed if XSS succeeds           | M1/M3 CSP & sanitizer audit; M7 XSS tests        |
| Malicious page/ext     | MV3 min permissions, exact-origin check, user gesture             | Compromised legitimate origin reads filled input         | M6 origin-matching & Brave/Chromium tests        |
| Stolen unlocked device | Auto-lock, no persistent plaintext, clipboard timer               | JS GC memory retention; OS clipboard history             | M3 lock/storage inspection tests                 |
| Stale writes / sync    | Online-only writes, atomic `expectedRevision`, full cache replace | User must refresh & retry on `409`                       | M4 concurrent online write & reconnect E2E tests |
| Accidental deletion    | Archive default, 10 encrypted backups, offline exports            | Loss if >10 snapshots overwritten & no offline export    | M4 online delete + backup restore E2E test       |
