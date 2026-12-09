import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { APP_BUILD_ID, db } from '../firebase/config';
import { fetchPublicCmsState, getSeedFallbackSnapshot } from '../services/cmsService';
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
  updateAvailable: boolean;
  triggerAppRefresh: () => Promise<void>;
  refreshCms: () => Promise<void>;
}

const CmsContext = createContext<CmsContextValue | null>(null);

export function CmsProvider({ children }: { children: React.ReactNode }) {
  const [cms, setCms] = useState<CmsStateSnapshot>(() => getSeedFallbackSnapshot());
  const [loading, setLoading] = useState(true);
  const [isLocalFallback, setIsLocalFallback] = useState(false);
  const [firestoreLive, setFirestoreLive] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const initialAppVersionRef = useRef<number | null>(null);
  const catalogInitializedRef = useRef(false);
  const lastVersionCheckRef = useRef(0);
  const latestCollectionsRef = useRef<{
    banners: BannerSlideItem[] | null;
    categories: Category[] | null;
    tools: Tool[] | null;
    files: ManagedFile[] | null;
    serviceCategories: ServiceCategoryCard[] | null;
    topupProducts: TopupProduct[] | null;
    gloryPackages: GloryPackage[] | null;
  }>({
    banners: null,
    categories: null,
    tools: null,
    files: null,
    serviceCategories: null,
    topupProducts: null,
    gloryPackages: null,
  });

  const refreshCms = useCallback(async () => {
    try {
      const res = await fetchPublicCmsState();
      if (!catalogInitializedRef.current) {
        setCms((prev) => ({
          ...prev,
          ...res.data,
          settings: { ...prev.settings, ...res.data.settings },
        }));
      }
      setIsLocalFallback(res.isLocalFallback && !catalogInitializedRef.current);
    } finally {
      setLoading(false);
    }
  }, []);

  const checkForDeployedBuildUpdate = useCallback(async () => {
    if (APP_BUILD_ID === 'dev') return;
    const now = Date.now();
    if (now - lastVersionCheckRef.current < 45000) return;
    lastVersionCheckRef.current = now;
    try {
      const res = await fetch(`/version.json?t=${now}`, { cache: 'no-store' });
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
    window.location.reload();
  }, []);

  useEffect(() => {
    void refreshCms();
    void checkForDeployedBuildUpdate();

    const onUpdated = () => {
      void refreshCms();
    };
    const onFocus = () => {
      void checkForDeployedBuildUpdate();
    };
    window.addEventListener('lala-cms-updated', onUpdated);
    window.addEventListener('focus', onFocus);

    const intervalId = window.setInterval(() => {
      void checkForDeployedBuildUpdate();
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('lala-cms-updated', onUpdated);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, [refreshCms, checkForDeployedBuildUpdate]);

  // Real-time Firestore listeners so admin changes push to all visitors live
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    const logSnapshotError = (label: string, err: unknown) => {
      console.error(`Firestore live listener error (${label}):`, err);
    };

    try {
      unsubs.push(
        onSnapshot(
          doc(db, 'website_settings', 'public'),
          (snap) => {
            if (!snap.exists()) return;
            const raw = snap.data() as WebsitePublicSettings;
            const mergedSettings: WebsitePublicSettings = {
              ...DEFAULT_PUBLIC_SETTINGS,
              ...raw,
              bannerSettings: {
                ...DEFAULT_BANNER_SETTINGS,
                ...(raw.bannerSettings || {}),
              },
              announcementBar: {
                ...DEFAULT_PUBLIC_SETTINGS.announcementBar!,
                ...(raw.announcementBar || {}),
              },
              maintenanceMode: {
                ...DEFAULT_PUBLIC_SETTINGS.maintenanceMode!,
                ...(raw.maintenanceMode || {}),
              },
              backgroundMusic: {
                ...DEFAULT_BACKGROUND_MUSIC,
                ...(raw.backgroundMusic || {}),
              },
            };

            const remoteVersion = Number(mergedSettings.appVersion) || 1;
            if (initialAppVersionRef.current === null) {
              initialAppVersionRef.current = remoteVersion;
            } else if (remoteVersion > initialAppVersionRef.current) {
              setUpdateAvailable(true);
            }

            const isInit = Boolean(mergedSettings.catalogInitialized);
            catalogInitializedRef.current = isInit;
            setFirestoreLive(true);
            setIsLocalFallback(false);
            setLoading(false);

            setCms((prev) => {
              const buffered = latestCollectionsRef.current;
              return {
                ...prev,
                settings: mergedSettings,
                ...(isInit && buffered.banners !== null ? { banners: buffered.banners } : {}),
                ...(isInit && buffered.categories !== null ? { categories: buffered.categories } : {}),
                ...(isInit && buffered.tools !== null ? { tools: buffered.tools } : {}),
                ...(isInit && buffered.files !== null ? { files: buffered.files } : {}),
                ...(isInit && buffered.serviceCategories !== null
                  ? { serviceCategories: buffered.serviceCategories }
                  : {}),
                ...(isInit && buffered.topupProducts !== null
                  ? { topupProducts: buffered.topupProducts }
                  : {}),
                ...(isInit && buffered.gloryPackages !== null
                  ? { gloryPackages: buffered.gloryPackages }
                  : {}),
              };
            });
          },
          (err) => logSnapshotError('website_settings/public', err)
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'website_settings', 'payments'),
          (snap) => {
            if (!snap.exists()) return;
            const raw = snap.data() as PaymentSettings;
            setCms((prev) => ({
              ...prev,
              paymentSettings: { ...DEFAULT_PAYMENT_SETTINGS, ...raw },
            }));
          },
          (err) => logSnapshotError('website_settings/payments', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'banners'), where('active', '==', true), limit(50)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BannerSlideItem)
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
            latestCollectionsRef.current.banners = list;
            if (snap.empty && !catalogInitializedRef.current) return;
            setCms((prev) => ({ ...prev, banners: list }));
          },
          (err) => logSnapshotError('banners', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'categories'), limit(50)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as Category)
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
            latestCollectionsRef.current.categories = list;
            if (snap.empty && !catalogInitializedRef.current) return;
            setCms((prev) => ({ ...prev, categories: list }));
          },
          (err) => logSnapshotError('categories', err)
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
            latestCollectionsRef.current.tools = list;
            if (snap.empty && !catalogInitializedRef.current) return;
            setCms((prev) => ({ ...prev, tools: list }));
          },
          (err) => logSnapshotError('tools', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'files'), where('visibility', '==', 'PUBLIC'), limit(100)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ManagedFile);
            latestCollectionsRef.current.files = list;
            if (snap.empty && !catalogInitializedRef.current) return;
            setCms((prev) => ({ ...prev, files: list }));
          },
          (err) => logSnapshotError('files', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'service_categories'), where('isPublished', '==', true), limit(40)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as ServiceCategoryCard)
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            latestCollectionsRef.current.serviceCategories = list;
            if (snap.empty && !catalogInitializedRef.current) return;
            setCms((prev) => ({ ...prev, serviceCategories: list }));
          },
          (err) => logSnapshotError('service_categories', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'topup_products'), where('isEnabled', '==', true), limit(100)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as TopupProduct)
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            latestCollectionsRef.current.topupProducts = list;
            if (snap.empty && !catalogInitializedRef.current) return;
            setCms((prev) => ({ ...prev, topupProducts: list }));
          },
          (err) => logSnapshotError('topup_products', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'glory_packages'), where('isEnabled', '==', true), limit(100)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as GloryPackage)
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            latestCollectionsRef.current.gloryPackages = list;
            if (snap.empty && !catalogInitializedRef.current) return;
            setCms((prev) => ({ ...prev, gloryPackages: list }));
          },
          (err) => logSnapshotError('glory_packages', err)
        )
      );
    } catch (err) {
      console.error('Firestore listener setup failed:', err);
    }

    return () => {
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
