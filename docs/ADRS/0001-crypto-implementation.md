# ADR-0001: Client Cryptographic Implementation

- **Status:** Proposed (gated behind pre-M2 dependency audit and device benchmarking)
- **Date:** 2026-11-27
- **Deciders:** Project Owner, Lead Engineer

## Context

The blueprint requires client-side envelope encryption:

- 256-bit random Vault Encryption Key (VEK).
- Key Encryption Key (KEK) derived from the master password using **Argon2id**.
- VEK wrapped with KEK using **AES-256-GCM**.
- Per-record encryption with VEK using **AES-256-GCM**, unique 96-bit CSPRNG nonces, and Authenticated Additional Data (AAD).
- Owner direction: keep cryptographic library selection strictly gated behind dependency auditing and benchmarking across target devices/browsers (Chromium, Brave, mobile).

## Decision (Proposed — Gated on Audit & Benchmark)

1. **Symmetric Encryption & Randomness (`AES-256-GCM`, CSPRNG):**
   - Use the platform **Web Crypto API** (`crypto.subtle` for `AES-GCM` with 256-bit keys and 96-bit IVs; `crypto.getRandomValues` for salts, IVs/nonces, and VEK generation).
   - Keep the unwrapped VEK as a **non-extractable** `CryptoKey` (`extractable: false`) in memory after unwrapping where supported, limiting raw key-byte exfiltration.
2. **Key Derivation Function (`Argon2id`):**
   - Put key derivation behind a narrow interface in `packages/crypto` (`KdfProvider`) so the WASM package can be replaced without changing vault or sync logic.
   - Candidate WASM implementations to evaluate before M2: **`hash-wasm`** vs **`argon2-browser`** vs **`libsodium-wrappers`**. Final package selection remains **blocked until a pre-M2 dependency audit** verifies: active maintenance, reproducible/auditable build, CVE history, MIT/Apache-2.0 license, CSP compatibility (`'wasm-unsafe-eval'` considerations in MV3 & PWA on Chromium and Brave without ever enabling `'unsafe-eval'`), and bundle size.
   - Store `kdfAlgorithm`, `kdfVersion`, `kdfSalt`, `memoryKiB`, `iterations`, and `parallelism` in `vaults` (`kdfParams` JSONB + `kdfSalt`) to allow future parameter upgrades.
   - Tune initial Argon2id parameters via M2 device benchmarks (target desktop + phone unlock latency vs. OWASP minimum recommendations).
3. **Versioned Envelope & Explicit AAD Formats:**
   - All ciphertexts use versioned envelopes (`cryptoVersion: 1`).
   - Canonical UTF-8 AAD bindings for every encrypted artifact:
     - **Wrapped VEK:** `vaultId | cryptoVersion | canonical(kdfParams)` (prevents cross-vault wrapped-VEK swapping and KDF parameter tampering/downgrade).
     - **Vault record:** `vaultId | recordId | schemaVersion` (prevents record-swapping attacks).
     - **Backup snapshot:** `vaultId | backupId | backupVersion` (prevents backup-swapping/tampering).
   - Cloud backup snapshots (`vault_backups`) encrypt the serialized vault payload using the VEK (with a fresh random 96-bit nonce and backup AAD).

## Alternatives Considered

- **PBKDF2-SHA256 via Web Crypto:** Rejected as primary KDF because GPU/ASIC resistance is substantially weaker than Argon2id and blueprint requires Argon2id.
- **Separate backup-encryption key wrapped alongside VEK:** Rejected as unnecessary complexity in v1; encrypting snapshots directly with the VEK + fresh nonce + snapshot AAD provides identical security properties when paired with master-password rotation warnings (ADR-0006).

## Consequences

- **Positive:** Native Web Crypto handles AES-GCM in hardware-accelerated C++/BoringSSL without custom JS cipher code; explicit AAD covers all three ciphertext classes; KDF parameters are tamper-detected on unwrap.
- **Negative / Trade-offs:** MV3 extension and strict PWA CSP must verify whether `'wasm-unsafe-eval'` is required for the audited Argon2id WASM build in Chromium and Brave (`'unsafe-eval'` remains strictly forbidden).
- **Required before acceptance:** Completion and owner sign-off of the pre-M2 Argon2id WASM dependency audit, device benchmark results, and `'wasm-unsafe-eval'` CSP decision.
