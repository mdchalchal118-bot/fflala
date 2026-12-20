import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, Clock, Copy, Shield, ShieldAlert, X } from 'lucide-react';
import { CardBanner } from '../components/CardBanner';
import {
  PaymentVerificationDisclaimerBanner,
  ServerProcessingPatienceNotice,
} from '../components/CheckoutNotices';
import { LiveOrderStatusPanel } from '../components/LiveOrderStatusPanel';
import { SecurePayAutoPayPanel } from '../components/SecurePayCheckoutOption';
import { useToast } from '../components/Toast';
import { resolveCardBanner } from '../config/banners';
import { useCmsState } from '../hooks/useCmsState';
import {
  createSecurePayCheckout,
  isSecurePayActive,
  submitPublicOrder,
} from '../services/cmsService';
import type { GloryPackage, OrderStatus } from '../types';
import { isPaidServiceItem } from '../utils/unlockedTools';

export function GuildGloryShopPage() {
  const { notify } = useToast();
  const { cms, loading } = useCmsState();
  const packages = useMemo(
    () =>
      (cms.gloryPackages || [])
        .filter((g) => g.isEnabled)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [cms.gloryPackages]
  );
  const paymentSettings = cms.paymentSettings;

  const [selectedPkg, setSelectedPkg] = useState<GloryPackage | null>(null);

  const [guildId, setGuildId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);
  const [confirmedStatus, setConfirmedStatus] = useState<OrderStatus>('Pending');
  const [confirmedProductName, setConfirmedProductName] = useState<string>('');
  const [payChannel, setPayChannel] = useState<'securepay' | 'manual'>('manual');
  const [securePayError, setSecurePayError] = useState('');

  const securePayActive = isSecurePayActive(paymentSettings);

  const enabledPayments = useMemo(
    () => (paymentSettings.methods || []).filter((m) => m.isEnabled),
    [paymentSettings]
  );

  const activePaymentConfig = useMemo(
    () => enabledPayments.find((m) => m.name === paymentMethod) || enabledPayments[0] || null,
    [enabledPayments, paymentMethod]
  );

  useEffect(() => {
    if (enabledPayments.length === 0) {
      setPaymentMethod('');
      return;
    }
    if (!enabledPayments.some((m) => m.name === paymentMethod)) {
      setPaymentMethod(enabledPayments[0].name);
    }
  }, [enabledPayments, paymentMethod]);

  function openModal(pkg: GloryPackage) {
    setSelectedPkg(pkg);
    setConfirmedCode(null);
    setConfirmedStatus('Pending');
    setConfirmedProductName('');
    setPaymentMethod(enabledPayments[0]?.name || '');
    setSecurePayError('');
    setPayChannel(isSecurePayActive(paymentSettings) ? 'securepay' : 'manual');
  }

  function closeModal() {
    setSelectedPkg(null);
  }

  const checkoutAmount = selectedPkg
    ? isPaidServiceItem(selectedPkg)
      ? Number(selectedPkg.price) || 0
      : 0
    : 0;
  const isFreePkg = Boolean(selectedPkg && checkoutAmount <= 0);
  const usingSecurePay = Boolean(!isFreePkg && securePayActive && payChannel === 'securepay');

  async function handleSecurePayStart() {
    if (!selectedPkg || !paymentSettings.securePay) return;
    if (guildId.trim().length < 3) {
      notify('Invalid Guild ID', 'error', 'Enter a valid Free Fire Guild ID.');
      return;
    }
    const currency = selectedPkg.currency || cms.settings.currency || 'BDT';
    setSecurePayError('');
    setSubmitting(true);
    try {
      const created = await submitPublicOrder({
        orderType: 'GUILD_GLORY_BOT',
        productId: selectedPkg.id,
        productName: selectedPkg.name,
        amount: checkoutAmount,
        currency,
        gameUidOrGuildId: guildId.trim(),
        paymentMethod: 'SecurePay BD',
        paymentReference: 'SP_AUTO_INIT',
      });
      const gateway = await createSecurePayCheckout({
        orderCode: created.orderCode,
        productName: selectedPkg.name,
        amount: checkoutAmount,
        currency,
        gameUidOrGuildId: guildId.trim(),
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
    if (!selectedPkg) return;
    if (guildId.trim().length < 3) {
      notify('Invalid Guild ID', 'error', 'Enter a valid Free Fire Guild ID.');
      return;
    }
    if (!isFreePkg) {
      if (!activePaymentConfig) {
        notify('Checkout unavailable', 'error', 'No public Instant Pay method is currently active.');
        return;
      }
      if (paymentReference.trim().length < 4) {
        notify('Invalid TrxID', 'error', 'Please enter a valid Transaction ID (TrxID).');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = await submitPublicOrder({
        orderType: 'GUILD_GLORY_BOT',
        productId: selectedPkg.id,
        productName: selectedPkg.name,
        amount: checkoutAmount,
        currency: selectedPkg.currency || cms.settings.currency || 'BDT',
        gameUidOrGuildId: guildId.trim(),
        paymentMethod: isFreePkg ? 'FREE' : activePaymentConfig?.name || 'Instant Pay',
        paymentReference: isFreePkg ? 'FREE_CLAIM' : paymentReference.trim(),
      });
      setConfirmedCode(result.orderCode);
      setConfirmedStatus(result.status);
      setConfirmedProductName(selectedPkg.name);
      setGuildId('');
      setPaymentReference('');
      notify(
        result.status === 'Confirmed' ? 'Instant Pay Verified!' : 'Guild Glory order submitted',
        'success',
        `Order Code: ${result.orderCode}`
      );
    } catch (err) {
      notify(
        'Order failed',
        'error',
        err instanceof Error ? err.message : 'Unable to submit order.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8 sm:pt-6 sm:pb-10 space-y-8 sm:space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/gaming-store"
            className="btn-3d btn-3d-glass inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#111827] hover:text-[#12B83B]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Services
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827]">
            Guild Glory Bot Shop
          </h1>
          <p className="text-sm text-[#4B5563] max-w-2xl leading-relaxed">
            Managed guild glory progression packages. Only your Guild ID and open-slot approval are needed—never share personal account passwords.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          <Link
            to="/track-order"
            className="btn-3d btn-3d-glass px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Track Order Status
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="two-col-card-grid gap-3 sm:gap-5 lg:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-60 sm:h-80 rounded-[18px] bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : packages.length === 0 ? (
        <div className="cyber-card p-10 text-center space-y-2">
          <Shield className="w-8 h-8 text-[#2563EB] mx-auto" />
          <p className="font-display text-lg font-semibold text-[#111827]">
            No Guild Glory packages currently active
          </p>
          <p className="text-sm text-[#4B5563]">
            Please check back shortly or message support via the Contact page.
          </p>
        </div>
      ) : (
        <div className="two-col-card-grid gap-3 sm:gap-5 lg:gap-6">
          {packages.map((pkg, index) => (
            <motion.div
              key={pkg.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{
                duration: 0.34,
                delay: Math.min((index % 6) * 0.06, 0.3),
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`cyber-card cyber-card-blue group min-w-0 flex flex-col overflow-hidden ${
                !pkg.inStock ? 'opacity-65' : ''
              }`}
            >
              {resolveCardBanner(pkg.id, pkg.imageUrl) && (
                <div className="relative">
                  <CardBanner
                    src={resolveCardBanner(pkg.id, pkg.imageUrl)}
                    alt={pkg.name}
                    fallbackLabel={pkg.name}
                  />
                  {pkg.discountBadge && (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold shadow-xs">
                      {pkg.discountBadge}
                    </span>
                  )}
                </div>
              )}

              <div className="flex-1 p-3 sm:p-4 lg:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0">
                <div className="space-y-1.5 sm:space-y-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] font-semibold truncate">
                      {pkg.gloryTarget}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold shrink-0 hidden sm:inline ${
                        pkg.inStock
                          ? 'bg-[#12B83B]/12 text-[#0E8A2B]'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {pkg.inStock ? 'Slots Open' : 'Out of Stock'}
                    </span>
                  </div>

                  <h2 className="font-display text-sm sm:text-base lg:text-lg font-semibold text-[#111827] line-clamp-1">
                    {pkg.name}
                  </h2>

                  <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed line-clamp-2">
                    {pkg.description}
                  </p>

                  <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#6B7280] tabular-nums">
                    <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-[#2563EB]" />
                    <span className="truncate">{pkg.estimatedTime}</span>
                  </div>

                  {pkg.features && pkg.features.length > 0 && (
                    <ul className="space-y-1 pt-1 hidden sm:block">
                      {pkg.features.slice(0, 2).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 text-xs text-[#4B5563]">
                          <Check className="w-3.5 h-3.5 text-[#12B83B] shrink-0 mt-0.5" />
                          <span className="line-clamp-1">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-2.5 sm:pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                  <div className="tabular-nums min-w-0">
                    {isPaidServiceItem(pkg) ? (
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <p className="font-display text-sm sm:text-lg font-bold text-[#12B83B] truncate">
                          {pkg.price} {pkg.currency}
                        </p>
                        {pkg.oldPrice && pkg.oldPrice > pkg.price && (
                          <span className="text-xs text-[#9CA3AF] line-through">
                            {pkg.oldPrice} {pkg.currency}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-[#0E8A2B] font-display text-xs font-extrabold">
                        FREE
                      </span>
                    )}
                    <p
                      className={`text-[11px] font-semibold sm:hidden ${
                        pkg.inStock ? 'text-[#12B83B]' : 'text-rose-600'
                      }`}
                    >
                      {pkg.inStock ? 'Slots Open' : 'Out of Stock'}
                    </p>
                  </div>
                  {pkg.inStock && pkg.purchaseLink ? (
                    <a
                      href={pkg.purchaseLink}
                      target={pkg.purchaseLink.startsWith('http') ? '_blank' : undefined}
                      rel={pkg.purchaseLink.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="btn-3d btn-3d-green w-full sm:w-auto px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold text-center whitespace-nowrap shrink-0"
                    >
                      {pkg.buttonText || (isPaidServiceItem(pkg) ? 'Purchase' : 'Claim Free')}
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={!pkg.inStock}
                      onClick={() => openModal(pkg)}
                      className="btn-3d btn-3d-green w-full sm:w-auto px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {pkg.inStock
                        ? pkg.buttonText || (isPaidServiceItem(pkg) ? 'Purchase' : 'Claim Free')
                        : 'Out of Stock'}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Guild Glory Order Modal */}
      <AnimatePresence>
        {selectedPkg && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeModal}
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
                    Guild Glory Bot Order
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#111827] mt-0.5">
                    {selectedPkg.name}
                  </h2>
                  <p className="font-display text-sm font-bold text-[#12B83B] tabular-nums mt-1">
                    {selectedPkg.gloryTarget} ·{' '}
                    {isFreePkg
                      ? 'Free (0 BDT)'
                      : `${checkoutAmount} ${selectedPkg.currency}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {confirmedCode ? (
                <LiveOrderStatusPanel
                  orderCode={confirmedCode}
                  initialStatus={confirmedStatus}
                  productName={confirmedProductName}
                  onClose={closeModal}
                />
              ) : (
                <form onSubmit={handleOrderSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                      Guild ID *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={64}
                      value={guildId}
                      onChange={(e) => setGuildId(e.target.value)}
                      placeholder="e.g. 3019485712"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                    />
                  </div>

                  {!isFreePkg && securePayActive && (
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

                  {usingSecurePay && paymentSettings.securePay && (
                    <SecurePayAutoPayPanel
                      config={paymentSettings.securePay}
                      amountLabel={`${checkoutAmount} ${selectedPkg.currency}`}
                      submitting={submitting}
                      errorMessage={securePayError}
                      onPayClick={() => void handleSecurePayStart()}
                      onSwitchToManual={() => setPayChannel('manual')}
                    />
                  )}

                  {!isFreePkg && !usingSecurePay && (
                    <>
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="block text-xs font-medium text-[#4B5563]">
                            Instant Pay Method *
                          </label>
                          <span className="text-[11px] font-bold text-[#0F9D32] tabular-nums">
                            Payable: {checkoutAmount} {selectedPkg.currency}
                          </span>
                        </div>
                        {enabledPayments.length === 0 ? (
                          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                            No Instant Pay methods are currently public. Please check back soon.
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
                              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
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
                    </>
                  )}

                  {isFreePkg && (
                    <div className="flex items-start gap-2 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#12B83B]" />
                      <span>
                        Free package — কোনো পেমেন্ট বা TrxID লাগবে না। সরাসরি ক্লেইম করুন।
                      </span>
                    </div>
                  )}

                  <ServerProcessingPatienceNotice />

                  {!usingSecurePay && (
                    <button
                      type="submit"
                      disabled={submitting || (!isFreePkg && enabledPayments.length === 0)}
                      className="btn-3d btn-3d-green w-full py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      {submitting
                        ? 'Submitting Order...'
                        : isFreePkg
                        ? 'Claim Free Package'
                        : 'Submit Guild Glory Order'}
                    </button>
                  )}
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
