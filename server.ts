import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  appendActivity,
  createServerOrder,
  hashPassword,
  issueSessionToken,
  markServerOrderPaymentVerified,
  readDatabase,
  toAdminSnapshot,
  toPublicSnapshot,
  UPLOADS_DIR,
  verifyPassword,
  verifySessionToken,
  writeDatabase,
} from './server/cmsStore.ts';
import {
  handleSecurePayCreate,
  handleSecurePayVerify,
  handleSecurePayWebhook,
} from './server/securepayProxy.ts';
import type { CmsStateSnapshot, OrderStatus } from './src/types/index.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'lala_admin_session';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30 * 1000;

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

const loginAttempts = new Map<string, AttemptRecord>();

function getClientKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const ip = typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.socket.remoteAddress || 'local';
  return ip || 'local';
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  });
  return out;
}

function getRequestToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE_NAME];
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSec = 30 * 24 * 60 * 60;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const db = readDatabase();
  const token = getRequestToken(req);
  if (!verifySessionToken(db, token)) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

const IMAGE_MIME_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const VIDEO_MIME_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/ogg': 'ogv',
  'video/quicktime': 'mov',
};

const AUDIO_MIME_EXT: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'application/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
};

async function startServer() {
  const app = express();
  readDatabase();

  app.use(express.json({ limit: '30mb' }));

  // Serve uploaded images safely
  app.use(
    '/uploads',
    (req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.path.toLowerCase().endsWith('.svg')) {
        res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
      }
      next();
    },
    express.static(UPLOADS_DIR, { maxAge: '7d', index: false })
  );

  // ---------------------------------------------------------------------------
  // Public Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/public-state', (_req, res) => {
    const db = readDatabase();
    res.json(toPublicSnapshot(db));
  });

  app.get('/api/public/track-order/:code', (req, res) => {
    const cleanCode = String(req.params.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
    if (!cleanCode || cleanCode.length < 4) {
      res.status(404).json({ tracker: null });
      return;
    }
    const db = readDatabase();
    res.json({ tracker: db.orderTrackers[cleanCode] || null });
  });

  app.post('/api/public/orders', (req, res) => {
    const body = req.body || {};
    if (!body.productName || !body.customerName || !body.gameUidOrGuildId || !body.paymentReference) {
      res.status(400).json({ error: 'Missing required order fields.' });
      return;
    }
    const db = readDatabase();
    const orderType =
      body.orderType === 'GUILD_GLORY_BOT'
        ? 'GUILD_GLORY_BOT'
        : body.orderType === 'TOOL_ACCESS'
        ? 'TOOL_ACCESS'
        : 'FREE_FIRE_TOPUP';
    const created = createServerOrder(db, {
      orderType,
      productId: String(body.productId || 'custom'),
      productName: String(body.productName),
      amount: Math.max(0, Number(body.amount) || 0),
      currency: String(body.currency || db.settings.currency || 'BDT'),
      customerName: String(body.customerName),
      gameUidOrGuildId: String(body.gameUidOrGuildId),
      guildDetails: body.guildDetails ? String(body.guildDetails) : undefined,
      contactInfo: String(body.contactInfo || ''),
      paymentMethod: String(body.paymentMethod || 'Manual Transfer'),
      paymentReference: String(body.paymentReference),
      customerNotes: body.customerNotes ? String(body.customerNotes) : undefined,
      orderCode: body.orderCode ? String(body.orderCode) : undefined,
      // Never trust client-supplied Confirmed/Paid status; orders start Pending until backend verification
      status: 'Pending',
    });
    res.status(201).json(created);
  });

  app.post('/api/public/messages', (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 120);
    const email = String(body.email || '').trim().slice(0, 200);
    const subject = String(body.subject || '').trim().slice(0, 180);
    const message = String(body.message || '').trim().slice(0, 3000);
    if (!name || !email || message.length < 5) {
      res.status(400).json({ error: 'Name, email, and message (min 5 chars) are required.' });
      return;
    }

    const db = readDatabase();
    const nowIso = new Date().toISOString();
    const msgId = `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    db.messages = [
      {
        id: msgId,
        name,
        email,
        subject: subject || 'Support Inquiry',
        message,
        status: 'unread' as const,
        createdAt: nowIso,
      },
      ...db.messages,
    ].slice(0, 200);

    db.notifications = [
      {
        id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        title: 'New Contact Inquiry',
        message: `${name.slice(0, 60)}: ${(subject || 'Message').slice(0, 100)}`,
        type: 'contact' as const,
        isRead: false,
        relatedId: msgId,
        createdAt: nowIso,
      },
      ...db.notifications,
    ].slice(0, 100);

    appendActivity(db, 'Contact message received', `${name} (${subject || 'Inquiry'})`);
    writeDatabase(db);
    res.status(201).json({ ok: true, id: msgId });
  });

  app.post('/api/public/tools/:toolId/download', (req, res) => {
    const toolId = String(req.params.toolId || '');
    const db = readDatabase();
    const tool = db.tools.find((t) => t.id === toolId);
    if (tool) {
      tool.downloadCount = (Number(tool.downloadCount) || 0) + 1;
      tool.updatedAt = new Date().toISOString();
      writeDatabase(db);
    }
    res.json({ ok: true });
  });

  app.get('/api/payments/securepay/health', (_req, res) => {
    const configured = Boolean((process.env.SECUREPAY_API_KEY || '').trim());
    const webhookSecretConfigured = Boolean((process.env.SECUREPAY_WEBHOOK_SECRET || '').trim());
    const baseUrl = (process.env.SECUREPAY_BASE_URL || 'https://pay.securepaybd.xyz')
      .trim()
      .replace(/\/+$/, '');
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'securepay-proxy',
      runtime: 'express',
      configured,
      webhookSecretConfigured,
      baseUrl,
      endpoints: {
        create: `${baseUrl}/api/create`,
        verify: `${baseUrl}/api/verify`,
        webhook: '/api/payments/securepay/webhook',
      },
    });
  });

  app.post('/api/payments/securepay/create', async (req, res) => {
    const result = await handleSecurePayCreate((req.body || {}) as Record<string, unknown>);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/securepay/verify', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const result = await handleSecurePayVerify(body);
    if (result.status === 200 && result.body.ok && result.body.paid) {
      const targetOrderCode = String(result.body.orderCode || body.orderCode || '').trim();
      const trxId = String(result.body.transaction_id || result.body.transactionId || '').trim();
      if (targetOrderCode && trxId) {
        const db = readDatabase();
        const update = markServerOrderPaymentVerified(db, {
          orderCode: targetOrderCode,
          transactionId: trxId,
          verifiedAmount:
            typeof result.body.amount === 'number' ? result.body.amount : undefined,
          currency: typeof result.body.currency === 'string' ? result.body.currency : undefined,
          source: 'verify',
        });
        if (update.amountMismatch || update.currencyMismatch || update.duplicateTransaction) {
          result.body.paid = false;
          result.body.amountMismatch = update.amountMismatch || undefined;
          result.body.currencyMismatch = update.currencyMismatch || undefined;
          result.body.duplicateTransaction = update.duplicateTransaction || undefined;
          result.body.orderUpdated = false;
        } else {
          result.body.orderUpdated = update.updated;
          result.body.alreadyVerified = update.alreadyVerified;
        }
      }
    }
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/securepay/webhook', async (req, res) => {
    const queryCode =
      typeof req.query.code === 'string'
        ? req.query.code
        : typeof req.query.order_code === 'string'
        ? req.query.order_code
        : undefined;
    const result = await handleSecurePayWebhook(
      (req.body || {}) as Record<string, unknown>,
      req.headers,
      queryCode
    );
    if (result.status === 200 && result.body.ok && result.body.paid) {
      const targetOrderCode = String(result.body.orderCode || queryCode || '').trim();
      const trxId = String(result.body.transaction_id || result.body.transactionId || '').trim();
      if (targetOrderCode && trxId) {
        const db = readDatabase();
        const update = markServerOrderPaymentVerified(db, {
          orderCode: targetOrderCode,
          transactionId: trxId,
          verifiedAmount:
            typeof result.body.amount === 'number' ? result.body.amount : undefined,
          currency: typeof result.body.currency === 'string' ? result.body.currency : undefined,
          source: 'webhook',
        });
        result.body.orderUpdated = update.updated;
        result.body.alreadyVerified = update.alreadyVerified;
        if (update.amountMismatch || update.currencyMismatch || update.duplicateTransaction) {
          result.body.verified = false;
          result.body.paid = false;
          result.body.amountMismatch = update.amountMismatch || undefined;
          result.body.currencyMismatch = update.currencyMismatch || undefined;
          result.body.duplicateTransaction = update.duplicateTransaction || undefined;
        }
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  // ---------------------------------------------------------------------------
  // Admin Auth & Session Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/admin/session', (req, res) => {
    const db = readDatabase();
    const token = getRequestToken(req);
    const authenticated = verifySessionToken(db, token);
    res.json({ authenticated });
  });

  app.post('/api/admin/login', (req, res) => {
    const clientKey = getClientKey(req);
    const now = Date.now();
    const record = loginAttempts.get(clientKey) || { count: 0, lockedUntil: 0 };

    if (record.lockedUntil > now) {
      const remainingSec = Math.ceil((record.lockedUntil - now) / 1000);
      res.status(429).json({
        error: `Too many wrong attempts. Try again in ${remainingSec}s.`,
        lockedUntil: record.lockedUntil,
        lockSecondsRemaining: remainingSec,
        attemptsRemaining: 0,
      });
      return;
    }

    const password = String(req.body?.password || '');
    const db = readDatabase();
    if (!verifyPassword(password, db.auth.passwordHash)) {
      const nextCount = record.count + 1;
      if (nextCount >= MAX_FAILED_ATTEMPTS) {
        const lockedUntil = now + LOCKOUT_MS;
        loginAttempts.set(clientKey, { count: 0, lockedUntil });
        res.status(429).json({
          error: '5 incorrect attempts. Locked for 30 seconds.',
          lockedUntil,
          lockSecondsRemaining: 30,
          attemptsRemaining: 0,
        });
        return;
      }

      loginAttempts.set(clientKey, { count: nextCount, lockedUntil: 0 });
      const attemptsRemaining = MAX_FAILED_ATTEMPTS - nextCount;
      res.status(401).json({
        error: `Incorrect password. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`,
        attemptsRemaining,
        lockedUntil: 0,
      });
      return;
    }

    loginAttempts.delete(clientKey);
    const token = issueSessionToken(db);
    setSessionCookie(req, res, token);
    appendActivity(db, 'Admin signed in', 'Passcode verified');
    writeDatabase(db);
    res.json({ authenticated: true, token });
  });

  app.post('/api/admin/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ authenticated: false });
  });

  app.post('/api/admin/change-password', requireAdmin, (req, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '').trim();
    if (newPassword.length < 4 || newPassword.length > 64) {
      res.status(400).json({ error: 'New password must be between 4 and 64 characters.' });
      return;
    }

    const db = readDatabase();
    if (!verifyPassword(currentPassword, db.auth.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    db.auth.passwordHash = hashPassword(newPassword);
    db.auth.tokenVersion = (db.auth.tokenVersion || 1) + 1;
    appendActivity(db, 'Security updated', 'Admin password changed');
    writeDatabase(db);

    const token = issueSessionToken(db);
    setSessionCookie(req, res, token);
    res.json({ ok: true, token });
  });

  // ---------------------------------------------------------------------------
  // Admin CMS Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/admin/state', requireAdmin, (_req, res) => {
    const db = readDatabase();
    res.json(toAdminSnapshot(db));
  });

  app.put('/api/admin/state', requireAdmin, (req, res) => {
    const body = (req.body || {}) as Partial<CmsStateSnapshot> & {
      activityAction?: string;
      activityTarget?: string;
    };
    const db = readDatabase();
    const nowIso = new Date().toISOString();

    if (body.settings) {
      db.settings = {
        ...db.settings,
        ...body.settings,
        id: 'public',
        updatedAt: nowIso,
      };
    }
    if (body.paymentSettings) {
      db.paymentSettings = {
        ...db.paymentSettings,
        ...body.paymentSettings,
        id: 'payments',
        updatedAt: nowIso,
      };
    }
    if (Array.isArray(body.banners)) db.banners = body.banners;
    if (Array.isArray(body.categories)) db.categories = body.categories;
    if (Array.isArray(body.tools)) db.tools = body.tools;
    if (Array.isArray(body.files)) db.files = body.files;
    if (Array.isArray(body.serviceCategories)) db.serviceCategories = body.serviceCategories;
    if (Array.isArray(body.topupProducts)) db.topupProducts = body.topupProducts;
    if (Array.isArray(body.gloryPackages)) db.gloryPackages = body.gloryPackages;

    if (body.activityAction) {
      appendActivity(db, body.activityAction, body.activityTarget || 'CMS');
    } else {
      appendActivity(db, 'Updated site data', 'Admin Console');
    }

    writeDatabase(db);
    res.json(toAdminSnapshot(db));
  });

  app.post('/api/admin/import', requireAdmin, (req, res) => {
    const payload = (req.body || {}) as Partial<CmsStateSnapshot>;
    if (!payload || typeof payload !== 'object' || (!payload.settings && !payload.tools && !payload.banners)) {
      res.status(400).json({ error: 'Invalid backup JSON structure.' });
      return;
    }

    const db = readDatabase();
    const nowIso = new Date().toISOString();

    if (payload.settings) db.settings = { ...db.settings, ...payload.settings, id: 'public', updatedAt: nowIso };
    if (payload.paymentSettings) {
      db.paymentSettings = { ...db.paymentSettings, ...payload.paymentSettings, id: 'payments', updatedAt: nowIso };
    }
    if (Array.isArray(payload.banners)) db.banners = payload.banners;
    if (Array.isArray(payload.categories)) db.categories = payload.categories;
    if (Array.isArray(payload.tools)) db.tools = payload.tools;
    if (Array.isArray(payload.files)) db.files = payload.files;
    if (Array.isArray(payload.serviceCategories)) db.serviceCategories = payload.serviceCategories;
    if (Array.isArray(payload.topupProducts)) db.topupProducts = payload.topupProducts;
    if (Array.isArray(payload.gloryPackages)) db.gloryPackages = payload.gloryPackages;

    appendActivity(db, 'Imported JSON backup', 'Full CMS Restore');
    writeDatabase(db);
    res.json(toAdminSnapshot(db));
  });

  app.post('/api/admin/upload-image', requireAdmin, (req, res) => {
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    const dataBase64 = String(req.body?.dataBase64 || '');
    const ext = IMAGE_MIME_EXT[mimeType];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported image format. Use PNG, JPEG, WebP, GIF, or SVG.' });
      return;
    }
    if (!dataBase64) {
      res.status(400).json({ error: 'No image payload received.' });
      return;
    }

    const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size must be under 5 MB.' });
      return;
    }

    const safeName = `img-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const destPath = path.resolve(UPLOADS_DIR, safeName);
    if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    fs.writeFileSync(destPath, buf);
    const db = readDatabase();
    appendActivity(db, 'Uploaded image', safeName);
    writeDatabase(db);
    res.json({ url: `/uploads/${safeName}`, sizeBytes: buf.length });
  });

  app.post('/api/admin/upload-video', requireAdmin, (req, res) => {
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    const dataBase64 = String(req.body?.dataBase64 || '');
    const ext = VIDEO_MIME_EXT[mimeType];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported video format. Upload an MP4, WebM, OGG, or MOV file.' });
      return;
    }
    if (!dataBase64) {
      res.status(400).json({ error: 'No video payload received.' });
      return;
    }

    const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length === 0 || buf.length > 18 * 1024 * 1024) {
      res.status(400).json({
        error: 'Video size exceeds 18 MB local server limit. Sign in with Google Admin (Firebase Storage) for up to 50 MB or paste a video/YouTube URL.',
      });
      return;
    }

    const safeName = `banner-video-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const destPath = path.resolve(UPLOADS_DIR, safeName);
    if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    fs.writeFileSync(destPath, buf);
    const db = readDatabase();
    appendActivity(db, 'Uploaded banner video', safeName);
    writeDatabase(db);
    res.json({ url: `/uploads/${safeName}`, sizeBytes: buf.length });
  });

  app.post('/api/admin/upload-audio', requireAdmin, (req, res) => {
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    const rawFileName = String(req.body?.fileName || '').slice(0, 120);
    const dataBase64 = String(req.body?.dataBase64 || '');
    const ext = AUDIO_MIME_EXT[mimeType];
    if (!ext) {
      res.status(400).json({
        error: 'Unsupported audio format. Please upload MP3, WAV, M4A, OGG, AAC, or FLAC.',
      });
      return;
    }
    if (!dataBase64) {
      res.status(400).json({ error: 'No audio payload received.' });
      return;
    }

    const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length === 0 || buf.length > 20 * 1024 * 1024) {
      res.status(400).json({
        error: 'Audio file must be under 20 MB.',
      });
      return;
    }

    const safeName = `bgm-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const destPath = path.resolve(UPLOADS_DIR, safeName);
    if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    fs.writeFileSync(destPath, buf);
    const db = readDatabase();
    appendActivity(db, 'Uploaded background music', rawFileName || safeName);
    writeDatabase(db);
    res.json({
      url: `/uploads/${safeName}`,
      sizeBytes: buf.length,
      fileName: rawFileName || safeName,
    });
  });

  app.patch('/api/admin/orders/:orderId', requireAdmin, (req, res) => {
    const orderId = String(req.params.orderId || '');
    const status = String(req.body?.status || '') as OrderStatus;
    const internalNotes = String(req.body?.internalNotes || '').slice(0, 1000);
    const publicNote = String(req.body?.publicNote || '').slice(0, 300);

    const db = readDatabase();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    order.status = status;
    order.internalNotes = internalNotes;
    order.updatedAt = nowIso;

    if (db.orderTrackers[order.orderCode]) {
      db.orderTrackers[order.orderCode] = {
        ...db.orderTrackers[order.orderCode],
        status,
        publicNote: publicNote || `Status updated to ${status}.`,
        updatedAt: nowIso,
      };
    }

    appendActivity(db, `Order ${status}`, `${order.orderCode}`);
    writeDatabase(db);
    res.json({ ok: true, order });
  });

  app.patch('/api/admin/messages/:messageId', requireAdmin, (req, res) => {
    const id = String(req.params.messageId || '');
    const status = (req.body?.status || 'read') as 'unread' | 'read' | 'replied';
    const db = readDatabase();
    const msg = db.messages.find((m) => m.id === id);
    if (msg) {
      msg.status = status;
      writeDatabase(db);
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/messages/:messageId', requireAdmin, (req, res) => {
    const id = String(req.params.messageId || '');
    const db = readDatabase();
    db.messages = db.messages.filter((m) => m.id !== id);
    appendActivity(db, 'Deleted message', id);
    writeDatabase(db);
    res.json({ ok: true });
  });

  app.patch('/api/admin/notifications/:id/read', requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const db = readDatabase();
    const notif = db.notifications.find((n) => n.id === id);
    if (notif) {
      notif.isRead = true;
      writeDatabase(db);
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Vite Dev Middleware OR Production Static Dist
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FF LALA HUB server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
