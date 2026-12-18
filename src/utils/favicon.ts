import { isSafeUrl, isValidHttpUrl } from './validation';

const DEFAULT_FAVICON_16 = '/favicon-16x16.png';
const DEFAULT_FAVICON_32 = '/favicon-32x32.png';
const DEFAULT_ICON_192 = '/icon-192x192.png';
const DEFAULT_APPLE_TOUCH = '/apple-touch-icon.png';
const DEFAULT_MANIFEST = '/site.webmanifest';
const DEFAULT_OG_IMAGE = 'https://fflala.top/icon-512x512.png';

let activeManifestBlobUrl: string | null = null;

function upsertLink(
  selector: string,
  attrs: Record<string, string>,
  removeTypeIfNotPng = false
) {
  let link = document.querySelector<HTMLLinkElement>(selector);
  if (!link) {
    link = document.createElement('link');
    document.head.appendChild(link);
  }
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'type' && removeTypeIfNotPng && !value) {
      link?.removeAttribute('type');
    } else {
      link?.setAttribute(key, value);
    }
  });
}

function upsertMeta(selector: string, attrName: 'property' | 'name', attrVal: string, content: string) {
  let meta = document.querySelector<HTMLMetaElement>(selector);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute(attrName, attrVal);
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

function loadImage(src: string, useCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (img.naturalWidth > 0) {
        resolve(img);
      } else {
        reject(new Error('Loaded image has zero width'));
      }
    };
    img.onerror = () => reject(new Error('Failed to load logo for favicon'));
    img.src = src;
  });
}

function renderSizedPngDataUrl(img: HTMLImageElement, size: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, size, size);
  const w = img.naturalWidth || size;
  const h = img.naturalHeight || size;
  const scale = Math.min(size / w, size / h);
  const dw = w * scale;
  const dh = h * scale;
  const dx = (size - dw) / 2;
  const dy = (size - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
  return canvas.toDataURL('image/png');
}

function inferMimeType(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('.svg') || lower.includes('image/svg+xml') || lower.includes('svg%2bxml')) {
    return 'image/svg+xml';
  }
  if (lower.includes('.webp') || lower.includes('image/webp')) return 'image/webp';
  if (lower.includes('.jpg') || lower.includes('.jpeg') || lower.includes('image/jpeg')) {
    return 'image/jpeg';
  }
  if (lower.includes('.ico') || lower.includes('image/x-icon')) return 'image/x-icon';
  return 'image/png';
}

function applyDefaultIcons() {
  upsertLink('link[rel="icon"]:not([sizes])', {
    rel: 'icon',
    href: DEFAULT_FAVICON_32,
  });
  upsertLink('link[rel="icon"][sizes="32x32"]', {
    rel: 'icon',
    type: 'image/png',
    sizes: '32x32',
    href: DEFAULT_FAVICON_32,
  });
  upsertLink('link[rel="icon"][sizes="16x16"]', {
    rel: 'icon',
    type: 'image/png',
    sizes: '16x16',
    href: DEFAULT_FAVICON_16,
  });
  upsertLink('link[rel="icon"][sizes="192x192"]', {
    rel: 'icon',
    type: 'image/png',
    sizes: '192x192',
    href: DEFAULT_ICON_192,
  });
  upsertLink('link[rel="apple-touch-icon"]', {
    rel: 'apple-touch-icon',
    sizes: '180x180',
    href: DEFAULT_APPLE_TOUCH,
  });
  upsertLink('link[rel="manifest"]', {
    rel: 'manifest',
    href: DEFAULT_MANIFEST,
  });
  upsertMeta('meta[property="og:image"]', 'property', 'og:image', DEFAULT_OG_IMAGE);
  upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', DEFAULT_OG_IMAGE);
  if (activeManifestBlobUrl) {
    URL.revokeObjectURL(activeManifestBlobUrl);
    activeManifestBlobUrl = null;
  }
}

const DEFAULT_SEO_TITLE = 'FF LALA HUB (fflala.top) | Official Website, Tools & Updates';

export async function applyDynamicFavicon(logoUrl?: string, siteName?: string): Promise<void> {
  if (siteName && siteName.trim()) {
    const trimmed = siteName.trim();
    const upper = trimmed.toUpperCase();
    if (upper === 'LALA DIGITAL' || upper === 'FF LALA HUB') {
      document.title = DEFAULT_SEO_TITLE;
    } else {
      document.title = trimmed;
    }
  } else {
    document.title = DEFAULT_SEO_TITLE;
  }

  if (!logoUrl || !isSafeUrl(logoUrl)) {
    applyDefaultIcons();
    return;
  }

  const mime = inferMimeType(logoUrl);

  // Sync social share image if it is a public HTTP(S) URL
  if (isValidHttpUrl(logoUrl)) {
    upsertMeta('meta[property="og:image"]', 'property', 'og:image', logoUrl);
    upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', logoUrl);
  } else {
    upsertMeta('meta[property="og:image"]', 'property', 'og:image', DEFAULT_OG_IMAGE);
    upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', DEFAULT_OG_IMAGE);
  }

  // Set immediate icon URLs first
  upsertLink('link[rel="icon"]:not([sizes])', {
    rel: 'icon',
    type: mime,
    href: logoUrl,
  });
  upsertLink('link[rel="icon"][sizes="32x32"]', {
    rel: 'icon',
    type: mime,
    sizes: '32x32',
    href: logoUrl,
  });
  upsertLink('link[rel="icon"][sizes="16x16"]', {
    rel: 'icon',
    type: mime,
    sizes: '16x16',
    href: logoUrl,
  });
  upsertLink('link[rel="icon"][sizes="192x192"]', {
    rel: 'icon',
    type: mime,
    sizes: '192x192',
    href: logoUrl,
  });
  upsertLink('link[rel="apple-touch-icon"]', {
    rel: 'apple-touch-icon',
    sizes: '180x180',
    href: logoUrl,
  });

  // Try generating exact 16x16, 32x32, 180x180, 192x192, 512x512 PNG icons via canvas
  try {
    const img = await loadImage(logoUrl, true);
    const png16 = renderSizedPngDataUrl(img, 16);
    const png32 = renderSizedPngDataUrl(img, 32);
    const png180 = renderSizedPngDataUrl(img, 180);
    const png192 = renderSizedPngDataUrl(img, 192);
    const png512 = renderSizedPngDataUrl(img, 512);

    if (png32) {
      upsertLink('link[rel="icon"]:not([sizes])', {
        rel: 'icon',
        type: 'image/png',
        href: png32,
      });
      upsertLink('link[rel="icon"][sizes="32x32"]', {
        rel: 'icon',
        type: 'image/png',
        sizes: '32x32',
        href: png32,
      });
    }
    if (png16) {
      upsertLink('link[rel="icon"][sizes="16x16"]', {
        rel: 'icon',
        type: 'image/png',
        sizes: '16x16',
        href: png16,
      });
    }
    if (png192) {
      upsertLink('link[rel="icon"][sizes="192x192"]', {
        rel: 'icon',
        type: 'image/png',
        sizes: '192x192',
        href: png192,
      });
    }
    if (png180) {
      upsertLink('link[rel="apple-touch-icon"]', {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: png180,
      });
    }
    if (png192 && png512) {
      const resolvedTitle =
        siteName?.trim().toUpperCase() === 'LALA DIGITAL'
          ? 'FF LALA HUB'
          : siteName?.trim() || 'FF LALA HUB';
      const manifestPayload = {
        name: resolvedTitle,
        short_name: resolvedTitle,
        description: 'Digital tools, scripts, and verified Free Fire gaming services.',
        icons: [
          { src: png192, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: png512, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
        theme_color: '#FFFFFF',
        background_color: '#F3F6FB',
        display: 'standalone',
      };
      const blob = new Blob([JSON.stringify(manifestPayload)], {
        type: 'application/manifest+json',
      });
      if (activeManifestBlobUrl) URL.revokeObjectURL(activeManifestBlobUrl);
      activeManifestBlobUrl = URL.createObjectURL(blob);
      upsertLink('link[rel="manifest"]', {
        rel: 'manifest',
        href: activeManifestBlobUrl,
      });
    }
  } catch {
    // Verify if the image actually loads without CORS; if it is completely broken, restore default favicons.
    try {
      await loadImage(logoUrl, false);
    } catch {
      applyDefaultIcons();
    }
  }
}
