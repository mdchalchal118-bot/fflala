/**
 * Banner & Card Media Helpers
 * All banners and card images are loaded strictly from Firebase Firestore.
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

export function resolveCardBanner(_itemId: string, storedUrl?: string, fallbackUrl?: string): string {
  return storedUrl || fallbackUrl || '';
}
