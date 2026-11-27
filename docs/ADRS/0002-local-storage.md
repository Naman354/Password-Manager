# ADR-0002: Local Storage & Read-Only Offline Cache

- **Status:** Accepted (with M6 MV3 service-worker unlock UX flagged for pre-M6 confirmation)
- **Date:** 2026-11-27
- **Deciders:** Project Owner, Lead Engineer

## Context

Under the approved synchronization architecture:

- Viewing, searching, and copying locally cached credentials must work offline.
- Adding, editing, deleting, and importing records require an active internet connection.
- On reconnect, clients fetch the complete encrypted vault, validate it, replace the local cache transactionally, and update `lastSyncedAt`.
- Target browsers are Chromium-based browsers, explicitly tested on Brave.

## Decision

1. **PWA Local Read Cache (`apps/web`):**
   - Use **IndexedDB** wrapped by **Dexie** (`dexie`) as an **encrypted read-only local cache** storing:
     - `vaultMeta`: `vaultId`, `cryptoVersion`, `kdfSalt`, `kdfParams`, `wrappedVek`, `wrappedVekNonce`, `lastSyncedAt`.
     - `records`: `recordId`, `ciphertext`, `nonce`, `cryptoVersion`, `schemaVersion`, `revision`, `updatedAt`.
     - `preferences`: non-secret UI settings only (e.g., Everyday vs. Developer mode default, auto-lock timeout minutes, theme).
   - Perform cache refreshes inside a single Dexie read-write transaction (`db.transaction('rw', ...)`) so partial or stale records never persist on failure.
   - Request `navigator.storage.persist()` on setup/sync (tested across Chrome/Chromium and Brave) to reduce browser eviction risk. Because all writes commit online to PostgreSQL, IndexedDB eviction never loses committed writes.
2. **MV3 Extension Local Read Cache (`apps/extension`):**
   - Use **`chrome.storage.local`** for the same encrypted read-cache structure (`vaultMeta`, `records`, `lastSyncedAt`), replaced atomically on sync, so popup search and autofill work offline.
   - Keep unlock state and decrypted VEK in extension service-worker memory only (never in `localStorage`, `sessionStorage`, `chrome.storage.local`, or `chrome.storage.sync`).
   - **Open M6 UX check:** Because Chromium/Brave aggressively suspend idle MV3 service workers (~30s), keeping the VEK strictly in SW RAM locks the extension on suspension; exact UX mitigation (such as bounded active-unlock keepalive within user-configured timeout vs. unlock-on-open) will be reviewed before M6 implementation.
3. **Prohibited Storage Locations:**
   - **Never** write plaintext secrets, master password, KEK, or plaintext VEK to `localStorage`, `sessionStorage`, IndexedDB, `chrome.storage.local`, `chrome.storage.sync`, URLs, or logs.
4. **Validation Boundary:**
   - All records read from IndexedDB or `chrome.storage.local` are treated as untrusted and validated with shared Zod schemas (`packages/core`) before decryption or UI rendering.

## Alternatives Considered

- **Local outbound mutation queue / incremental cursor store:** Rejected per owner decision to adopt full-vault, online-write, offline-read synchronization.
- **Plain `localStorage` / raw IndexedDB:** Rejected due to small quota, synchronous blocking, and error-prone manual IndexedDB migrations.

## Consequences

- **Positive:** Minimal local schema (`vaultMeta`, `records`, `preferences`); atomic full-cache replacement prevents partial sync states or stale deleted records; offline read/search/copy remains fast.
- **Negative / Trade-offs:** Offline writes are intentionally disallowed; MV3 service-worker suspension vs. unlock convenience must be confirmed in M6.
