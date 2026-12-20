import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { APP_BUILD_ID, db } from '../firebase/config';
import { getEmptyCmsSnapshot } from '../services/cmsService';
import {
  DEFAULT_BACKGROUND_MUSIC,
  DEFAULT_BANNER_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  normalizePaymentSettings,
} from '../services/seedData';
import type {
  BannerSlideItem,
  Category,
  CmsStateSnapshot,
  GloryPackage,
  ManagedFile,
  PaymentSettings,
  ServiceCategoryCard,
  Tool,
  TopupProduct,
  WebsitePublicSettings,
} from '../types';

interface CmsContextValue {
  cms: CmsStateSnapshot;
  loading: boolean;
  isLocalFallback: boolean;
  firestoreLive: boolean;
  firestoreError: string | null;
  lastSyncedAt: number | null;
  updateAvailable: boolean;
  triggerAppRefresh: () => Promise<void>;
  refreshCms: () => Promise<void>;
}

const CmsContext = createContext<CmsContextValue | null>(null);

const INITIAL_FIRESTORE_KEYS = [
  'settings',
  'payments',
  'banners',
  'categories',
  'tools',
  'files',
  'serviceCategories',
  'topupProducts',
  'gloryPackages',
] as const;

function normalizePublicSettings(raw?: Partial<WebsitePublicSettings> | null): WebsitePublicSettings {
  return {
    ...DEFAULT_PUBLIC_SETTINGS,
    ...(raw || {}),
    bannerSettings: {
      ...DEFAULT_BANNER_SETTINGS,
      ...(raw?.bannerSettings || {}),
    },
    announcementBar: {
      ...DEFAULT_PUBLIC_SETTINGS.announcementBar!,
      ...(raw?.announcementBar || {}),
    },
    maintenanceMode: {
      ...DEFAULT_PUBLIC_SETTINGS.maintenanceMode!,
      ...(raw?.maintenanceMode || {}),
    },
    backgroundMusic: {
      ...DEFAULT_BACKGROUND_MUSIC,
      ...(raw?.backgroundMusic || {}),
    },
  };
}

const LEGACY_PUBLIC_CMS_CACHE_KEY = 'lala_hub_public_cache_v1';
const PUBLIC_CMS_CACHE_KEY = 'lala_hub_public_cache_v2';

function purgeLegacyPublicCache(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_PUBLIC_CMS_CACHE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function readOfflineFallbackSnapshot(): CmsStateSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUBLIC_CMS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CmsStateSnapshot> & { cachedFromLive?: boolean };
    if (!parsed || typeof parsed !== 'object' || parsed.cachedFromLive !== true) return null;
    const base = getEmptyCmsSnapshot();
    return {
      ...base,
      settings: normalizePublicSettings(parsed.settings),
      paymentSettings: normalizePaymentSettings(parsed.paymentSettings),
      banners: Array.isArray(parsed.banners) ? parsed.banners : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      tools: Array.isArray(parsed.tools) ? parsed.tools : [],
      files: Array.isArray(parsed.files) ? parsed.files : [],
      serviceCategories: Array.isArray(parsed.serviceCategories) ? parsed.serviceCategories : [],
      topupProducts: Array.isArray(parsed.topupProducts) ? parsed.topupProducts : [],
      gloryPackages: Array.isArray(parsed.gloryPackages) ? parsed.gloryPackages : [],
    };
  } catch {
    return null;
  }
}

function writeCachedPublicSnapshot(snap: CmsStateSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = {
      cachedFromLive: true,
      cachedAt: Date.now(),
      settings: snap.settings,
      paymentSettings: snap.paymentSettings,
      banners: snap.banners,
      categories: snap.categories,
      tools: snap.tools,
      files: snap.files,
      serviceCategories: snap.serviceCategories,
      topupProducts: snap.topupProducts,
      gloryPackages: snap.gloryPackages,
    };
    window.localStorage.setItem(PUBLIC_CMS_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}

export function CmsProvider({ children }: { children: React.ReactNode }) {
  // Always start empty with loading=true so ZERO stale/demo cards flash on refresh
  const [cms, setCms] = useState<CmsStateSnapshot>(() => getEmptyCmsSnapshot());
  const [loading, setLoading] = useState<boolean>(true);
  const [isLocalFallback, setIsLocalFallback] = useState(false);
  const [firestoreLive, setFirestoreLive] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const initialAppVersionRef = useRef<number | null>(null);
  const lastVersionCheckRef = useRef(0);
  const hasLiveSnapshotRef = useRef(false);

  const refreshCms = useCallback(async () => {
    try {
      const [
        settingsSnap,
        paymentsSnap,
        bannersSnap,
        categoriesSnap,
        toolsSnap,
        filesSnap,
        serviceCatsSnap,
        topupsSnap,
        glorySnap,
      ] = await Promise.all([
        getDocFromServer(doc(db, 'website_settings', 'public')),
        getDocFromServer(doc(db, 'website_settings', 'payments')),
        getDocsFromServer(query(collection(db, 'banners'), where('active', '==', true), limit(50))),
        getDocsFromServer(query(collection(db, 'categories'), limit(50))),
        getDocsFromServer(
          query(
            collection(db, 'tools'),
            where('status', '==', 'PUBLIC'),
            where('isPublished', '==', true),
            limit(60)
          )
        ),
        getDocsFromServer(query(collection(db, 'files'), where('visibility', '==', 'PUBLIC'), limit(100))),
        getDocsFromServer(query(collection(db, 'service_categories'), where('isPublished', '==', true), limit(40))),
        getDocsFromServer(query(collection(db, 'topup_products'), where('isEnabled', '==', true), limit(100))),
        getDocsFromServer(query(collection(db, 'glory_packages'), where('isEnabled', '==', true), limit(100))),
      ]);

      const settings = normalizePublicSettings(
        settingsSnap.exists() ? (settingsSnap.data() as WebsitePublicSettings) : null
      );
      const paymentSettings: PaymentSettings = normalizePaymentSettings(
        paymentsSnap.exists() ? (paymentsSnap.data() as PaymentSettings) : null
      );

      hasLiveSnapshotRef.current = true;
      setCms((prev) => {
        const next: CmsStateSnapshot = {
          ...prev,
          settings,
          paymentSettings,
          banners: bannersSnap.docs
            .map((d) => d.data() as BannerSlideItem)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          categories: categoriesSnap.docs
            .map((d) => d.data() as Category)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          tools: toolsSnap.docs
            .map((d) => d.data() as Tool)
            .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
          files: filesSnap.docs.map((d) => d.data() as ManagedFile),
          serviceCategories: serviceCatsSnap.docs
            .map((d) => d.data() as ServiceCategoryCard)
            .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
          topupProducts: topupsSnap.docs
            .map((d) => d.data() as TopupProduct)
            .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
          gloryPackages: glorySnap.docs
            .map((d) => d.data() as GloryPackage)
            .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
        };
        writeCachedPublicSnapshot(next);
        return next;
      });
      setFirestoreLive(true);
      setIsLocalFallback(false);
      setFirestoreError(null);
      setLastSyncedAt(Date.now());
    } catch (err) {
      setFirestoreError(err instanceof Error ? err.message : 'Firestore refresh failed');
    } finally {
      setLoading(false);
    }
  }, []);

  const checkForDeployedBuildUpdate = useCallback(async () => {
    if (APP_BUILD_ID === 'dev') return;
    const now = Date.now();
    if (now - lastVersionCheckRef.current < 10000) return;
    lastVersionCheckRef.current = now;
    try {
      const res = await fetch(`/version.json?t=${now}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      });
      if (!res.ok) return;
      const ct = res.headers.get('content-type') || '';
      if (!ct.toLowerCase().includes('application/json')) return;
      const body = (await res.json()) as { buildId?: string };
      if (body.buildId && body.buildId !== APP_BUILD_ID) {
        setUpdateAvailable(true);
      }
    } catch {
      // Ignore offline/network probe errors
    }
  }, []);

  const triggerAppRefresh = useCallback(async () => {
    try {
      window.localStorage.removeItem(LEGACY_PUBLIC_CMS_CACHE_KEY);
      window.localStorage.removeItem(PUBLIC_CMS_CACHE_KEY);
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Best-effort cache cleanup
    }
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  }, []);

  useEffect(() => {
    purgeLegacyPublicCache();

    // Ensure no legacy service worker traps visitors on stale cached bundles
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    }

    void checkForDeployedBuildUpdate();

    const onUpdated = () => {
      void refreshCms();
    };
    const onFocusOrOnline = () => {
      void checkForDeployedBuildUpdate();
    };
    const onOnlineRefresh = () => {
      void checkForDeployedBuildUpdate();
      if (!hasLiveSnapshotRef.current) {
        void refreshCms();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForDeployedBuildUpdate();
      }
    };
    window.addEventListener('lala-cms-updated', onUpdated);
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onOnlineRefresh);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const intervalId = window.setInterval(() => {
      void checkForDeployedBuildUpdate();
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('lala-cms-updated', onUpdated);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onOnlineRefresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [refreshCms, checkForDeployedBuildUpdate]);

  // Real-time Firebase Firestore listeners — ZERO stale/demo card flash on reload
  useEffect(() => {
    purgeLegacyPublicCache();

    const unsubs: Array<() => void> = [];
    const settled = new Set<string>();
    const pendingPatch: Partial<CmsStateSnapshot> = {};
    let initialFlushed = false;

    const flushPending = () => {
      initialFlushed = true;
      if (Object.keys(pendingPatch).length > 0) {
        const snapshotPatch = { ...pendingPatch };
        for (const k of Object.keys(pendingPatch)) {
          delete pendingPatch[k as keyof CmsStateSnapshot];
        }
        setCms((prev) => {
          const next = { ...prev, ...snapshotPatch };
          if (hasLiveSnapshotRef.current) {
            writeCachedPublicSnapshot(next);
          }
          return next;
        });
      }
      setLoading(false);
    };

    const markSettled = (key: string) => {
      settled.add(key);
      if (settled.size >= INITIAL_FIRESTORE_KEYS.length) {
        flushPending();
      }
    };

    // Offline fallback only triggers if Firestore hasn't responded after 4s
    const safetyTimeoutId = window.setTimeout(() => {
      if (!hasLiveSnapshotRef.current) {
        const offline = readOfflineFallbackSnapshot();
        if (offline) {
          setCms(offline);
          setIsLocalFallback(true);
        }
      }
      flushPending();
    }, 4000);

    const applyUpdate = (
      key: keyof CmsStateSnapshot,
      value: CmsStateSnapshot[keyof CmsStateSnapshot]
    ) => {
      if (!initialFlushed && (!hasLiveSnapshotRef.current || settled.size < INITIAL_FIRESTORE_KEYS.length)) {
        (pendingPatch as Record<string, unknown>)[key] = value;
      } else {
        setCms((prev) => {
          const next = { ...prev, [key]: value };
          writeCachedPublicSnapshot(next);
          return next;
        });
      }
    };

    const logSnapshotError = (label: string, key: string, err: unknown) => {
      console.error(`Firestore live listener error (${label}):`, err);
      const msg = err instanceof Error ? err.message : String(err || 'Sync error');
      setFirestoreError(`${label}: ${msg}`);
      markSettled(key);
    };

    try {
      unsubs.push(
        onSnapshot(
          doc(db, 'website_settings', 'public'),
          (snap) => {
            const raw = snap.exists() ? (snap.data() as WebsitePublicSettings) : null;
            const mergedSettings = normalizePublicSettings(raw);

            const remoteVersion = Number(mergedSettings.appVersion) || 1;
            if (initialAppVersionRef.current === null) {
              initialAppVersionRef.current = remoteVersion;
            } else if (remoteVersion > initialAppVersionRef.current) {
              setUpdateAvailable(true);
            }

            hasLiveSnapshotRef.current = true;
            setFirestoreLive(true);
            setIsLocalFallback(false);
            setFirestoreError(null);
            setLastSyncedAt(Date.now());
            applyUpdate('settings', mergedSettings);
            markSettled('settings');
          },
          (err) => logSnapshotError('website_settings/public', 'settings', err)
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'website_settings', 'payments'),
          (snap) => {
            const raw = snap.exists() ? (snap.data() as PaymentSettings) : null;
            applyUpdate('paymentSettings', normalizePaymentSettings(raw));
            markSettled('payments');
          },
          (err) => logSnapshotError('website_settings/payments', 'payments', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'banners'), where('active', '==', true), limit(50)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BannerSlideItem)
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
            hasLiveSnapshotRef.current = true;
            applyUpdate('banners', list);
            markSettled('banners');
          },
          (err) => logSnapshotError('banners', 'banners', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'categories'), limit(50)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as Category)
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
            hasLiveSnapshotRef.current = true;
            applyUpdate('categories', list);
            markSettled('categories');
          },
          (err) => logSnapshotError('categories', 'categories', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'tools'),
            where('status', '==', 'PUBLIC'),
            where('isPublished', '==', true),
            limit(60)
          ),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as Tool)
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            hasLiveSnapshotRef.current = true;
            applyUpdate('tools', list);
            markSettled('tools');
          },
          (err) => logSnapshotError('tools', 'tools', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'files'), where('visibility', '==', 'PUBLIC'), limit(100)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ManagedFile);
            hasLiveSnapshotRef.current = true;
            applyUpdate('files', list);
            markSettled('files');
          },
          (err) => logSnapshotError('files', 'files', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'service_categories'), where('isPublished', '==', true), limit(40)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as ServiceCategoryCard)
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            hasLiveSnapshotRef.current = true;
            applyUpdate('serviceCategories', list);
            markSettled('serviceCategories');
          },
          (err) => logSnapshotError('service_categories', 'serviceCategories', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'topup_products'), where('isEnabled', '==', true), limit(100)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as TopupProduct)
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            hasLiveSnapshotRef.current = true;
            applyUpdate('topupProducts', list);
            markSettled('topupProducts');
          },
          (err) => logSnapshotError('topup_products', 'topupProducts', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'glory_packages'), where('isEnabled', '==', true), limit(100)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as GloryPackage)
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            hasLiveSnapshotRef.current = true;
            applyUpdate('gloryPackages', list);
            markSettled('gloryPackages');
          },
          (err) => logSnapshotError('glory_packages', 'gloryPackages', err)
        )
      );
    } catch (err) {
      console.error('Firestore listener setup failed:', err);
      setLoading(false);
    }

    return () => {
      window.clearTimeout(safetyTimeoutId);
      unsubs.forEach((unsub) => {
        try {
          unsub();
        } catch {
          // ignore
        }
      });
    };
  }, []);

  return (
    <CmsContext.Provider
      value={{
        cms,
        loading,
        isLocalFallback,
        firestoreLive,
        firestoreError,
        lastSyncedAt,
        updateAvailable,
        triggerAppRefresh,
        refreshCms,
      }}
    >
      {children}
    </CmsContext.Provider>
  );
}

export function useCmsState(): CmsContextValue {
  const ctx = useContext(CmsContext);
  if (!ctx) {
    throw new Error('useCmsState must be used inside CmsProvider');
  }
  return ctx;
}
