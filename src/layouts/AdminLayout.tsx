import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Gem,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Music,
  PackageCheck,
  Settings,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';

export type AdminSection =
  | 'overview'
  | 'site'
  | 'banners'
  | 'music'
  | 'cards'
  | 'services'
  | 'orders'
  | 'contact'
  | 'security';

const MENU_ITEMS: {
  id: AdminSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'site', label: 'Site Settings', shortLabel: 'Site', icon: Settings },
  { id: 'banners', label: 'Banners / Slider', shortLabel: 'Banners', icon: ImageIcon },
  { id: 'music', label: 'ব্যাকগ্রাউন্ড মিউজিক', shortLabel: 'Music', icon: Music },
  { id: 'cards', label: 'Tools & Cards', shortLabel: 'Tools', icon: Layers },
  { id: 'services', label: 'Services & Packages', shortLabel: 'Services', icon: Gem },
  { id: 'orders', label: 'Orders / Track', shortLabel: 'Orders', icon: PackageCheck },
  { id: 'contact', label: 'Contact & Links', shortLabel: 'Contact', icon: MessageSquare },
  { id: 'security', label: 'Security', shortLabel: 'Security', icon: Lock },
];

const MOBILE_QUICK_TABS: AdminSection[] = ['overview', 'banners', 'cards', 'services', 'orders'];

export function AdminLayout({
  activeSection,
  onSelectSection,
  unreadCount,
  adminLabel,
  siteName = 'FF LALA HUB',
  siteLogoUrl,
  isLocalFallback = false,
  firestoreLive = false,
  needsGoogleWriteAuth = false,
  onSignOut,
  children,
}: {
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  unreadCount: number;
  adminLabel: string;
  siteName?: string;
  siteLogoUrl?: string;
  isLocalFallback?: boolean;
  firestoreLive?: boolean;
  needsGoogleWriteAuth?: boolean;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeLabel =
    MENU_ITEMS.find((m) => m.id === activeSection)?.label || 'Admin Panel';

  const navList = (
    <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
      {MENU_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectSection(item.id);
              setDrawerOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all text-left cursor-pointer ${
              active
                ? 'bg-[#12B83B]/12 text-[#111827] border border-[#12B83B]/30 shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827] hover:bg-slate-100 border border-transparent'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#12B83B]' : 'text-[#6B7280]'}`} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  const showOfflineBanner = !firestoreLive && isLocalFallback;
  const showWriteAuthNotice = firestoreLive && needsGoogleWriteAuth;

  return (
    <div className="min-h-screen bg-[#F3F6FB] text-[#111827] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <Link to="/" className="inline-flex items-center">
            <BrandLogo siteName={siteName} logoUrl={siteLogoUrl} size="admin" />
          </Link>
        </div>
        {navList}
        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <p className="text-[11px] font-medium text-[#6B7280] truncate" title={adminLabel}>
            Signed in: <span className="text-[#111827] font-semibold">{adminLabel}</span>
          </p>
          <Link
            to="/"
            className="w-full inline-flex items-center justify-center gap-2 px-3 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#111827] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Exit Admin</span>
          </Link>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 min-h-[42px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col h-full shadow-2xl"
            >
              <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200">
                <BrandLogo siteName={siteName} logoUrl={siteLogoUrl} size="admin" />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close admin menu"
                  className="p-2 rounded-xl text-[#4B5563] hover:text-[#111827] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {navList}
              <div className="p-4 border-t border-slate-200 space-y-2.5">
                <p className="text-xs text-[#4B5563] truncate">{adminLabel}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/"
                    onClick={() => setDrawerOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#111827]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Exit</span>
                  </Link>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 sm:h-16 px-3 sm:px-6 bg-white/92 backdrop-blur-md border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-[#111827]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#6B7280] hidden sm:inline">Admin</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-bold text-[#111827] truncate">
                {activeLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectSection('overview')}
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#4B5563] hover:text-[#111827] tabular-nums"
              title="Notifications"
            >
              <Bell className="w-3.5 h-3.5 text-[#12B83B]" />
              <span>{unreadCount}</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-[#111827] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Exit Admin</span>
            </Link>
            <button
              type="button"
              onClick={onSignOut}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {showOfflineBanner && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Firebase লাইভ সংযোগ পরীক্ষা করা হচ্ছে। সংযোগ আটকে থাকলে নিচের "Test Live" বাটনে ক্লিক করুন অথবা ইন্টারনেট সংযোগ যাচাই করুন।
            </span>
          </div>
        )}

        {showWriteAuthNotice && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Firebase লাইভ ডেটাবেজ অটো-কানেক্টেড আছে (রিড-অনলি)। কার্ড, লিংক বা সেটিংস সেভ করতে নিচে "Sign In with Google" করুন।
            </span>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Fixed Mobile Bottom Bar for Quick Admin Navigation */}
      <nav
        aria-label="Admin mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1">
          {MOBILE_QUICK_TABS.map((id) => {
            const item = MENU_ITEMS.find((m) => m.id === id)!;
            const Icon = item.icon;
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSection(id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#12B83B] bg-[#12B83B]/10' : 'text-[#4B5563]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
