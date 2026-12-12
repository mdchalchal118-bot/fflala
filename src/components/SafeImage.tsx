import { useEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  eager?: boolean;
  fallbackLabel?: string;
  onImageDimensions?: (dims: { width: number; height: number }) => void;
}

export function SafeImage({
  src,
  alt,
  className = '',
  style,
  eager = false,
  fallbackLabel,
  onImageDimensions,
}: SafeImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onDimensionsRef = useRef(onImageDimensions);
  onDimensionsRef.current = onImageDimensions;
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      onDimensionsRef.current?.({ width: img.naturalWidth, height: img.naturalHeight });
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 border border-slate-200 text-[#4B5563] p-4 ${className}`}
      >
        <Layers className="w-7 h-7 text-[#12B83B]/70 mb-2" />
        <span className="text-xs font-medium text-center text-[#4B5563] line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-200/80 via-slate-100 to-slate-200/80 animate-pulse"
        />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={eager ? 'eager' : 'lazy'}
        decoding={eager ? 'sync' : 'async'}
        fetchPriority={eager ? 'high' : undefined}
        style={style}
        onLoad={(e) => {
          setLoaded(true);
          const target = e.currentTarget;
          if (target.naturalWidth > 0 && target.naturalHeight > 0) {
            onImageDimensions?.({ width: target.naturalWidth, height: target.naturalHeight });
          }
        }}
        onError={() => {
          setFailed(true);
          setLoaded(true);
        }}
        className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
