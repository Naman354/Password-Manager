# Architecture — Personal Password & Secrets Manager (v1)

**Status:** Approved M0 Baseline (PostgreSQL + Prisma; Online-Write, Offline-Read Full Vault Sync; Google OIDC PKCE)  
**Supersedes:** MongoDB, offline-write queues, and incremental sync cursors in [PASSWORD_MANAGER_BLUEPRINT.md](../PASSWORD_MANAGER_BLUEPRINT.md) per owner decisions.

---

## 1. High-Level System Architecture

```text
+-----------------------------------------------------------------------+
| Client Trust Zone (Plaintext VEK & Records ONLY in RAM when unlocked) |
|                                                                       |
|  apps/web (React PWA)                 apps/extension (Chromium MV3)   |
|  - Chromium + Brave tested            - Chromium + Brave tested       |
|  - Everyday & Developer UI            - Popup & Service Worker        |
|  - Offline Read / Search / Copy       - chrome.storage.local          |
|  - Online-only Write / Import           (encrypted full-vault cache)  |
|  - Dexie / IndexedDB                                                  |
|    (encrypted full-vault cache + lastSyncedAt)                        |
|                                                                       |
|  [Content Script: untrusted DOM boundary; receives 1 selected         |
|   credential only after user gesture & exact-origin check]            |
|                                                                       |
|  Shared packages: core (Zod), crypto (WebCrypto + Argon2id),          |
|                   sync (online-write / full-vault refresh), ui,       |
|                   config                                              |
+-----------------------------------+-----------------------------------+
                                    | HTTPS (TLS)
                                    | Google OIDC PKCE session/token,
                                    | ciphertext, 96-bit nonces, AAD/ver,
                                    | opaque recordId, expectedRevision
                                    v
+-----------------------------------------------------------------------+
| Server Trust Zone (Authoritative Sync & Zero-Knowledge Storage)       |
|                                                                       |
|  apps/api (Node.js + Express + TypeScript + Prisma)                   |
|  - Google OIDC PKCE auth (allowlisted user) & device sessions         |
|  - Authoritative vault writes (atomic expectedRevision checks)        |
|  - Full encrypted vault read (GET /vault) & encrypted backups         |
|                                   |                                   |
|                                   v                                   |
|  PostgreSQL (Relational Schema via Prisma)                            |
|  - users, devices, sessions, vaults, vault_records,                   |
|    vault_backups, security_events                                     |
|  - JSONB used strictly for structured non-secret metadata             |
+-----------------------------------------------------------------------+
```

---

## 2. Persistence & Relational Data Model (PostgreSQL + Prisma)

PostgreSQL replaces MongoDB. All core entities use normalized relational tables and foreign keys; `JSONB` is used **only** where flexible structured non-secret metadata is genuinely useful (`kdfParams`, `deviceInfo`, `eventMetadata`).

| Table             | Purpose                      | Key Columns & Types                                                                                                                                                                              | JSONB Usage                                                                    |
| ----------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `users`           | Allowlisted account identity | `id` (UUID PK), `email` (unique), `oidcSubject` (unique Google `sub`), `createdAt`, `updatedAt`                                                                                                  | None                                                                           |
| `devices`         | Known client devices         | `id` (UUID PK), `userId` (FK), `label`, `clientType` (`web_pwa` / `extension`), `lastSeenAt`, `revokedAt`                                                                                        | `deviceInfo` (non-secret browser/platform summary)                             |
| `sessions`        | Active auth sessions         | `id` (UUID PK), `userId` (FK), `deviceId` (FK), `tokenHash`, `expiresAt`, `revokedAt`, `createdAt`                                                                                               | None                                                                           |
| `vaults`          | Per-user vault & KDF state   | `id` (UUID PK), `userId` (FK unique in v1), `cryptoVersion`, `kdfSalt` (BYTEA/TEXT), `wrappedVek` (BYTEA/TEXT), `wrappedVekNonce` (BYTEA/TEXT), `updatedAt`                                      | `kdfParams` (`algorithm`, `version`, `memoryKiB`, `iterations`, `parallelism`) |
| `vault_records`   | Active encrypted vault items | `id` (UUID PK, client-generated), `vaultId` (FK), `ciphertext` (BYTEA), `nonce` (BYTEA), `cryptoVersion` (INT), `schemaVersion` (INT), `revision` (INT, starts at `1`), `createdAt`, `updatedAt` | None (entire user payload is inside `ciphertext`)                              |
| `vault_backups`   | Encrypted backup snapshots   | `id` (UUID PK), `vaultId` (FK), `snapshotBlob` (BYTEA), `byteSize` (INT), `ciphertextSha256` (TEXT), `backupVersion` (INT), `createdAt`                                                          | None                                                                           |
| `security_events` | Auth/sync/export audit log   | `id` (UUID PK), `userId` (FK), `deviceId` (FK nullable), `eventType`, `createdAt`                                                                                                                | `eventMetadata` (non-secret context, never plaintext credentials)              |

### Zero-Knowledge Invariant on Schema

No table or `JSONB` column may ever store master passwords, KEKs, plaintext VEKs, titles, domains/URLs, usernames, passwords, notes, tags, API keys, SSH keys, or environment variable names/values.

---

## 3. Online-Write, Offline-Read Full Vault Synchronization

### Offline Mode (Read-Only Local Cache)

- After initial online sign-in and sync, `apps/web` (Dexie/IndexedDB) and `apps/extension` (`chrome.storage.local`) hold an **encrypted local cache** (`vaultMeta` + `records` ciphertext + `lastSyncedAt`).
- When offline, the user unlocks locally with their master password (Argon2id -> KEK -> unwrap VEK) and decrypts records in memory for **viewing, searching, filtering, and copying**.
- **Disabled while offline:** Adding, editing, archiving, deleting, and importing records are explicitly disabled when offline, with a clear UI indicator explaining that changes require an internet connection and displaying **Last synced: `<timestamp>`**.
- **No offline mutation queue:** Nothing is queued locally for deferred upload.

### Reconnect / Refresh Path (Full Encrypted Vault Sync)

On app open, online unlock, manual refresh, or network reconnect:

1. **Fetch** the latest complete encrypted vault from `GET /vault` (vault metadata + all active encrypted `vault_records`).
2. **Validate** the entire payload against shared Zod schemas (`packages/core`), rejecting malformed shapes or oversized blobs before touching local storage.
3. **Replace** the local encrypted cache (`vaultMeta` + `records`) inside a single atomic local transaction (Dexie transaction in PWA; atomic storage write in extension) so additions, edits, and deletions on other devices converge cleanly without tombstones or incremental cursors.
4. **Update `lastSyncedAt`** and display it in the UI.

### Online Mode (Authoritative Writes with Stale-Write Protection)

- All write endpoints (`POST /vault/records`, `PUT /vault/records/:id`, `DELETE /vault/records/:id`, `POST /vault/import`) require an active internet connection and authenticated Google OIDC session.
- Updates and deletes **must** send `expectedRevision` (from the client's currently cached record).
- Inside a PostgreSQL transaction, `apps/api` verifies ownership and executes an atomic conditional write:
  - Update: `UPDATE vault_records SET ... revision = revision + 1 WHERE id = $1 AND vault_id = $2 AND revision = $3`
  - Delete: `DELETE FROM vault_records WHERE id = $1 AND vault_id = $2 AND revision = $3`
- **If `0` rows match (stale client cache / deleted on another device):** PostgreSQL rejects the mutation and `apps/api` returns **`409 Conflict`**. The client **never** forces a last-write-wins overwrite—it runs the full encrypted vault sync to refresh its local cache and notifies the user so they can review the latest record before re-applying any change.
- **Archive vs. Delete:** Archiving updates the encrypted payload inside `vault_records` (`expectedRevision` checked). Permanent deletion deletes the PostgreSQL row immediately after user confirmation.

---

## 4. Independent Encrypted Backups

- `vault_backups` operates independently of synchronization, retaining the **10 most recent** client-encrypted snapshots per vault (`POST /vault/backups`, `GET /vault/backups`, `POST /vault/backups/:id/restore`).
- Manual offline export/import (`.vaultbackup.json`) allows recovery even if the backend is unreachable.

---

## 5. Cryptographic Boundary Summary

- **KEK derivation:** Argon2id on client from master password + `kdfSalt` + `kdfParams`.
- **VEK wrapping:** AES-256-GCM wrapping 256-bit random VEK; AAD binds `vaultId`, `cryptoVersion`, and canonical KDF parameters.
- **Record encryption:** AES-256-GCM with fresh 96-bit random nonce per write; AAD binds `vaultId`, `recordId`, and `schemaVersion`.
- **Backup encryption:** AES-256-GCM with fresh 96-bit random nonce; AAD binds `vaultId`, `backupId`, and `backupVersion`.
