import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { app, sanitizeForLog } from './api/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const port = Number(process.env.PORT) || 3000;

async function startServer() {
  // Android Digital Asset Links for Google Play Trusted Web Activity (TWA)
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const packageName = (process.env.ANDROID_PACKAGE_NAME || 'app.longclaw.android').trim();
    const rawFingerprints = (process.env.ANDROID_SHA256_CERT_FINGERPRINTS || '').trim();
    const fingerprints = rawFingerprints
      ? rawFingerprints
          .split(',')
          .map((fp) => fp.trim())
          .filter(Boolean)
      : ['REPLACE_WITH_PLAY_SIGNING_SHA256_FINGERPRINT'];
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  const setDownloadHeaders = (res: Response, filePath: string) => {
    if (filePath.toLowerCase().endsWith('.exe')) {
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
  };

  if (process.env.NODE_ENV !== 'production') {
    app.use(
      express.static(path.resolve(__dirname, 'public'), {
        dotfiles: 'deny',
        setHeaders: setDownloadHeaders,
      })
    );
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        dotfiles: 'deny',
        immutable: true,
        maxAge: '1y',
      })
    );
    app.use(
      express.static(distDir, {
        dotfiles: 'deny',
        index: false,
        setHeaders: setDownloadHeaders,
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`[Longclaw] Server listening on http://0.0.0.0:${port}`);
  });

  const gracefulShutdown = () => {
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5_000).unref();
  };

  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', sanitizeForLog(err));
});
