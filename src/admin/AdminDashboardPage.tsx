import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cloud,
  Copy,
  ExternalLink,
  LogIn,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useToast } from '../components/Toast';
import {
  FIREBASE_AUTH_SETTINGS_URL,
  FIREBASE_CONFIG,
  getCurrentHostname,
  isUnauthorizedDomainError,
} from '../firebase/config';
import { useAuth } from '../hooks/useAuth';
import { useCmsState } from '../hooks/useCmsState';
import { AdminLayout, type AdminSection } from '../layouts/AdminLayout';
import {
  formatCmsSaveError,
  getEmptyCmsSnapshot,
  markAdminNotificationRead,
} from '../services/cmsService';
import {
  fetchFullAdminSnapshotFromFirestore,
  fetchPublicSnapshotFromFirestore,
  verifyFirebaseLiveConnection,
} from '../services/firestoreService';
import {
  DEFAULT_BACKGROUND_MUSIC,
  DEFAULT_BANNER_SETTINGS,
  normalizePaymentSettings,
} from '../services/seedData';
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
    authError,
    authErrorCode,
    signInWithGoogle,
    signOut,
  } = useAuth();
  const { firestoreLive, firestoreError, lastSyncedAt, refreshCms } = useCmsState();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [checkingConn, setCheckingConn] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [cms, setCms] = useState<CmsStateSnapshot>(() => getEmptyCmsSnapshot());

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const cloud = isFirebaseAdmin
        ? await fetchFullAdminSnapshotFromFirestore()
        : await fetchPublicSnapshotFromFirestore();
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
        paymentSettings: normalizePaymentSettings(cloud.paymentSettings),
      });
      setIsFallback(!isFirebaseAdmin);
      await refreshCms();
    } catch (err) {
      notify('Error loading dashboard data', 'error', formatCmsSaveError(err));
    } finally {
      setLoading(false);
    }
  }, [isFirebaseAdmin, notify, refreshCms]);

  useEffect(() => {
    if (authReady && !adminChecking && isAdmin) {
      void loadAll();
    }
  }, [authReady, adminChecking, isAdmin, loadAll]);

  useEffect(() => {
    const onOnline = () => {
      if (authReady && !adminChecking && isAdmin && firestoreError) {
        void loadAll();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [authReady, adminChecking, isAdmin, firestoreError, loadAll]);

  if (!authReady || adminChecking) {
    return (
      <div className="min-h-screen bg-[#F3F6FB] text-[#4B5563] flex items-center justify-center gap-2.5 text-sm">
        <div className="w-5 h-5 rounded-full border-2 border-[#12B83B] border-t-transparent animate-spin" />
        <span>Verifying admin session...</span>
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  const currentHost = getCurrentHostname();
  const isDomainBlocked =
    authErrorCode === 'auth/unauthorized-domain' || isUnauthorizedDomainError(authError);

  async function handleCopyDomain() {
    try {
      await navigator.clipboard.writeText(currentHost);
      notify('ডোমেইন কপি হয়েছে', 'success', currentHost);
    } catch {
      notify('কপি করা যায়নি', 'info', currentHost);
    }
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

  async function handleTestLiveConnection() {
    setCheckingConn(true);
    try {
      const probe = await verifyFirebaseLiveConnection();
      if (probe.ok) {
        await loadAll();
        notify(
          'Firebase Live OK',
          'success',
          `সার্ভার সংযোগ সচল (${probe.latencyMs}ms)${isFirebaseAdmin ? ' · সেভ পারমিশন চালু আছে।' : ' · সেভ করতে Google Sign-In করুন।'}`
        );
      } else {
        notify('Firebase সংযোগ পাওয়া যাচ্ছে না', 'error', probe.error);
      }
    } finally {
      setCheckingConn(false);
    }
  }

  const notifications = cms.notifications || [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const adminLabel = user?.email || 'Admin Passcode Session';
  const syncedTimeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={setSection}
      unreadCount={unreadCount}
      adminLabel={adminLabel}
      siteName={cms.settings.siteName}
      siteLogoUrl={cms.settings.siteLogoUrl}
      isLocalFallback={isFallback}
      firestoreLive={firestoreLive}
      needsGoogleWriteAuth={!isFirebaseAdmin}
      onSignOut={() => void handleLogout()}
    >
      {/* Firebase Cloud Status Bar */}
      <div
        className={`mb-5 rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
          firestoreError
            ? 'bg-rose-50/70 border-rose-200'
            : isFirebaseAdmin
            ? 'bg-white border-slate-200'
            : 'bg-amber-50/60 border-amber-200'
        }`}
      >
        {isFirebaseAdmin ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  firestoreError
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-[#12B83B]/12 text-[#0E8A2B]'
                }`}
              >
                {firestoreError ? (
                  <ShieldAlert className="w-4 h-4" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111827]">
                  {firestoreError
                    ? 'Firebase Live Sync Error'
                    : firestoreLive
                    ? 'Firebase Live Database Connected (100% Auto-Connected)'
                    : 'Connecting to Firebase Live Database...'}
                </p>
                <p className="text-[11px] text-[#6B7280] truncate">
                  {firestoreError
                    ? firestoreError
                    : `Signed in as ${user?.email || 'Admin'}${syncedTimeLabel ? ` · Last synced ${syncedTimeLabel}` : ''} — Netlify, Cloudflare Pages ও সব ডিভাইসে সরাসরি সেভ হবে।`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={checkingConn || loading}
                onClick={() => void handleTestLiveConnection()}
                className="btn-3d btn-3d-glass inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Activity
                  className={`w-3.5 h-3.5 text-[#2563EB] ${checkingConn ? 'animate-pulse' : ''}`}
                />
                <span>{checkingConn ? 'Testing...' : 'Test Live'}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadAll()}
                className="btn-3d btn-3d-glass inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#12B83B] ${loading ? 'animate-spin' : ''}`}
                />
                <span>Refresh Data</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0 mt-0.5">
                <Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111827]">
                  Firebase-এ সেভ করতে Google Admin সাইন-ইন বাধ্যতামূলক
                </p>
                <p className="text-[11px] text-[#4B5563]">
                  Firebase প্রোজেক্ট ({FIREBASE_CONFIG.projectId}) অটো-কানেক্টেড আছে এবং এখন লাইভ ডেটা দেখা যাচ্ছে। যেকোনো ব্যানার বা তথ্য Netlify ও Cloudflare Pages-এ সেভ করতে "Sign In with Google" করুন।
                </p>
                {authError && (
                  <div className="mt-2 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 space-y-2">
                    <p className="leading-relaxed">{authError}</p>
                    {isDomainBlocked && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyDomain()}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-100/70 font-semibold cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy: {currentHost}</span>
                        </button>
                        <a
                          href={FIREBASE_AUTH_SETTINGS_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-700 text-white hover:bg-rose-800 font-semibold"
                        >
                          <span>Firebase Authorized Domains খুলুন</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={checkingConn || loading}
                onClick={() => void handleTestLiveConnection()}
                className="btn-3d btn-3d-glass inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Activity
                  className={`w-3.5 h-3.5 text-[#2563EB] ${checkingConn ? 'animate-pulse' : ''}`}
                />
                <span>{checkingConn ? 'Testing...' : 'Test Live'}</span>
              </button>
              <button
                type="button"
                disabled={signingInGoogle}
                onClick={() => void handleGoogleAdminSignIn()}
                className="btn-3d btn-3d-blue inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingInGoogle ? 'Signing in...' : 'Sign In with Google'}</span>
              </button>
            </div>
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
              smsRecords={cms.paymentSmsRecords || []}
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
