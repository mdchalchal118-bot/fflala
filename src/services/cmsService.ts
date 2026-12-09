import { auth } from '../firebase/config';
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
  DEFAULT_BANNER_SLIDES,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  DEFAULT_SERVICE_CATEGORIES,
  DEMO_CATEGORIES,
  DEMO_FILES,
  DEMO_GLORY_PACKAGES,
  DEMO_TOOLS,
  DEMO_TOPUP_PRODUCTS,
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

export function getSeedFallbackSnapshot(): CmsStateSnapshot {
  return {
    settings: DEFAULT_PUBLIC_SETTINGS,
    paymentSettings: DEFAULT_PAYMENT_SETTINGS,
    banners: DEFAULT_BANNER_SLIDES,
    categories: DEMO_CATEGORIES,
    tools: DEMO_TOOLS.map((t, idx) => ({ ...t, inStock: true, sortOrder: idx + 1 })),
    files: DEMO_FILES,
    serviceCategories: DEFAULT_SERVICE_CATEGORIES,
    topupProducts: DEMO_TOPUP_PRODUCTS,
    gloryPackages: DEMO_GLORY_PACKAGES,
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
  try {
    const res = await fetch('/api/public-state', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok || !isJsonResponse(res)) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as CmsStateSnapshot;
    const merged = mergeWithBaseSettings(getSeedFallbackSnapshot(), data);
    memorySnapshot = merged;
    lastLoadUsedFallback = false;
    return { data: merged, isLocalFallback: false };
  } catch {
    lastLoadUsedFallback = true;
    return {
      data: memorySnapshot || getSeedFallbackSnapshot(),
      isLocalFallback: true,
    };
  }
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
    const merged = mergeWithBaseSettings(getSeedFallbackSnapshot(), data);
    memorySnapshot = merged;
    lastLoadUsedFallback = false;
    return { data: merged, isLocalFallback: false };
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      throw err;
    }
    lastLoadUsedFallback = true;
    return {
      data: memorySnapshot || getSeedFallbackSnapshot(),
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
  let savedToCloud = false;
  let savedToExpress = false;

  const fallbackBaseline = memorySnapshot || getSeedFallbackSnapshot();

  // 1. Primary cloud persistence via Firebase Firestore when Firebase Admin is signed in
  if (auth.currentUser) {
    await saveCmsSnapshotToFirestore(patch, fallbackBaseline);
    savedToCloud = true;
  }

  // 2. Mirror to local Express backend when running in Node server
  let expressData: CmsStateSnapshot | null = null;
  try {
    const res = await fetch('/api/admin/state', {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders(),
      body: JSON.stringify(patch),
    });
    if (res.ok && isJsonResponse(res)) {
      expressData = (await res.json()) as CmsStateSnapshot;
      savedToExpress = true;
    } else if (res.status === 401 && !savedToCloud) {
      throw new Error('Admin session expired. Please log in again.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('session expired')) {
      throw err;
    }
  }

  if (!savedToCloud && !savedToExpress) {
    throw new Error(
      'Firebase-এ সেভ করতে প্রথমে Admin Panel-এর উপরে "Connect Google Admin Sync" দিয়ে Google অ্যাকাউন্ট লগইন করুন।'
    );
  }

  const base = memorySnapshot || getSeedFallbackSnapshot();
  const merged = expressData
    ? mergeWithBaseSettings(base, expressData)
    : mergeWithBaseSettings(base, patch);

  memorySnapshot = merged;
  lastLoadUsedFallback = !savedToCloud;
  emitCmsUpdated(merged.settings);
  return { data: merged, isLocalFallback: !savedToCloud };
}

export async function importCmsBackup(
  payload: Partial<CmsStateSnapshot>
): Promise<CmsStateSnapshot> {
  const base = memorySnapshot || getSeedFallbackSnapshot();
  let savedToCloud = false;
  if (auth.currentUser) {
    await saveCmsSnapshotToFirestore(payload, base);
    savedToCloud = true;
  }
  try {
    const res = await fetch('/api/admin/import', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (res.ok && isJsonResponse(res)) {
      const data = mergeWithBaseSettings(base, (await res.json()) as CmsStateSnapshot);
      memorySnapshot = data;
      emitCmsUpdated(data.settings);
      return data;
    }
  } catch {
    // Express unavailable on static host
  }
  if (!savedToCloud) {
    throw new Error(
      'Firebase-এ ব্যাকআপ ইমপোর্ট করতে Google Admin দিয়ে লগইন করুন।'
    );
  }
  const merged = mergeWithBaseSettings(base, payload);
  memorySnapshot = merged;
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
  let updatedCloud = false;
  if (auth.currentUser && params.orderCode) {
    await updateOrderStatusAtomic({
      orderId: params.orderId,
      orderCode: params.orderCode,
      status: params.status,
      internalNotes: params.internalNotes,
      publicNote: params.publicNote,
    });
    updatedCloud = true;
  }
  try {
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(params.orderId)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(),
      body: JSON.stringify({
        status: params.status,
        internalNotes: params.internalNotes,
        publicNote: params.publicNote,
      }),
    });
    if (!res.ok && !updatedCloud) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || 'Failed to update order.');
    }
  } catch (err) {
    if (!updatedCloud) throw err;
  }
}

export async function updateAdminMessageStatus(
  messageId: string,
  status: 'unread' | 'read' | 'replied'
): Promise<void> {
  if (auth.currentUser) {
    await updateContactMessageStatus(messageId, status).catch(() => {});
  }
  await fetch(`/api/admin/messages/${encodeURIComponent(messageId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify({ status }),
  }).catch(() => {});
}

export async function deleteAdminMessage(messageId: string): Promise<void> {
  if (auth.currentUser) {
    await deleteContactMessage(messageId).catch(() => {});
  }
  await fetch(`/api/admin/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  }).catch(() => {});
}

export async function markAdminNotificationRead(id: string): Promise<void> {
  if (auth.currentUser) {
    await markNotificationRead(id).catch(() => {});
  }
  await fetch(`/api/admin/notifications/${encodeURIComponent(id)}/read`, {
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
