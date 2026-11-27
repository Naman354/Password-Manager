import { z } from 'zod';

export const VaultModeSchema = z.enum(['everyday', 'developer']);
export type VaultMode = z.infer<typeof VaultModeSchema>;

export const ItemCategorySchema = z.enum([
  'login',
  'secure_note',
  'api_key',
  'database',
  'ssh_key',
  'wifi',
  'recovery_code',
  'env_set',
]);
export type ItemCategory = z.infer<typeof ItemCategorySchema>;

export const SyncStatusSchema = z.enum(['synced', 'syncing', 'offline_readonly', 'error']);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const KdfParamsSchema = z.object({
  algorithm: z.literal('argon2id'),
  version: z.number().int().positive(),
  memoryKiB: z.number().int().positive(),
  iterations: z.number().int().positive(),
  parallelism: z.number().int().positive(),
});
export type KdfParams = z.infer<typeof KdfParamsSchema>;

export const VaultMetadataSchema = z.object({
  vaultId: z.string().uuid(),
  cryptoVersion: z.number().int().positive(),
  kdfSalt: z.string().min(1),
  kdfParams: KdfParamsSchema,
  wrappedVek: z.string().min(1),
  wrappedVekNonce: z.string().min(1),
  updatedAt: z.string().datetime(),
});
export type VaultMetadata = z.infer<typeof VaultMetadataSchema>;

export const EncryptedRecordEnvelopeSchema = z.object({
  id: z.string().uuid(),
  ciphertext: z.string().min(1),
  nonce: z.string().min(1),
  cryptoVersion: z.number().int().positive(),
  schemaVersion: z.number().int().positive(),
  revision: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type EncryptedRecordEnvelope = z.infer<typeof EncryptedRecordEnvelopeSchema>;

export const FullVaultPayloadSchema = z.object({
  vault: VaultMetadataSchema,
  records: z.array(EncryptedRecordEnvelopeSchema),
});
export type FullVaultPayload = z.infer<typeof FullVaultPayloadSchema>;

/**
 * Non-sensitive structural preview item used strictly for M1 UI shell rendering.
 * Never holds real secrets, passwords, tokens, or private keys.
 */
export interface ShellPreviewItem {
  id: string;
  title: string;
  category: ItemCategory;
  mode: VaultMode;
  accountHint: string;
  originHint?: string;
  project?: string;
  environment?: 'development' | 'staging' | 'production';
  tags: string[];
  favorite: boolean;
  archived: boolean;
  updatedAt: string;
}
