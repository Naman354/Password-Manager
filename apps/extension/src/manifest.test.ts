import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface Mv3Manifest {
  manifest_version: number;
  permissions?: string[];
  host_permissions?: string[];
  externally_connectable?: unknown;
  content_security_policy?: {
    extension_pages?: string;
  };
}

describe('@vault/extension MV3 manifest least-privilege invariants', () => {
  const manifestPath = resolve(import.meta.dirname, '../public/manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Mv3Manifest;

  it('uses Manifest V3 with minimal permissions and no broad host access', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['activeTab', 'storage']);
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.externally_connectable).toBeUndefined();
    expect(JSON.stringify(manifest)).not.toContain('<all_urls>');
  });

  it('enforces strict extension_pages CSP without unsafe-eval', () => {
    const csp = manifest.content_security_policy?.extension_pages ?? '';
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('unsafe-inline');
  });
});
