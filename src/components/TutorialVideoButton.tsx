import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';

interface TutorialVideoButtonProps {
  onClick: () => void;
  label?: string;
  size?: 'card' | 'detail';
  className?: string;
}

const DEFAULT_LABEL = 'কীভাবে ডাউনলোড করবেন (ভিডিও দেখুন)';

export function TutorialVideoButton({
  onClick,
  label = DEFAULT_LABEL,
  size = 'card',
  className = '',
}: TutorialVideoButtonProps) {
  const viewportRef = useRef<HTMLSpanElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);

  const [shouldScroll, setShouldScroll] = useState(false);
  const [durationSec, setDurationSec] = useState(9);

  const checkOverflow = useCallback(() => {
    const viewport = viewportRef.current;
    const measure = measureRef.current;
    if (!viewport || !measure) return;

    const containerWidth = viewport.clientWidth;
    const textWidth = measure.scrollWidth;

    if (containerWidth > 0 && textWidth > containerWidth + 1) {
      setShouldScroll(true);
      const computed = Math.max(7, Math.min(18, Number(((textWidth + 32) / 26).toFixed(1))));
      setDurationSec(computed);
    } else {
      setShouldScroll(false);
    }
  }, []);

  useLayoutEffect(() => {
    checkOverflow();
  }, [label, size, checkOverflow]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    let cancelled = false;

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!cancelled) checkOverflow();
          })
        : null;

    observer?.observe(viewport);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) checkOverflow();
      });
    }

    const onResize = () => {
      if (!cancelled) checkOverflow();
    };
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [checkOverflow]);

  const isCard = size === 'card';
  const textSizeClass = isCard ? 'text-[11px] sm:text-xs' : 'text-sm';
  const paddingClass = isCard ? 'px-2.5 py-2 min-h-[38px]' : 'px-4 py-2.5 min-h-[44px]';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`btn-3d btn-3d-video group/vid inline-flex items-center gap-2 ${paddingClass} ${textSizeClass} font-semibold tracking-[0.01em] cursor-pointer ${className}`}
    >
      <span
        aria-hidden="true"
        className={`${
          isCard ? 'w-5 h-5' : 'w-6 h-6'
        } rounded-full bg-white/20 border border-white/30 flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover/vid:scale-105`}
      >
        <Play
          className={`${
            isCard ? 'w-2.5 h-2.5' : 'w-3 h-3'
          } fill-white text-white translate-x-[0.5px]`}
        />
      </span>

      <span
        ref={viewportRef}
        className={`relative flex-1 min-w-0 overflow-hidden select-none ${
          shouldScroll ? 'lala-marquee-mask text-left' : 'text-center'
        }`}
      >
        {/* Off-flow span with identical typography for exact width comparison */}
        <span
          ref={measureRef}
          aria-hidden="true"
          className={`pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap ${textSizeClass} font-semibold tracking-[0.01em]`}
        >
          {label}
        </span>

        {shouldScroll ? (
          <span
            className="lala-marquee-track"
            style={{ '--marquee-duration': `${durationSec}s` } as CSSProperties}
          >
            <span className="inline-block whitespace-nowrap pr-8">{label}</span>
            <span aria-hidden="true" className="inline-block whitespace-nowrap pr-8">
              {label}
            </span>
          </span>
        ) : (
          <span className="block w-full text-center whitespace-nowrap">{label}</span>
        )}
      </span>
    </button>
  );
}
