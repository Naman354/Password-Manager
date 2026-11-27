# ADR-0003: Full Encrypted Vault Synchronization Protocol

- **Status:** Accepted
- **Date:** 2026-11-27
- **Deciders:** Project Owner, Lead Engineer

## Context

Per owner architectural decisions:

- Viewing, searching, and copying locally cached credentials work offline.
- Adding, editing, deleting, and importing vault records require an active internet connection.
- The PostgreSQL backend (`apps/api`) is authoritative for all vault modifications.
- Adopt **full encrypted vault synchronization** for v1 instead of incremental synchronization.
- Retain `expectedRevision` checks for online concurrent modifications so stale cached state cannot overwrite newer server data.
- Explicitly remove `currentSeq`, `minValidSeq`, `vaultEpoch`, `serverSeq`, tombstones (and 90-day tombstone retention), incremental change cursors, offline mutation queues, and CRDTs from v1.

## Decision

1. **Authoritative Backend State (PostgreSQL + Prisma):**
   - `vault_records` stores active encrypted records with client-generated UUID (`id`), `vaultId`, `ciphertext`, `nonce`, `cryptoVersion`, `schemaVersion`, `revision` (monotonic per-record integer starting at `1`), `createdAt`, and `updatedAt`.
   - `vaults` stores `cryptoVersion`, `kdfSalt`, `kdfParams`, `wrappedVek`, `wrappedVekNonce`, and `updatedAt`.
   - Permanent deletions remove the row directly from `vault_records`; there are no tombstone rows or sequence numbers.
2. **Full Encrypted Vault Reconnect & Refresh Flow:**
   On app open, online unlock, manual refresh, or network reconnect:
   1. **Fetch** the latest complete encrypted vault via `GET /vault` (returns vault KDF/VEK metadata + complete array of active encrypted `vault_records`).
   2. **Validate** the entire payload against shared Zod schemas (`packages/core`), aborting before touching local storage if validation fails.
   3. **Replace** the local cache (`vaultMeta` + `records`) inside a single local transaction (Dexie `rw` transaction in PWA; atomic `chrome.storage.local` replacement in extension).
   4. **Update `lastSyncedAt`** in local metadata and display it in the UI.
3. **Online-Only Writes with `expectedRevision` Stale-Write Protection:**
   - All write endpoints (`POST /vault/records`, `PUT /vault/records/:id`, `DELETE /vault/records/:id`, `POST /vault/import`) require an active internet connection and authenticated session; UI disables write/import controls while offline.
   - Updates and deletes **must** include `expectedRevision` (matching the `revision` in the client's cached record).
   - Inside a Prisma/PostgreSQL transaction:
     - `PUT /vault/records/:id` executes an atomic conditional update (`WHERE id = $1 AND vault_id = $2 AND revision = $3`), incrementing `revision`.
     - `DELETE /vault/records/:id` executes an atomic conditional delete (`WHERE id = $1 AND vault_id = $2 AND revision = $3`).
   - **If `0` rows match (stale cache / concurrent online edit or deletion):** Server aborts and returns **`409 Conflict`**. The client **never** forces a last-write-wins overwrite; it immediately runs the 4-step full encrypted vault refresh, updates `lastSyncedAt`, and informs the user so they can review the refreshed state before re-applying any change.
4. **Visible Sync Status:**
   - UI shows simple, unambiguous status: `Synced (Last synced: <time>)`, `Syncing`, `Offline (read-only)`, or `Error`.

## Alternatives Considered

- **Incremental cursor synchronization (`serverSeq`, tombstones, `vaultEpoch`):** Removed per owner decision to keep v1 sync simple, self-healing, and free of tombstone compaction complexity.
- **Offline mutation queues / CRDTs / last-write-wins:** Rejected per owner decision and security invariants.

## Consequences

- **Positive:** Trivial, deterministic sync state; deleted records vanish automatically on full cache replacement without tombstones; zero divergence or merge-conflict UI complexity; stale tabs cannot overwrite newer data.
- **Negative / Trade-offs:** Every reconnect transfers the full encrypted vault payload (very fast for typical personal vaults of hundreds to a few thousand records; incremental sync remains an easy future v2 optimization if vault sizes grow significantly).
