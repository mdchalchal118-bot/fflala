/**
 * ============================================================================
 * BANNERS & CARD IMAGE CONFIGURATION
 * Card and banner images come strictly from Firebase Firestore data.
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

export const CARD_BANNER_IMAGES = {
  hero: '',
  diamondTopup: '',
  levelUpPass: '',
  gloryBot: '',
  automationTool: '',
  securityTool: '',
  webKitTool: '',
  gamingTool: '',
  avatar: '',
  byId: {} as Record<string, string>,
};

export function resolveCardBanner(itemId: string, storedUrl?: string, fallbackUrl?: string): string {
  return CARD_BANNER_IMAGES.byId[itemId] || storedUrl || fallbackUrl || '';
}

export const BANNERS: BannerSlide[] = [];
export const SERVICES_BANNERS: BannerSlide[] = [];
