/**
 * ============================================================================
 * BANNERS & CARD IMAGE CONFIGURATION
 * Edit slide items or replace any banner/card image URL here.
 * Leave a page's banner array empty ([]) to hide its slider with zero gap.
 * ============================================================================
 */

export interface BannerSlide {
  mediaType?: 'image' | 'video';
  image?: string;
  videoUrl?: string;
  title?: string;
  subtitle?: string;
  link?: string;
  buttonText?: string;
}

/**
 * All card thumbnail/banner URLs in one place.
 * Replace any URL below (or add an item ID inside `byId`) to change card banners.
 */
export const CARD_BANNER_IMAGES = {
  hero: '/src/assets/images/hero_marketplace_showcase_1796479334044.jpg',
  diamondTopup: '/src/assets/images/shop_freefire_diamonds_1796479333042.jpg',
  levelUpPass: '/src/assets/images/hero_marketplace_showcase_1796479334044.jpg',
  gloryBot: '/src/assets/images/shop_guild_glory_1796479333273.jpg',
  automationTool: '/src/assets/images/tool_automation_suite_1796479334232.jpg',
  securityTool: '/src/assets/images/tool_security_kit_1796479334632.jpg',
  webKitTool: '/src/assets/images/hero_marketplace_showcase_1796479334044.jpg',
  gamingTool: '/src/assets/images/shop_guild_glory_1796479333273.jpg',
  avatar: '/src/assets/images/creator_profile_avatar_1796479334664.jpg',
  /**
   * Optional per-card ID override map (e.g. 'tool-taskflow-cli': 'https://...').
   */
  byId: {} as Record<string, string>,
};

export function resolveCardBanner(itemId: string, storedUrl?: string, fallbackUrl?: string): string {
  return CARD_BANNER_IMAGES.byId[itemId] || storedUrl || fallbackUrl || CARD_BANNER_IMAGES.hero;
}

/**
 * Home Page Hero Banner Slider (3 sample slides).
 * Set to [] to completely hide the slider on the Home page.
 */
export const BANNERS: BannerSlide[] = [
  {
    image: CARD_BANNER_IMAGES.hero,
    title: 'Digital Tools & Utilities',
    subtitle: 'Clean automation scripts, integrity tools, and creator kits ready to download.',
    link: '/tools/tool-taskflow-cli',
    buttonText: 'Explore Tools',
  },
  {
    image: CARD_BANNER_IMAGES.diamondTopup,
    title: 'Instant Free Fire Top-Up',
    subtitle: 'Fast UID diamonds, Weekly & Monthly Memberships, and Level Up Pass.',
    link: '/gaming-store?service=diamond',
    buttonText: 'View Packages',
  },
  {
    image: CARD_BANNER_IMAGES.gloryBot,
    title: 'Guild Glory Bot Packages',
    subtitle: 'Automated clan glory progression using only your Guild ID—safe and tracked.',
    link: '/gaming-store?service=glory-bot',
    buttonText: 'Open Glory Bot',
  },
];

/**
 * Services Page Hero Banner Slider (separate configurable array).
 * Set to [] to hide the slider on the Services page.
 */
export const SERVICES_BANNERS: BannerSlide[] = [
  {
    image: CARD_BANNER_IMAGES.diamondTopup,
    title: 'Diamond Top-Up & Memberships',
    subtitle: 'Instant UID delivery for diamond bundles, Weekly, and Monthly passes.',
    link: '/gaming-store?service=diamond',
    buttonText: 'View Diamonds',
  },
  {
    image: CARD_BANNER_IMAGES.levelUpPass,
    title: 'Level Up Milestone Pass',
    subtitle: 'Unlock rank-based bonus diamond rewards directly on your player UID.',
    link: '/gaming-store?service=level-up',
    buttonText: 'Level Up Pass',
  },
  {
    image: CARD_BANNER_IMAGES.gloryBot,
    title: 'Automated Guild Glory Bot',
    subtitle: 'Scheduled +10,000 to +50,000 Guild Glory packs with live status lookup.',
    link: '/gaming-store?service=glory-bot',
    buttonText: 'Glory Packages',
  },
];
