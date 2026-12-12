import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../firebase/config';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'application/ogg',
  'audio/webm',
  'audio/flac',
]);

const MAX_FIREBASE_AUDIO_BYTES = 25 * 1024 * 1024;

export interface AudioUploadResult {
  url: string;
  fileName: string;
  sizeBytes: number;
  storageType: 'firebase_storage';
}

function inferAudioMime(file: File): string {
  const raw = (file.type || '').toLowerCase();
  if (ALLOWED_AUDIO_MIMES.has(raw)) return raw;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'wav') return 'audio/wav';
  if (ext === 'm4a') return 'audio/mp4';
  if (ext === 'aac') return 'audio/aac';
  if (ext === 'ogg') return 'audio/ogg';
  if (ext === 'webm') return 'audio/webm';
  if (ext === 'flac') return 'audio/flac';
  return '';
}

export async function uploadBackgroundAudio(
  file: File,
  options?: { onProgress?: (pct: number) => void }
): Promise<AudioUploadResult> {
  const mimeType = inferAudioMime(file);
  if (!mimeType) {
    throw new Error(
      'অসমর্থিত অডিও ফরম্যাট। অনুগ্রহ করে MP3, WAV, M4A, OGG, AAC অথবা FLAC ফাইল দিন।'
    );
  }

  const onProgress = options?.onProgress;
  onProgress?.(5);

  if (file.size > MAX_FIREBASE_AUDIO_BYTES) {
    throw new Error('অডিও ফাইল সর্বোচ্চ ২৫ MB এর মধ্যে হতে হবে।');
  }

  if (!auth.currentUser) {
    throw new Error(
      'অডিও Firebase-এ আপলোড করতে প্রথমে Google Admin সাইন-ইন করুন, অথবা সরাসরি https:// অডিও URL ব্যবহার করুন।'
    );
  }

  const safeName =
    file.name
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .slice(-64) || 'music.mp3';
  const storageRef = ref(storage, `audio/background/${Date.now()}-${safeName}`);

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
      fileName: file.name,
      sizeBytes: file.size,
      storageType: 'firebase_storage',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    throw new Error(
      `Firebase Storage-এ অডিও আপলোড করা যায়নি (${msg || 'Storage error'})। লাইভ Netlify সাইটের জন্য সরাসরি https:// MP3 লিঙ্ক পেস্ট করুন।`
    );
  }
}
