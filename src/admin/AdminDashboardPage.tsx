import { useCallback, useEffect, useState } from 'react';
import { Cloud, RefreshCw, ShieldCheck } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useToast } from '../components/Toast';
import { useAuth } from '../hooks/useAuth';
import { useCmsState } from '../hooks/useCmsState';
import { AdminLayout, type AdminSection } from '../layouts/AdminLayout';
import {
  fetchAdminCmsState,
  getSeedFallbackSnapshot,
  markAdminNotificationRead,
} from '../services/cmsService';
import {
  fetchFullAdminSnapshotFromFirestore,
  saveCmsSnapshotToFirestore,
} from '../services/firestoreService';
import { DEFAULT_BACKGROUND_MUSIC, DEFAULT_BANNER_SETTINGS } from '../services/seedData';
import type { CmsStateSnapshot } from '../types';
import { BackgroundMusicModule } from './modules/BackgroundMusicModule';
import { BannersModule } from './modules/BannersModule';
import { CardsAndToolsModule } from './modules/CardsAndToolsModule';
import { ContactLinksModule, SecurityModule } from './modules/ContactAndSecurityModules';
import { OrdersModule } from './modules/OrdersModule';
import { OverviewModule } from './modules/OverviewModule';
import { ServicesPackagesModule } from './modules/ServicesPackagesModule';
import { SiteSettingsModule } from './modules/SiteSettingsModule';

export function AdminDashboardPage() {
  const {
    authReady,
    user,
    isAdmin,
    isFirebaseAdmin,
    adminChecking,
    signInWithGoogle,
    signOut,
  } = useAuth();
  const { refreshCms } = useCmsState();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [cms, setCms] = useState<CmsStateSnapshot>(() => getSeedFallbackSnapshot());

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const { data: localOrExpress, isLocalFallback } = await fetchAdminCmsState();
      if (isFirebaseAdmin) {
        try {
          const cloud = await fetchFullAdminSnapshotFromFirestore();
          const isInitialized = Boolean(cloud.settings.catalogInitialized);
          const hasAnyCloudDocs =
            isInitialized ||
            cloud.tools.length > 0 ||
            cloud.topupProducts.length > 0;
          const merged: CmsStateSnapshot = hasAnyCloudDocs
            ? {
                ...localOrExpress,
                ...cloud,
                settings: {
                  ...localOrExpress.settings,
                  ...cloud.settings,
                  bannerSettings: {
                    ...DEFAULT_BANNER_SETTINGS,
                    ...(localOrExpress.settings.bannerSettings || {}),
                    ...(cloud.settings.bannerSettings || {}),
                  },
                  backgroundMusic: {
                    ...DEFAULT_BACKGROUND_MUSIC,
                    ...(localOrExpress.settings.backgroundMusic || {}),
                    ...(cloud.settings.backgroundMusic || {}),
                  },
                },
                paymentSettings: {
                  ...localOrExpress.paymentSettings,
                  ...cloud.paymentSettings,
                },
                banners: isInitialized || cloud.banners.length > 0 ? cloud.banners : localOrExpress.banners,
                categories:
                  isInitialized || cloud.categories.length > 0
                    ? cloud.categories
                    : localOrExpress.categories,
                tools: isInitialized || cloud.tools.length > 0 ? cloud.tools : localOrExpress.tools,
                files: isInitialized || cloud.files.length > 0 ? cloud.files : localOrExpress.files,
                serviceCategories:
                  isInitialized || cloud.serviceCategories.length > 0
                    ? cloud.serviceCategories
                    : localOrExpress.serviceCategories,
                topupProducts:
                  isInitialized || cloud.topupProducts.length > 0
                    ? cloud.topupProducts
                    : localOrExpress.topupProducts,
                gloryPackages:
                  isInitialized || cloud.gloryPackages.length > 0
                    ? cloud.gloryPackages
                    : localOrExpress.gloryPackages,
                orders: cloud.orders || [],
                messages: cloud.messages || [],
                notifications: cloud.notifications || [],
              }
            : localOrExpress;
          setCms(merged);
          setIsFallback(false);
        } catch {
          setCms(localOrExpress);
          setIsFallback(isLocalFallback);
        }
      } else {
        setCms(localOrExpress);
        setIsFallback(true);
      }
      await refreshCms();
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        navigate('/admin/login', { replace: true });
        return;
      }
      notify(
        'Error loading dashboard data',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [isFirebaseAdmin, navigate, notify, refreshCms]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAll();
    }
  }, [authReady, isAdmin, loadAll]);

  if (!authReady || adminChecking) {
    return (
      <div className="min-h-screen bg-[#F3F6FB] text-[#4B5563] flex items-center justify-center text-sm">
        Verifying admin session...
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  async function handleConnectGoogleSync() {
    setSyncingCloud(true);
    try {
      await signInWithGoogle();
      notify('Google Admin connected', 'success', 'Live Firestore sync is now enabled.');
    } catch (err) {
      notify(
        'Google sign-in failed',
        'error',
        err instanceof Error ? err.message : 'Unable to connect Google Admin.'
      );
    } finally {
      setSyncingCloud(false);
    }
  }

  async function handlePushFullCatalogToCloud() {
    setSyncingCloud(true);
    try {
      await saveCmsSnapshotToFirestore(
        {
          settings: { ...cms.settings, catalogInitialized: true },
          paymentSettings: cms.paymentSettings,
          banners: cms.banners,
          categories: cms.categories,
          tools: cms.tools,
          files: cms.files,
          serviceCategories: cms.serviceCategories,
          topupProducts: cms.topupProducts,
          gloryPackages: cms.gloryPackages,
        },
        cms
      );
      await loadAll();
      notify(
        'Synced all content live',
        'success',
        'Cards, packages, banners, and settings are live on all devices.'
      );
    } catch (err) {
      notify('Cloud sync failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSyncingCloud(false);
    }
  }

  async function handleMarkNotifRead(id: string) {
    try {
      await markAdminNotificationRead(id);
      setCms((prev) => ({
        ...prev,
        notifications: (prev.notifications || []).map((n) =>
          n.id === id ? { ...n, isRead: true } : n
        ),
      }));
    } catch {
      // Ignore
    }
  }

  async function handleLogout() {
    await signOut();
    navigate('/', { replace: true });
  }

  const notifications = cms.notifications || [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const adminLabel = user?.email || 'Admin Passcode Session';

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={setSection}
      unreadCount={unreadCount}
      adminLabel={adminLabel}
      siteName={cms.settings.siteName}
      siteLogoUrl={cms.settings.siteLogoUrl}
      isLocalFallback={isFallback}
      onSignOut={() => void handleLogout()}
    >
      {/* Live Cloud Sync Bar */}
      <div className="mb-5 rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border-slate-200 shadow-xs">
        {isFirebaseAdmin ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-[#12B83B]/12 text-[#0E8A2B] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111827]">
                  Live Firestore Sync Connected
                </p>
                <p className="text-[11px] text-[#6B7280] truncate">
                  Signed in as {user?.email || 'Admin'} — edits update all devices in real time.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={syncingCloud}
              onClick={() => void handlePushFullCatalogToCloud()}
              className="btn-3d btn-3d-green inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingCloud ? 'animate-spin' : ''}`} />
              <span>{syncingCloud ? 'Syncing...' : 'Sync Full Catalog to Cloud'}</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-blue-50 text-[#2563EB] shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111827]">
                  Firebase Cloud Sync সংযুক্ত করুন (Connect Google Admin Sync)
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  সব কার্ড, লিঙ্ক ও ব্যাকগ্রাউন্ড মিউজিক সরাসরি Firebase Firestore ও Storage-এ সেভ করে সব ভিজিটরের জন্য লাইভ করতে Google Admin দিয়ে লগইন করুন।
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={syncingCloud}
              onClick={() => void handleConnectGoogleSync()}
              className="btn-3d btn-3d-blue inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{syncingCloud ? 'Connecting...' : 'Connect Google Admin Sync'}</span>
            </button>
          </>
        )}
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-white border border-slate-200" />
        </div>
      ) : (
        <>
          {section === 'overview' && (
            <OverviewModule
              tools={cms.tools}
              serviceCategories={cms.serviceCategories}
              banners={cms.banners}
              topupProducts={cms.topupProducts}
              gloryPackages={cms.gloryPackages}
              orders={cms.orders || []}
              messages={cms.messages || []}
              notifications={notifications}
              activityLog={cms.activityLog || []}
              onMarkNotifRead={(id) => void handleMarkNotifRead(id)}
              onNavigate={setSection}
            />
          )}

          {section === 'site' && <SiteSettingsModule cms={cms} onRefresh={loadAll} />}

          {section === 'banners' && (
            <BannersModule banners={cms.banners} settings={cms.settings} onRefresh={loadAll} />
          )}

          {section === 'music' && (
            <BackgroundMusicModule settings={cms.settings} onRefresh={loadAll} />
          )}

          {section === 'cards' && (
            <CardsAndToolsModule
              tools={cms.tools}
              categories={cms.categories}
              files={cms.files}
              serviceCategories={cms.serviceCategories}
              onRefresh={loadAll}
            />
          )}

          {section === 'services' && (
            <ServicesPackagesModule
              serviceCategories={cms.serviceCategories}
              topupProducts={cms.topupProducts}
              gloryPackages={cms.gloryPackages}
              defaultCurrency={cms.settings.currency || cms.paymentSettings.currency || 'BDT'}
              onRefresh={loadAll}
            />
          )}

          {section === 'orders' && (
            <OrdersModule
              orders={cms.orders || []}
              paymentSettings={cms.paymentSettings}
              onRefresh={loadAll}
            />
          )}

          {section === 'contact' && (
            <ContactLinksModule
              settings={cms.settings}
              messages={cms.messages || []}
              onRefresh={loadAll}
            />
          )}

          {section === 'security' && (
            <SecurityModule
              onLogout={handleLogout}
              isFirebaseAdmin={isFirebaseAdmin}
              firebaseEmail={user?.email}
            />
          )}
        </>
      )}
    </AdminLayout>
  );
}
