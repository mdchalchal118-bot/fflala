import { isSafeUrl } from './validation';

const DEFAULT_FAVICON_16 = '/favicon-16x16.png';
const DEFAULT_FAVICON_32 = '/favicon-32x32.png';
const DEFAULT_APPLE_TOUCH = '/apple-touch-icon.png';
const DEFAULT_MANIFEST = '/site.webmanifest';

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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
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
  if (lower.includes('.svg') || lower.includes('svg%2bxml')) return 'image/svg+xml';
  if (lower.includes('.webp')) return 'image/webp';
  return 'image/png';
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
    upsertLink('link[rel="apple-touch-icon"]', {
      rel: 'apple-touch-icon',
      sizes: '180x180',
      href: DEFAULT_APPLE_TOUCH,
    });
    upsertLink('link[rel="manifest"]', {
      rel: 'manifest',
      href: DEFAULT_MANIFEST,
    });
    if (activeManifestBlobUrl) {
      URL.revokeObjectURL(activeManifestBlobUrl);
      activeManifestBlobUrl = null;
    }
    return;
  }

  const mime = inferMimeType(logoUrl);
  // Set immediate fallback link URLs first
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
  upsertLink('link[rel="apple-touch-icon"]', {
    rel: 'apple-touch-icon',
    sizes: '180x180',
    href: logoUrl,
  });

  // Try generating exact 16x16, 32x32, 180x180, 192x192, 512x512 PNG icons via canvas
  try {
    const img = await loadImage(logoUrl);
    const png16 = renderSizedPngDataUrl(img, 16);
    const png32 = renderSizedPngDataUrl(img, 32);
    const png180 = renderSizedPngDataUrl(img, 180);
    const png192 = renderSizedPngDataUrl(img, 192);
    const png512 = renderSizedPngDataUrl(img, 512);

    if (png32) {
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
        background_color: '#F6F8FB',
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
    // Remote image lacked CORS headers for canvas export; direct logoUrl remains active on icon links.
  }
}
