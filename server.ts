import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  generateVAPIDKeys,
  sendNotification,
  setVapidDetails,
  type PushSubscription,
} from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase client config (public web config) for server-side ID token & admin record verification
interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

let firebaseApiKey = '';
let firebaseProjectId = '';
let firestoreDatabaseId = '(default)';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf-8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  firebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  firebaseProjectId = typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  firestoreDatabaseId =
    typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
      ? parsed.firestoreDatabaseId.trim()
      : '(default)';
} catch {
  firebaseApiKey = '';
  firebaseProjectId = '';
  firestoreDatabaseId = '(default)';
}

// Configure Web Push VAPID keys from environment or in-memory fallback
const envPublicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
const envPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
const vapidKeys =
  envPublicKey && envPrivateKey
    ? { publicKey: envPublicKey, privateKey: envPrivateKey }
    : generateVAPIDKeys();

const vapidSubject =
  (process.env.VAPID_SUBJECT || '').trim() || 'mailto:classpulse@example.com';

setVapidDetails(vapidSubject, vapidKeys.publicKey, vapidKeys.privateKey);

interface StoredSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  role: 'admin' | 'student';
  userId: string;
  createdAt: number;
}

const subscriptions = new Map<string, StoredSubscription>();
const MAX_SUBSCRIPTIONS = 500;

const ALLOWED_PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
  'push.samsungosp.com',
  'android.googleapis.com',
];

function isSafePushEndpoint(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || rawUrl.length < 16 || rawUrl.length > 500) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return ALLOWED_PUSH_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
  } catch {
    return false;
  }
}

function isSafeKeyString(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length >= 8 &&
    val.length <= 256 &&
    /^[A-Za-z0-9\-_=]+$/.test(val)
  );
}

const SAFE_FIRESTORE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

async function verifyFirebaseIdToken(
  authHeader: string | undefined,
): Promise<{ uid: string; email: string; idToken: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !firebaseApiKey) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId || !u.emailVerified || !SAFE_FIRESTORE_ID_RE.test(u.localId)) {
      return null;
    }
    return {
      uid: u.localId,
      email: (u.email || '').toLowerCase(),
      idToken,
    };
  } catch {
    return null;
  }
}

async function verifyFirestoreAdminRecord(uid: string, idToken: string): Promise<boolean> {
  if (!firebaseProjectId || !SAFE_FIRESTORE_ID_RE.test(uid)) {
    return false;
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseProjectId,
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/admins/${encodeURIComponent(
    uid,
  )}`;

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!resp.ok) return false;
    const docData = (await resp.json()) as {
      fields?: {
        uid?: { stringValue?: string };
        role?: { stringValue?: string };
      };
    };
    const docUid = docData.fields?.uid?.stringValue;
    const role = docData.fields?.role?.stringValue;
    return docUid === uid && (role === 'class_rep' || role === 'mentor');
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, pushSubscribers: subscriptions.size });
  });

  app.get('/api/push/public-key', (_req: Request, res: Response) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Authentication required to register push alerts.' });
      return;
    }

    const body = req.body as {
      subscription?: {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
      role?: string;
    };

    const endpoint = body?.subscription?.endpoint;
    const p256dh = body?.subscription?.keys?.p256dh;
    const authKey = body?.subscription?.keys?.auth;

    if (!endpoint || !isSafePushEndpoint(endpoint)) {
      res.status(400).json({ error: 'Invalid or unsupported push subscription endpoint.' });
      return;
    }
    if (!isSafeKeyString(p256dh) || !isSafeKeyString(authKey)) {
      res.status(400).json({ error: 'Invalid push encryption keys.' });
      return;
    }

    if (subscriptions.size >= MAX_SUBSCRIPTIONS && !subscriptions.has(endpoint)) {
      const oldestKey = subscriptions.keys().next().value;
      if (oldestKey) subscriptions.delete(oldestKey);
    }

    subscriptions.set(endpoint, {
      endpoint,
      keys: { p256dh, auth: authKey },
      role: body?.role === 'admin' ? 'admin' : 'student',
      userId: verifiedUser.uid,
      createdAt: Date.now(),
    });

    res.json({ subscribed: true, count: subscriptions.size });
  });

  app.post('/api/push/unsubscribe', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    const existing = subscriptions.get(endpoint);
    if (existing && existing.userId === verifiedUser.uid) {
      subscriptions.delete(endpoint);
    }
    res.json({ subscribed: false });
  });

  app.post('/api/push/send', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Authentication required to broadcast push notifications.' });
      return;
    }
    const isAdmin = await verifyFirestoreAdminRecord(verifiedUser.uid, verifiedUser.idToken);
    if (!isAdmin) {
      res.status(403).json({ error: 'Only Class Reps and Class Mentors can broadcast push notifications.' });
      return;
    }

    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '/';
    const rawTag = typeof req.body?.tag === 'string' ? req.body.tag.trim() : 'classpulse-push';

    if (rawTitle.length < 1 || rawTitle.length > 120) {
      res.status(400).json({ error: 'Notification title must be 1–120 characters.' });
      return;
    }
    if (rawBody.length < 1 || rawBody.length > 240) {
      res.status(400).json({ error: 'Notification body must be 1–240 characters.' });
      return;
    }
    const safeUrl =
      rawUrl.startsWith('/') && !rawUrl.startsWith('//') && rawUrl.length <= 120 ? rawUrl : '/';

    const payload = JSON.stringify({
      title: rawTitle,
      body: rawBody,
      url: safeUrl,
      tag: rawTag.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'classpulse-push',
    });

    let sent = 0;
    let failed = 0;

    for (const [endpoint, sub] of subscriptions.entries()) {
      // Avoid notifying the sender's own subscription
      if (sub.userId === verifiedUser.uid && subscriptions.size > 1) {
        continue;
      }
      const pushSub: PushSubscription = {
        endpoint: sub.endpoint,
        keys: sub.keys,
      };
      try {
        await sendNotification(pushSub, payload);
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          subscriptions.delete(endpoint);
        }
      }
    }

    res.json({ sent, failed, totalSubscribers: subscriptions.size });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = createHttpServer(app);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ClassPulse server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
