import { AlertTriangle, Clock } from 'lucide-react';

export function PaymentVerificationDisclaimerBanner() {
  return (
    <div className="rounded-xl bg-amber-50/90 border border-amber-300/90 p-3 text-xs text-amber-950 space-y-1.5">
      <div className="flex items-center gap-1.5 font-bold text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
        <span>পেমেন্টের আগে অবশ্যই নম্বর যাচাই করুন</span>
      </div>
      <p className="leading-relaxed text-amber-900/95">
        প্রতিটি পারচেজ বা পেমেন্ট করার আগে এই পেজ থেকে সর্বশেষ পেমেন্ট নম্বরটি ভালোভাবে চেক করে নিন। নিরাপত্তার স্বার্থে পেমেন্ট নম্বর নির্দিষ্ট সময় পর পর আপডেট বা পরিবর্তন হতে পারে — তাই পুরোনো বা সেভ করা নম্বরে টাকা পাঠাবেন না।
      </p>
      <p className="leading-relaxed font-semibold text-rose-800 bg-rose-50/80 border border-rose-200/80 rounded-lg px-2.5 py-1.5">
        দায়িত্ব পরিত্যাগ: গ্রাহক নিজে ভুল নম্বরে টাকা পাঠালে বা ভুল তথ্য (যেমন ভুল UID বা TrxID) দিলে তার কোনো দায়ভার ওয়েবসাইট বা অ্যাডমিন নেবে না।
      </p>
    </div>
  );
}

export function ServerProcessingPatienceNotice() {
  return (
    <div className="rounded-xl bg-blue-50/90 border border-blue-200 p-3 text-xs text-blue-950 flex items-start gap-2">
      <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#2563EB]" />
      <p className="leading-relaxed">
        <strong className="font-bold">সার্ভার ও প্রসেসিং তথ্য:</strong> সার্ভার লোড বা নেটওয়ার্ক সিঙ্কের কারণে অর্ডার প্রসেস হতে কিছুটা সময় লাগতে পারে। ভয় বা বিভ্রান্ত হবেন না — অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।
      </p>
    </div>
  );
}
