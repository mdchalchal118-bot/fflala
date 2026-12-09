/**
 * Centralized Theme & Style Configuration
 * Edit colors, typography, radii, and bottom-bar navigation items here or in src/index.css (:root).
 */

export interface BottomNavItem {
  id: string;
  label: string;
  to: string;
  matchPrefix?: string;
}

export const THEME_CONFIG = {
  brand: {
    primaryText: 'FF LALA',
    secondaryText: 'HUB',
    fullName: 'FF LALA HUB',
  },
  colors: {
    background: '#F3F6FB',
    surface: '#FFFFFF',
    surfaceSecondary: '#ECF1F8',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(15, 23, 42, 0.08)',
    accentGreen: '#12B83B',
    accentGreenHover: '#0F9D32',
    accentBlue: '#2563EB',
    accentCyan: '#0284C7',
    textPrimary: '#111827',
    textSecondary: '#4B5563',
    textMuted: '#6B7280',
  },
  typography: {
    bodyFont: '"Inter", system-ui, -apple-system, sans-serif',
    displayFont: '"Poppins", system-ui, -apple-system, sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  radii: {
    card: '18px',
    button: '12px',
    bottomNav: '20px',
  },
} as const;

export const BOTTOM_NAV_ITEMS: BottomNavItem[] = [
  { id: 'home', label: 'Home', to: '/' },
  { id: 'services', label: 'Services', to: '/gaming-store', matchPrefix: '/gaming-store' },
  { id: 'track', label: 'Track', to: '/track-order', matchPrefix: '/track-order' },
  { id: 'contact', label: 'Contact', to: '/contact', matchPrefix: '/contact' },
];
