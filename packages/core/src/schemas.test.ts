import { describe, expect, it } from 'vitest';
import {
  EncryptedRecordEnvelopeSchema,
  FullVaultPayloadSchema,
  SHELL_PREVIEW_ITEMS,
} from './index.js';

describe('@vault/core schemas', () => {
  it('validates a compliant encrypted record envelope', () => {
    const parsed = EncryptedRecordEnvelopeSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      ciphertext: 'Y2lwaGVydGV4dA==',
      nonce: 'MTIzNDU2Nzg5MDEy',
      cryptoVersion: 1,
      schemaVersion: 1,
      revision: 1,
      createdAt: '2026-11-27T09:00:00.000Z',
      updatedAt: '2026-11-27T09:00:00.000Z',
    });
    expect(parsed.revision).toBe(1);
  });

  it('rejects empty ciphertext or non-uuid id', () => {
    const result = FullVaultPayloadSchema.safeParse({
      vault: {
        vaultId: 'not-a-uuid',
        cryptoVersion: 1,
        kdfSalt: 'salt',
        kdfParams: {
          algorithm: 'argon2id',
          version: 19,
          memoryKiB: 65536,
          iterations: 3,
          parallelism: 1,
        },
        wrappedVek: 'wrapped',
        wrappedVekNonce: 'nonce',
        updatedAt: '2026-11-27T09:00:00.000Z',
      },
      records: [],
    });
    expect(result.success).toBe(false);
  });

  it('ships only non-sensitive shell preview items', () => {
    expect(SHELL_PREVIEW_ITEMS.length).toBeGreaterThan(0);
    for (const item of SHELL_PREVIEW_ITEMS) {
      expect(item.title.length).toBeGreaterThan(0);
      expect('password' in item).toBe(false);
    }
  });
});
