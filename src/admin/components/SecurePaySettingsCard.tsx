import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Power,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useToast } from '../../components/Toast';
import {
  checkSecurePayServerHealth,
  fetchAdminSecurePaySecret,
  formatCmsSaveError,
  saveAdminSecurePayConfig,
} from '../../services/cmsService';
import { DEFAULT_SECUREPAY_PUBLIC } from '../../services/seedData';
import type { PaymentSettings, SecurePayApiMode } from '../../types';

export function SecurePaySettingsCard({
  paymentSettings,
  onRefresh,
}: {
  paymentSettings: PaymentSettings;
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const publicCfg = paymentSettings.securePay || DEFAULT_SECUREPAY_PUBLIC;

  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(publicCfg.baseUrl || DEFAULT_SECUREPAY_PUBLIC.baseUrl);
  const apiMode: SecurePayApiMode = 'official';
  const [enabled, setEnabled] = useState(Boolean(publicCfg.enabled));
  const [instructions, setInstructions] = useState(
    publicCfg.instructions || DEFAULT_SECUREPAY_PUBLIC.instructions
  );
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [loadingSecret, setLoadingSecret] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [healthStatus, setHealthStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingSecret(true);
    fetchAdminSecurePaySecret()
      .then((secret) => {
        if (!active) return;
        if (secret) {
          setApiKey(secret.apiKey || '');
          setBaseUrl(secret.baseUrl || publicCfg.baseUrl || DEFAULT_SECUREPAY_PUBLIC.baseUrl);
          setEnabled(Boolean(secret.apiKey && secret.enabled));
        } else {
          setBaseUrl(publicCfg.baseUrl || DEFAULT_SECUREPAY_PUBLIC.baseUrl);
          setEnabled(Boolean(publicCfg.configured && publicCfg.enabled));
        }
      })
      .catch(() => {
        // Ignore if not signed in as Google Admin yet
      })
      .finally(() => {
        if (active) setLoadingSecret(false);
      });
    return () => {
      active = false;
    };
  }, [publicCfg.apiMode, publicCfg.baseUrl, publicCfg.configured, publicCfg.enabled]);

  const isConfigured = apiKey.trim().length > 0;
  const isLiveActive = Boolean(publicCfg.configured && publicCfg.enabled);
  const webhookUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/api/payments/securepay/webhook`
      : 'https://fflala.top/api/payments/securepay/webhook';

  async function handleCopyKey() {
    if (!apiKey.trim()) {
      notify('কপি করার মতো কোনো Key নেই', 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(apiKey.trim());
      setCopied(true);
      notify('API Key কপি হয়েছে', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('কপি করা যায়নি', 'error', 'ম্যানুয়ালি সিলেক্ট করে কপি করুন।');
    }
  }

  async function handleCopyWebhook() {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      notify('Webhook URL কপি হয়েছে', 'success');
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      notify('কপি করা যায়নি', 'error', 'ম্যানুয়ালি সিলেক্ট করে কপি করুন।');
    }
  }

  async function handleSave(nextOverride?: { apiKey?: string; enabled?: boolean }) {
    const keyToSave = nextOverride?.apiKey !== undefined ? nextOverride.apiKey : apiKey;
    const enabledToSave =
      nextOverride?.enabled !== undefined ? nextOverride.enabled : enabled;

    setSaving(true);
    try {
      const result = await saveAdminSecurePayConfig({
        apiKey: keyToSave,
        baseUrl,
        apiMode,
        enabled: keyToSave.trim().length > 0 ? enabledToSave : false,
        instructions,
        paymentSettings,
      });
      setApiKey(keyToSave.trim());
      setEnabled(result.enabled);
      await onRefresh();
      if (!result.configured) {
        notify(
          'SecurePay BD বন্ধ হয়েছে (Manual Fallback চালু)',
          'info',
          'API Key ক্লিয়ার করা হয়েছে। এখন সব ইউজারের জন্য আগের ম্যানুয়াল Instant Pay চালু থাকবে।'
        );
      } else if (result.enabled) {
        notify(
          'SecurePay BD চালু ও সেভ হয়েছে',
          'success',
          'নতুন API Key অনুযায়ী অটো পেমেন্ট সক্রিয় হয়েছে।'
        );
      } else {
        notify(
          'SecurePay BD সাময়িকভাবে বন্ধ রাখা হয়েছে',
          'info',
          'API Key সংরক্ষিত আছে। চালু না করা পর্যন্ত ম্যানুয়াল Instant Pay দেখাবে।'
        );
      }
    } catch (err) {
      notify('SecurePay BD সেভ হয়নি', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteKey() {
    setApiKey('');
    setEnabled(false);
    await handleSave({ apiKey: '', enabled: false });
  }

  async function handleCheckServer() {
    setCheckingHealth(true);
    try {
      const res = await checkSecurePayServerHealth();
      setHealthStatus({ ok: res.reachable && res.configured, message: res.detail });
    } finally {
      setCheckingHealth(false);
    }
  }

  return (
    <div
      className={`rounded-2xl bg-white border p-4 sm:p-5 space-y-4 transition-colors ${
        isLiveActive ? 'border-emerald-300 shadow-xs' : 'border-slate-200'
      }`}
    >
      {/* Header & Live Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isLiveActive ? 'bg-emerald-50 text-[#12B83B]' : 'bg-slate-100 text-[#4B5563]'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#111827]">
                SecurePay BD Auto Payment (API Key)
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  isLiveActive
                    ? 'bg-emerald-50 text-[#0E8A2B] border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {isLiveActive ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    Active — Auto Pay ON
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3 h-3" />
                    Inactive — Manual Fallback
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              FF LALA HUB (fflala.top · BDT) — API Key থাকলে এবং চালু রাখলে অটো পেমেন্ট দেখাবে; Key ডিলিট/অফ করলে সাথে সাথে আগের ম্যানুয়াল Instant Pay চালু হবে।
            </p>
          </div>
        </div>

        {/* Toggle Switch */}
        <button
          type="button"
          disabled={saving || loadingSecret}
          onClick={() => setEnabled((prev) => !prev)}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition-colors shrink-0 border ${
            enabled && isConfigured
              ? 'bg-[#12B83B] text-white border-[#0E8A2B]'
              : 'bg-slate-100 text-[#4B5563] border-slate-300 hover:bg-slate-200'
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          <span>{enabled && isConfigured ? 'ON (Enabled)' : 'OFF (Manual Mode)'}</span>
        </button>
      </div>

      {/* API Key Input */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
            <KeyRound className="w-3.5 h-3.5 text-[#12B83B]" />
            <span>SecurePay BD API Key</span>
          </label>
          <span className="text-[11px] text-[#6B7280]">
            {loadingSecret
              ? 'Loading...'
              : isConfigured
              ? 'API Key সেট করা আছে (Admin-only সুরক্ষিত)'
              : 'কোনো API Key সেভ করা নেই'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => {
                const val = e.target.value;
                setApiKey(val);
                if (!val.trim()) setEnabled(false);
              }}
              placeholder="আপনার SecurePay BD API Key এখানে পেস্ট করুন..."
              autoComplete="off"
              className="w-full pl-3.5 pr-11 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827]"
              title={showKey ? 'Hide API Key' : 'Show API Key'}
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyKey()}
              disabled={!isConfigured}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#111827] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#12B83B]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={saving || (!isConfigured && !publicCfg.configured)}
              onClick={() => void handleDeleteKey()}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
              title="API Key ডিলিট করে ম্যানুয়াল পেমেন্ট চালু করুন"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Key</span>
            </button>
          </div>
        </div>
      </div>

      {/* Gateway URL & Mode */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
            Gateway Base URL
          </label>
          <input
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://pay.securepaybd.xyz"
            className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
            Official Endpoints (Server-Side API-KEY Header)
          </label>
          <div className="w-full px-3 min-h-[40px] rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center text-[11px] font-mono text-[#0E8A2B] truncate">
            POST /api/create &amp; POST /api/verify
          </div>
        </div>
      </div>

      {/* Live Webhook URL */}
      <div className="space-y-1">
        <label className="block text-[11px] font-semibold text-[#6B7280]">
          Webhook URL (SecurePay BD Merchant Dashboard-এ সেট করুন)
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={webhookUrl}
            className="flex-1 px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
          />
          <button
            type="button"
            onClick={() => void handleCopyWebhook()}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#111827] hover:bg-slate-50 cursor-pointer shrink-0"
          >
            {copiedWebhook ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#12B83B]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy URL</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Instructions */}
      <div>
        <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
          Checkout Notice (Bangla / English)
        </label>
        <textarea
          rows={2}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          className="w-full p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
        />
      </div>

      {healthStatus && (
        <div
          className={`rounded-xl px-3 py-2 text-xs border ${
            healthStatus.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {healthStatus.message}
        </div>
      )}

      {/* Netlify Env Note + Action Buttons */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <p className="text-[11px] leading-relaxed text-[#4B5563] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <strong>সার্ভার নোট (Netlify &amp; Cloudflare Pages):</strong> লাইভ পেমেন্ট তৈরি, ভেরিফিকেশন এবং Webhook শুধুমাত্র সার্ভার-সাইড Environment Variables থেকে চলে—Frontend-এ API Key কখনো প্রকাশ হয় না। Netlify ও Cloudflare Pages উভয় জায়গাতেই{' '}
          <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-mono text-[#111827]">
            SECUREPAY_API_KEY
          </code>
          ,{' '}
          <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-mono text-[#111827]">
            SECUREPAY_BASE_URL
          </code>{' '}
          (ডিফল্ট{' '}
          <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-mono text-[#111827]">
            https://pay.securepaybd.xyz
          </code>
          ) এবং ঐচ্ছিক{' '}
          <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-mono text-[#111827]">
            SECUREPAY_WEBHOOK_SECRET
          </code>{' '}
          সেট করুন। সার্ভার কী না থাকলে চেকআউট ক্র্যাশ না করে ম্যানুয়াল Instant Pay দেখাবে।
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={checkingHealth}
            onClick={() => void handleCheckServer()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#111827] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>{checkingHealth ? 'Checking...' : 'Check Server'}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="btn-3d btn-3d-green inline-flex items-center justify-center gap-1.5 px-5 min-h-[42px] text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save SecurePay Settings'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
