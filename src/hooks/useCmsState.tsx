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
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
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

export function CmsProvider({ children }: { children: React.ReactNode }) {
  const [cms, setCms] = useState<CmsStateSnapshot>(() => getEmptyCmsSnapshot());
  const [loading, setLoading] = useState(true);
  const [isLocalFallback, setIsLocalFallback] = useState(false);
  const [firestoreLive, setFirestoreLive] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const initialAppVersionRef = useRef<number | null>(null);
  const lastVersionCheckRef = useRef(0);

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
      const paymentSettings: PaymentSettings = paymentsSnap.exists()
        ? { ...DEFAULT_PAYMENT_SETTINGS, ...(paymentsSnap.data() as PaymentSettings) }
        : DEFAULT_PAYMENT_SETTINGS;

      setCms((prev) => ({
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
      }));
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
    // Ensure no legacy service worker traps visitors on stale cached Netlify bundles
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
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForDeployedBuildUpdate();
      }
    };
    window.addEventListener('lala-cms-updated', onUpdated);
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const intervalId = window.setInterval(() => {
      void checkForDeployedBuildUpdate();
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('lala-cms-updated', onUpdated);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [refreshCms, checkForDeployedBuildUpdate]);

  // Real-time Firebase Firestore listeners — strictly live database data, zero demo flashes
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    const settled = new Set<string>();

    const markSettled = (key: string) => {
      settled.add(key);
      if (settled.size >= INITIAL_FIRESTORE_KEYS.length) {
        setLoading(false);
      }
    };

    const safetyTimeoutId = window.setTimeout(() => {
      setLoading(false);
    }, 6000);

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

            setFirestoreLive(true);
            setIsLocalFallback(false);
            setFirestoreError(null);
            setLastSyncedAt(Date.now());
            setCms((prev) => ({
              ...prev,
              settings: mergedSettings,
            }));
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
            setCms((prev) => ({
              ...prev,
              paymentSettings: raw
                ? { ...DEFAULT_PAYMENT_SETTINGS, ...raw }
                : DEFAULT_PAYMENT_SETTINGS,
            }));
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
            setCms((prev) => ({ ...prev, banners: list }));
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
            setCms((prev) => ({ ...prev, categories: list }));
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
            setCms((prev) => ({ ...prev, tools: list }));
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
            setCms((prev) => ({ ...prev, files: list }));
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
            setCms((prev) => ({ ...prev, serviceCategories: list }));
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
            setCms((prev) => ({ ...prev, topupProducts: list }));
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
            setCms((prev) => ({ ...prev, gloryPackages: list }));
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
