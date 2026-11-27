# ADR-0006: Encrypted Backup Snapshots & Retention Policy

- **Status:** Accepted
- **Date:** 2026-11-27
- **Deciders:** Project Owner, Lead Engineer

## Context

Because v1 has no master-password recovery, permanent online deletions, unwanted imports, or server/local data loss must remain recoverable via encrypted cloud backup snapshots (`vault_backups` in PostgreSQL) and manual offline encrypted exports (`.vaultbackup.json`). Per owner decision, encrypted backups operate **independently of synchronization**, starting with **10 recent encrypted backup snapshots**.

## Decision

1. **Client-Side Encrypted Snapshot Format (`vault_backups`):**
   - Before uploading to `POST /vault/backups`, the unlocked online client serializes the full vault state (wrapped VEK, KDF metadata, all active records) and encrypts it as a single versioned envelope (`backupVersion: 1`) using the **VEK** with AES-256-GCM, a fresh 96-bit random nonce, and backup AAD (`vaultId | backupId | backupVersion`) per ADR-0001.
   - PostgreSQL `vault_backups` stores `snapshotBlob` (`BYTEA`), `byteSize`, `ciphertextSha256`, `backupVersion`, and `createdAt`.
2. **Retention Policy (v1):**
   - Retain the **10 most recent** encrypted backup snapshots per vault. On new snapshot upload, excess older snapshots beyond the newest 10 are pruned automatically in PostgreSQL.
   - Configurable API snapshot size limit (default: **25 MB** per encrypted snapshot) to protect API/database memory and bandwidth.
   - Backup retention is completely independent of synchronization (no tombstone windows or sync cursor coupling).
3. **Manual Encrypted Export / Import:**
   - Export produces a self-contained encrypted `.vaultbackup.json` (containing KDF params, salt, wrapped VEK, nonce, AAD context, ciphertext payload, format version) verifiable and restorable on a clean device/profile.
   - Plaintext CSV/JSON export requires explicit confirmation and prominent plaintext-exposure warnings.
4. **Restore Semantics:**
   - Restoring a snapshot (`POST /vault/backups/:id/restore` or importing an encrypted backup online) replaces the authoritative `vault_records` for that vault inside a single PostgreSQL transaction (assigning fresh revisions starting at `1` or incrementing cleanly), requiring explicit user confirmation.
   - Other devices automatically converge on their next full encrypted vault sync (`GET /vault` -> transactional cache replacement).
   - **Master-password rotation caveat:** Because changing the master password re-wraps the VEK, restoring an older `.vaultbackup.json` or snapshot exported _before_ a password change requires the master password active when that snapshot was created; UI must warn users and prompt creating a fresh snapshot immediately after changing the master password.

## Alternatives Considered

- **Daily/monthly multi-tier pruning (46–50 slots) or MongoDB GridFS:** Deferred/removed in favor of starting simple with 10 recent snapshots in PostgreSQL `BYTEA`.

## Consequences

- **Positive:** Simple, predictable storage footprint (10 recent snapshots); zero coupling to sync state; clean recovery from accidental online deletion or bad imports.
- **Negative / Trade-offs:** Retaining only 10 snapshots means frequent automated uploads could roll past older history quickly unless paired with periodic manual offline `.vaultbackup.json` exports (to be documented in UX/restore instructions).
