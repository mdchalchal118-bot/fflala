import React, { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Gem,
  LayoutGrid,
  Mail,
  Megaphone,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { SecretAdminModal } from '../components/SecretAdminModal';
import { ADMIN_ACCESS_CONFIG } from '../config/adminConfig';
import { useAuth } from '../hooks/useAuth';
import { useCmsState } from '../hooks/useCmsState';
import { BOTTOM_NAV_ITEMS } from '../theme/themeConfig';
import type { WebsitePublicSettings } from '../types';

const NAV_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: LayoutGrid,
  services: Gem,
  track: Search,
  contact: Mail,
};

export function PublicLayout({
  children,
  settings,
}: {
  children: React.ReactNode;
  settings: WebsitePublicSettings;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { updateAvailable, triggerAppRefresh } = useCmsState();

  const tapTimestampsRef = useRef<number[]>([]);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const siteName = settings.siteName || 'FF LALA HUB';
  const siteLogoUrl = settings.siteLogoUrl;

  const navItems = (
    settings.bottomNavItems && settings.bottomNavItems.length > 0
      ? settings.bottomNavItems
      : BOTTOM_NAV_ITEMS.map((item) => ({
          id: item.id as 'home' | 'services' | 'track' | 'contact',
          label: item.label,
          to: item.to,
          matchPrefix: item.matchPrefix,
          enabled: true,
        }))
  ).filter((item) => item.enabled !== false);

  function handleBrandTap(e: React.MouseEvent) {
    const now = Date.now();
    const windowMs = ADMIN_ACCESS_CONFIG.secretTapWindowMs;
    const recent = tapTimestampsRef.current.filter((t) => now - t <= windowMs);
    recent.push(now);
    tapTimestampsRef.current = recent;

    if (recent.length >= ADMIN_ACCESS_CONFIG.secretTapCount) {
      e.preventDefault();
      tapTimestampsRef.current = [];
      if (isAdmin) {
        navigate('/admin');
      } else {
        setLoginModalOpen(true);
      }
    }
  }

  function isItemActive(id: string, to: string, matchPrefix?: string) {
    if (id === 'home') {
      return location.pathname === '/' || location.pathname.startsWith('/tools/');
    }
    if (matchPrefix) {
      return location.pathname.startsWith(matchPrefix);
    }
    return location.pathname === to;
  }

  const maintenanceEnabled = Boolean(settings.maintenanceMode?.enabled);
  const announcementEnabled = Boolean(
    settings.announcementBar?.enabled && settings.announcementBar.text?.trim()
  );

  return (
    <div className="min-h-screen flex flex-col text-[var(--theme-text-primary)] relative">
      {/* Fixed Clean Light Theme Backdrop */}
      <div className="theme-backdrop" aria-hidden="true" />

      {/* Fixed Blurred White Top Header */}
      <header className="fixed top-0 inset-x-0 z-40 h-14 sm:h-[60px] bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_4px_20px_-10px_rgba(17,24,39,0.09)]">
        <div className="max-w-7xl mx-auto h-full px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <Link
            to="/"
            onClick={handleBrandTap}
            className="inline-flex items-center hover:opacity-90 transition-opacity shrink-0 min-h-[44px] touch-manipulation select-none"
          >
            <BrandLogo siteName={siteName} logoUrl={siteLogoUrl} size="header" />
          </Link>

          <div className="flex items-center gap-2 min-w-0">
            {settings.tagline && (
              <span className="hidden md:inline-block text-xs font-medium text-[#6B7280] truncate">
                {settings.tagline}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area (scrolls smoothly between fixed header and bottom bar) */}
      <main className="flex-1 pt-[72px] sm:pt-[76px] pb-28 sm:pb-32">
        {/* Live New Update Banner */}
        {updateAvailable && (
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 mb-3">
            <div className="rounded-xl px-3.5 py-2 bg-[#111827] text-white text-xs sm:text-sm flex items-center justify-between gap-3 shadow-md">
              <span className="font-medium">New update available</span>
              <button
                type="button"
                onClick={() => void triggerAppRefresh()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#12B83B] hover:bg-[#0E9A31] text-white text-xs font-semibold shrink-0 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
          </div>
        )}

        {announcementEnabled && !maintenanceEnabled && (
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 mb-3">
            <div
              className="rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-white flex items-center gap-2.5 shadow-sm"
              style={{
                background:
                  'linear-gradient(135deg, var(--theme-accent-green), var(--theme-accent-blue))',
              }}
            >
              <Megaphone className="w-4 h-4 shrink-0" />
              <p className="leading-snug">{settings.announcementBar?.text}</p>
            </div>
          </div>
        )}

        {maintenanceEnabled ? (
          <div className="max-w-lg mx-auto px-4 py-16">
            <div className="cyber-card p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
                <Wrench className="w-7 h-7" />
              </div>
              <h1 className="font-display text-2xl font-bold text-[#111827]">
                Under Maintenance
              </h1>
              <p className="text-sm text-[#4B5563] leading-relaxed">
                {settings.maintenanceMode?.message ||
                  'We are performing scheduled maintenance. Please check back shortly.'}
              </p>
            </div>
          </div>
        ) : (
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        )}

        <footer className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 mt-10 pt-6 border-t border-slate-200/80">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <Link
              to="/"
              className="inline-flex items-center hover:opacity-90 transition-opacity"
            >
              <BrandLogo siteName={siteName} logoUrl={siteLogoUrl} size="footer" />
            </Link>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              {settings.footerNote?.trim() ||
                `© ${new Date().getFullYear()} ${siteName} — Official Tools & Services`}
            </p>
          </div>
        </footer>
      </main>

      {/* Fixed Light Glass Bottom Navigation Bar */}
      {!maintenanceEnabled && navItems.length > 0 && (
        <nav
          aria-label="Bottom Navigation"
          className="fixed bottom-3 sm:bottom-4 inset-x-0 z-50 px-3 sm:px-4 pb-[env(safe-area-inset-bottom)] pointer-events-none"
        >
          <div className="max-w-md mx-auto bottom-nav-glass p-1.5 pointer-events-auto">
            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
            >
              {navItems.map((item) => {
                const Icon = NAV_ICONS[item.id] || LayoutGrid;
                const active = isItemActive(item.id, item.to, item.matchPrefix);

                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[14px] transition-colors select-none touch-manipulation min-h-[44px]"
                  >
                    {active && (
                      <motion.span
                        layoutId="bottom-nav-active"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-[14px] border"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--theme-accent-green) 11%, transparent)',
                          borderColor:
                            'color-mix(in srgb, var(--theme-accent-green) 28%, transparent)',
                        }}
                      />
                    )}
                    <Icon
                      className={`relative z-10 w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform duration-200 ${
                        active ? 'scale-110' : 'text-[#4B5563]'
                      }`}
                    />
                    <span
                      className={`relative z-10 text-[11px] font-medium leading-none tracking-[0.01em] whitespace-nowrap truncate max-w-full ${
                        active ? 'text-[#111827] font-semibold' : 'text-[#4B5563]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      )}

      {/* Secret 5-Tap Admin Passcode Modal */}
      <SecretAdminModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
      />
    </div>
  );
}
