import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Eye, EyeOff, Lock, LogIn, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../hooks/useAuth';
import { useCmsState } from '../hooks/useCmsState';

export function AdminLoginPage() {
  const { cms } = useCmsState();
  const {
    authReady,
    adminChecking,
    isAdmin,
    loginWithPasscode,
    signInWithGoogle,
    authError,
    clearAuthError,
  } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (authReady && !adminChecking && isAdmin) {
      navigate('/admin', { replace: true });
    }
  }, [authReady, adminChecking, isAdmin, navigate]);

  useEffect(() => {
    if (lockedUntil <= Date.now()) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (rem <= 0) {
        setLockedUntil(0);
        setSecondsLeft(0);
        setError('');
      } else {
        setSecondsLeft(rem);
      }
    };
    tick();
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [lockedUntil]);

  async function handlePasscodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (secondsLeft > 0 || submitting || googleLoading) return;
    setSubmitting(true);
    setError('');
    clearAuthError();
    try {
      const res = await loginWithPasscode(password);
      if (res.ok) {
        navigate('/admin', { replace: true });
        return;
      }
      setShakeKey((k) => k + 1);
      setError(res.error || 'Incorrect password.');
      if (res.lockedUntil && res.lockedUntil > Date.now()) {
        setLockedUntil(res.lockedUntil);
      }
    } catch {
      setShakeKey((k) => k + 1);
      setError('Login request failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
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

  if (!authReady || (adminChecking && !googleLoading && !displayedError)) {
    return (
      <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-sm text-[#4B5563]">
          <div className="w-7 h-7 rounded-full border-2 border-[#12B83B] border-t-transparent animate-spin" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center px-4 py-12">
      <motion.div
        key={shakeKey}
        initial={{ opacity: 0, y: 12 }}
        animate={
          shakeKey > 0
            ? { opacity: 1, y: 0, x: [0, -10, 10, -8, 8, -4, 4, 0] }
            : { opacity: 1, y: 0 }
        }
        className="cyber-card cyber-card-green w-full max-w-md p-6 sm:p-8 space-y-6"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] hover:text-[#12B83B] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Storefront
            </Link>
            <BrandLogo
              siteName={cms.settings.siteName}
              logoUrl={cms.settings.siteLogoUrl}
              size="admin"
            />
          </div>
          <div className="flex items-center gap-2.5 pt-2">
            <div className="p-2.5 rounded-xl bg-[#12B83B]/10 text-[#12B83B]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#111827]">
                Admin Access
              </h1>
              <p className="text-xs text-[#4B5563]">
                Sign in with Google or administrator password
              </p>
            </div>
          </div>
        </div>

        {displayedError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 leading-relaxed">
            {secondsLeft > 0 ? `Too many attempts. Locked for ${secondsLeft}s.` : displayedError}
          </div>
        )}

        <button
          type="button"
          disabled={googleLoading || submitting}
          onClick={() => void handleGoogleLogin()}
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

        <form onSubmit={handlePasscodeSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              Admin Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                disabled={secondsLeft > 0 || submitting || googleLoading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-10 pr-11 py-3 min-h-[46px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#6B7280] hover:text-[#111827]"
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
            {secondsLeft > 0 ? `Locked (${secondsLeft}s)` : submitting ? 'Signing in...' : 'Open Admin Dashboard'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
