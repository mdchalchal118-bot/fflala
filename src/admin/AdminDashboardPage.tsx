import { useCallback, useEffect, useState } from 'react';
import { Cloud, LogIn, RefreshCw, ShieldCheck } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useToast } from '../components/Toast';
import { useAuth } from '../hooks/useAuth';
import { useCmsState } from '../hooks/useCmsState';
import { AdminLayout, type AdminSection } from '../layouts/AdminLayout';
import {
  fetchAdminCmsState,
  getEmptyCmsSnapshot,
  markAdminNotificationRead,
} from '../services/cmsService';
import { fetchFullAdminSnapshotFromFirestore } from '../services/firestoreService';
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
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [cms, setCms] = useState<CmsStateSnapshot>(() => getEmptyCmsSnapshot());

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      if (isFirebaseAdmin) {
        const cloud = await fetchFullAdminSnapshotFromFirestore();
        const emptyBase = getEmptyCmsSnapshot();
        setCms({
          ...emptyBase,
          ...cloud,
          settings: {
            ...emptyBase.settings,
            ...cloud.settings,
            bannerSettings: {
              ...DEFAULT_BANNER_SETTINGS,
              ...(cloud.settings.bannerSettings || {}),
            },
            backgroundMusic: {
              ...DEFAULT_BACKGROUND_MUSIC,
              ...(cloud.settings.backgroundMusic || {}),
            },
          },
          paymentSettings: {
            ...emptyBase.paymentSettings,
            ...cloud.paymentSettings,
          },
        });
        setIsFallback(false);
      } else {
        const { data, isLocalFallback } = await fetchAdminCmsState();
        setCms(data);
        setIsFallback(isLocalFallback);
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

  async function handleGoogleAdminSignIn() {
    setSigningInGoogle(true);
    try {
      await signInWithGoogle();
      notify('Google Admin signed in', 'success', 'All edits now save directly to Firebase.');
    } catch (err) {
      notify(
        'Google sign-in failed',
        'error',
        err instanceof Error ? err.message : 'Unable to sign in with Google.'
      );
    } finally {
      setSigningInGoogle(false);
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
      {/* Firebase Cloud Status Bar */}
      <div className="mb-5 rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border-slate-200 shadow-xs">
        {isFirebaseAdmin ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-[#12B83B]/12 text-[#0E8A2B] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111827]">
                  Firebase Live Database Connected
                </p>
                <p className="text-[11px] text-[#6B7280] truncate">
                  Signed in as {user?.email || 'Admin'} — all changes save live to Firebase.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAll()}
              className="btn-3d btn-3d-glass inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#12B83B] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Data</span>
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
                  Google Admin সাইন-ইন করুন
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  ক্লাউডে স্থায়ীভাবে কার্ড ও সেটিংস সেভ করতে আপনার অনুমোদিত Google Admin অ্যাকাউন্ট দিয়ে লগইন করুন।
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={signingInGoogle}
              onClick={() => void handleGoogleAdminSignIn()}
              className="btn-3d btn-3d-blue inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{signingInGoogle ? 'Signing in...' : 'Sign In with Google'}</span>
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
