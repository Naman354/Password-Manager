import { describe, expect, it } from 'vitest';
import {
  OfflineWriteBlockedError,
  RevisionConflictError,
  canPerformOnlineWrite,
  validateFullVaultSyncResponse,
} from './index.js';

describe('@vault/sync online-write offline-read helpers', () => {
  it('allows writes only when online', () => {
    expect(canPerformOnlineWrite(true)).toBe(true);
    expect(canPerformOnlineWrite(false)).toBe(false);
  });

  it('exposes explicit conflict and offline errors', () => {
    expect(new RevisionConflictError('rec-1').statusCode).toBe(409);
    expect(new OfflineWriteBlockedError().message).toContain('read-only');
  });

  it('validates a full encrypted vault response', () => {
    const valid = validateFullVaultSyncResponse({
      vault: {
        vaultId: '11111111-1111-4111-8111-111111111111',
        cryptoVersion: 1,
        kdfSalt: 'c2FsdA==',
        kdfParams: {
          algorithm: 'argon2id',
          version: 19,
          memoryKiB: 65536,
          iterations: 3,
          parallelism: 1,
        },
        wrappedVek: 'd3JhcHBlZA==',
        wrappedVekNonce: 'bm9uY2U=',
        updatedAt: '2026-11-27T09:00:00.000Z',
      },
      records: [],
    });
    expect(valid.records).toEqual([]);
  });
});
