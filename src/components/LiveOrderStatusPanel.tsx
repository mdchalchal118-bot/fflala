import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Copy, XCircle } from 'lucide-react';
import { useToast } from './Toast';
import { subscribeOrderTracker } from '../services/firestoreService';
import type { OrderStatus, OrderTracker } from '../types';

export function LiveOrderStatusPanel({
  orderCode,
  initialStatus = 'Pending',
  productName,
  onClose,
  onVerified,
  extraAction,
}: {
  orderCode: string;
  initialStatus?: OrderStatus;
  productName?: string;
  onClose: () => void;
  onVerified?: (tracker: OrderTracker) => void;
  extraAction?: React.ReactNode;
}) {
  const { notify } = useToast();
  const [tracker, setTracker] = useState<OrderTracker | null>(null);
  const [liveStatus, setLiveStatus] = useState<OrderStatus>(initialStatus);

  useEffect(() => {
    setLiveStatus(initialStatus);
    setTracker(null);
    if (!orderCode) return;

    const unsubscribe = subscribeOrderTracker(
      orderCode,
      (nextTracker) => {
        if (!nextTracker) return;
        setTracker(nextTracker);
        setLiveStatus(nextTracker.status);
        if (
          nextTracker.status === 'Confirmed' ||
          nextTracker.status === 'Processing' ||
          nextTracker.status === 'Completed'
        ) {
          onVerified?.(nextTracker);
        }
      },
      () => {
        // Keep initial status gracefully on transient listener error
      }
    );

    return () => unsubscribe();
  }, [orderCode, initialStatus, onVerified]);

  const isVerified =
    liveStatus === 'Confirmed' || liveStatus === 'Processing' || liveStatus === 'Completed';
  const isCancelled = liveStatus === 'Cancelled';

  return (
    <div className="py-5 space-y-4">
      <div
        className={`p-3.5 rounded-xl border flex items-start gap-3 ${
          isVerified
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : isCancelled
            ? 'bg-rose-50 border-rose-200 text-rose-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        {isVerified ? (
          <CheckCircle2 className="w-5 h-5 shrink-0 text-[#12B83B] mt-0.5" />
        ) : isCancelled ? (
          <XCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
        ) : (
          <span className="relative flex h-3 w-3 shrink-0 mt-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#111827]">
              {isVerified
                ? `Instant Pay Verified (${liveStatus})`
                : isCancelled
                ? 'Order Cancelled'
                : 'Pending Queue · Live Sync Active'}
            </h3>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                isVerified
                  ? 'bg-[#12B83B] text-white'
                  : isCancelled
                  ? 'bg-rose-600 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {liveStatus}
            </span>
          </div>
          <p className="text-xs leading-relaxed">
            {tracker?.publicNote
              ? tracker.publicNote
              : isVerified
              ? `${productName || 'Order'} is verified and active.`
              : isCancelled
              ? 'This order was cancelled. Contact support if you need assistance.'
              : 'আপনার অর্ডারটি Pending Queue-তে রয়েছে। সার্ভার লোড বা নেটওয়ার্ক সিঙ্কের কারণে ভেরিফিকেশনে কিছুটা সময় লাগতে পারে — ভয় পাবেন না, অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।'}
          </p>
          {!isVerified && !isCancelled && (
            <p className="text-[11px] font-medium text-amber-800 pt-0.5">
              এই স্ক্রিনটি লাইভ সিঙ্ক হচ্ছে — অ্যাডমিন বা অটো-SMS ম্যাচ হওয়ার সাথে সাথেই স্ট্যাটাস আপডেট হবে।
            </p>
          )}
        </div>
      </div>

      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-[#6B7280] font-medium">Order Code</p>
          <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
            {orderCode}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(orderCode);
            notify('Copied Order Code', 'success', orderCode);
          }}
          className="btn-3d btn-3d-glass inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy
        </button>
      </div>

      {extraAction}

      <div className="flex items-center gap-3">
        <Link
          to={`/track-order?code=${orderCode}`}
          className="btn-3d btn-3d-green flex-1 text-center px-4 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Clock className="w-4 h-4" />
          <span>Track Order Status</span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="btn-3d btn-3d-glass px-4 py-2.5 text-sm font-medium cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
}
