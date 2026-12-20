import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Copy, Download, KeyRound, X } from 'lucide-react';
import {
  PaymentVerificationDisclaimerBanner,
  ServerProcessingPatienceNotice,
} from './CheckoutNotices';
import { LiveOrderStatusPanel } from './LiveOrderStatusPanel';
import { SecurePayAutoPayPanel } from './SecurePayCheckoutOption';
import { useToast } from './Toast';
import {
  createSecurePayCheckout,
  isSecurePayActive,
  submitPublicOrder,
  trackPublicOrder,
} from '../services/cmsService';
import type { OrderStatus, OrderTracker, PaymentSettings, Tool } from '../types';

export function ToolCheckoutModal({
  tool,
  paymentSettings,
  defaultCurrency,
  onClose,
  onUnlocked,
  onStartDownload,
}: {
  tool: Tool | null;
  paymentSettings: PaymentSettings;
  defaultCurrency: string;
  onClose: () => void;
  onUnlocked: (toolId: string, orderCode: string) => void;
  onStartDownload: (tool: Tool) => void;
}) {
  const { notify } = useToast();

  const [mode, setMode] = useState<'pay' | 'redeem'>('pay');
  const [playerUid, setPlayerUid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);
  const [confirmedStatus, setConfirmedStatus] = useState<OrderStatus>('Pending');
  const [unlockedNow, setUnlockedNow] = useState(false);

  const [redeemCode, setRedeemCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [payChannel, setPayChannel] = useState<'securepay' | 'manual'>('manual');
  const [securePayError, setSecurePayError] = useState('');

  const securePayActive = isSecurePayActive(paymentSettings);

  const enabledPayments = useMemo(
    () => (paymentSettings.methods || []).filter((m) => m.isEnabled),
    [paymentSettings.methods]
  );

  const activePaymentConfig = useMemo(
    () => enabledPayments.find((m) => m.name === paymentMethod) || enabledPayments[0] || null,
    [enabledPayments, paymentMethod]
  );

  useEffect(() => {
    if (!tool) return;
    setMode('pay');
    setConfirmedCode(null);
    setConfirmedStatus('Pending');
    setUnlockedNow(false);
    setRedeemCode('');
    setSecurePayError('');
    setPayChannel(isSecurePayActive(paymentSettings) ? 'securepay' : 'manual');
  }, [tool?.id, paymentSettings.securePay?.configured, paymentSettings.securePay?.enabled]);

  useEffect(() => {
    if (enabledPayments.length === 0) {
      setPaymentMethod('');
      return;
    }
    if (!enabledPayments.some((m) => m.name === paymentMethod)) {
      setPaymentMethod(enabledPayments[0].name);
    }
  }, [enabledPayments, paymentMethod]);

  const handleVerified = useCallback(
    (tracker: OrderTracker) => {
      if (!tool) return;
      setUnlockedNow(true);
      onUnlocked(tool.id, tracker.orderCode);
    },
    [tool, onUnlocked]
  );

  async function handleSecurePayStart() {
    if (!tool || !paymentSettings.securePay) return;
    const amount = Math.max(0, Number(tool.price) || 0);
    const currency = tool.currency || defaultCurrency || 'BDT';
    const uidOrToolRef = playerUid.trim() || 'Tool Access';

    setSecurePayError('');
    setSubmitting(true);
    try {
      const created = await submitPublicOrder({
        orderType: 'TOOL_ACCESS',
        productId: tool.id,
        productName: tool.name,
        amount,
        currency,
        gameUidOrGuildId: uidOrToolRef,
        paymentMethod: 'SecurePay BD',
        paymentReference: 'SP_AUTO_INIT',
      });
      const gateway = await createSecurePayCheckout({
        orderCode: created.orderCode,
        productName: tool.name,
        amount,
        currency,
        gameUidOrGuildId: uidOrToolRef,
        baseUrl: paymentSettings.securePay.baseUrl,
        apiMode: paymentSettings.securePay.apiMode,
      });
      if (gateway.ok && gateway.paymentUrl) {
        window.location.href = gateway.paymentUrl;
        return;
      }
      const errMsg =
        gateway.error ||
        'SecurePay BD পেমেন্ট শুরু করা যায়নি। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।';
      setSecurePayError(errMsg);
      notify('SecurePay BD ত্রুটি', 'error', errMsg);
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'SecurePay BD চালু করা যায়নি। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।';
      setSecurePayError(errMsg);
      notify('SecurePay BD ত্রুটি', 'error', errMsg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tool) return;
    if (!activePaymentConfig) {
      notify('Checkout unavailable', 'error', 'No public Instant Pay method is currently active.');
      return;
    }
    if (paymentReference.trim().length < 4) {
      notify('Invalid TrxID', 'error', 'Please enter your valid Transaction ID (TrxID).');
      return;
    }

    const amount = Math.max(0, Number(tool.price) || 0);
    const currency = tool.currency || defaultCurrency || 'BDT';
    const uidOrToolRef = playerUid.trim() || 'Tool Access';

    setSubmitting(true);
    try {
      const result = await submitPublicOrder({
        orderType: 'TOOL_ACCESS',
        productId: tool.id,
        productName: tool.name,
        amount,
        currency,
        gameUidOrGuildId: uidOrToolRef,
        paymentMethod: activePaymentConfig.name,
        paymentReference: paymentReference.trim(),
      });
      setConfirmedCode(result.orderCode);
      setConfirmedStatus(result.status);
      if (
        result.status === 'Confirmed' ||
        result.status === 'Processing' ||
        result.status === 'Completed'
      ) {
        setUnlockedNow(true);
        onUnlocked(tool.id, result.orderCode);
        notify('Instant Pay Verified!', 'success', 'Download unlocked immediately.');
      } else {
        notify('Order in Pending Queue', 'success', `Order Code: ${result.orderCode}`);
      }
      setPlayerUid('');
      setPaymentReference('');
    } catch (err) {
      notify(
        'Checkout failed',
        'error',
        err instanceof Error ? err.message : 'Unable to submit payment.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRedeemSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tool) return;
    const clean = redeemCode.trim().toUpperCase();
    if (!clean) return;
    setRedeeming(true);
    try {
      const tracker = await trackPublicOrder(clean);
      if (!tracker) {
        notify('Order not found', 'error', 'Check your Order Code and try again.');
        return;
      }
      if (
        tracker.status === 'Confirmed' ||
        tracker.status === 'Processing' ||
        tracker.status === 'Completed'
      ) {
        setUnlockedNow(true);
        onUnlocked(tool.id, tracker.orderCode);
        notify('Access unlocked', 'success', 'Download is now available.');
      } else if (tracker.status === 'Cancelled') {
        notify('Order Cancelled', 'error', 'This Order Code cannot unlock access.');
      } else {
        setConfirmedCode(tracker.orderCode);
        setConfirmedStatus(tracker.status);
        notify('Still Pending', 'info', 'Live sync will unlock download once approved.');
      }
    } catch (err) {
      notify('Lookup failed', 'error', err instanceof Error ? err.message : 'Unable to verify.');
    } finally {
      setRedeeming(false);
    }
  }

  const priceLabel = tool ? `${tool.price || 0} ${tool.currency || defaultCurrency || 'BDT'}` : '';

  return (
    <AnimatePresence>
      {tool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="relative z-10 w-full max-w-lg rounded-[18px] bg-white border border-slate-200 p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#2563EB]">
                  Instant Pay · Tool Access
                </p>
                <h2 className="font-display text-xl font-bold text-[#111827] mt-0.5">
                  {tool.name}
                </h2>
                <p className="font-display text-sm font-bold text-[#0F9D32] tabular-nums mt-1">
                  Price: {priceLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {unlockedNow && !confirmedCode && (
              <div className="py-6 space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#12B83B] shrink-0" />
                  <div>
                    <p className="font-display text-base font-bold text-[#111827]">
                      Access Unlocked!
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      Your payment has been verified. Click below to download.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onStartDownload(tool);
                    onClose();
                  }}
                  className="btn-3d btn-3d-green w-full py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download {tool.name}</span>
                </button>
              </div>
            )}

            {confirmedCode ? (
              <LiveOrderStatusPanel
                orderCode={confirmedCode}
                initialStatus={confirmedStatus}
                productName={tool.name}
                onClose={onClose}
                onVerified={handleVerified}
                extraAction={
                  unlockedNow ? (
                    <button
                      type="button"
                      onClick={() => {
                        onStartDownload(tool);
                        onClose();
                      }}
                      className="btn-3d btn-3d-green w-full py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Unlocked — Download Now</span>
                    </button>
                  ) : null
                }
              />
            ) : !unlockedNow ? (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                  <button
                    type="button"
                    onClick={() => setMode('pay')}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      mode === 'pay' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                    }`}
                  >
                    Instant Pay
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('redeem')}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      mode === 'redeem' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                    }`}
                  >
                    Verify Order Code
                  </button>
                </div>

                {mode === 'redeem' ? (
                  <form onSubmit={handleRedeemSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        Enter Your Order Code *
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={redeemCode}
                          onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
                          placeholder="e.g. LD-8F4A29C1"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={redeeming}
                      className="btn-3d btn-3d-green w-full py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      {redeeming ? 'Verifying...' : 'Verify & Unlock Download'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleOrderSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        Free Fire UID / Player ID (ঐচ্ছিক)
                      </label>
                      <input
                        type="text"
                        maxLength={64}
                        value={playerUid}
                        onChange={(e) => setPlayerUid(e.target.value)}
                        placeholder="e.g. 2481920451 (প্রয়োজন হলে দিন)"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                      />
                    </div>

                    {securePayActive && (
                      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setPayChannel('securepay');
                            setSecurePayError('');
                          }}
                          className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            payChannel === 'securepay'
                              ? 'bg-white text-[#111827] shadow-xs'
                              : 'text-[#4B5563]'
                          }`}
                        >
                          SecurePay BD (Auto)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPayChannel('manual')}
                          className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            payChannel === 'manual'
                              ? 'bg-white text-[#111827] shadow-xs'
                              : 'text-[#4B5563]'
                          }`}
                        >
                          Manual Instant Pay
                        </button>
                      </div>
                    )}

                    {securePayActive && payChannel === 'securepay' && paymentSettings.securePay ? (
                      <SecurePayAutoPayPanel
                        config={paymentSettings.securePay}
                        amountLabel={priceLabel}
                        submitting={submitting}
                        errorMessage={securePayError}
                        onPayClick={() => void handleSecurePayStart()}
                        onSwitchToManual={() => setPayChannel('manual')}
                      />
                    ) : (
                      <>
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-xs font-medium text-[#4B5563]">
                              Instant Pay Method *
                            </label>
                            <span className="text-[11px] font-bold text-[#0F9D32] tabular-nums">
                              Payable: {priceLabel}
                            </span>
                          </div>

                      {enabledPayments.length === 0 ? (
                        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                          No Instant Pay channels are currently public. Please contact Admin.
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-3 gap-2">
                            {enabledPayments.map((method) => (
                              <button
                                key={method.id}
                                type="button"
                                onClick={() => setPaymentMethod(method.name)}
                                className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                  activePaymentConfig?.id === method.id
                                    ? 'bg-[#12B83B]/10 border-[#12B83B] text-[#111827]'
                                    : 'bg-[#F8FAFC] border-slate-300 text-[#4B5563] hover:text-[#111827]'
                                }`}
                              >
                                {method.name}
                              </button>
                            ))}
                          </div>

                          {activePaymentConfig && (
                            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#111827]">
                                  {activePaymentConfig.name} ({activePaymentConfig.accountType})
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-[#2563EB] select-all">
                                    {activePaymentConfig.accountNumber}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard.writeText(
                                        activePaymentConfig.accountNumber
                                      );
                                      notify(
                                        'Copied Number',
                                        'success',
                                        activePaymentConfig.accountNumber
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[#4B5563] hover:text-[#111827] cursor-pointer text-[11px] font-medium"
                                    title="Copy account number"
                                  >
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </button>
                                </div>
                              </div>
                              <p className="text-[#4B5563] leading-relaxed">
                                {activePaymentConfig.instructions}
                              </p>
                            </div>
                          )}

                          <PaymentVerificationDisclaimerBanner />
                        </>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        Transaction ID (TrxID) *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        maxLength={120}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="Paste TrxID (e.g. BL98A12XY)"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                      />
                    </div>

                        <ServerProcessingPatienceNotice />

                        <button
                          type="submit"
                          disabled={submitting || enabledPayments.length === 0}
                          className="btn-3d btn-3d-green w-full py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                        >
                          {submitting
                            ? 'Verifying Instant Pay...'
                            : `Confirm Instant Pay · ${priceLabel}`}
                        </button>
                      </>
                    )}
                  </form>
                )}
              </div>
            ) : null}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
