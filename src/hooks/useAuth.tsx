import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db, googleProvider } from '../firebase/config';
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
  loginWithPasscode: (password: string) => Promise<PasscodeLoginResult>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [isPasscodeAdmin, setIsPasscodeAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(false);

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
      setIsFirebaseAdmin(adminDoc.exists());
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
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOut = useCallback(async () => {
    await logoutAdminPasscodeApi();
    setIsPasscodeAdmin(false);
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
