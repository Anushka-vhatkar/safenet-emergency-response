import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { initDb, get } from './db.js';
import { api } from './api.js';
import { seedDemo } from './seed.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const DB_FILE = process.env.SAFENET_DB || path.join(DATA_DIR, 'safenet.sqlite');

export async function createApp({ dbFile = DB_FILE, seed = true } = {}) {
  await initDb(dbFile);
  if (seed && process.env.DEMO_MODE !== '0' && get('SELECT COUNT(*) AS n FROM users').n === 0) {
    seedDemo();
    console.log('[safenet] seeded SIMULATED demo workspace');
  }
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
  app.use('/api', api);

  const dist = path.join(process.cwd(), 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: '1h', setHeaders: (res, file) => {
      if (file.endsWith('sw.js') || file.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
    } }));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        return res.sendFile(path.join(dist, 'index.html'));
      }
      next();
    });
  }
  // JSON error handler (malformed JSON body etc.)
  app.use((err, req, res, _next) => {
    if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
      return res.status(400).json({ error: 'invalid_body', message: 'Request body is not valid JSON or is too large.' });
    }
    console.error('[safenet] error', err);
    res.status(500).json({ error: 'server_error', message: 'Something went wrong on the server.' });
  });
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const app = await createApp();
  app.listen(PORT, HOST, () => console.log(`[safenet] listening on http://${HOST}:${PORT}`));
}
