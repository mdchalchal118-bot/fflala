import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  formatGoogleAuthError,
  googleProvider,
} from '../firebase/config';
import {
  checkAdminSessionApi,
  loginAdminPasscodeApi,
  logoutAdminPasscodeApi,
} from '../services/cmsService';

interface PasscodeLoginResult {
  ok: boolean;
  error?: string;
  attemptsRemaining?: number;
  lockedUntil?: number;
  lockSecondsRemaining?: number;
}

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  isPasscodeAdmin: boolean;
  isFirebaseAdmin: boolean;
  adminChecking: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithPasscode: (password: string) => Promise<PasscodeLoginResult>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const REDIRECT_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
]);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [isPasscodeAdmin, setIsPasscodeAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const checkAdminRole = useCallback(async (currentUser: User | null) => {
    if (!currentUser || !currentUser.emailVerified) {
      setIsFirebaseAdmin(false);
      return;
    }

    setAdminChecking(true);
    try {
      const isBootstrapped =
        currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (isBootstrapped) {
        setIsFirebaseAdmin(true);
        setAuthError(null);
        try {
          const adminRef = doc(db, 'admins', currentUser.uid);
          const snap = await getDoc(adminRef);
          if (!snap.exists()) {
            await setDoc(adminRef, {
              uid: currentUser.uid,
              email: currentUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
              displayName: currentUser.displayName || 'Platform Owner',
              role: 'super_admin',
              createdAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal
        }
        return;
      }

      const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
      const allowed = adminDoc.exists();
      setIsFirebaseAdmin(allowed);
      if (!allowed) {
        setAuthError(
          `এই অ্যাকাউন্টটি (${currentUser.email || 'Google user'}) Admin হিসেবে অনুমোদিত নয়। অনুগ্রহ করে অনুমোদিত Admin Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।`
        );
      } else {
        setAuthError(null);
      }
    } catch {
      setIsFirebaseAdmin(false);
    } finally {
      setAdminChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    checkAdminSessionApi()
      .then((ok) => {
        if (active) setIsPasscodeAdmin(ok);
      })
      .finally(() => {
        if (active) setSessionReady(true);
      });

    void getRedirectResult(auth)
      .then((result) => {
        if (!active || !result?.user) return;
        setUser(result.user);
        return checkAdminRole(result.user);
      })
      .catch((err) => {
        if (active) {
          setAuthError(formatGoogleAuthError(err));
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      await checkAdminRole(nextUser);
      if (active) setFirebaseReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [checkAdminRole]);

  const loginWithPasscode = useCallback(async (password: string): Promise<PasscodeLoginResult> => {
    const res = await loginAdminPasscodeApi(password);
    if (res.ok) {
      setIsPasscodeAdmin(true);
    }
    return res;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (REDIRECT_FALLBACK_CODES.has(code)) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      const message = formatGoogleAuthError(err);
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const signOut = useCallback(async () => {
    await logoutAdminPasscodeApi();
    setIsPasscodeAdmin(false);
    setAuthError(null);
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setIsFirebaseAdmin(false);
  }, []);

  const refreshAdminStatus = useCallback(async () => {
    const [ok] = await Promise.all([
      checkAdminSessionApi(),
      checkAdminRole(auth.currentUser),
    ]);
    setIsPasscodeAdmin(ok);
  }, [checkAdminRole]);

  const authReady = firebaseReady && sessionReady;
  const isAdmin = isPasscodeAdmin || isFirebaseAdmin;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        isAdmin,
        isPasscodeAdmin,
        isFirebaseAdmin,
        adminChecking,
        authError,
        clearAuthError,
        loginWithPasscode,
        signInWithGoogle,
        signOut,
        refreshAdminStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
