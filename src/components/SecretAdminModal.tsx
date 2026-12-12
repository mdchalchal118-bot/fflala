import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, Lock, LogIn, ShieldCheck, X } from 'lucide-react';
import { ADMIN_ACCESS_CONFIG } from '../config/adminConfig';
import { useAuth } from '../hooks/useAuth';

const LOCK_STORAGE_KEY = 'lala_admin_lock_until';

export function SecretAdminModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { authReady, adminChecking, isAdmin, loginWithPasscode, signInWithGoogle, authError, clearAuthError } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(() => {
    try {
      const saved = Number(sessionStorage.getItem(LOCK_STORAGE_KEY) || '0');
      return saved > Date.now() ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!open) return;
    setPassword('');
    setError('');
    clearAuthError();
    const t = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, [open, clearAuthError]);

  useEffect(() => {
    if (open && authReady && !adminChecking && isAdmin) {
      onClose();
      navigate('/admin');
    }
  }, [open, authReady, adminChecking, isAdmin, navigate, onClose]);

  useEffect(() => {
    if (lockedUntil <= Date.now()) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const rem = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (rem <= 0) {
        setLockedUntil(0);
        setSecondsLeft(0);
        setError('');
        try {
          sessionStorage.removeItem(LOCK_STORAGE_KEY);
        } catch {
          // Ignore
        }
      } else {
        setSecondsLeft(rem);
      }
    };
    update();
    const timer = window.setInterval(update, 400);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (secondsLeft > 0 || submitting || googleLoading) return;

    setSubmitting(true);
    setError('');
    clearAuthError();
    try {
      const res = await loginWithPasscode(password);
      if (res.ok) {
        setPassword('');
        onClose();
        navigate('/admin');
        return;
      }

      setShakeKey((k) => k + 1);
      setError(res.error || 'Incorrect password.');
      if (res.lockedUntil && res.lockedUntil > Date.now()) {
        setLockedUntil(res.lockedUntil);
        try {
          sessionStorage.setItem(LOCK_STORAGE_KEY, String(res.lockedUntil));
        } catch {
          // Ignore
        }
      } else if (res.lockSecondsRemaining && res.lockSecondsRemaining > 0) {
        const until = Date.now() + res.lockSecondsRemaining * 1000;
        setLockedUntil(until);
      }
    } catch {
      setShakeKey((k) => k + 1);
      setError('Could not verify password. Check connection.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    if (submitting || googleLoading) return;
    setGoogleLoading(true);
    setError('');
    clearAuthError();
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setGoogleLoading(false);
    }
  }

  const displayedError = error || authError || '';

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs"
          />

          <motion.div
            key={shakeKey}
            role="dialog"
            aria-modal="true"
            aria-label="Admin Login"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={
              shakeKey > 0
                ? {
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    x: [0, -10, 10, -8, 8, -4, 4, 0],
                  }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: shakeKey > 0 ? 0.38 : 0.2 }}
            className="relative z-10 w-full max-w-sm rounded-[22px] bg-white border border-slate-200 p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#12B83B]/12 border border-[#12B83B]/25 flex items-center justify-center text-[#12B83B] shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#111827] leading-tight">
                    Admin Access
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Sign in with Google or password
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close login modal"
                className="p-2 rounded-xl text-[#6B7280] hover:text-[#111827] hover:bg-slate-100 min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {displayedError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 leading-relaxed">
                {secondsLeft > 0
                  ? `Locked due to ${ADMIN_ACCESS_CONFIG.maxFailedAttempts} wrong attempts. Retry in ${secondsLeft}s.`
                  : displayedError}
              </div>
            )}

            <button
              type="button"
              disabled={googleLoading || submitting}
              onClick={() => void handleGoogleSignIn()}
              className="btn-3d btn-3d-glass w-full inline-flex items-center justify-center gap-2 px-4 min-h-[46px] text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-[#2563EB]" />
              <span>{googleLoading ? 'Signing in with Google...' : 'Sign In with Google'}</span>
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] font-medium text-[#6B7280]">OR</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={secondsLeft > 0 || submitting || googleLoading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-11 py-3 min-h-[46px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B] disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={secondsLeft > 0 || submitting || googleLoading || !password}
                className="btn-3d btn-3d-green w-full min-h-[46px] text-sm font-semibold disabled:opacity-55 cursor-pointer"
              >
                {secondsLeft > 0
                  ? `Locked (${secondsLeft}s)`
                  : submitting
                  ? 'Verifying...'
                  : 'Unlock Admin Panel'}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
