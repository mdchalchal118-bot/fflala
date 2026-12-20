import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
  getAuthErrorCode,
  googleProvider,
  persistenceReady,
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
  authErrorCode: string | null;
  clearAuthError: () => void;
  loginWithPasscode: (password: string) => Promise<PasscodeLoginResult>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const REDIRECT_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
]);

async function fetchAdminDocWithRetry(uid: string) {
  const ref = doc(db, 'admins', uid);
  try {
    return await getDoc(ref);
  } catch (err) {
    const code = getAuthErrorCode(err);
    if (code === 'unavailable' || code === 'deadline-exceeded') {
      await new Promise((resolve) => setTimeout(resolve, 650));
      return await getDoc(ref);
    }
    throw err;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [isPasscodeAdmin, setIsPasscodeAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);

  const roleCheckSeqRef = useRef(0);
  const googleSignInBusyRef = useRef(false);
  const suppressNextClearErrorRef = useRef(false);
  const lastRoleErrorRef = useRef<string | null>(null);

  const clearAuthError = useCallback(() => {
    lastRoleErrorRef.current = null;
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  const checkAdminRole = useCallback(async (currentUser: User | null): Promise<boolean> => {
    const seq = ++roleCheckSeqRef.current;

    if (!currentUser) {
      lastRoleErrorRef.current = null;
      setIsFirebaseAdmin(false);
      setAdminChecking(false);
      return false;
    }

    lastRoleErrorRef.current = null;
    setAdminChecking(true);
    try {
      if (!currentUser.emailVerified) {
        const msg = `এই Google অ্যাকাউন্ট (${currentUser.email || 'Unknown'}) ভেরিফায়েড নয়। ভেরিফায়েড Admin Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।`;
        lastRoleErrorRef.current = msg;
        suppressNextClearErrorRef.current = true;
        await firebaseSignOut(auth).catch(() => {});
        if (seq === roleCheckSeqRef.current) {
          setUser(null);
          setIsFirebaseAdmin(false);
          setAuthError(msg);
          setAuthErrorCode('auth/email-not-verified');
        }
        return false;
      }

      const isBootstrapped =
        currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (isBootstrapped) {
        if (seq === roleCheckSeqRef.current) {
          setUser(currentUser);
          setIsFirebaseAdmin(true);
          setAuthError(null);
          setAuthErrorCode(null);
        }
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
          // Non-fatal: bootstrapped email still matches firestore.rules isBootstrappedAdmin()
        }
        return true;
      }

      const adminDoc = await fetchAdminDocWithRetry(currentUser.uid);
      const allowed = adminDoc.exists();
      if (allowed) {
        if (seq === roleCheckSeqRef.current) {
          setUser(currentUser);
          setIsFirebaseAdmin(true);
          setAuthError(null);
          setAuthErrorCode(null);
        }
        return true;
      }

      const rejectedMsg = `এই Google অ্যাকাউন্টটি (${currentUser.email || 'Google user'}) Admin হিসেবে অনুমোদিত নয়। অনুগ্রহ করে অনুমোদিত Admin Google (${BOOTSTRAPPED_ADMIN_EMAIL}) দিয়ে সাইন-ইন করুন।`;
      lastRoleErrorRef.current = rejectedMsg;
      suppressNextClearErrorRef.current = true;
      await firebaseSignOut(auth).catch(() => {});
      if (seq === roleCheckSeqRef.current) {
        setUser(null);
        setIsFirebaseAdmin(false);
        setAuthError(rejectedMsg);
        setAuthErrorCode('auth/not-admin');
      }
      return false;
    } catch (err) {
      const code = getAuthErrorCode(err);
      const msg = formatGoogleAuthError(err);
      lastRoleErrorRef.current = msg;
      if (seq === roleCheckSeqRef.current) {
        setIsFirebaseAdmin(false);
        setAuthError(msg);
        setAuthErrorCode(code || null);
      }
      return false;
    } finally {
      if (seq === roleCheckSeqRef.current) {
        setAdminChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    checkAdminSessionApi()
      .then((ok) => {
        if (active) setIsPasscodeAdmin(ok);
      })
      .finally(() => {
        if (active) setSessionReady(true);
      });

    async function initFirebaseAuth() {
      await persistenceReady;

      let handledRedirectUser = false;
      try {
        const redirectResult = await getRedirectResult(auth);
        if (active && redirectResult?.user) {
          handledRedirectUser = true;
          setUser(redirectResult.user);
          await checkAdminRole(redirectResult.user);
        }
      } catch (err) {
        if (active) {
          setAuthError(formatGoogleAuthError(err));
          setAuthErrorCode(getAuthErrorCode(err) || null);
        }
      }

      if (!active) return;

      if (!handledRedirectUser && auth.currentUser) {
        setUser(auth.currentUser);
        await checkAdminRole(auth.currentUser);
      }

      let initialSnapshotHandled = false;
      unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
        if (!active) return;

        if (!nextUser) {
          setUser(null);
          setIsFirebaseAdmin(false);
          setAdminChecking(false);
          if (suppressNextClearErrorRef.current) {
            suppressNextClearErrorRef.current = false;
          }
          if (!initialSnapshotHandled) {
            initialSnapshotHandled = true;
            setFirebaseReady(true);
          }
          return;
        }

        setUser(nextUser);
        await checkAdminRole(nextUser);
        if (active && !initialSnapshotHandled) {
          initialSnapshotHandled = true;
          setFirebaseReady(true);
        }
      });
    }

    void initFirebaseAuth();

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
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
    if (googleSignInBusyRef.current) return;
    googleSignInBusyRef.current = true;
    lastRoleErrorRef.current = null;
    setAuthError(null);
    setAuthErrorCode(null);
    setAdminChecking(true);
    try {
      await persistenceReady;
      const cred = await signInWithPopup(auth, googleProvider);
      const allowed = await checkAdminRole(cred.user);
      if (!allowed) {
        throw new Error(
          lastRoleErrorRef.current ||
            `এই Google অ্যাকাউন্টটি (${cred.user.email || 'Google user'}) Admin হিসেবে অনুমোদিত নয়। অনুগ্রহ করে ${BOOTSTRAPPED_ADMIN_EMAIL} দিয়ে সাইন-ইন করুন।`
        );
      }
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (REDIRECT_FALLBACK_CODES.has(code)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const redirectCode = getAuthErrorCode(redirectErr);
          const redirectMsg = formatGoogleAuthError(redirectErr);
          setAuthError(redirectMsg);
          setAuthErrorCode(redirectCode || null);
          setAdminChecking(false);
          throw new Error(redirectMsg);
        }
      }
      const message = formatGoogleAuthError(err);
      setAuthError(message);
      setAuthErrorCode(code || null);
      setAdminChecking(false);
      throw new Error(message);
    } finally {
      googleSignInBusyRef.current = false;
    }
  }, [checkAdminRole]);

  const signOut = useCallback(async () => {
    await logoutAdminPasscodeApi();
    setIsPasscodeAdmin(false);
    setAuthError(null);
    setAuthErrorCode(null);
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setUser(null);
    setIsFirebaseAdmin(false);
    setAdminChecking(false);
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
        authErrorCode,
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
