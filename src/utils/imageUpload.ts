import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../firebase/config';
import { uploadImagePayloadToServer } from '../services/cmsService';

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

  const compressRaster = (img: HTMLImageElement, maxWidth: number, quality: number) => {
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

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const outMime = options?.preserveAlphaPng ? 'image/png' : 'image/webp';
    const encoded = canvas.toDataURL(outMime, quality);
    if (encoded.startsWith(`data:${outMime}`)) {
      return { mime: outMime, dataUrl: encoded };
    }
    return { mime: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', quality) };
  };

  let loadedImg: HTMLImageElement | null = null;
  if (inferredMime !== 'image/svg+xml' && inferredMime !== 'image/gif') {
    loadedImg = await loadHtmlImage(rawDataUrl);
    const initial = compressRaster(
      loadedImg,
      options?.maxWidth ?? 1200,
      options?.quality ?? 0.84
    );
    uploadMime = initial.mime;
    finalDataUrl = initial.dataUrl;
  }

  onProgress?.(60);

  // 1. Prefer Firebase Storage when Firebase Admin is signed in (works on Netlify & preview)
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
      const storageRef = ref(storage, `thumbnails/uploads/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extOut}`);
      const blob = dataUrlToBlob(finalDataUrl, uploadMime);
      await uploadBytes(storageRef, blob, { contentType: uploadMime });
      const url = await getDownloadURL(storageRef);
      onProgress?.(100);
      return {
        url,
        sizeBytes: blob.size,
        usedLocalDataUrl: false,
      };
    } catch {
      // Fall through to local Express endpoint or inline compressed fallback
    }
  }

  onProgress?.(75);

  // 2. Portable Firestore-safe fallback: adaptively compress under Firestore's 150k char limit
  //    so images work across ALL devices and static hosts (Netlify) even if Firebase Storage is unavailable.
  if (loadedImg && finalDataUrl.length > MAX_FIRESTORE_INLINE_CHARS) {
    const passes = [
      { maxW: 960, q: 0.72 },
      { maxW: 720, q: 0.62 },
      { maxW: 540, q: 0.52 },
      { maxW: 420, q: 0.45 },
      { maxW: 320, q: 0.36 },
      { maxW: 240, q: 0.3 },
    ];
    for (const pass of passes) {
      const next = compressRaster(loadedImg, pass.maxW, pass.q);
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

  // 3. Last-resort fallback to local Express endpoint (only works when Node server is running)
  const uploaded = await uploadImagePayloadToServer({
    mimeType: uploadMime,
    dataBase64: finalDataUrl,
  });
  onProgress?.(100);
  return {
    url: uploaded.url,
    sizeBytes: uploaded.sizeBytes,
    usedLocalDataUrl: false,
  };
}
