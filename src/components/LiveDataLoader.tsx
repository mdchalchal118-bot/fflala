interface LiveDataLoaderProps {
  label?: string;
}

export function LiveDataLoader({ label = 'লাইভ ডেটা লোড হচ্ছে...' }: LiveDataLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full py-12 sm:py-16 flex items-center justify-center"
    >
      <div className="inline-flex flex-col items-center gap-3 px-7 py-6 rounded-2xl bg-[#0F172A] border border-slate-700/80 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.35)]">
        <div className="w-8 h-8 rounded-full border-2 border-[#12B83B]/25 border-t-[#12B83B] animate-spin" />
        <p className="text-xs sm:text-sm font-medium text-slate-100 tracking-[0.01em]">
          {label}
        </p>
      </div>
    </div>
  );
}
