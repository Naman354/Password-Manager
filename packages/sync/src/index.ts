import type { EncryptedRecordEnvelope, FullVaultPayload, SyncStatus } from '@vault/core';
import { FullVaultPayloadSchema } from '@vault/core';

export interface SyncState {
  status: SyncStatus;
  lastSyncedAt: string | null;
  errorMessage?: string;
}

export class RevisionConflictError extends Error {
  readonly statusCode = 409;

  constructor(readonly recordId: string) {
    super(`Record "${recordId}" was modified on the server; refresh local cache before retrying.`);
    this.name = 'RevisionConflictError';
  }
}

export class OfflineWriteBlockedError extends Error {
  constructor() {
    super('Vault modifications require an active internet connection (offline mode is read-only).');
    this.name = 'OfflineWriteBlockedError';
  }
}

export function canPerformOnlineWrite(isOnline: boolean): boolean {
  return isOnline;
}

export function validateFullVaultSyncResponse(payload: unknown): FullVaultPayload {
  return FullVaultPayloadSchema.parse(payload);
}

export interface AuthoritativeVaultSyncClient {
  fetchFullVault(): Promise<FullVaultPayload>;
  createRecord(
    record: Omit<EncryptedRecordEnvelope, 'revision' | 'createdAt' | 'updatedAt'>,
  ): Promise<EncryptedRecordEnvelope>;
  updateRecord(
    recordId: string,
    expectedRevision: number,
    payload: Pick<
      EncryptedRecordEnvelope,
      'ciphertext' | 'nonce' | 'cryptoVersion' | 'schemaVersion'
    >,
  ): Promise<EncryptedRecordEnvelope>;
  deleteRecord(recordId: string, expectedRevision: number): Promise<void>;
}
