import { describe, expect, it } from 'vitest';
import { CryptoNotImplementedError, createStubVaultCryptoService } from './index.js';

describe('@vault/crypto M1 boundary', () => {
  it('throws CryptoNotImplementedError instead of using insecure crypto shortcuts', async () => {
    const stub = createStubVaultCryptoService();
    await expect(stub.generateVek()).rejects.toBeInstanceOf(CryptoNotImplementedError);
  });
});
