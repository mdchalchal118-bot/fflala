import React from 'react';
import { AlertTriangle, ShieldCheck, Zap } from 'lucide-react';
import type { SecurePayPublicConfig } from '../types';

export function SecurePayAutoPayPanel({
  config,
  amountLabel,
  submitting,
  errorMessage,
  onPayClick,
  onSwitchToManual,
}: {
  config: SecurePayPublicConfig;
  amountLabel: string;
  submitting: boolean;
  errorMessage?: string;
  onPayClick: () => void;
  onSwitchToManual?: () => void;
}) {
  return (
    <div className="space-y-3 rounded-xl bg-emerald-50/70 border border-emerald-200 p-4">
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[#12B83B] text-white flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#111827]">
            SecurePay BD অটো পেমেন্ট ({config.brandName || 'FF LALA HUB'})
          </p>
          <p className="text-[11px] text-[#374151] leading-relaxed mt-0.5">
            {config.instructions ||
              'bKash / Nagad / Rocket অটো চেকআউটের মাধ্যমে দ্রুত পেমেন্ট সম্পন্ন করুন।'}
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 flex items-start gap-2 text-[11px] text-amber-900">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="leading-relaxed">{errorMessage}</p>
            {onSwitchToManual && (
              <button
                type="button"
                onClick={onSwitchToManual}
                className="font-bold underline text-[#0E8A2B] cursor-pointer"
              >
                ম্যানুয়াল Instant Pay-তে যান
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        disabled={submitting}
        onClick={onPayClick}
        className="btn-3d btn-3d-green w-full py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
      >
        <Zap className="w-4 h-4" />
        <span>
          {submitting
            ? 'SecurePay BD চালু হচ্ছে...'
            : `Pay with SecurePay BD · ${amountLabel}`}
        </span>
      </button>
    </div>
  );
}
