import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { CheckCircle2, Clock, Search, XCircle } from 'lucide-react';
import { useCmsState } from '../hooks/useCmsState';
import { trackPublicOrder, verifySecurePayPayment } from '../services/cmsService';
import { subscribeOrderTracker } from '../services/firestoreService';
import type { OrderStatus, OrderTracker } from '../types';
import { formatTimestamp } from '../utils/validation';

const STATUS_STYLE: Record<OrderStatus, string> = {
  Pending: 'text-amber-700',
  'Payment Review': 'text-[#2563EB]',
  Confirmed: 'text-[#2563EB]',
  Processing: 'text-indigo-600',
  Completed: 'text-[#12B83B]',
  Cancelled: 'text-rose-600',
};

export function OrderTrackingPage() {
  const { cms } = useCmsState();
  const [searchParams] = useSearchParams();
  const initialCode = searchParams.get('code') || '';
  const spStatus = (searchParams.get('sp_status') || '').toLowerCase();
  const returnedTrxId =
    searchParams.get('transactionId') ||
    searchParams.get('transaction_id') ||
    searchParams.get('trx_id') ||
    '';

  const [orderCode, setOrderCode] = useState(initialCode);
  const [result, setResult] = useState<OrderTracker | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [verifyState, setVerifyState] = useState<
    'idle' | 'checking' | 'completed' | 'pending' | 'mismatch' | 'failed'
  >('idle');
  const [verifiedTrxId, setVerifiedTrxId] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');

  async function runLookup(codeToFind: string) {
    const clean = codeToFind.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    setSearched(true);
    try {
      const tracker = await trackPublicOrder(clean);
      setResult(tracker);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up order status.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialCode) {
      void runLookup(initialCode);
    }
  }, [initialCode]);

  useEffect(() => {
    if (!returnedTrxId || spStatus !== 'success') return;
    let active = true;
    setVerifyState('checking');
    setVerifyMessage('');
    verifySecurePayPayment({
      transactionId: returnedTrxId,
      orderCode: initialCode || undefined,
      baseUrl: cms.paymentSettings?.securePay?.baseUrl,
      apiMode: cms.paymentSettings?.securePay?.apiMode,
    })
      .then((res) => {
        if (!active) return;
        if (res.amountMismatch || res.currencyMismatch || res.duplicateTransaction) {
          setVerifyState('mismatch');
          setVerifyMessage(
            res.duplicateTransaction
              ? 'এই Transaction ID ইতিমধ্যে অন্য একটি অর্ডারে ব্যবহৃত হয়েছে।'
              : 'পেমেন্ট পরিমাণ বা কারেন্সি অর্ডারের সাথে মিলেনি। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।'
          );
        } else if (
          res.ok &&
          res.paid &&
          String(res.status || '').toUpperCase() === 'COMPLETED'
        ) {
          setVerifyState('completed');
          setVerifiedTrxId(res.transaction_id || res.transactionId || returnedTrxId);
          if (initialCode) {
            void runLookup(initialCode);
          }
        } else if (res.ok) {
          setVerifyState('pending');
        } else {
          setVerifyState('failed');
          setVerifyMessage(res.error || 'সার্ভার থেকে পেমেন্ট যাচাই করা যায়নি।');
        }
      })
      .catch(() => {
        if (active) {
          setVerifyState('failed');
          setVerifyMessage('নেটওয়ার্ক ত্রুটির কারণে পেমেন্ট যাচাই করা যায়নি।');
        }
      });
    return () => {
      active = false;
    };
  }, [
    returnedTrxId,
    spStatus,
    initialCode,
    cms.paymentSettings?.securePay?.baseUrl,
    cms.paymentSettings?.securePay?.apiMode,
  ]);

  const activeOrderCode = result?.orderCode;
  useEffect(() => {
    if (!activeOrderCode) return;
    const unsubscribe = subscribeOrderTracker(
      activeOrderCode,
      (liveTracker) => {
        if (liveTracker) {
          setResult(liveTracker);
        }
      },
      () => {
        // Non-fatal listener fallback
      }
    );
    return () => unsubscribe();
  }, [activeOrderCode]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runLookup(orderCode);
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="space-y-2">
        <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#12B83B]">
          Order Status Lookup
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827]">
          Track Your Order
        </h1>
        <p className="text-sm text-[#4B5563] leading-relaxed">
          Enter the unique Order ID shown after submitting your order (for example, LD-8A4K29P1). Private customer contact and payment details remain hidden.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="cyber-card flex flex-col sm:flex-row gap-3 p-4"
      >
        <div className="relative flex-1 rounded-xl">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
            placeholder="Enter Order Code (e.g. LD-8F4A29C1)"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] placeholder-slate-400 focus:outline-none focus:border-[#12B83B]"
            required
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="btn-3d btn-3d-green px-6 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          {loading ? 'Checking...' : 'Check Status'}
        </button>
      </form>

      {spStatus === 'success' && verifyState === 'checking' && (
        <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-blue-900">
          SecurePay BD পেমেন্ট যাচাই করা হচ্ছে... অনুগ্রহ করে কয়েক মুহূর্ত অপেক্ষা করুন।
        </div>
      )}

      {spStatus === 'success' && verifyState === 'completed' && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 space-y-1">
          <p className="font-bold">SecurePay BD পেমেন্ট ভেরিফায়েড (Paid / Verified)!</p>
          <p className="text-xs text-emerald-800">
            পেমেন্ট সফলভাবে সার্ভার থেকে যাচাই হয়েছে। অর্ডার ডেলিভারি প্রক্রিয়ায় পাঠানো হয়েছে।
          </p>
          {verifiedTrxId && (
            <p className="font-mono text-xs">Transaction ID: {verifiedTrxId}</p>
          )}
        </div>
      )}

      {spStatus === 'success' && verifyState === 'pending' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
          আপনার SecurePay BD পেমেন্ট এখনো যাচাই প্রক্রিয়াধীন রয়েছে। পেমেন্ট নিশ্চিত না হওয়া পর্যন্ত অর্ডার Pending থাকবে।
        </div>
      )}

      {spStatus === 'success' && verifyState === 'mismatch' && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-900 space-y-1">
          <p className="font-bold">পেমেন্ট যাচাইয়ে অসামঞ্জস্য পাওয়া গেছে</p>
          <p className="text-xs">{verifyMessage}</p>
        </div>
      )}

      {spStatus === 'success' && verifyState === 'failed' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 space-y-1">
          <p className="font-bold">পেমেন্ট এখনো স্বয়ংক্রিয়ভাবে যাচাই হয়নি</p>
          <p className="text-xs">
            {verifyMessage || 'কিছুক্ষণ পর পেজ রিফ্রেশ করুন অথবা ম্যানুয়ালি অর্ডার কোড দিয়ে চেক করুন।'}
          </p>
        </div>
      )}

      {spStatus === 'success' && verifyState === 'idle' && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900">
          SecurePay BD থেকে ফিরে আসার জন্য ধন্যবাদ! নিচে আপনার অর্ডারের লাইভ স্ট্যাটাস দেখা যাচ্ছে। ব্যাকএন্ড পেমেন্ট যাচাই সম্পন্ন হলে স্ট্যাটাস আপডেট হবে।
        </div>
      )}

      {spStatus === 'cancel' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
          SecurePay BD পেমেন্ট বাতিল করা হয়েছে। আপনি চাইলে পুনরায় চেষ্টা করতে পারেন অথবা ম্যানুয়াল Instant Pay দিয়ে অর্ডার করতে পারেন।
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {searched && !loading && !result && !error && (
        <div className="cyber-card p-8 text-center space-y-2">
          <XCircle className="w-8 h-8 text-[#6B7280] mx-auto" />
          <h2 className="font-display text-lg font-semibold text-[#111827]">Order not found</h2>
          <p className="text-sm text-[#4B5563]">
            Double-check your Order Code and try again.
          </p>
        </div>
      )}

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="cyber-card cyber-card-green p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs text-[#6B7280]">Order Code</p>
              <p className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                {result.orderCode}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#6B7280]">Current Status</p>
              <p
                className={`inline-flex items-center gap-1.5 text-sm font-bold mt-0.5 ${
                  STATUS_STYLE[result.status] || 'text-[#111827]'
                }`}
              >
                {result.status === 'Completed' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Clock className="w-4 h-4" />
                )}
                <span>{result.status}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm tabular-nums">
            <div>
              <p className="text-xs text-[#6B7280]">Service</p>
              <p className="font-semibold text-[#111827] mt-0.5">
                {result.orderType === 'FREE_FIRE_TOPUP'
                  ? 'Free Fire Top-Up'
                  : result.orderType === 'TOOL_ACCESS'
                  ? 'Tool Access'
                  : 'Guild Glory Bot'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Package</p>
              <p className="font-semibold text-[#111827] mt-0.5">{result.productName}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Amount</p>
              <p className="font-display font-bold text-[#12B83B] mt-0.5">
                {result.amount <= 0 ? 'FREE' : `${result.amount} ${result.currency}`}
              </p>
            </div>
          </div>

          {result.publicNote && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-semibold text-[#4B5563]">Fulfillment Update</p>
              <p className="text-sm text-[#111827]">{result.publicNote}</p>
            </div>
          )}

          <p className="text-xs text-[#6B7280] tabular-nums">
            Last updated: {formatTimestamp(result.updatedAt)}
          </p>
        </motion.div>
      )}
    </div>
  );
}
