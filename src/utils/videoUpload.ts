import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../firebase/config';

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
]);

const MAX_FIREBASE_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export interface VideoUploadResult {
  url: string;
  sizeBytes: number;
  storageType: 'firebase_storage';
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

  if (!auth.currentUser) {
    throw new Error(
      'ভিডিও Firebase-এ আপলোড করতে প্রথমে Google Admin সাইন-ইন করুন, অথবা সরাসরি YouTube / https:// MP4 লিঙ্ক পেস্ট করুন।'
    );
  }

  const safeName =
    file.name
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .slice(-64) || 'banner.mp4';
  const storageRef = ref(storage, `banners/videos/${Date.now()}-${safeName}`);

  try {
    const url = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, { contentType: mimeType });
      task.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0) {
            const pct = Math.min(
              96,
              Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
            );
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
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    throw new Error(
      `Firebase Storage-এ ভিডিও আপলোড করা যায়নি (${msg || 'Storage error'})। লাইভ Netlify সাইটের জন্য সরাসরি YouTube বা https:// MP4 ভিডিও লিঙ্ক ব্যবহার করুন।`
    );
  }
}
