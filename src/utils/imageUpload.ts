import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../firebase/config';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB before compression
const MAX_FIRESTORE_INLINE_CHARS = 140_000; // Strictly under 150,000 char Firestore rule cap
const FIREBASE_STORAGE_TIMEOUT_MS = 10_000;

export interface CompressedImageResult {
  url: string;
  sizeBytes: number;
  usedLocalDataUrl: boolean;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a valid image.'));
    img.src = src;
  });
}

function dataUrlToBlob(dataUrl: string, mimeType: string): Blob {
  const parts = dataUrl.split(',');
  const byteString = atob(parts[1] || '');
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i += 1) {
    bytes[i] = byteString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(id);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(id);
        reject(err);
      }
    );
  });
}

export async function compressAndUploadImage(
  file: File,
  options?: {
    maxWidth?: number;
    quality?: number;
    preserveAlphaPng?: boolean;
    onProgress?: (pct: number) => void;
  }
): Promise<CompressedImageResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const inferredMime =
    file.type.toLowerCase() ||
    (ext === 'svg'
      ? 'image/svg+xml'
      : ext === 'png'
      ? 'image/png'
      : ext === 'webp'
      ? 'image/webp'
      : ext === 'gif'
      ? 'image/gif'
      : ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : '');

  if (!ALLOWED_IMAGE_MIMES.has(inferredMime)) {
    throw new Error('Unsupported image type. Choose PNG, JPG, WebP, GIF, or SVG.');
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Image is larger than 15 MB. Choose a smaller image.');
  }

  const onProgress = options?.onProgress;
  onProgress?.(15);

  const rawDataUrl = await readAsDataUrl(file);
  onProgress?.(35);

  let uploadMime = inferredMime;
  let finalDataUrl = rawDataUrl;

  const compressRaster = (
    img: HTMLImageElement,
    maxWidth: number,
    quality: number,
    preferLosslessPng: boolean
  ) => {
    let targetW = img.naturalWidth || maxWidth;
    let targetH = img.naturalHeight || Math.round(maxWidth * 0.625);

    if (targetW > maxWidth) {
      const ratio = maxWidth / targetW;
      targetW = maxWidth;
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { mime: inferredMime, dataUrl: rawDataUrl };

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // WebP preserves full alpha transparency AND supports quality compression.
    // PNG ignores quality compression, so only keep PNG if specifically requested AND small enough.
    const outMime = preferLosslessPng ? 'image/png' : 'image/webp';
    const encoded = canvas.toDataURL(outMime, quality);
    if (encoded.startsWith(`data:${outMime}`)) {
      return { mime: outMime, dataUrl: encoded };
    }
    return { mime: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', quality) };
  };

  let loadedImg: HTMLImageElement | null = null;
  try {
    loadedImg = await loadHtmlImage(rawDataUrl);
  } catch {
    loadedImg = null;
  }

  const targetMaxWidth = options?.maxWidth ?? 1200;
  const alreadyCrispAndSmall =
    rawDataUrl.length <= MAX_FIRESTORE_INLINE_CHARS &&
    loadedImg !== null &&
    loadedImg.naturalWidth > 0 &&
    loadedImg.naturalWidth <= targetMaxWidth;

  if (
    loadedImg &&
    !alreadyCrispAndSmall &&
    inferredMime !== 'image/svg+xml' &&
    inferredMime !== 'image/gif'
  ) {
    const initial = compressRaster(
      loadedImg,
      targetMaxWidth,
      options?.quality ?? 0.9,
      Boolean(options?.preserveAlphaPng)
    );
    uploadMime = initial.mime;
    finalDataUrl = initial.dataUrl;
  }

  onProgress?.(60);

  // 1. Try Firebase Storage first when signed in as Google Admin (permanent CDN URL for Netlify & all devices)
  if (auth.currentUser) {
    try {
      const extOut =
        uploadMime === 'image/png'
          ? 'png'
          : uploadMime === 'image/webp'
          ? 'webp'
          : uploadMime === 'image/svg+xml'
          ? 'svg'
          : uploadMime === 'image/gif'
          ? 'gif'
          : 'jpg';
      const storageRef = ref(
        storage,
        `thumbnails/uploads/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extOut}`
      );
      const blob = dataUrlToBlob(finalDataUrl, uploadMime);
      await withTimeout(
        uploadBytes(storageRef, blob, { contentType: uploadMime }),
        FIREBASE_STORAGE_TIMEOUT_MS,
        'Firebase Storage upload timeout'
      );
      const url = await withTimeout(
        getDownloadURL(storageRef),
        FIREBASE_STORAGE_TIMEOUT_MS,
        'Firebase Storage URL timeout'
      );
      onProgress?.(100);
      return {
        url,
        sizeBytes: blob.size,
        usedLocalDataUrl: false,
      };
    } catch {
      // Fall through cleanly to portable Firestore-inline WebP compression below
    }
  }

  onProgress?.(75);

  // 2. Portable Firestore-safe compression: compress cleanly under Firestore's 150k char limit
  //    using lossy WebP (preserves alpha transparency for logos & shrinks size dramatically).
  //    Stored directly in Firestore so every visitor & Netlify deployment displays the exact image.
  if (finalDataUrl.length > MAX_FIRESTORE_INLINE_CHARS && loadedImg) {
    const passes = [
      { maxW: 1400, q: 0.78 },
      { maxW: 1280, q: 0.72 },
      { maxW: 1120, q: 0.68 },
      { maxW: 960, q: 0.66 },
      { maxW: 840, q: 0.62 },
      { maxW: 720, q: 0.56 },
      { maxW: 540, q: 0.5 },
      { maxW: 420, q: 0.44 },
      { maxW: 320, q: 0.38 },
      { maxW: 240, q: 0.32 },
      { maxW: 180, q: 0.26 },
      { maxW: 140, q: 0.22 },
    ];
    for (const pass of passes) {
      const next = compressRaster(loadedImg, pass.maxW, pass.q, false);
      uploadMime = next.mime;
      finalDataUrl = next.dataUrl;
      if (finalDataUrl.length <= MAX_FIRESTORE_INLINE_CHARS) break;
    }
  }

  if (finalDataUrl.length <= MAX_FIRESTORE_INLINE_CHARS) {
    onProgress?.(100);
    return {
      url: finalDataUrl,
      sizeBytes: Math.round(finalDataUrl.length * 0.75),
      usedLocalDataUrl: true,
    };
  }

  throw new Error(
    'ছবিটি অনেক বড় হওয়ায় Firebase-এ সেভ করা যায়নি। অনুগ্রহ করে ছোট সাইজের ছবি দিন অথবা সরাসরি https:// ইমেজ লিঙ্ক ব্যবহার করুন।'
  );
}
