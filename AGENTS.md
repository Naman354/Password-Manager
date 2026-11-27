# AGENTS.md — Engineering & Security Rules

This file defines persistent engineering, architectural, and security rules for the **Personal Password & Secrets Manager** repository, derived from [PASSWORD_MANAGER_BLUEPRINT.md](./PASSWORD_MANAGER_BLUEPRINT.md) and subsequent owner-approved architectural decisions (PostgreSQL + Prisma; online-write, offline-read full vault synchronization; Google OIDC PKCE authentication).

All contributors and coding agents must follow these rules across every milestone.

---

## 1. Product & Scope Boundaries

- **Deployment model:** Private, local-first personal deployment. Scope all data by user ID from day one, but **do not** build multi-tenant SaaS, billing, teams, or organization administration.
- **Target browsers:** Chromium-based browsers for desktop PWA and MV3 extension, with **explicit testing on Brave** alongside standard Chromium/Chrome.
- **Two experiences, one vault:**
  - **Everyday mode** is the default UX (plain language, minimal technical friction).
  - **Developer workspace** is an explicit mode/section sharing the exact same vault and encryption boundary (projects/environments, `.env` snippets, API/DB/SSH templates).
- **Explicitly out of scope for v1** (do not implement unless explicitly approved via a blueprint/ADR update):
  - TOTP authenticator.
  - Encrypted share links, shared vaults, teams, or permission management.
  - Any master-password recovery mechanism (admin recovery, email OTP master-key recovery, recovery-key escrow, trusted-contact recovery).
  - Automated password changing on websites.
  - Passkey storage/management.
  - AI analysis of vault contents.
  - Direct deployment, shell execution, or automatic `.env` injection into external projects.
- **Recovery honesty rule:** Never imply that Google OIDC sign-in can decrypt an existing vault. Account authentication and vault unlocking are completely separate; forgetting the master password in v1 causes permanent loss of access to encrypted vault data unless an unlocked session or verified encrypted backup exists.

---

## 2. Non-Negotiable Security Invariants

### Zero-Knowledge Client/Server Boundary

- **Never** send the user's master password, derived Key Encryption Key (KEK), plaintext Vault Encryption Key (VEK), or plaintext vault records/fields (titles, URLs, usernames, passwords, notes, tags, API keys, SSH keys, custom fields) to the backend API or third-party services.
- All encryption, decryption, key derivation, and local security insights (weak/reused password checks) must execute **strictly on the client**.
- The backend (Express + Prisma + PostgreSQL) is an untrusted-for-plaintext storage and authoritative sync layer. No API endpoint may accept or return plaintext credential objects.
- Authorize every backend vault operation strictly against the authenticated session user (`userId` from verified Google OIDC allowlist); never trust a client-supplied user ID.

### Cryptography Rules

- **Never** invent cryptographic algorithms, custom ciphers, custom KDFs, or custom key-exchange protocols.
- **Never** use SHA-256 (or other plain hashes) alone as a password KDF.
- Use **envelope encryption**:
  - Client-generated random 256-bit VEK.
  - Client-derived KEK from master password via **Argon2id** with unique random salt and stored versioned KDF parameters.
  - VEK wrapped with KEK via **AES-256-GCM** with AAD binding `vaultId`, `cryptoVersion`, and canonical KDF parameters.
  - Each vault record encrypted individually with the VEK via **AES-256-GCM**, a fresh cryptographically random **96-bit nonce** (never reused with the same key), and **AAD** binding context (`vaultId`, `recordId`, `schemaVersion`) to prevent record-swapping attacks.
- Keep all cryptographic primitives behind a narrow interface in `packages/crypto` so implementations can be audited or swapped without changing business logic.
- Before adopting any Argon2id WASM (or crypto/auth) dependency, perform and document a dependency review (maintenance, source, release history, security advisories, license, browser compatibility) plus device benchmarks, and obtain human approval.

### Key & Secret Handling on Client

- Keep the plaintext VEK in memory **only** while the vault is unlocked; clear references on manual lock, auto-lock timeout, and tab/session lock events as far as the JS runtime permits.
- **Never** store plaintext secrets, master passwords, KEKs, or plaintext VEKs in `localStorage`, `sessionStorage`, IndexedDB, `chrome.storage`, cookies, URLs/query parameters, logs, analytics, telemetry, or crash reports.
- Persist locally **only** the encrypted read cache (ciphertext payloads, wrapped VEK, KDF metadata, and non-secret sync metadata such as `lastSyncedAt`).
- Treat all data read from IndexedDB, `chrome.storage`, or the API as untrusted; validate shapes and sizes with shared Zod schemas before use.
- Hide passwords by default; label plaintext export / `.env` / full-record copy actions clearly as plaintext exposure; document that clipboard clearing cannot guarantee removal from OS clipboard history or other apps.

### Frontend & PWA Security

- Enforce a strict Content Security Policy (CSP): no inline scripts, no `'unsafe-eval'` or `new Function`, no unsafe dynamic code execution. (If an audited Argon2id WASM module requires `'wasm-unsafe-eval'`, document and scope it narrowly without ever enabling `'unsafe-eval'`.)
- Never use `dangerouslySetInnerHTML` or raw HTML injection for user-controlled values.
- No third-party analytics, session replay, ads, or remote scripts/fonts in authenticated vault screens.
- Enforce HTTPS in production; never transmit vault data or auth credentials over plaintext HTTP.

### Browser Extension (Manifest V3) Security

- Request minimum permissions only; prefer `activeTab` and optional host permissions over broad `<all_urls>`. Never add broad permissions without written justification and explicit owner approval.
- Keep privileged crypto, unlock state, and vault access inside the extension service worker / extension pages — **never** in content scripts.
- Never send the full vault to a content script; return only the single credential explicitly chosen by the user for the verified current origin.
- Validate exact origin / domain match before suggesting or filling; refuse lookalike domains and refuse insecure `http://` pages by default.
- Require an explicit user gesture to autofill; **never** auto-submit forms.
- Treat page DOM and messages from content scripts as untrusted; avoid `eval`, remote code, `innerHTML`, and broad `externally_connectable`.

### Data Integrity & Synchronization Rules (Online-Write, Full Vault Sync)

- **Backend authority & offline read-only cache:** Viewing, searching, and copying locally cached encrypted credentials must work offline after initial sync. Creating, editing, deleting, and importing vault records **require an active internet connection** and commit directly against the authoritative PostgreSQL backend.
- **Full encrypted vault sync on reconnect:** Fetch the latest complete encrypted vault, validate with Zod schemas, replace the local encrypted cache transactionally, and update `lastSyncedAt`.
- **No unnecessary sync machinery:** Do not implement offline mutation queues, incremental sync cursors (`serverSeq`/`currentSeq`/`minValidSeq`), `vaultEpoch`, tombstones, CRDTs, or multi-version merge engines in v1.
- **Stale-write protection:** Never allow stale cached state to silently overwrite newer server data (no silent last-write-wins). Every online update/delete must include `expectedRevision` checked atomically in PostgreSQL; stale writes must be rejected (`409 Conflict`) and the client must refresh its encrypted cache from the server.
- Archive (stored inside the encrypted record payload) is the safer default where appropriate; permanent deletion (which deletes the row from PostgreSQL) and bulk export require explicit user confirmation.

---

## 3. Engineering & Workflow Rules

1. **One milestone at a time:** Follow the milestone sequence (`M0` -> `M7`). Do not implement future-milestone features early or scaffold the entire app in one pass.
2. **Design before structural changes:** Before changing architecture or adding dependencies for cryptography, authentication, sessions, or browser permissions, document the proposal/trade-offs (e.g., via an ADR) and wait for human review.
3. **No real credentials in dev/test:** Never commit or use real personal passwords, tokens, SSH keys, or production secrets in development, fixtures, or automated tests. Never commit `.env` files; maintain `.env.example` with placeholders only.
4. **Tests alongside implementation:** Every feature/milestone must include unit, integration, and (where applicable) E2E tests written alongside the code—never deferred to a later milestone.
5. **Mandatory verification gate:** Run lint, typecheck, unit tests, integration tests, and relevant E2E tests before marking a milestone complete.
6. **Honest security posture:** Passing unit tests alone never proves security. Keep `docs/THREAT_MODEL.md` and `docs/SECURITY_CHECKLIST.md` current and explicitly list untested or residual risks.
7. **Task completion reporting:** After every task/milestone, explicitly report:
   - Changed/created files
   - Decisions made (and open items awaiting approval)
   - Commands and tests executed, with exact observed results
   - Remaining risks and limitations
