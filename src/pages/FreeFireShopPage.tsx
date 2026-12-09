import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Copy, Gem, ShieldAlert, X } from 'lucide-react';
import { CardBanner } from '../components/CardBanner';
import { useToast } from '../components/Toast';
import { resolveCardBanner } from '../config/banners';
import { useCmsState } from '../hooks/useCmsState';
import { submitPublicOrder } from '../services/cmsService';
import type { TopupProduct, TopupProductType } from '../types';

const TYPE_LABELS: Record<'ALL' | TopupProductType, string> = {
  ALL: 'All Packages',
  DIAMOND_TOPUP: 'Diamond Top-Ups',
  WEEKLY_MEMBERSHIP: 'Weekly Membership',
  MONTHLY_MEMBERSHIP: 'Monthly Membership',
  CUSTOM: 'Special Packs',
};

export function FreeFireShopPage() {
  const { notify } = useToast();
  const { cms, loading } = useCmsState();
  const products = useMemo(
    () =>
      (cms.topupProducts || [])
        .filter((p) => p.isEnabled)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [cms.topupProducts]
  );
  const paymentSettings = cms.paymentSettings;

  const [filterType, setFilterType] = useState<'ALL' | TopupProductType>('ALL');
  const [selectedProduct, setSelectedProduct] = useState<TopupProduct | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [playerUid, setPlayerUid] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);

  const enabledPayments = useMemo(
    () => (paymentSettings.methods || []).filter((m) => m.isEnabled),
    [paymentSettings]
  );

  const activePaymentConfig = useMemo(
    () => enabledPayments.find((m) => m.name === paymentMethod) || enabledPayments[0],
    [enabledPayments, paymentMethod]
  );

  const filteredProducts = useMemo(() => {
    if (filterType === 'ALL') return products;
    return products.filter((p) => p.productType === filterType);
  }, [products, filterType]);

  function openOrderModal(product: TopupProduct) {
    setSelectedProduct(product);
    setConfirmedCode(null);
    if (!paymentMethod && enabledPayments[0]) {
      setPaymentMethod(enabledPayments[0].name);
    }
  }

  function closeOrderModal() {
    setSelectedProduct(null);
  }

  async function handleOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProduct) return;
    if (!/^[a-zA-Z0-9_-]{4,32}$/.test(playerUid.trim())) {
      notify('Invalid Player UID', 'error', 'Enter a valid Free Fire UID (4–32 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const { orderCode } = await submitPublicOrder({
        orderType: 'FREE_FIRE_TOPUP',
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        amount: selectedProduct.price,
        currency: selectedProduct.currency || cms.settings.currency || 'BDT',
        customerName,
        gameUidOrGuildId: playerUid.trim(),
        contactInfo,
        paymentMethod: paymentMethod || activePaymentConfig?.name || 'Manual Transfer',
        paymentReference,
        customerNotes,
      });
      setConfirmedCode(orderCode);
      setCustomerName('');
      setPlayerUid('');
      setContactInfo('');
      setPaymentReference('');
      setCustomerNotes('');
      notify('Order submitted', 'success', `Order Code: ${orderCode}`);
    } catch (err) {
      notify(
        'Order submission failed',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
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
            Free Fire Top-Up Shop
          </h1>
          <p className="text-sm text-[#4B5563] max-w-2xl leading-relaxed">
            Select a diamond package or membership below. All payments are verified manually by Admin before UID fulfillment—never share your account password.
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

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-white border border-slate-200 shadow-xs">
          {(['ALL', 'DIAMOND_TOPUP', 'WEEKLY_MEMBERSHIP', 'MONTHLY_MEMBERSHIP', 'CUSTOM'] as const).map(
            (typeKey) => (
              <button
                key={typeKey}
                type="button"
                onClick={() => setFilterType(typeKey)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  filterType === typeKey
                    ? 'btn-3d btn-3d-green'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {TYPE_LABELS[typeKey]}
              </button>
            )
          )}
        </div>
      </div>

      {loading ? (
        <div className="two-col-card-grid gap-3 sm:gap-5 lg:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-56 sm:h-72 rounded-[18px] bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="cyber-card p-10 text-center space-y-2">
          <Gem className="w-8 h-8 text-[#12B83B] mx-auto" />
          <p className="font-display text-lg font-semibold text-[#111827]">
            No packages available in this category
          </p>
          <p className="text-sm text-[#4B5563]">
            Check another package category or contact support for custom diamond amounts.
          </p>
        </div>
      ) : (
        <div className="two-col-card-grid gap-3 sm:gap-5 lg:gap-6">
          {filteredProducts.map((product, index) => (
            <motion.div
              key={product.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{
                duration: 0.34,
                delay: Math.min((index % 6) * 0.06, 0.3),
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`cyber-card cyber-card-green group min-w-0 flex flex-col overflow-hidden ${
                !product.inStock ? 'opacity-65' : ''
              }`}
            >
              {resolveCardBanner(product.id, product.imageUrl) && (
                <div className="relative">
                  <CardBanner
                    src={resolveCardBanner(product.id, product.imageUrl)}
                    alt={product.name}
                    fallbackLabel={product.name}
                  />
                  {product.discountBadge && (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold shadow-xs">
                      {product.discountBadge}
                    </span>
                  )}
                </div>
              )}

              <div className="flex-1 p-3 sm:p-4 lg:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0">
                <div className="space-y-1.5 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] font-semibold truncate">
                      {TYPE_LABELS[product.productType]}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold shrink-0 hidden sm:inline ${
                        product.inStock
                          ? 'bg-[#12B83B]/12 text-[#0E8A2B]'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {product.inStock ? 'Available' : 'Out of Stock'}
                    </span>
                  </div>

                  <h2 className="font-display text-sm sm:text-base lg:text-lg font-semibold text-[#111827] line-clamp-1">
                    {product.name}
                  </h2>

                  <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed line-clamp-2">
                    {product.description}
                  </p>

                  {product.bonusText && (
                    <p className="text-[11px] sm:text-xs text-[#6B7280] truncate">
                      {product.bonusText}
                    </p>
                  )}
                </div>

                <div className="pt-2.5 sm:pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                  <div className="tabular-nums min-w-0">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <p className="font-display text-sm sm:text-lg font-bold text-[#12B83B] truncate">
                        {product.price} {product.currency}
                      </p>
                      {product.oldPrice && product.oldPrice > product.price && (
                        <span className="text-xs text-[#9CA3AF] line-through">
                          {product.oldPrice} {product.currency}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] font-semibold sm:hidden ${
                        product.inStock ? 'text-[#12B83B]' : 'text-rose-600'
                      }`}
                    >
                      {product.inStock ? 'Available' : 'Out of Stock'}
                    </p>
                  </div>
                  {product.inStock && product.purchaseLink ? (
                    <a
                      href={product.purchaseLink}
                      target={product.purchaseLink.startsWith('http') ? '_blank' : undefined}
                      rel={product.purchaseLink.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="btn-3d btn-3d-green w-full sm:w-auto px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold text-center whitespace-nowrap shrink-0"
                    >
                      {product.buttonText || 'Purchase'}
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={!product.inStock}
                      onClick={() => openOrderModal(product)}
                      className="btn-3d btn-3d-green w-full sm:w-auto px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {product.inStock ? product.buttonText || 'Purchase' : 'Out of Stock'}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Order Checkout Modal */}
      <AnimatePresence>
        {selectedProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeOrderModal}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative z-10 w-full max-w-lg rounded-[18px] bg-white border border-slate-200 p-6 shadow-2xl my-8"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#2563EB]">
                    Free Fire Top-Up Order
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#111827] mt-0.5">
                    {selectedProduct.name}
                  </h2>
                  <p className="font-display text-sm font-bold text-[#12B83B] tabular-nums mt-1">
                    Total: {selectedProduct.price} {selectedProduct.currency}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeOrderModal}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {confirmedCode ? (
                <div className="py-6 space-y-5">
                  <div className="flex items-center gap-3 text-[#12B83B]">
                    <CheckCircle2 className="w-6 h-6 shrink-0" />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#111827]">
                        Order Submitted — Pending Verification
                      </h3>
                      <p className="text-xs text-[#4B5563]">
                        Save your Order Code below to check fulfillment progress.
                      </p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                      {confirmedCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(confirmedCode);
                        notify('Copied Order Code', 'success', confirmedCode);
                      }}
                      className="btn-3d btn-3d-glass inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/track-order?code=${confirmedCode}`}
                      className="btn-3d btn-3d-green flex-1 text-center px-4 py-2.5 text-sm font-semibold"
                    >
                      Track Order Status
                    </Link>
                    <button
                      type="button"
                      onClick={closeOrderModal}
                      className="btn-3d btn-3d-glass px-4 py-2.5 text-sm font-medium"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleOrderSubmit} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Full name"
                        className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        Free Fire Player UID *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={32}
                        value={playerUid}
                        onChange={(e) => setPlayerUid(e.target.value)}
                        placeholder="e.g. 2481920451"
                        className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                      Contact Information (WhatsApp / Telegram / Email) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={contactInfo}
                      onChange={(e) => setContactInfo(e.target.value)}
                      placeholder="WhatsApp number or Telegram handle"
                      className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-[#4B5563]">
                      Payment Method *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {enabledPayments.map((method) => (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setPaymentMethod(method.name)}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                            paymentMethod === method.name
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
                          <span className="font-mono font-semibold text-[#2563EB] select-all">
                            {activePaymentConfig.accountNumber}
                          </span>
                        </div>
                        <p className="text-[#4B5563] leading-relaxed">
                          {activePaymentConfig.instructions}
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                      Transaction ID / Payment Reference *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="Paste TrxID or sender number"
                      className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                      Additional Notes (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Any delivery preference"
                      className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
                    />
                  </div>

                  <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      Payments are marked Pending until verified manually by Admin.
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-3d btn-3d-green w-full py-2.5 text-sm font-semibold disabled:opacity-60"
                  >
                    {submitting ? 'Submitting Order...' : 'Confirm & Submit Order'}
                  </button>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
