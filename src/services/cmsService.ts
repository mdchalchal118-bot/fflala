import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase/config';
import type {
  CmsStateSnapshot,
  OrderStatus,
  OrderTracker,
  OrderType,
  PaymentSettings,
  PaymentSmsProvider,
  PaymentSmsRecord,
  SecurePayApiMode,
  SecurePayPublicConfig,
  SecurePaySecretConfig,
  WebsitePublicSettings,
} from '../types';
import {
  DEFAULT_BACKGROUND_MUSIC,
  DEFAULT_BANNER_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  normalizePaymentSettings,
} from './seedData';
import {
  addPaymentSmsRecordsBatch,
  autoMatchPendingOrdersWithSms,
  createOrderAtomic,
  deleteContactMessage,
  deletePaymentSmsRecord,
  fetchSecurePaySecretConfig,
  incrementToolDownload,
  lookupOrderTracker,
  markNotificationRead,
  saveCmsSnapshotToFirestore,
  saveSecurePayConfigToFirestore,
  submitContactMessage,
  updateContactMessageStatus,
  updateOrderStatusAtomic,
  updatePaymentSmsStatus,
} from './firestoreService';

export function formatCmsSaveError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown error');
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
      const inner = parsed.error || raw;
      if (inner.includes('Missing or insufficient permissions') || inner.includes('permission-denied')) {
        return `Firebase অনুমতি পাওয়া যায়নি (${parsed.path || 'Firestore'})। অনুগ্রহ করে অনুমোদিত Admin Google (${BOOTSTRAPPED_ADMIN_EMAIL}) দিয়ে সাইন-ইন করুন।`;
      }
      if (inner.includes('offline') || inner.includes('unavailable')) {
        return 'Firebase সার্ভারে সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
      }
      return inner;
    } catch {
      // Fall through
    }
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return `Firebase অনুমতি পাওয়া যায়নি। অনুমোদিত Admin Google (${BOOTSTRAPPED_ADMIN_EMAIL}) দিয়ে সাইন-ইন করুন।`;
  }
  return raw;
}

const STATIC_ADMIN_SESSION_KEY = 'lala_hub_static_admin_v1';
const STATIC_ADMIN_EXP_KEY = 'lala_hub_static_admin_exp_v1';
const STATIC_PASSCODE_KEY = 'lala_hub_static_pass_v1';
const STATIC_LOCK_KEY = 'lala_hub_static_lock_v1';
const STATIC_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function persistStaticAdminSession(active: boolean): void {
  try {
    if (active) {
      sessionStorage.setItem(STATIC_ADMIN_SESSION_KEY, 'true');
      localStorage.setItem(STATIC_ADMIN_EXP_KEY, String(Date.now() + STATIC_SESSION_TTL_MS));
    } else {
      sessionStorage.removeItem(STATIC_ADMIN_SESSION_KEY);
      localStorage.removeItem(STATIC_ADMIN_EXP_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

function readStaticAdminSession(): boolean {
  try {
    if (sessionStorage.getItem(STATIC_ADMIN_SESSION_KEY) === 'true') {
      return true;
    }
    const exp = Number(localStorage.getItem(STATIC_ADMIN_EXP_KEY) || '0');
    if (exp > Date.now()) {
      sessionStorage.setItem(STATIC_ADMIN_SESSION_KEY, 'true');
      return true;
    }
    if (exp > 0) {
      localStorage.removeItem(STATIC_ADMIN_EXP_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
  return false;
}

let memoryAdminToken: string | null = null;

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

export function setMemoryAdminToken(token: string | null): void {
  memoryAdminToken = token;
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (memoryAdminToken) {
    headers.Authorization = `Bearer ${memoryAdminToken}`;
  }
  return headers;
}

export function getEmptyCmsSnapshot(): CmsStateSnapshot {
  return {
    settings: DEFAULT_PUBLIC_SETTINGS,
    paymentSettings: DEFAULT_PAYMENT_SETTINGS,
    banners: [],
    categories: [],
    tools: [],
    files: [],
    serviceCategories: [],
    topupProducts: [],
    gloryPackages: [],
    orders: [],
    orderTrackers: {},
    messages: [],
    notifications: [],
    activityLog: [],
  };
}

function mergeWithBaseSettings(
  base: CmsStateSnapshot,
  incoming: Partial<CmsStateSnapshot>
): CmsStateSnapshot {
  return {
    ...base,
    ...incoming,
    settings: {
      ...base.settings,
      ...(incoming.settings || {}),
      bannerSettings: {
        ...DEFAULT_BANNER_SETTINGS,
        ...(incoming.settings?.bannerSettings || {}),
      },
      backgroundMusic: {
        ...DEFAULT_BACKGROUND_MUSIC,
        ...(incoming.settings?.backgroundMusic || {}),
      },
    },
    paymentSettings: normalizePaymentSettings({
      ...base.paymentSettings,
      ...(incoming.paymentSettings || {}),
    }),
  };
}

export function emitCmsUpdated(settings?: WebsitePublicSettings): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('lala-cms-updated'));
  if (settings) {
    window.dispatchEvent(new CustomEvent('lala-settings-updated', { detail: settings }));
  }
}

export async function saveAdminCmsState(
  patch: Partial<CmsStateSnapshot> & {
    activityAction?: string;
    activityTarget?: string;
  }
): Promise<{ data: CmsStateSnapshot; isLocalFallback: boolean }> {
  if (!auth.currentUser) {
    throw new Error(
      'Firebase-এ লাইভ সেভ করতে প্রথমে উপরে থাকা "Sign In with Google" বাটনে ক্লিক করে Admin Google অ্যাকাউন্ট দিয়ে লগইন করুন।'
    );
  }

  const emptyBase = getEmptyCmsSnapshot();

  // Strict primary cloud persistence via Firebase Firestore (throws if rejected)
  await saveCmsSnapshotToFirestore(patch, emptyBase);

  // Best-effort mirror to local Express store in dev/Node preview (non-blocking)
  void fetch('/api/admin/state', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(patch),
  }).catch(() => {});

  const merged = mergeWithBaseSettings(emptyBase, patch);
  emitCmsUpdated(merged.settings);
  return { data: merged, isLocalFallback: false };
}

export async function importCmsBackup(
  payload: Partial<CmsStateSnapshot>
): Promise<CmsStateSnapshot> {
  if (!auth.currentUser) {
    throw new Error(
      'Firebase-এ ব্যাকআপ ইমপোর্ট করতে প্রথমে Google Admin দিয়ে লগইন করুন।'
    );
  }
  const base = getEmptyCmsSnapshot();
  await saveCmsSnapshotToFirestore(payload, base);

  void fetch('/api/admin/import', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  }).catch(() => {});

  const merged = mergeWithBaseSettings(base, payload);
  emitCmsUpdated(merged.settings);
  return merged;
}

export async function checkAdminSessionApi(): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/session', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(),
      cache: 'no-store',
    });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { authenticated?: boolean };
      if (data.authenticated) return true;
    }
  } catch {
    // Fallback to static session check
  }
  return readStaticAdminSession();
}

export async function loginAdminPasscodeApi(password: string): Promise<{
  ok: boolean;
  error?: string;
  attemptsRemaining?: number;
  lockedUntil?: number;
  lockSecondsRemaining?: number;
}> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (isJsonResponse(res)) {
      const body = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        token?: string;
        error?: string;
        attemptsRemaining?: number;
        lockedUntil?: number;
        lockSecondsRemaining?: number;
      };
      if (res.ok && body.authenticated) {
        if (body.token) setMemoryAdminToken(body.token);
        persistStaticAdminSession(true);
        return { ok: true };
      }
      return {
        ok: false,
        error: body.error || 'Incorrect password.',
        attemptsRemaining: body.attemptsRemaining,
        lockedUntil: body.lockedUntil,
        lockSecondsRemaining: body.lockSecondsRemaining,
      };
    }
  } catch {
    // Static host (Netlify) has no /api/admin/login — use client lockout check below
  }

  // Static-host passcode verification
  const now = Date.now();
  let lock = { count: 0, lockedUntil: 0 };
  try {
    const rawLock = localStorage.getItem(STATIC_LOCK_KEY);
    if (rawLock) lock = JSON.parse(rawLock) as { count: number; lockedUntil: number };
  } catch {
    // ignore
  }

  if (lock.lockedUntil > now) {
    const remaining = Math.ceil((lock.lockedUntil - now) / 1000);
    return {
      ok: false,
      error: `Too many wrong attempts. Try again in ${remaining}s.`,
      lockedUntil: lock.lockedUntil,
      lockSecondsRemaining: remaining,
      attemptsRemaining: 0,
    };
  }

  let expectedPass = 'lala999';
  try {
    const saved = localStorage.getItem(STATIC_PASSCODE_KEY);
    if (saved) expectedPass = saved;
  } catch {
    // ignore
  }

  if (password === expectedPass) {
    try {
      localStorage.removeItem(STATIC_LOCK_KEY);
    } catch {
      // ignore
    }
    persistStaticAdminSession(true);
    return { ok: true };
  }

  const nextCount = (lock.count || 0) + 1;
  if (nextCount >= 5) {
    const lockedUntil = now + 30 * 1000;
    try {
      localStorage.setItem(STATIC_LOCK_KEY, JSON.stringify({ count: 0, lockedUntil }));
    } catch {
      // ignore
    }
    return {
      ok: false,
      error: '5 incorrect attempts. Locked for 30 seconds.',
      lockedUntil,
      lockSecondsRemaining: 30,
      attemptsRemaining: 0,
    };
  }

  try {
    localStorage.setItem(STATIC_LOCK_KEY, JSON.stringify({ count: nextCount, lockedUntil: 0 }));
  } catch {
    // ignore
  }
  const attemptsRemaining = 5 - nextCount;
  return {
    ok: false,
    error: `Incorrect password. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`,
    attemptsRemaining,
    lockedUntil: 0,
  };
}

export async function logoutAdminPasscodeApi(): Promise<void> {
  setMemoryAdminToken(null);
  persistStaticAdminSession(false);
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore network errors on logout
  }
}

export async function changeAdminPasswordApi(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  try {
    const res = await fetch('/api/admin/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (isJsonResponse(res)) {
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to update password.');
      }
      if (body.token) setMemoryAdminToken(body.token);
      return;
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Failed to update')) throw err;
    if (err instanceof Error && err.message.includes('incorrect')) throw err;
  }

  const trimmed = newPassword.trim();
  if (trimmed.length < 4 || trimmed.length > 64) {
    throw new Error('New password must be between 4 and 64 characters.');
  }
  const currentSaved = localStorage.getItem(STATIC_PASSCODE_KEY) || 'lala999';
  if (currentPassword !== currentSaved) {
    throw new Error('Current password is incorrect.');
  }
  localStorage.setItem(STATIC_PASSCODE_KEY, trimmed);
}

export async function submitPublicOrder(input: {
  orderType: OrderType;
  productId: string;
  productName: string;
  amount: number;
  currency: string;
  customerName?: string;
  gameUidOrGuildId: string;
  guildDetails?: string;
  contactInfo?: string;
  paymentMethod: string;
  paymentReference: string;
  customerNotes?: string;
}): Promise<{ orderId: string; orderCode: string; status: OrderStatus; paymentVerified?: boolean }> {
  const cleanUid = String(input.gameUidOrGuildId || '').trim() || 'N/A';
  const rawContact = String(input.contactInfo || '').trim();
  const normalizedInput = {
    ...input,
    customerName: String(input.customerName || '').trim() || 'Player',
    gameUidOrGuildId: cleanUid,
    contactInfo: rawContact.length >= 3 ? rawContact : `UID: ${cleanUid}`,
  };

  // Primary: atomic Firestore order + non-PII tracker (works on Netlify & all hosts)
  try {
    const created = await createOrderAtomic(normalizedInput);
    // Optional best-effort mirror to local Express store
    void fetch('/api/public/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...normalizedInput,
        orderCode: created.orderCode,
        status: created.status,
      }),
    }).catch(() => {});
    return created;
  } catch {
    const res = await fetch('/api/public/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(normalizedInput),
    });
    if (!res.ok || !isJsonResponse(res)) {
      throw new Error('Could not submit order. Please check your connection and try again.');
    }
    return (await res.json()) as {
      orderId: string;
      orderCode: string;
      status: OrderStatus;
      paymentVerified?: boolean;
    };
  }
}

export async function trackPublicOrder(orderCode: string): Promise<OrderTracker | null> {
  const cleanCode = orderCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleanCode) return null;
  try {
    const tracker = await lookupOrderTracker(cleanCode);
    if (tracker) return tracker;
  } catch {
    // Try Express fallback below
  }
  try {
    const res = await fetch(`/api/public/track-order/${encodeURIComponent(cleanCode)}`, {
      cache: 'no-store',
    });
    if (res.ok && isJsonResponse(res)) {
      const body = (await res.json()) as { tracker?: OrderTracker | null };
      if (body.tracker) return body.tracker;
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function submitPublicContactMessage(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  try {
    await submitContactMessage(input);
    void fetch('/api/public/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).catch(() => {});
  } catch {
    const res = await fetch('/api/public/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok || !isJsonResponse(res)) {
      throw new Error('Failed to send contact message.');
    }
  }
}

export async function recordToolDownload(toolId: string): Promise<void> {
  void incrementToolDownload(toolId).catch(() => {});
  try {
    await fetch(`/api/public/tools/${encodeURIComponent(toolId)}/download`, {
      method: 'POST',
    });
  } catch {
    // Non-blocking
  }
}

export async function updateAdminOrderStatus(params: {
  orderId: string;
  orderCode?: string;
  status: OrderStatus;
  internalNotes?: string;
  publicNote?: string;
}): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Firebase-এ অর্ডার আপডেট করতে Google Admin দিয়ে লগইন করুন।');
  }
  await updateOrderStatusAtomic({
    orderId: params.orderId,
    orderCode: params.orderCode || '',
    status: params.status,
    internalNotes: params.internalNotes,
    publicNote: params.publicNote,
  });

  void fetch(`/api/admin/orders/${encodeURIComponent(params.orderId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify({
      status: params.status,
      internalNotes: params.internalNotes,
      publicNote: params.publicNote,
    }),
  }).catch(() => {});
}

export async function updateAdminMessageStatus(
  messageId: string,
  status: 'unread' | 'read' | 'replied'
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Firebase-এ মেসেজ আপডেট করতে Google Admin দিয়ে লগইন করুন।');
  }
  await updateContactMessageStatus(messageId, status);
  void fetch(`/api/admin/messages/${encodeURIComponent(messageId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify({ status }),
  }).catch(() => {});
}

export async function deleteAdminMessage(messageId: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Firebase থেকে মেসেজ ডিলিট করতে Google Admin দিয়ে লগইন করুন।');
  }
  await deleteContactMessage(messageId);
  void fetch(`/api/admin/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  }).catch(() => {});
}

export async function markAdminNotificationRead(id: string): Promise<void> {
  if (!auth.currentUser) return;
  await markNotificationRead(id);
  void fetch(`/api/admin/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders(),
  }).catch(() => {});
}

export async function addAdminPaymentSmsRecords(
  records: Array<{
    provider: PaymentSmsProvider;
    trxId: string;
    amount: number;
    senderNumber?: string;
    rawMessage?: string;
    receivedAt?: string;
  }>
): Promise<{ added: number; skippedDuplicates: number; matchedCount: number; matchedCodes: string[] }> {
  if (!auth.currentUser) {
    throw new Error('Firebase-এ SMS রেকর্ড যোগ করতে Google Admin দিয়ে লগইন করুন।');
  }
  return addPaymentSmsRecordsBatch(records);
}

export async function syncPendingOrdersWithSms(): Promise<{
  matchedCount: number;
  matchedCodes: string[];
}> {
  if (!auth.currentUser) {
    throw new Error('Firebase-এ Sync করতে Google Admin দিয়ে লগইন করুন।');
  }
  return autoMatchPendingOrdersWithSms();
}

export async function updateAdminPaymentSmsStatus(
  record: PaymentSmsRecord,
  status: 'unmatched' | 'ignored'
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Firebase-এ আপডেট করতে Google Admin দিয়ে লগইন করুন।');
  }
  return updatePaymentSmsStatus(record, status);
}

export async function deleteAdminPaymentSmsRecord(record: PaymentSmsRecord): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Firebase থেকে ডিলিট করতে Google Admin দিয়ে লগইন করুন।');
  }
  return deletePaymentSmsRecord(record);
}

export async function fetchAdminSecurePaySecret(): Promise<SecurePaySecretConfig | null> {
  if (!auth.currentUser) return null;
  return fetchSecurePaySecretConfig();
}

export async function saveAdminSecurePayConfig(params: {
  apiKey: string;
  baseUrl: string;
  apiMode: SecurePayApiMode;
  enabled: boolean;
  instructions: string;
  paymentSettings: PaymentSettings;
}): Promise<SecurePayPublicConfig> {
  if (!auth.currentUser) {
    throw new Error(
      'SecurePay BD সেটিংস সেভ করতে প্রথমে উপরে থাকা "Sign In with Google" বাটনে ক্লিক করে Admin Google অ্যাকাউন্ট দিয়ে লগইন করুন।'
    );
  }
  const result = await saveSecurePayConfigToFirestore(params);
  emitCmsUpdated();
  return result;
}

export interface SecurePayCreateResult {
  ok: boolean;
  status?: number;
  paymentUrl?: string;
  payment_url?: string;
  transactionId?: string;
  invoiceId?: string;
  fallbackToManual?: boolean;
  error?: string;
}

export interface SecurePayVerifyResult {
  ok: boolean;
  paid?: boolean;
  status?: string;
  transactionId?: string;
  transaction_id?: string;
  orderCode?: string;
  amount?: number;
  currency?: string;
  amountMismatch?: boolean;
  currencyMismatch?: boolean;
  duplicateTransaction?: boolean;
  orderUpdated?: boolean;
  alreadyVerified?: boolean;
  fallbackToManual?: boolean;
  error?: string;
}

export function isSecurePayActive(paymentSettings?: PaymentSettings | null): boolean {
  return Boolean(
    paymentSettings?.securePay?.configured && paymentSettings?.securePay?.enabled
  );
}

export function isSafeRedirectUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function createSecurePayCheckout(input: {
  orderCode: string;
  productName: string;
  amount: number;
  currency?: string;
  customerName?: string;
  gameUidOrGuildId: string;
  contactInfo?: string;
  cusEmail?: string;
  cusPhone?: string;
  redirectUrl?: string;
  cancelUrl?: string;
  webhookUrl?: string;
  baseUrl?: string;
  apiMode?: SecurePayApiMode;
}): Promise<SecurePayCreateResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://fflala.top';
    const successUrl =
      input.redirectUrl ||
      `${origin}/track-order?code=${encodeURIComponent(input.orderCode)}&sp_status=success`;
    const cancelUrl =
      input.cancelUrl ||
      `${origin}/track-order?code=${encodeURIComponent(input.orderCode)}&sp_status=cancel`;

    const isHttpsPublicOrigin =
      origin.startsWith('https://') &&
      !origin.includes('localhost') &&
      !origin.includes('127.0.0.1');
    const defaultWebhookUrl = isHttpsPublicOrigin
      ? `${origin}/api/payments/securepay/webhook`
      : '';
    const resolvedWebhookUrl = input.webhookUrl || defaultWebhookUrl;

    const reqPath = '/api/payments/securepay/create';
    const fullReqUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${reqPath}`
        : reqPath;

    const res = await fetch(reqPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        orderCode: input.orderCode,
        productName: input.productName,
        amount: input.amount,
        currency: input.currency || 'BDT',
        brandName: 'FF LALA HUB',
        domain: 'fflala.top',
        customerName: input.customerName || 'Player',
        cus_name: input.customerName || 'Player',
        cus_email: input.cusEmail || (input.contactInfo?.includes('@') ? input.contactInfo : 'orders@fflala.top'),
        cus_phone: input.cusPhone || '',
        gameUidOrGuildId: input.gameUidOrGuildId,
        contactInfo: input.contactInfo || '',
        success_url: successUrl,
        redirectUrl: successUrl,
        cancel_url: cancelUrl,
        cancelUrl,
        ...(resolvedWebhookUrl ? { webhook_url: resolvedWebhookUrl } : {}),
        baseUrl:
          !input.baseUrl || input.baseUrl.replace(/\/+$/, '') === 'https://securepaybd.xyz'
            ? 'https://pay.securepaybd.xyz'
            : input.baseUrl,
        apiMode: 'official',
      }),
    });

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.status === 404 || ct.includes('text/html') || !isJsonResponse(res)) {
      if (res.status === 403) {
        return {
          ok: false,
          fallbackToManual: true,
          error: `SecurePay BD অনুরোধটি ব্লক হয়েছে (HTTP 403 · ${ct || 'text/html'} · URL: ${fullReqUrl})। অনুগ্রহ করে নিচের ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
        };
      }
      if (res.status === 404) {
        return {
          ok: false,
          fallbackToManual: true,
          error: `পেমেন্ট এন্ডপয়েন্ট পাওয়া যায়নি (HTTP 404): ${fullReqUrl}। Netlify / Cloudflare Pages-এ সর্বশেষ কোড ও Functions ডিপ্লয় নিশ্চিত করুন অথবা ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
        };
      }
      if (ct.includes('text/html')) {
        return {
          ok: false,
          fallbackToManual: true,
          error: `JSON-এর বদলে HTML পেজ এসেছে (HTTP ${res.status} · URL: ${fullReqUrl})। Netlify / Cloudflare Pages Function রাউট এখনো সক্রিয় হয়নি — রিডিপ্লয় করে আবার চেষ্টা করুন অথবা ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
        };
      }
      return {
        ok: false,
        fallbackToManual: true,
        error: `সঠিক JSON রেসপন্স আসেনি (HTTP ${res.status} · ${ct || 'unknown'} · URL: ${fullReqUrl})। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
      };
    }

    const data = (await res.json()) as SecurePayCreateResult & {
      failedUrl?: string;
      upstreamStatus?: number;
      blocker?: string;
      cfRay?: string;
    };
    const redirectTarget = data.paymentUrl || data.payment_url;
    if (!res.ok || !data.ok) {
      const fallbackError =
        res.status === 403 || data.upstreamStatus === 403
          ? `SecurePay BD অনুরোধটি ব্লক হয়েছে (HTTP 403${data.blocker ? ` · ${data.blocker}` : ''}${data.cfRay ? ` · Ray: ${data.cfRay}` : ''})। অনুগ্রহ করে নিচের ম্যানুয়াল Instant Pay ব্যবহার করুন।`
          : `SecurePay BD পেমেন্ট শুরু করা যায়নি (${data.failedUrl || fullReqUrl} · HTTP ${data.upstreamStatus || res.status})। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।`;
      return {
        ok: false,
        fallbackToManual: data.fallbackToManual !== false,
        error: data.error || fallbackError,
      };
    }

    if (!redirectTarget || !isSafeRedirectUrl(redirectTarget)) {
      return {
        ok: false,
        fallbackToManual: true,
        error: `SecurePay BD থেকে সঠিক payment_url পাওয়া যায়নি (${data.failedUrl || 'https://pay.securepaybd.xyz/api/create'} · HTTP ${res.status})। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
      };
    }

    return {
      ...data,
      paymentUrl: redirectTarget,
      payment_url: redirectTarget,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      fallbackToManual: true,
      error: isTimeout
        ? 'SecurePay BD সার্ভার সাড়া দিচ্ছে না (টাইমআউট 15s)। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।'
        : `নেটওয়ার্ক/CORS সমস্যার কারণে SecurePay BD চালু করা যায়নি (${detail})। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function checkSecurePayServerHealth(): Promise<{
  reachable: boolean;
  configured: boolean;
  runtime?: string;
  baseUrl?: string;
  detail: string;
}> {
  const reqPath = '/api/payments/securepay/health';
  const fullUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${reqPath}`
      : reqPath;
  try {
    const res = await fetch(reqPath, {
      method: 'GET',
      cache: 'no-store',
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.status === 404 || ct.includes('text/html') || !isJsonResponse(res)) {
      return {
        reachable: false,
        configured: false,
        detail:
          res.status === 404
            ? `সার্ভার রাউট পাওয়া যায়নি (HTTP 404): ${fullUrl}। Netlify / Cloudflare Pages-এ সর্বশেষ কোড পুশ ও Functions ডিপ্লয় নিশ্চিত করুন।`
            : `JSON-এর বদলে HTML এসেছে (HTTP ${res.status} · ${ct || 'unknown'} · URL: ${fullUrl})। Netlify / Cloudflare Pages রিডিপ্লয় করুন।`,
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      configured?: boolean;
      webhookSecretConfigured?: boolean;
      runtime?: string;
      baseUrl?: string;
      endpoints?: {
        create?: string;
        verify?: string;
        webhook?: string;
      };
    };
    if (!res.ok || !data.ok) {
      return {
        reachable: false,
        configured: false,
        detail: `সার্ভার হেলথ চেক ব্যর্থ (${fullUrl} · HTTP ${res.status})।`,
      };
    }
    const webhookNote = data.endpoints?.webhook
      ? data.webhookSecretConfigured
        ? ' · Webhook সক্রিয় (Secret সেট আছে)'
        : ' · Webhook সক্রিয়'
      : '';
    return {
      reachable: true,
      configured: Boolean(data.configured),
      runtime: data.runtime,
      baseUrl: data.baseUrl,
      detail: data.configured
        ? `সার্ভার সংযুক্ত (${data.runtime || 'proxy'}) · ${data.baseUrl || 'https://pay.securepaybd.xyz'} · API Key সেট আছে${webhookNote}।`
        : `সার্ভার সংযুক্ত (${data.runtime || 'proxy'}) কিন্তু SECUREPAY_API_KEY এখনো Environment Variables-এ সেট করা হয়নি${webhookNote}।`,
    };
  } catch (err) {
    return {
      reachable: false,
      configured: false,
      detail: `নেটওয়ার্ক ত্রুটি (${fullUrl}): ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function verifySecurePayPayment(input: {
  transactionId?: string;
  invoiceId?: string;
  orderCode?: string;
  expectedAmount?: number;
  baseUrl?: string;
  apiMode?: SecurePayApiMode;
}): Promise<SecurePayVerifyResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  const reqPath = '/api/payments/securepay/verify';
  const fullUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${reqPath}`
      : reqPath;
  try {
    const trx = (input.transactionId || input.invoiceId || '').trim();
    const res = await fetch(reqPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        transaction_id: trx,
        transactionId: trx,
        invoiceId: trx,
        orderCode: input.orderCode || '',
        ...(typeof input.expectedAmount === 'number' && input.expectedAmount > 0
          ? { expectedAmount: input.expectedAmount }
          : {}),
        baseUrl:
          !input.baseUrl || input.baseUrl.replace(/\/+$/, '') === 'https://securepaybd.xyz'
            ? 'https://pay.securepaybd.xyz'
            : input.baseUrl,
        apiMode: 'official',
      }),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.status === 404 || ct.includes('text/html') || !isJsonResponse(res)) {
      return {
        ok: false,
        fallbackToManual: true,
        error:
          res.status === 404
            ? `ভেরিফাই এন্ডপয়েন্ট পাওয়া যায়নি (HTTP 404): ${fullUrl}`
            : `ভেরিফাই রেসপন্স JSON নয় (HTTP ${res.status} · ${ct || 'unknown'} · URL: ${fullUrl})`,
      };
    }
    const data = (await res.json()) as SecurePayVerifyResult;
    if (!res.ok) {
      return { ok: false, fallbackToManual: data.fallbackToManual, error: data.error };
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      fallbackToManual: true,
      error: `Network error during verification (${fullUrl}): ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

