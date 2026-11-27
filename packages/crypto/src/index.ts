import type { KdfParams } from '@vault/core';

export class CryptoNotImplementedError extends Error {
  constructor(operation: string) {
    super(
      `Cryptographic operation "${operation}" is intentionally not implemented in M1; deferred to M2 after dependency audit.`,
    );
    this.name = 'CryptoNotImplementedError';
  }
}

export interface AadContext {
  vaultId: string;
  recordId?: string;
  backupId?: string;
  version: number;
}

export interface EncryptedBlob {
  ciphertext: Uint8Array;
  nonce: Uint8Array;
  cryptoVersion: number;
}

export interface WrappedVekPayload {
  wrappedVek: Uint8Array;
  nonce: Uint8Array;
  cryptoVersion: number;
}

export interface KdfProvider {
  deriveKek(masterPassword: string, salt: Uint8Array, params: KdfParams): Promise<CryptoKey>;
}

export interface VaultCryptoService {
  generateVek(): Promise<CryptoKey>;
  wrapVek(vek: CryptoKey, kek: CryptoKey, aad: Uint8Array): Promise<WrappedVekPayload>;
  unwrapVek(wrapped: WrappedVekPayload, kek: CryptoKey, aad: Uint8Array): Promise<CryptoKey>;
  encryptRecord(plaintext: Uint8Array, vek: CryptoKey, aad: Uint8Array): Promise<EncryptedBlob>;
  decryptRecord(encrypted: EncryptedBlob, vek: CryptoKey, aad: Uint8Array): Promise<Uint8Array>;
}

/**
 * M1 placeholder boundary: rejects any attempt to invoke crypto before M2.
 */
export function createStubVaultCryptoService(): VaultCryptoService {
  return {
    async generateVek() {
      throw new CryptoNotImplementedError('generateVek');
    },
    async wrapVek() {
      throw new CryptoNotImplementedError('wrapVek');
    },
    async unwrapVek() {
      throw new CryptoNotImplementedError('unwrapVek');
    },
    async encryptRecord() {
      throw new CryptoNotImplementedError('encryptRecord');
    },
    async decryptRecord() {
      throw new CryptoNotImplementedError('decryptRecord');
    },
  };
}
