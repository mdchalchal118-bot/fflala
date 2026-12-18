import { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { isSafeUrl } from '../utils/validation';

function splitBrandName(rawName: string): { lead: string; tail: string } {
  const normalized =
    !rawName || rawName.trim().toUpperCase() === 'LALA DIGITAL'
      ? 'FF LALA HUB'
      : rawName.trim();
  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { lead: normalized, tail: '' };
  }
  const tail = parts[parts.length - 1];
  const lead = parts.slice(0, -1).join(' ');
  return { lead, tail };
}

export function BrandLogo({
  siteName = 'FF LALA HUB',
  logoUrl,
  size = 'header',
  className = '',
}: {
  siteName?: string;
  logoUrl?: string;
  size?: 'header' | 'footer' | 'admin';
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const validLogo = Boolean(logoUrl && isSafeUrl(logoUrl) && !imgError);
  const { lead, tail } = splitBrandName(siteName);

  const imgSizeMap = {
    header: 'h-7 sm:h-8 w-auto max-w-[116px] sm:max-w-[144px] shrink-0',
    footer: 'h-6 sm:h-7 w-auto max-w-[112px] sm:max-w-[132px] shrink-0',
    admin: 'h-7 sm:h-8 w-auto max-w-[116px] sm:max-w-[140px] shrink-0',
  };

  const textSizeMap = {
    header: 'text-[16px] sm:text-xl',
    footer: 'text-sm sm:text-base',
    admin: 'text-base sm:text-lg',
  };

  const wordmark = (
    <span
      className={`font-display font-extrabold uppercase tracking-[-0.03em] leading-none whitespace-nowrap truncate select-none ${textSizeMap[size]}`}
    >
      <span style={{ color: 'var(--theme-accent-green)' }}>{lead}</span>
      {tail && <span className="text-[#111827] ml-1">{tail}</span>}
    </span>
  );

  if (validLogo) {
    return (
      <span className={`inline-flex items-center gap-2 sm:gap-2.5 min-w-0 ${className}`}>
        <img
          src={logoUrl}
          alt={siteName}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth === 0) {
              setImgError(true);
            }
          }}
          onError={() => setImgError(true)}
          className={`${imgSizeMap[size]} object-contain select-none`}
        />
        {wordmark}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
      <span
        className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-[10px] border shrink-0"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--theme-accent-green) 11%, transparent)',
          borderColor: 'color-mix(in srgb, var(--theme-accent-green) 28%, transparent)',
          color: 'var(--theme-accent-green)',
        }}
      >
        <Flame className="w-4 h-4" />
      </span>
      {wordmark}
    </span>
  );
}
