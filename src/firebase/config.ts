import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import { doc, enableNetwork, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

declare const __APP_BUILD_ID__: string | undefined;

export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev';

function readEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

// Permanent Firebase Configuration embedded directly in code so GitHub, Netlify,
// Cloudflare Pages, and local dev auto-initialize and auto-connect to the exact project.
const EMBEDDED_FIREBASE_CONFIG = {
  projectId: 'herculian-cogency-qct7q',
  appId: '1:176193859503:web:1f38c17ba8b2fb60a3c95a',
  apiKey: 'AIzaSyC7RBCo_Nn9ntvnPf7ayWgenZGbIF7XugM',
  authDomain: 'herculian-cogency-qct7q.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-39bfb9da-04f1-4547-a400-5189e1e38872',
  storageBucket: 'herculian-cogency-qct7q.firebasestorage.app',
  messagingSenderId: '176193859503',
} as const;

export const FIREBASE_CONFIG = { ...EMBEDDED_FIREBASE_CONFIG };

export const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${FIREBASE_CONFIG.projectId}/authentication/settings`;

export const BOOTSTRAPPED_ADMIN_EMAIL =
  readEnv(import.meta.env.VITE_ADMIN_EMAIL) || 'mdchalchal118@gmail.com';

const app = initializeApp(FIREBASE_CONFIG);

export const db = FIREBASE_CONFIG.firestoreDatabaseId
  ? getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId)
  : getFirestore(app);

function initPersistentAuth(): Auth {
  if (typeof window === 'undefined') {
    return getAuth(app);
  }
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    // Already initialized (e.g. during HMR)
    return getAuth(app);
  }
}

export const auth = initPersistentAuth();
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const persistenceReady: Promise<void> =
  typeof window !== 'undefined' ? auth.authStateReady().catch(() => {}) : Promise.resolve();

export function getCurrentHostname(): string {
  return typeof window !== 'undefined' ? window.location.hostname : 'fflala.top';
}

export function getAuthErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code || '')
    : '';
}

export function isUnauthorizedDomainError(err: unknown): boolean {
  const code = getAuthErrorCode(err);
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    code === 'auth/unauthorized-domain' ||
    msg.includes('auth/unauthorized-domain') ||
    msg.includes('Authorized Domains')
  );
}

export function formatGoogleAuthError(err: unknown): string {
  const code = getAuthErrorCode(err);
  const msg = err instanceof Error ? err.message : String(err || '');
  const host = getCurrentHostname();

  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    return `এই ডোমেইন (${host}) Firebase প্রোজেক্ট "${FIREBASE_CONFIG.projectId}"-এর Authorized Domains-এ যুক্ত নেই। Firebase Console → Authentication → Settings → Authorized domains-এ "${host}" যোগ করুন।`;
  }
  if (code === 'auth/operation-not-allowed') {
    return `Firebase Console → Authentication → Sign-in method-এ Google provider চালু করা নেই।`;
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.') {
    return `Firebase API Key সঠিক নয় বা Google Cloud Console-এ ডোমেইন রেস্ট্রিক্ট করা আছে (${host})।`;
  }
  if (code === 'auth/user-disabled') {
    return 'এই Google অ্যাকাউন্টটি Firebase-এ নিষ্ক্রিয় (disabled) করা হয়েছে।';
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
  if (code === 'auth/internal-error') {
    return `Google সাইন-ইন ইন্টারনাল এরর হয়েছে। অনুগ্রহ করে "${host}" ডোমেইনটি Authorized Domains-এ আছে কি না নিশ্চিত করুন এবং আবার চেষ্টা করুন।`;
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

// Auto-reconnect Firestore cleanly whenever the browser comes back online
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void enableNetwork(db).catch(() => {});
  });
}

void testConnection();
