export type ToolStatus = 'PUBLIC' | 'DRAFT' | 'PRIVATE';

export type FileVisibility = 'PUBLIC' | 'PRIVATE';

export type AllowedFileExtension =
  | 'zip'
  | 'py'
  | 'js'
  | 'html'
  | 'css'
  | 'apk'
  | 'pdf'
  | 'txt'
  | 'json';

export type TopupProductType =
  | 'DIAMOND_TOPUP'
  | 'WEEKLY_MEMBERSHIP'
  | 'MONTHLY_MEMBERSHIP'
  | 'CUSTOM';

export type OrderType = 'FREE_FIRE_TOPUP' | 'GUILD_GLORY_BOT' | 'TOOL_ACCESS';

export type PricingMode = 'free' | 'paid';

export type PaymentSmsProvider = 'bKash' | 'Nagad' | 'Rocket' | 'Other';

export type OrderStatus =
  | 'Pending'
  | 'Payment Review'
  | 'Confirmed'
  | 'Processing'
  | 'Completed'
  | 'Cancelled';

export type BannerMediaType = 'image' | 'video';

export type BannerWidthMode = 'full' | 'boxed';

export type BannerObjectFit = 'smart' | 'cover' | 'contain' | 'fill';

export interface BannerSettings {
  mobileHeightPx: number;
  desktopHeightPx: number;
  widthMode: BannerWidthMode;
  maxWidthPx: number;
  objectFit: BannerObjectFit;
  borderRadiusPx: number;
  bannerSettingsVersion?: number;
}

export interface BackgroundMusicConfig {
  enabled: boolean;
  audioUrl: string;
  fileName?: string;
  volume: number;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  createdAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Tool {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  features?: string[];
  installInstructions?: string;
  categoryId: string;
  categoryName: string;
  version: string;
  releaseDate: string;
  fileSize?: string;
  fileFormat?: string;
  thumbnailUrl?: string;
  screenshots?: string[];
  downloadFileId?: string;
  downloadUrl?: string;
  downloadLink?: string;
  videoLink?: string;
  sourceCodeUrl?: string;
  badgeText?: string;
  buttonText?: string;
  detailsLink?: string;
  pricingMode?: PricingMode;
  price?: number;
  currency?: string;
  sortOrder?: number;
  inStock?: boolean;
  status: ToolStatus;
  isPublished: boolean;
  downloadCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ManagedFile {
  id: string;
  fileName: string;
  extension: AllowedFileExtension;
  mimeType: string;
  sizeBytes: number;
  sizeLabel: string;
  version: string;
  visibility: FileVisibility;
  storageType: 'firebase_storage' | 'inline_text' | 'external_url';
  storagePath?: string;
  downloadUrl?: string;
  inlineContent?: string;
  toolId?: string;
  uploadedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TopupProduct {
  id: string;
  name: string;
  productType: TopupProductType;
  serviceCategoryId?: string;
  diamondAmount?: number;
  bonusText?: string;
  description: string;
  pricingMode?: PricingMode;
  price: number;
  oldPrice?: number;
  discountBadge?: string;
  buttonText?: string;
  purchaseLink?: string;
  currency: string;
  imageUrl?: string;
  isEnabled: boolean;
  inStock: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GloryPackage {
  id: string;
  name: string;
  serviceCategoryId?: string;
  gloryTarget: string;
  estimatedTime: string;
  description: string;
  features?: string[];
  requirements?: string;
  pricingMode?: PricingMode;
  price: number;
  oldPrice?: number;
  discountBadge?: string;
  buttonText?: string;
  purchaseLink?: string;
  currency: string;
  imageUrl?: string;
  isEnabled: boolean;
  inStock: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ServiceCategoryCard {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  fromPriceText?: string;
  badgeText?: string;
  imageUrl: string;
  buttonText?: string;
  detailsLink?: string;
  kind: 'topup' | 'glory' | 'custom';
  accent?: 'green' | 'blue';
  sortOrder: number;
  isPublished: boolean;
  inStock: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BannerSlideItem {
  id: string;
  mediaType?: BannerMediaType;
  image: string;
  videoUrl?: string;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  link?: string;
  brightness?: number;
  overlayOpacity?: number;
  fitMode?: BannerObjectFit;
  page: 'home' | 'services' | 'both';
  active: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BottomNavTabConfig {
  id: 'home' | 'services' | 'track' | 'contact';
  label: string;
  to: string;
  matchPrefix?: string;
  enabled: boolean;
}

export interface AnnouncementBarConfig {
  enabled: boolean;
  text: string;
}

export interface MaintenanceModeConfig {
  enabled: boolean;
  message: string;
}

export interface Order {
  id: string;
  orderCode: string;
  orderType: OrderType;
  productId: string;
  productName: string;
  amount: number;
  currency: string;
  customerName: string;
  gameUidOrGuildId: string;
  guildDetails?: string;
  contactInfo: string;
  paymentMethod: string;
  paymentReference: string;
  paymentClaimHash?: string;
  paymentVerified?: boolean;
  verifiedBy?: 'auto_sms' | 'admin' | 'free_claim';
  matchedSmsId?: string;
  customerNotes?: string;
  internalNotes?: string;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTracker {
  orderCode: string;
  orderId: string;
  orderType: OrderType;
  productName: string;
  amount: number;
  currency: string;
  status: OrderStatus;
  publicNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentSmsRecord {
  id: string;
  provider: PaymentSmsProvider;
  trxId: string;
  amount: number;
  senderNumber?: string;
  rawMessage?: string;
  receivedAt?: string;
  claimHash: string;
  status: 'unmatched' | 'matched' | 'ignored';
  matchedOrderId?: string;
  matchedOrderCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentSmsClaim {
  claimHash: string;
  provider: PaymentSmsProvider;
  amount: number;
  status: 'available' | 'claimed';
  claimedOrderCode?: string;
  claimedOrderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentMethodConfig {
  id: string;
  name: string;
  accountNumber: string;
  accountType: string;
  instructions: string;
  isEnabled: boolean;
}

export type SecurePayApiMode = 'official' | 'v1' | 'checkout_v2';

export interface SecurePayPublicConfig {
  enabled: boolean;
  configured: boolean;
  baseUrl: string;
  apiMode: SecurePayApiMode;
  brandName: string;
  domain: string;
  currency: string;
  instructions: string;
  updatedAt?: string;
}

export interface SecurePaySecretConfig {
  id: 'securepay_secret';
  apiKey: string;
  baseUrl: string;
  apiMode: SecurePayApiMode;
  enabled: boolean;
  updatedAt?: unknown;
}

export interface PaymentSettings {
  id: 'payments';
  currency: string;
  methods: PaymentMethodConfig[];
  securePay?: SecurePayPublicConfig;
  updatedAt?: unknown;
}

export interface AboutProjectItem {
  title: string;
  summary: string;
  stack: string;
}

export interface WebsitePublicSettings {
  id: 'public';
  siteName: string;
  pageTitle?: string;
  siteLogoUrl?: string;
  siteLogoStoragePath?: string;
  faviconUrl?: string;
  primaryAccentColor?: string;
  currency?: string;
  appVersion?: number;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaPrimary: string;
  heroCtaSecondary: string;
  heroImageUrl: string;
  aboutHeadline: string;
  aboutBio: string;
  aboutProfileImage: string;
  aboutSkills: string[];
  aboutProjects: AboutProjectItem[];
  contactEmail: string;
  phoneNumber?: string;
  whatsappUrl: string;
  telegramUrl: string;
  facebookUrl?: string;
  githubUrl: string;
  discordUrl: string;
  youtubeUrl: string;
  footerNote: string;
  sliderAutoPlayMs?: number;
  bannerSettings?: BannerSettings;
  bottomNavItems?: BottomNavTabConfig[];
  announcementBar?: AnnouncementBarConfig;
  maintenanceMode?: MaintenanceModeConfig;
  backgroundMusic?: BackgroundMusicConfig;
  catalogInitialized?: boolean;
  updatedAt?: unknown;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'unread' | 'read' | 'replied';
  createdAt?: unknown;
}

export interface AdminNotification {
  id: string;
  title: string;
  message: string;
  type: 'order' | 'contact' | 'system';
  isRead: boolean;
  relatedId?: string;
  createdAt?: unknown;
}

export interface ActivityLogEntry {
  id: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface CmsStateSnapshot {
  settings: WebsitePublicSettings;
  paymentSettings: PaymentSettings;
  banners: BannerSlideItem[];
  categories: Category[];
  tools: Tool[];
  files: ManagedFile[];
  serviceCategories: ServiceCategoryCard[];
  topupProducts: TopupProduct[];
  gloryPackages: GloryPackage[];
  orders?: Order[];
  orderTrackers?: Record<string, OrderTracker>;
  paymentSmsRecords?: PaymentSmsRecord[];
  messages?: ContactMessage[];
  notifications?: AdminNotification[];
  activityLog?: ActivityLogEntry[];
}
