import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadApiConfig } from './config.js';
import { redactLogObject } from './logger.js';

const testConfig = loadApiConfig({
  NODE_ENV: 'test',
  API_PORT: '4000',
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
  LOG_LEVEL: 'info',
});

describe('@vault/api M1 shell', () => {
  const app = createApp(testConfig);

  it('returns 200 on GET /healthz with strict security headers', async () => {
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('vault-api');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });

  it('returns non-sensitive capability metadata on GET /api/v1/meta', async () => {
    const res = await request(app).get('/api/v1/meta');
    expect(res.status).toBe(200);
    expect(res.body.syncModel).toBe('full-vault-online-write-offline-read');
  });

  it('blocks disallowed CORS origins and allows configured origin', async () => {
    const blocked = await request(app).get('/healthz').set('Origin', 'https://evil.example');
    expect(blocked.status).toBe(403);

    const allowed = await request(app).get('/healthz').set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('returns 501 for unimplemented auth and vault routes (no shortcuts)', async () => {
    const authRes = await request(app).post('/api/v1/auth/google');
    expect(authRes.status).toBe(501);

    const vaultRes = await request(app).get('/api/v1/vault');
    expect(vaultRes.status).toBe(501);
  });

  it('rejects JSON bodies exceeding 1mb', async () => {
    const largePayload = { data: 'a'.repeat(1_100_000) };
    const res = await request(app).post('/api/v1/vault/records').send(largePayload);
    expect(res.status).toBe(413);
  });

  it('redacts sensitive fields from structured logs', () => {
    const redacted = redactLogObject({
      method: 'POST',
      authorization: 'Bearer secret-token',
      cookie: 'sid=123',
      nested: {
        masterPassword: 'never-log-this',
        safeField: 'visible',
      },
    });
    expect(redacted.authorization).toBe('[REDACTED]');
    expect(redacted.cookie).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).masterPassword).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).safeField).toBe('visible');
  });
});
