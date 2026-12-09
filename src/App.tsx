import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BackgroundMusicPlayer } from './components/BackgroundMusicPlayer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { AuthProvider } from './hooks/useAuth';
import { CmsProvider, useCmsState } from './hooks/useCmsState';
import { PublicLayout } from './layouts/PublicLayout';
import { applyDynamicFavicon } from './utils/favicon';
import { applyDynamicAccentTheme } from './utils/themeVars';

const HomePage = React.lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const ToolDetailsPage = React.lazy(() =>
  import('./pages/ToolDetailsPage').then((m) => ({ default: m.ToolDetailsPage }))
);
const GamingStorePage = React.lazy(() =>
  import('./pages/GamingStorePage').then((m) => ({ default: m.GamingStorePage }))
);
const FreeFireShopPage = React.lazy(() =>
  import('./pages/FreeFireShopPage').then((m) => ({ default: m.FreeFireShopPage }))
);
const GuildGloryShopPage = React.lazy(() =>
  import('./pages/GuildGloryShopPage').then((m) => ({ default: m.GuildGloryShopPage }))
);
const OrderTrackingPage = React.lazy(() =>
  import('./pages/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage }))
);
const ContactPage = React.lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const AdminLoginPage = React.lazy(() =>
  import('./pages/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminDashboardPage = React.lazy(() =>
  import('./admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-[#F3F6FB] text-sm text-[#4B5563]">
      Loading view...
    </div>
  );
}

function PublicShell({ children }: { children: React.ReactNode }) {
  const { cms } = useCmsState();
  return <PublicLayout settings={cms.settings}>{children}</PublicLayout>;
}

function ThemeAndMetaSync() {
  const { cms } = useCmsState();
  const { settings } = cms;

  useEffect(() => {
    applyDynamicAccentTheme(settings.primaryAccentColor);
    const iconUrl = settings.faviconUrl || settings.siteLogoUrl;
    const title = settings.pageTitle || settings.siteName;
    void applyDynamicFavicon(iconUrl, title);
  }, [
    settings.primaryAccentColor,
    settings.faviconUrl,
    settings.siteLogoUrl,
    settings.pageTitle,
    settings.siteName,
  ]);

  return null;
}

function VisitorMusicGate() {
  const location = useLocation();
  const { cms } = useCmsState();
  if (location.pathname.startsWith('/admin')) {
    return null;
  }
  return <BackgroundMusicPlayer config={cms.settings.backgroundMusic} />;
}

export default function App() {
  useEffect(() => {
    try {
      const legacyKeys = [
        'lala_hub_cms_fallback_v1',
        'lala_voice_enabled_v1',
        'lala_voice_lang_v1',
        'lala_voice_speed_v1',
        'lala_voice_prompt_seen_v1',
      ];
      for (const key of legacyKeys) {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <CmsProvider>
          <ToastProvider>
            <ThemeAndMetaSync />
            <BrowserRouter>
              <VisitorMusicGate />
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route
                    path="/"
                    element={
                      <PublicShell>
                        <HomePage />
                      </PublicShell>
                    }
                  />
                  <Route
                    path="/tools/:toolId"
                    element={
                      <PublicShell>
                        <ToolDetailsPage />
                      </PublicShell>
                    }
                  />
                  <Route
                    path="/gaming-store"
                    element={
                      <PublicShell>
                        <GamingStorePage />
                      </PublicShell>
                    }
                  />
                  <Route
                    path="/gaming-store/free-fire-topup"
                    element={
                      <PublicShell>
                        <FreeFireShopPage />
                      </PublicShell>
                    }
                  />
                  <Route
                    path="/gaming-store/guild-glory"
                    element={
                      <PublicShell>
                        <GuildGloryShopPage />
                      </PublicShell>
                    }
                  />
                  <Route
                    path="/track-order"
                    element={
                      <PublicShell>
                        <OrderTrackingPage />
                      </PublicShell>
                    }
                  />
                  <Route
                    path="/contact"
                    element={
                      <PublicShell>
                        <ContactPage />
                      </PublicShell>
                    }
                  />
                  <Route path="/admin/login" element={<AdminLoginPage />} />
                  <Route path="/admin" element={<AdminDashboardPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </ToastProvider>
        </CmsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
