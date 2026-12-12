import type {
  BackgroundMusicConfig,
  BannerSettings,
  PaymentSettings,
  WebsitePublicSettings,
} from '../types';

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
  methods: [],
};
