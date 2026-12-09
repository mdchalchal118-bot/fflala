import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_BACKGROUND_MUSIC,
  DEFAULT_BANNER_SETTINGS,
  DEFAULT_BANNER_SLIDES,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  DEFAULT_SERVICE_CATEGORIES,
  DEMO_CATEGORIES,
  DEMO_FILES,
  DEMO_GLORY_PACKAGES,
  DEMO_TOOLS,
  DEMO_TOPUP_PRODUCTS,
} from '../src/services/seedData.ts';
import type {
  ActivityLogEntry,
  AdminNotification,
  BannerSlideItem,
  Category,
  CmsStateSnapshot,
  ContactMessage,
  GloryPackage,
  ManagedFile,
  Order,
  OrderStatus,
  OrderTracker,
  OrderType,
  PaymentSettings,
  ServiceCategoryCard,
  Tool,
  TopupProduct,
  WebsitePublicSettings,
} from '../src/types/index.ts';

interface StoredAuthRecord {
  passwordHash: string;
  sessionSecret: string;
  tokenVersion: number;
}

export interface PersistedDatabase {
  auth: StoredAuthRecord;
  settings: WebsitePublicSettings;
  paymentSettings: PaymentSettings;
  banners: BannerSlideItem[];
  categories: Category[];
  tools: Tool[];
  files: ManagedFile[];
  serviceCategories: ServiceCategoryCard[];
  topupProducts: TopupProduct[];
  gloryPackages: GloryPackage[];
  orders: Order[];
  orderTrackers: Record<string, OrderTracker>;
  messages: ContactMessage[];
  notifications: AdminNotification[];
  activityLog: ActivityLogEntry[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_FILE = path.resolve(DATA_DIR, 'cms-store.json');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function buildInitialDatabase(): PersistedDatabase {
  const initialPasscode = process.env.ADMIN_PASSCODE || 'lala999';
  const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  const nowIso = new Date().toISOString();

  return {
    auth: {
      passwordHash: hashPassword(initialPasscode),
      sessionSecret,
      tokenVersion: 1,
    },
    settings: {
      ...DEFAULT_PUBLIC_SETTINGS,
      catalogInitialized: true,
      updatedAt: nowIso,
    },
    paymentSettings: {
      ...DEFAULT_PAYMENT_SETTINGS,
      updatedAt: nowIso,
    },
    banners: DEFAULT_BANNER_SLIDES.map((b) => ({ ...b })),
    categories: DEMO_CATEGORIES.map((c) => ({ ...c, createdAt: nowIso, updatedAt: nowIso })),
    tools: DEMO_TOOLS.map((t, idx) => ({
      ...t,
      inStock: t.inStock ?? true,
      sortOrder: t.sortOrder ?? idx + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    })),
    files: DEMO_FILES.map((f) => ({ ...f, createdAt: nowIso, updatedAt: nowIso })),
    serviceCategories: DEFAULT_SERVICE_CATEGORIES.map((s) => ({ ...s })),
    topupProducts: DEMO_TOPUP_PRODUCTS.map((p) => ({ ...p, createdAt: nowIso, updatedAt: nowIso })),
    gloryPackages: DEMO_GLORY_PACKAGES.map((g) => ({ ...g, createdAt: nowIso, updatedAt: nowIso })),
    orders: [],
    orderTrackers: {},
    messages: [],
    notifications: [],
    activityLog: [
      {
        id: 'act-init',
        action: 'Platform initialized',
        target: 'FF LALA HUB CMS',
        timestamp: nowIso,
      },
    ],
  };
}

let cachedDb: PersistedDatabase | null = null;

export function readDatabase(): PersistedDatabase {
  ensureDirs();
  if (cachedDb) return cachedDb;

  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
      const fallback = buildInitialDatabase();
      cachedDb = {
        ...fallback,
        ...parsed,
        auth: {
          ...fallback.auth,
          ...(parsed.auth || {}),
        },
        settings: {
          ...fallback.settings,
          ...(parsed.settings || {}),
          bannerSettings: {
            ...DEFAULT_BANNER_SETTINGS,
            ...(parsed.settings?.bannerSettings || {}),
          },
          bottomNavItems: parsed.settings?.bottomNavItems?.length
            ? parsed.settings.bottomNavItems
            : fallback.settings.bottomNavItems,
          announcementBar: {
            ...fallback.settings.announcementBar!,
            ...(parsed.settings?.announcementBar || {}),
          },
          maintenanceMode: {
            ...fallback.settings.maintenanceMode!,
            ...(parsed.settings?.maintenanceMode || {}),
          },
          backgroundMusic: {
            ...DEFAULT_BACKGROUND_MUSIC,
            ...(parsed.settings?.backgroundMusic || {}),
          },
        },
        paymentSettings: {
          ...fallback.paymentSettings,
          ...(parsed.paymentSettings || {}),
        },
        banners: Array.isArray(parsed.banners) ? parsed.banners : fallback.banners,
        categories: Array.isArray(parsed.categories) ? parsed.categories : fallback.categories,
        tools: Array.isArray(parsed.tools) ? parsed.tools : fallback.tools,
        files: Array.isArray(parsed.files) ? parsed.files : fallback.files,
        serviceCategories: Array.isArray(parsed.serviceCategories)
          ? parsed.serviceCategories
          : fallback.serviceCategories,
        topupProducts: Array.isArray(parsed.topupProducts)
          ? parsed.topupProducts
          : fallback.topupProducts,
        gloryPackages: Array.isArray(parsed.gloryPackages)
          ? parsed.gloryPackages
          : fallback.gloryPackages,
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        orderTrackers: parsed.orderTrackers || {},
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : fallback.activityLog,
      };
      return cachedDb;
    } catch (err) {
      console.error('Failed to parse cms-store.json, re-initializing:', err);
    }
  }

  const initial = buildInitialDatabase();
  writeDatabase(initial);
  return initial;
}

export function writeDatabase(db: PersistedDatabase): void {
  ensureDirs();
  cachedDb = db;
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

export function appendActivity(db: PersistedDatabase, action: string, target: string): void {
  const entry: ActivityLogEntry = {
    id: `act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    action: String(action).slice(0, 120),
    target: String(target).slice(0, 160),
    timestamp: new Date().toISOString(),
  };
  db.activityLog = [entry, ...(db.activityLog || [])].slice(0, 80);
}

export function toPublicSnapshot(db: PersistedDatabase): CmsStateSnapshot {
  return {
    settings: db.settings,
    paymentSettings: db.paymentSettings,
    banners: db.banners.filter((b) => b.active).sort((a, b) => a.sortOrder - b.sortOrder),
    categories: [...db.categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    tools: db.tools
      .filter((t) => t.status === 'PUBLIC' && t.isPublished)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    files: db.files.filter((f) => f.visibility === 'PUBLIC'),
    serviceCategories: db.serviceCategories
      .filter((s) => s.isPublished)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    topupProducts: db.topupProducts
      .filter((p) => p.isEnabled)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    gloryPackages: db.gloryPackages
      .filter((g) => g.isEnabled)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
  };
}

export function toAdminSnapshot(db: PersistedDatabase): CmsStateSnapshot {
  return {
    settings: db.settings,
    paymentSettings: db.paymentSettings,
    banners: [...db.banners].sort((a, b) => a.sortOrder - b.sortOrder),
    categories: [...db.categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    tools: [...db.tools].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    files: [...db.files],
    serviceCategories: [...db.serviceCategories].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
    ),
    topupProducts: [...db.topupProducts].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    gloryPackages: [...db.gloryPackages].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    orders: [...db.orders],
    orderTrackers: db.orderTrackers,
    messages: [...db.messages],
    notifications: [...db.notifications],
    activityLog: [...db.activityLog],
  };
}

export function issueSessionToken(db: PersistedDatabase): string {
  const payload = {
    role: 'admin',
    tv: db.auth.tokenVersion || 1,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', db.auth.sessionSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(db: PersistedDatabase, token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', db.auth.sessionSecret)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      tv?: number;
      exp?: number;
    };
    if (parsed.role !== 'admin') return false;
    if ((parsed.tv ?? 1) !== (db.auth.tokenVersion || 1)) return false;
    if (!parsed.exp || Date.now() > parsed.exp) return false;
    return true;
  } catch {
    return false;
  }
}

export function createOrderCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 8; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `LD-${suffix}`;
}

export function createServerOrder(
  db: PersistedDatabase,
  input: {
    orderType: OrderType;
    productId: string;
    productName: string;
    amount: number;
    currency: string;
    customerName: string;
    gameUidOrGuildId: string;
    guildDetails?: string;
    contactInfo: string;
    paymentMethod: string;
    paymentReference: string;
    customerNotes?: string;
    orderCode?: string;
  }
): { orderId: string; orderCode: string } {
  const nowIso = new Date().toISOString();
  const orderId = `ord-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const orderCode =
    input.orderCode && /^[A-Z0-9-]{6,20}$/.test(input.orderCode)
      ? input.orderCode
      : createOrderCode();

  const order: Order = {
    id: orderId,
    orderCode,
    orderType: input.orderType,
    productId: String(input.productId).slice(0, 120),
    productName: String(input.productName).slice(0, 160),
    amount: Math.max(1, Number(input.amount) || 1),
    currency: String(input.currency || 'BDT').slice(0, 12),
    customerName: String(input.customerName).slice(0, 120),
    gameUidOrGuildId: String(input.gameUidOrGuildId).slice(0, 64),
    guildDetails: String(input.guildDetails || '').slice(0, 400),
    contactInfo: String(input.contactInfo).slice(0, 160),
    paymentMethod: String(input.paymentMethod).slice(0, 60),
    paymentReference: String(input.paymentReference).slice(0, 120),
    customerNotes: String(input.customerNotes || '').slice(0, 500),
    internalNotes: '',
    status: 'Pending' as OrderStatus,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const tracker: OrderTracker = {
    orderCode,
    orderId,
    orderType: input.orderType,
    productName: order.productName,
    amount: order.amount,
    currency: order.currency,
    status: 'Pending',
    publicNote: 'Order received. Pending manual payment verification by Admin.',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const notif: AdminNotification = {
    id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    title: `New ${input.orderType === 'FREE_FIRE_TOPUP' ? 'Top-Up' : 'Guild Glory'} Order`,
    message: `${orderCode} · ${order.productName} (${order.amount} ${order.currency})`,
    type: 'order',
    isRead: false,
    relatedId: orderId,
    createdAt: nowIso,
  };

  db.orders = [order, ...db.orders].slice(0, 500);
  db.orderTrackers[orderCode] = tracker;
  db.notifications = [notif, ...db.notifications].slice(0, 100);
  appendActivity(db, 'New order received', `${orderCode} (${order.productName})`);
  writeDatabase(db);

  return { orderId, orderCode };
}
