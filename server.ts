import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';
import {
  executePushSend,
  executePushTest,
  resolveCorsOriginHeader,
} from './shared/pushServer';
import {
  executeKukuResolve,
  executeKukuTicket,
} from './shared/kukuMediaServer';

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');

function loadOrCreateVapidKeys(): VapidKeyPair {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@talkroom.app';

  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject };
  }

  try {
    if (fs.existsSync(VAPID_FILE)) {
      const raw = fs.readFileSync(VAPID_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VapidKeyPair>;
      if (parsed.publicKey && parsed.privateKey) {
        return {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: parsed.subject || subject,
        };
      }
    }
  } catch (err) {
    console.warn('Could not read persisted VAPID keys, regenerating:', err);
  }

  const generated = webpush.generateVAPIDKeys();
  const nextKeys: VapidKeyPair = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
  };

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(VAPID_FILE, JSON.stringify(nextKeys, null, 2), {
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Could not persist VAPID keys to disk:', err);
  }

  return nextKeys;
}

async function startServer() {
  const vapid = loadOrCreateVapidKeys();
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  const applyApiCors = (req: Request, res: Response, next: () => void) => {
    const allowedOrigin = resolveCorsOriginHeader(
      req.headers.origin,
      process.env.CORS_ALLOWED_ORIGINS
    );
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };

  app.use('/api/push', applyApiCors);
  app.use('/api/media', applyApiCors);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ publicKey: vapid.publicKey });
  });

  app.post('/api/push/send', async (req: Request, res: Response) => {
    const result = await executePushSend(webpush, req.body);
    res.status(result.statusCode).json(result.payload);
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    const result = await executePushTest(webpush, req.body);
    res.status(result.statusCode).json(result.payload);
  });

  app.get('/api/media/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, provider: 'd.kuku.lu' });
  });

  app.all('/api/media/kuku-ticket', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const payload =
      req.method === 'GET' ? req.query : req.body;
    const result = await executeKukuTicket(payload);
    res.status(result.statusCode).json(result.payload);
  });

  app.all('/api/media/kuku-resolve', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const payload =
      req.method === 'GET' ? req.query : req.body;
    const result = await executeKukuResolve(payload);
    res.status(result.statusCode).json(result.payload);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
