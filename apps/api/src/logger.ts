const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'masterpassword',
  'vek',
  'kek',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'ciphertext',
  'secret',
]);

export function redactLogObject(input: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      output[key] = '[REDACTED]';
      continue;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      output[key] = redactLogObject(value as Record<string, unknown>);
      continue;
    }
    output[key] = value;
  }
  return output;
}

export function logInfo(event: string, metadata: Record<string, unknown> = {}): void {
  if (process.env.NODE_ENV === 'test') {
    return;
  }
  const entry = {
    level: 'info',
    timestamp: new Date().toISOString(),
    event,
    ...redactLogObject(metadata),
  };
  console.log(JSON.stringify(entry));
}
