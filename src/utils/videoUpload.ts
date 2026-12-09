import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../firebase/config';
import { uploadVideoPayloadToServer } from '../services/cmsService';

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
]);

const MAX_FIREBASE_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_SERVER_VIDEO_BYTES = 18 * 1024 * 1024; // 18 MB (Express JSON payload limit 25 MB)

export interface VideoUploadResult {
  url: string;
  sizeBytes: number;
  storageType: 'firebase_storage' | 'server_upload';
}

function inferVideoMime(file: File): string {
  const raw = (file.type || '').toLowerCase();
  if (ALLOWED_VIDEO_MIMES.has(raw)) return raw;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'mp4') return 'video/mp4';
  if (ext === 'webm') return 'video/webm';
  if (ext === 'ogg' || ext === 'ogv') return 'video/ogg';
  if (ext === 'mov') return 'video/quicktime';
  return '';
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected video file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadBannerVideo(
  file: File,
  options?: { onProgress?: (pct: number) => void }
): Promise<VideoUploadResult> {
  const mimeType = inferVideoMime(file);
  if (!mimeType) {
    throw new Error('Unsupported video format. Please upload MP4, WebM, OGG, or MOV.');
  }

  const onProgress = options?.onProgress;
  onProgress?.(5);

  if (file.size > MAX_FIREBASE_VIDEO_BYTES) {
    throw new Error('Video is larger than 50 MB. Please compress it or paste a YouTube/MP4 URL.');
  }

  // 1. Upload directly to Firebase Storage when Firebase Admin session is active
  if (auth.currentUser) {
    try {
      const safeName =
        file.name
          .replace(/[^a-zA-Z0-9._-]/g, '-')
          .replace(/-+/g, '-')
          .slice(-64) || 'banner.mp4';
      const storageRef = ref(storage, `banners/videos/${Date.now()}-${safeName}`);
      const url = await new Promise<string>((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, file, { contentType: mimeType });
        task.on(
          'state_changed',
          (snapshot) => {
            if (snapshot.totalBytes > 0) {
              const pct = Math.min(96, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
              onProgress?.(pct);
            }
          },
          (err) => reject(err),
          async () => {
            try {
              const dl = await getDownloadURL(task.snapshot.ref);
              resolve(dl);
            } catch (e) {
              reject(e);
            }
          }
        );
      });
      onProgress?.(100);
      return {
        url,
        sizeBytes: file.size,
        storageType: 'firebase_storage',
      };
    } catch (storageErr) {
      // Fall through to Express upload if within 18MB limit
      if (file.size > MAX_SERVER_VIDEO_BYTES) {
        throw storageErr instanceof Error
          ? storageErr
          : new Error('Firebase Storage upload failed and file exceeds 18 MB server fallback limit.');
      }
    }
  }

  // 2. Fallback to local/preview Express upload endpoint
  if (file.size > MAX_SERVER_VIDEO_BYTES) {
    throw new Error(
      'Video exceeds 18 MB for local upload. Connect Google Admin Sync (Firebase Storage supports up to 50 MB) or paste a direct video/YouTube URL.'
    );
  }

  onProgress?.(25);
  const dataBase64 = await readAsDataUrl(file);
  onProgress?.(60);
  const uploaded = await uploadVideoPayloadToServer({ mimeType, dataBase64 });
  onProgress?.(100);
  return {
    url: uploaded.url,
    sizeBytes: uploaded.sizeBytes || file.size,
    storageType: 'server_upload',
  };
}
