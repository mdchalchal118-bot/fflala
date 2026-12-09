import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../firebase/config';
import { uploadAudioPayloadToServer } from '../services/cmsService';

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
const MAX_SERVER_AUDIO_BYTES = 20 * 1024 * 1024;

export interface AudioUploadResult {
  url: string;
  fileName: string;
  sizeBytes: number;
  storageType: 'firebase_storage' | 'server_upload';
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

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected audio file.'));
    reader.readAsDataURL(file);
  });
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

  let firebaseStorageError: unknown = null;
  if (auth.currentUser) {
    try {
      const safeName =
        file.name
          .replace(/[^a-zA-Z0-9._-]/g, '-')
          .replace(/-+/g, '-')
          .slice(-64) || 'music.mp3';
      const storageRef = ref(storage, `audio/background/${Date.now()}-${safeName}`);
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
    } catch (storageErr) {
      firebaseStorageError = storageErr;
      if (file.size > MAX_SERVER_AUDIO_BYTES) {
        throw storageErr instanceof Error
          ? storageErr
          : new Error('Firebase Storage upload failed and file exceeds 20 MB server limit.');
      }
    }
  }

  if (file.size > MAX_SERVER_AUDIO_BYTES) {
    throw new Error('অডিও ফাইল সর্বোচ্চ ২০ MB এর মধ্যে হতে হবে।');
  }

  onProgress?.(25);
  const dataBase64 = await readAsDataUrl(file);
  onProgress?.(60);
  try {
    const uploaded = await uploadAudioPayloadToServer({
      mimeType,
      fileName: file.name,
      dataBase64,
    });
    onProgress?.(100);
    return {
      url: uploaded.url,
      fileName: uploaded.fileName || file.name,
      sizeBytes: uploaded.sizeBytes || file.size,
      storageType: 'server_upload',
    };
  } catch (serverErr) {
    if (firebaseStorageError instanceof Error) {
      throw new Error(
        `Firebase Storage আপলোড ব্যর্থ হয়েছে: ${firebaseStorageError.message}`
      );
    }
    throw serverErr;
  }
}
