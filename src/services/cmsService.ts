import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase/config';
import type {
  CmsStateSnapshot,
  OrderStatus,
  OrderTracker,
  OrderType,
  WebsitePublicSettings,
} from '../types';
import {
  DEFAULT_BACKGROUND_MUSIC,
  DEFAULT_BANNER_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
} from './seedData';
import {
  createOrderAtomic,
  deleteContactMessage,
  incrementToolDownload,
  lookupOrderTracker,
  markNotificationRead,
  saveCmsSnapshotToFirestore,
  submitContactMessage,
  updateContactMessageStatus,
  updateOrderStatusAtomic,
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
const STATIC_PASSCODE_KEY = 'lala_hub_static_pass_v1';
const STATIC_LOCK_KEY = 'lala_hub_static_lock_v1';

let memoryAdminToken: string | null = null;
let memorySnapshot: CmsStateSnapshot | null = null;
let lastLoadUsedFallback = false;

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

export function isUsingLocalFallback(): boolean {
  return lastLoadUsedFallback;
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

export function getSeedFallbackSnapshot(): CmsStateSnapshot {
  return getEmptyCmsSnapshot();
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
    paymentSettings: {
      ...base.paymentSettings,
      ...(incoming.paymentSettings || {}),
    },
  };
}

export function emitCmsUpdated(settings?: WebsitePublicSettings): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('lala-cms-updated'));
  if (settings) {
    window.dispatchEvent(new CustomEvent('lala-settings-updated', { detail: settings }));
  }
}

export async function fetchPublicCmsState(): Promise<{
  data: CmsStateSnapshot;
  isLocalFallback: boolean;
}> {
  return {
    data: memorySnapshot || getEmptyCmsSnapshot(),
    isLocalFallback: false,
  };
}

export async function fetchAdminCmsState(): Promise<{
  data: CmsStateSnapshot;
  isLocalFallback: boolean;
}> {
  try {
    const res = await fetch('/api/admin/state', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(),
      cache: 'no-store',
    });
    if (res.status === 401) {
      throw new Error('UNAUTHORIZED');
    }
    if (!res.ok || !isJsonResponse(res)) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as CmsStateSnapshot;
    const merged = mergeWithBaseSettings(getEmptyCmsSnapshot(), data);
    memorySnapshot = merged;
    lastLoadUsedFallback = false;
    return { data: merged, isLocalFallback: false };
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      throw err;
    }
    lastLoadUsedFallback = true;
    return {
      data: memorySnapshot || getEmptyCmsSnapshot(),
      isLocalFallback: true,
    };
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

  const fallbackBaseline = memorySnapshot || getEmptyCmsSnapshot();

  // 1. Strict primary cloud persistence via Firebase Firestore (throws if rejected)
  await saveCmsSnapshotToFirestore(patch, fallbackBaseline);

  // 2. Best-effort mirror to local Express store in dev/Node preview (non-blocking)
  void fetch('/api/admin/state', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(patch),
  }).catch(() => {});

  const base = memorySnapshot || getEmptyCmsSnapshot();
  const merged = mergeWithBaseSettings(base, patch);

  memorySnapshot = merged;
  lastLoadUsedFallback = false;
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
  const base = memorySnapshot || getEmptyCmsSnapshot();
  await saveCmsSnapshotToFirestore(payload, base);

  void fetch('/api/admin/import', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  }).catch(() => {});

  const merged = mergeWithBaseSettings(base, payload);
  memorySnapshot = merged;
  lastLoadUsedFallback = false;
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
  try {
    return sessionStorage.getItem(STATIC_ADMIN_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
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
        try {
          sessionStorage.setItem(STATIC_ADMIN_SESSION_KEY, 'true');
        } catch {
          // ignore
        }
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
      sessionStorage.setItem(STATIC_ADMIN_SESSION_KEY, 'true');
    } catch {
      // ignore
    }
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
  try {
    sessionStorage.removeItem(STATIC_ADMIN_SESSION_KEY);
  } catch {
    // ignore
  }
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
  customerName: string;
  gameUidOrGuildId: string;
  guildDetails?: string;
  contactInfo: string;
  paymentMethod: string;
  paymentReference: string;
  customerNotes?: string;
}): Promise<{ orderId: string; orderCode: string }> {
  // Primary: atomic Firestore order + non-PII tracker (works on Netlify & all hosts)
  try {
    const created = await createOrderAtomic(input);
    // Optional best-effort mirror to local Express store
    void fetch('/api/public/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, orderCode: created.orderCode }),
    }).catch(() => {});
    return created;
  } catch {
    const res = await fetch('/api/public/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok || !isJsonResponse(res)) {
      throw new Error('Could not submit order. Please check your connection and try again.');
    }
    return (await res.json()) as { orderId: string; orderCode: string };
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

export async function uploadImagePayloadToServer(params: {
  mimeType: string;
  dataBase64: string;
}): Promise<{ url: string; sizeBytes: number }> {
  const res = await fetch('/api/admin/upload-image', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!isJsonResponse(res)) {
    throw new Error('Local server image endpoint is unavailable on static hosting.');
  }
  const body = (await res.json().catch(() => ({}))) as {
    url?: string;
    sizeBytes?: number;
    error?: string;
  };
  if (!res.ok || !body.url) {
    throw new Error(body.error || 'Image upload failed.');
  }
  return { url: body.url, sizeBytes: body.sizeBytes || 0 };
}

export async function uploadVideoPayloadToServer(params: {
  mimeType: string;
  dataBase64: string;
}): Promise<{ url: string; sizeBytes: number }> {
  const res = await fetch('/api/admin/upload-video', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!isJsonResponse(res)) {
    throw new Error('Local server video endpoint is unavailable on static hosting.');
  }
  const body = (await res.json().catch(() => ({}))) as {
    url?: string;
    sizeBytes?: number;
    error?: string;
  };
  if (!res.ok || !body.url) {
    throw new Error(body.error || 'Video upload failed.');
  }
  return { url: body.url, sizeBytes: body.sizeBytes || 0 };
}

export async function uploadAudioPayloadToServer(params: {
  mimeType: string;
  fileName?: string;
  dataBase64: string;
}): Promise<{ url: string; sizeBytes: number; fileName?: string }> {
  const res = await fetch('/api/admin/upload-audio', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!isJsonResponse(res)) {
    throw new Error('Local server audio endpoint is unavailable on static hosting.');
  }
  const body = (await res.json().catch(() => ({}))) as {
    url?: string;
    sizeBytes?: number;
    fileName?: string;
    error?: string;
  };
  if (!res.ok || !body.url) {
    throw new Error(body.error || 'Audio upload failed.');
  }
  return {
    url: body.url,
    sizeBytes: body.sizeBytes || 0,
    fileName: body.fileName,
  };
}
