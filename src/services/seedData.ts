import type {
  BackgroundMusicConfig,
  BannerSettings,
  PaymentMethodConfig,
  PaymentSettings,
  WebsitePublicSettings,
} from '../types';

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'bkash',
    name: 'bKash',
    accountNumber: '01700-000000',
    accountType: 'Personal (Send Money)',
    instructions: 'bKash-এ Send Money করে Transaction ID (TrxID) নিচের ঘরে দিয়ে সাবমিট করুন।',
    isEnabled: true,
  },
  {
    id: 'nagad',
    name: 'Nagad',
    accountNumber: '01800-000000',
    accountType: 'Personal (Send Money)',
    instructions: 'Nagad-এ Send Money করে Transaction ID (TrxID) নিচের ঘরে দিয়ে সাবমিট করুন।',
    isEnabled: false,
  },
  {
    id: 'rocket',
    name: 'Rocket',
    accountNumber: '01900-000000',
    accountType: 'Personal (Send Money)',
    instructions: 'Rocket-এ Send Money করে Transaction ID (TrxID) নিচের ঘরে দিয়ে সাবমিট করুন।',
    isEnabled: false,
  },
];

export const DEFAULT_BANNER_SETTINGS: BannerSettings = {
  mobileHeightPx: 210,
  desktopHeightPx: 340,
  widthMode: 'boxed',
  maxWidthPx: 1280,
  objectFit: 'smart',
  borderRadiusPx: 20,
  bannerSettingsVersion: 2,
};

export const DEFAULT_BACKGROUND_MUSIC: BackgroundMusicConfig = {
  enabled: false,
  audioUrl: '',
  fileName: '',
  volume: 45,
};

export const DEFAULT_PUBLIC_SETTINGS: WebsitePublicSettings = {
  id: 'public',
  siteName: 'FF LALA HUB',
  pageTitle: 'FF LALA HUB',
  siteLogoUrl: '',
  siteLogoStoragePath: '',
  faviconUrl: '',
  primaryAccentColor: '#12B83B',
  currency: 'BDT',
  appVersion: 2,
  bannerSettings: DEFAULT_BANNER_SETTINGS,
  tagline: '',
  heroTitle: '',
  heroSubtitle: '',
  heroCtaPrimary: '',
  heroCtaSecondary: '',
  heroImageUrl: '',
  aboutHeadline: '',
  aboutBio: '',
  aboutProfileImage: '',
  aboutSkills: [],
  aboutProjects: [],
  contactEmail: '',
  phoneNumber: '',
  whatsappUrl: '',
  telegramUrl: '',
  facebookUrl: '',
  githubUrl: '',
  discordUrl: '',
  youtubeUrl: '',
  footerNote: '',
  sliderAutoPlayMs: 4000,
  bottomNavItems: [
    { id: 'home', label: 'Home', to: '/', enabled: true },
    { id: 'services', label: 'Services', to: '/gaming-store', matchPrefix: '/gaming-store', enabled: true },
    { id: 'track', label: 'Track', to: '/track-order', matchPrefix: '/track-order', enabled: true },
    { id: 'contact', label: 'Contact', to: '/contact', matchPrefix: '/contact', enabled: true },
  ],
  announcementBar: {
    enabled: false,
    text: '',
  },
  maintenanceMode: {
    enabled: false,
    message: '',
  },
  backgroundMusic: DEFAULT_BACKGROUND_MUSIC,
  catalogInitialized: false,
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  id: 'payments',
  currency: 'BDT',
  methods: DEFAULT_PAYMENT_METHODS,
};

export function normalizePaymentSettings(
  raw?: Partial<PaymentSettings> | null
): PaymentSettings {
  if (!raw) {
    return {
      ...DEFAULT_PAYMENT_SETTINGS,
      methods: DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m })),
    };
  }
  const hasSavedMethods = Array.isArray(raw.methods) && raw.methods.length > 0;
  return {
    id: 'payments',
    currency: raw.currency || 'BDT',
    methods: hasSavedMethods
      ? raw.methods!.map((m) => ({ ...m }))
      : DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m })),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

