import { SafeImage } from './SafeImage';

interface CardBannerProps {
  src?: string;
  alt: string;
  fallbackLabel?: string;
}

export function CardBanner({ src, alt, fallbackLabel }: CardBannerProps) {
  return (
    <div className="relative w-full aspect-[16/10] overflow-hidden rounded-t-[17px] bg-slate-100 shrink-0">
      <SafeImage
        src={src}
        alt={alt}
        fallbackLabel={fallbackLabel || alt}
        className="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
      />
      {/* Soft Gradient Fade at the Bottom Edge */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white/95 via-white/35 to-transparent"
        aria-hidden="true"
      />
      {/* Thin Green-to-Blue Gradient Accent Line Under Banner */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-gradient-to-r from-[#12B83B] via-[#10B981] to-[#2563EB]"
        aria-hidden="true"
      />
    </div>
  );
}
