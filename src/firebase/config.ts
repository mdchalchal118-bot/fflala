import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

declare const __APP_BUILD_ID__: string | undefined;

export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev';

function readEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

// Permanent Firebase Configuration embedded directly in code
// Optional VITE_FIREBASE_* env vars can override if explicitly set.
const EMBEDDED_FIREBASE_CONFIG = {
  projectId: 'herculian-cogency-qct7q',
  appId: '1:176193859503:web:1f38c17ba8b2fb60a3c95a',
  apiKey: 'AIzaSyC7RBCo_Nn9ntvnPf7ayWgenZGbIF7XugM',
  authDomain: 'herculian-cogency-qct7q.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-39bfb9da-04f1-4547-a400-5189e1e38872',
  storageBucket: 'herculian-cogency-qct7q.firebasestorage.app',
  messagingSenderId: '176193859503',
};

export const FIREBASE_CONFIG = {
  apiKey: readEnv(import.meta.env.VITE_FIREBASE_API_KEY) || EMBEDDED_FIREBASE_CONFIG.apiKey,
  authDomain:
    readEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) || EMBEDDED_FIREBASE_CONFIG.authDomain,
  projectId: readEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID) || EMBEDDED_FIREBASE_CONFIG.projectId,
  storageBucket:
    readEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) ||
    EMBEDDED_FIREBASE_CONFIG.storageBucket,
  messagingSenderId:
    readEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
    EMBEDDED_FIREBASE_CONFIG.messagingSenderId,
  appId: readEnv(import.meta.env.VITE_FIREBASE_APP_ID) || EMBEDDED_FIREBASE_CONFIG.appId,
  firestoreDatabaseId:
    readEnv(import.meta.env.VITE_FIREBASE_DATABASE_ID) ||
    EMBEDDED_FIREBASE_CONFIG.firestoreDatabaseId,
};

export const BOOTSTRAPPED_ADMIN_EMAIL =
  readEnv(import.meta.env.VITE_ADMIN_EMAIL) || 'mdchalchal118@gmail.com';

const app = initializeApp(FIREBASE_CONFIG);

export const db = FIREBASE_CONFIG.firestoreDatabaseId
  ? getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const persistenceReady: Promise<void> =
  typeof window !== 'undefined'
    ? setPersistence(auth, browserLocalPersistence).catch(() => {
        // Fallback gracefully if third-party storage is restricted
      })
    : Promise.resolve();

export function getAuthErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code || '')
    : '';
}

export function formatGoogleAuthError(err: unknown): string {
  const code = getAuthErrorCode(err);
  const msg = err instanceof Error ? err.message : String(err || '');
  const host = typeof window !== 'undefined' ? window.location.hostname : 'fflala-site.netlify.app';

  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    return `এই ডোমেইন (${host}) Firebase Authorized Domains-এ যুক্ত নেই। Firebase Console → Authentication → Settings → Authorized domains-এ "${host}" যোগ করুন।`;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google সাইন-ইন পপআপ বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (code === 'auth/popup-blocked') {
    return 'ব্রাউজার পপআপ ব্লক করেছে। রিডাইরেক্ট সাইন-ইন বা পপআপ অনুমোদন দিয়ে আবার চেষ্টা করুন।';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'আগের সাইন-ইন অনুরোধ বাতিল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (code === 'auth/network-request-failed') {
    return 'নেটওয়ার্ক সমস্যা হচ্ছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
  }
  return msg || 'Google সাইন-ইন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

void testConnection();
