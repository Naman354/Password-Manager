import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { ApiConfig } from './config.js';
import { logInfo } from './logger.js';

export function createApp(config: ApiConfig): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (config.corsAllowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      logInfo('http_request', {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
        authorization: req.headers.authorization,
        cookie: req.headers.cookie,
      });
    });
    next();
  });

  app.get('/healthz', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'vault-api',
      milestone: 'M1',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/meta', (_req: Request, res: Response) => {
    res.status(200).json({
      syncModel: 'full-vault-online-write-offline-read',
      authModel: 'google-oidc-pkce-deferred-to-m4',
      cryptoModel: 'envelope-aes-gcm-argon2id-deferred-to-m2',
      backupRetention: '10-recent-snapshots',
    });
  });

  app.all('/api/v1/auth{/*rest}', (_req: Request, res: Response) => {
    res.status(501).json({
      error: 'NotImplemented',
      message: 'Google OIDC PKCE authentication is scheduled for M4.',
    });
  });

  app.all('/api/v1/vault{/*rest}', (_req: Request, res: Response) => {
    res.status(501).json({
      error: 'NotImplemented',
      message: 'Encrypted vault sync endpoints are scheduled for M4.',
    });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message === 'Origin not allowed by CORS') {
      res.status(403).json({ error: 'Forbidden', message: 'Origin not allowed' });
      return;
    }
    const status = (err as { status?: number }).status;
    if (status === 413) {
      res.status(413).json({ error: 'PayloadTooLarge', message: 'Request body exceeds limit' });
      return;
    }
    res.status(500).json({ error: 'InternalServerError', message: 'Unexpected server error' });
  });

  return app;
}
