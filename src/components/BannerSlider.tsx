import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Film, Volume2, VolumeX } from 'lucide-react';
import type { BannerSlide } from '../config/banners';
import { DEFAULT_BANNER_SETTINGS } from '../services/seedData';
import type { BannerObjectFit, BannerSettings } from '../types';
import { SafeImage } from './SafeImage';

interface BannerSliderProps {
  slides: BannerSlide[];
  autoPlayMs?: number;
  bannerSettings?: BannerSettings;
  forceMobilePreview?: boolean;
}

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        candidate = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        candidate = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname.startsWith('/live/')) {
        candidate = parsed.pathname.split('/')[2] || '';
      }
    }
    return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function resolveFitClass(fit?: BannerObjectFit): string {
  if (fit === 'smart' || fit === 'contain') return 'object-contain';
  if (fit === 'fill') return 'object-fill';
  return 'object-cover';
}

export function BannerSlider({
  slides,
  autoPlayMs = 4000,
  bannerSettings,
  forceMobilePreview = false,
}: BannerSliderProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [isInView, setIsInView] = useState(true);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [ratiosByUrl, setRatiosByUrl] = useState<Record<string, number>>({});

  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const count = slides.length;
  const safeIndex = count > 0 ? index % count : 0;
  const current = count > 0 ? slides[safeIndex] : undefined;

  const isVideoSlide = Boolean(current?.mediaType === 'video' && current?.videoUrl?.trim());
  const youtubeId = isVideoSlide ? extractYouTubeVideoId(current?.videoUrl) : null;
  const activeMediaKey = isVideoSlide
    ? current?.videoUrl?.trim() || current?.image?.trim() || ''
    : current?.image?.trim() || '';

  const recordMediaDimensions = useCallback(
    (mediaKey: string, width: number, height: number) => {
      if (!mediaKey || width <= 0 || height <= 0) return;
      const ratio = Number((width / height).toFixed(4));
      setRatiosByUrl((prev) => {
        if (prev[mediaKey] && Math.abs(prev[mediaKey] - ratio) < 0.01) return prev;
        return { ...prev, [mediaKey]: ratio };
      });
    },
    []
  );

  const handleCurrentImageDims = useCallback(
    (dims: { width: number; height: number }) => {
      if (activeMediaKey) {
        recordMediaDimensions(activeMediaKey, dims.width, dims.height);
      }
    },
    [activeMediaKey, recordMediaDimensions]
  );

  // Observe container visibility so off-screen banner videos pause cleanly
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setIsInView(visible);
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset per-slide media load state on slide change
  useEffect(() => {
    setVideoLoaded(false);
    setVideoError(false);
  }, [safeIndex, current?.videoUrl, current?.mediaType]);

  // Pause/play direct HTML5 video cleanly based on viewport visibility
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !isVideoSlide || youtubeId) return;
    vid.muted = muted;
    if (isInView && !videoError) {
      void vid.play().catch(() => {
        // Ignore autoplay rejection on restricted browsers
      });
    } else {
      vid.pause();
    }
  }, [isInView, muted, isVideoSlide, youtubeId, videoError, safeIndex]);

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setIndex((prev) => (prev + 1) % count);
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [count, paused, autoPlayMs]);

  if (count === 0 || !current) {
    return null;
  }

  const resolvedSettings: BannerSettings = {
    mobileHeightPx: Math.max(
      120,
      Math.min(600, bannerSettings?.mobileHeightPx ?? DEFAULT_BANNER_SETTINGS.mobileHeightPx)
    ),
    desktopHeightPx: Math.max(
      120,
      Math.min(600, bannerSettings?.desktopHeightPx ?? DEFAULT_BANNER_SETTINGS.desktopHeightPx)
    ),
    widthMode: bannerSettings?.widthMode === 'full' ? 'full' : 'boxed',
    maxWidthPx: Math.max(
      600,
      Math.min(1440, bannerSettings?.maxWidthPx ?? DEFAULT_BANNER_SETTINGS.maxWidthPx)
    ),
    objectFit: bannerSettings?.objectFit || DEFAULT_BANNER_SETTINGS.objectFit,
    borderRadiusPx: Math.max(
      0,
      Math.min(40, bannerSettings?.borderRadiusPx ?? DEFAULT_BANNER_SETTINGS.borderRadiusPx)
    ),
  };

  const effectiveFit: BannerObjectFit = current.fitMode || resolvedSettings.objectFit || 'smart';
  const fitClass = resolveFitClass(effectiveFit);
  const isSmartFit = effectiveFit === 'smart';

  const brightnessPct = Math.max(20, Math.min(200, Math.round(current.brightness ?? 100)));
  const mediaFilterStyle: React.CSSProperties | undefined =
    brightnessPct !== 100 ? { filter: `brightness(${brightnessPct}%)` } : undefined;

  const hasOverlayText = Boolean(
    current.title?.trim() || current.subtitle?.trim() || current.link?.trim()
  );
  const scrimPct =
    current.overlayOpacity !== undefined
      ? Math.max(0, Math.min(90, Math.round(current.overlayOpacity)))
      : hasOverlayText
      ? 38
      : 0;
  const scrimAlpha = scrimPct / 100;

  const detectedRatio = activeMediaKey ? ratiosByUrl[activeMediaKey] : undefined;
  const smartRatioDesktop = detectedRatio
    ? Math.max(1.45, Math.min(3.8, detectedRatio))
    : Math.max(1.8, resolvedSettings.maxWidthPx / Math.max(180, resolvedSettings.desktopHeightPx));
  const smartRatioMobile = detectedRatio
    ? Math.max(1.2, Math.min(3.0, detectedRatio))
    : 16 / 9;

  function goTo(nextIdx: number) {
    if (count <= 1) return;
    const wrapped = (nextIdx + count) % count;
    setDirection(wrapped >= safeIndex ? 1 : -1);
    setIndex(wrapped);
  }

  function handlePrev() {
    if (count <= 1) return;
    setDirection(-1);
    setIndex((prev) => (prev - 1 + count) % count);
  }

  function handleNext() {
    if (count <= 1) return;
    setDirection(1);
    setIndex((prev) => (prev + 1) % count);
  }

  function toggleVideoMute() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: nextMuted ? 'mute' : 'unMute',
          args: [],
        }),
        'https://www.youtube-nocookie.com'
      );
    }
  }

  function onTouchStart(e: React.TouchEvent) {
    setPaused(true);
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  }

  function onTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (start && touch && count > 1) {
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) {
          handleNext();
        } else {
          handlePrev();
        }
      }
    }
    setPaused(false);
  }

  const isExternalLink = Boolean(current.link && /^https?:\/\//i.test(current.link));
  const slideKey = `${safeIndex}-${current.mediaType || 'image'}-${current.videoUrl || current.image || ''}`;

  const wrapperClass =
    resolvedSettings.widthMode === 'full'
      ? 'w-full'
      : 'w-full mx-auto px-3.5 sm:px-6 lg:px-8';

  const wrapperStyle: React.CSSProperties | undefined =
    resolvedSettings.widthMode === 'boxed'
      ? { maxWidth: `${resolvedSettings.maxWidthPx}px` }
      : undefined;

  const smartMaxHDesktop = Math.max(resolvedSettings.desktopHeightPx, 520);
  const smartMaxHMobile = Math.max(resolvedSettings.mobileHeightPx, 300);

  const boxStyle = {
    '--banner-h-mobile': `${resolvedSettings.mobileHeightPx}px`,
    '--banner-h-desktop': `${forceMobilePreview ? resolvedSettings.mobileHeightPx : resolvedSettings.desktopHeightPx}px`,
    '--banner-smart-ratio-mobile': String(smartRatioMobile),
    '--banner-smart-ratio-desktop': String(
      forceMobilePreview ? smartRatioMobile : smartRatioDesktop
    ),
    '--banner-smart-maxh-mobile': `${smartMaxHMobile}px`,
    '--banner-smart-maxh-desktop': `${forceMobilePreview ? smartMaxHMobile : smartMaxHDesktop}px`,
    borderRadius: `${resolvedSettings.borderRadiusPx}px`,
  } as React.CSSProperties;

  return (
    <div className={wrapperClass} style={wrapperStyle}>
      <section
        ref={sectionRef}
        aria-label="Featured Banners"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => setPaused(false)}
        style={boxStyle}
        className={`responsive-banner-box ${
          isSmartFit ? 'responsive-banner-box--smart transition-[aspect-ratio] duration-300' : ''
        } relative w-full overflow-hidden bg-slate-100 border border-slate-200/90 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.22),0_4px_12px_-4px_rgba(15,23,42,0.08)] group select-none`}
      >
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={slideKey}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {isVideoSlide ? (
              youtubeId ? (
                <div
                  style={mediaFilterStyle}
                  className="relative w-full h-full bg-slate-100 overflow-hidden transition-[filter] duration-200"
                >
                  {!videoLoaded && !videoError && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-slate-200/80 via-slate-100 to-slate-200/80 animate-pulse z-0"
                    />
                  )}
                  {isInView && !videoError ? (
                    <iframe
                      ref={iframeRef}
                      src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&mute=1&loop=1&playlist=${youtubeId}&playsinline=1&controls=0&rel=0&modestbranding=1&enablejsapi=1`}
                      title={current.title || 'Featured banner video'}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      onLoad={() => setVideoLoaded(true)}
                      onError={() => setVideoError(true)}
                      className="pointer-events-none absolute top-1/2 left-1/2 w-[115%] h-[115%] -translate-x-1/2 -translate-y-1/2 border-0"
                    />
                  ) : current.image ? (
                    <SafeImage
                      src={current.image}
                      alt={current.title || `Featured banner ${safeIndex + 1}`}
                      fallbackLabel={current.title || 'FF LALA HUB'}
                      eager
                      onImageDimensions={handleCurrentImageDims}
                      className={`w-full h-full ${fitClass} object-center`}
                    />
                  ) : null}
                </div>
              ) : !videoError ? (
                <div
                  style={mediaFilterStyle}
                  className="relative w-full h-full bg-slate-100 overflow-hidden transition-[filter] duration-200"
                >
                  {!videoLoaded && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-slate-200/80 via-slate-100 to-slate-200/80 animate-pulse z-0"
                    />
                  )}
                  <video
                    ref={videoRef}
                    src={current.videoUrl}
                    poster={current.image || undefined}
                    autoPlay
                    muted={muted}
                    loop
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (v.videoWidth > 0 && v.videoHeight > 0 && activeMediaKey) {
                        recordMediaDimensions(activeMediaKey, v.videoWidth, v.videoHeight);
                      }
                    }}
                    onLoadedData={() => setVideoLoaded(true)}
                    onCanPlay={() => setVideoLoaded(true)}
                    onError={() => setVideoError(true)}
                    className={`w-full h-full ${fitClass} object-center transition-opacity duration-300 ${
                      videoLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </div>
              ) : current.image ? (
                <SafeImage
                  src={current.image}
                  alt={current.title || `Featured banner ${safeIndex + 1}`}
                  fallbackLabel={current.title || 'FF LALA HUB'}
                  eager
                  style={mediaFilterStyle}
                  onImageDimensions={handleCurrentImageDims}
                  className={`w-full h-full ${fitClass} object-center`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4">
                  <Film className="w-8 h-8 text-[#12B83B] mb-2" />
                  <p className="text-xs font-medium text-center">
                    {current.title || 'Video unavailable'}
                  </p>
                </div>
              )
            ) : (
              <SafeImage
                src={current.image}
                alt={current.title || `Featured banner ${safeIndex + 1}`}
                fallbackLabel={current.title || 'FF LALA HUB'}
                eager
                style={mediaFilterStyle}
                onImageDimensions={handleCurrentImageDims}
                className={`w-full h-full ${fitClass} object-center transition-[filter] duration-200`}
              />
            )}

            {/* Adjustable Contrast Scrim (only when text exists or Admin enables overlay) */}
            {scrimAlpha > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                style={{
                  background: `linear-gradient(90deg, rgba(11,17,32,${(scrimAlpha * 0.9).toFixed(3)}) 0%, rgba(11,17,32,${(scrimAlpha * 0.45).toFixed(3)}) 52%, rgba(11,17,32,${(scrimAlpha * 0.08).toFixed(3)}) 100%), linear-gradient(0deg, rgba(11,17,32,${(scrimAlpha * 0.82).toFixed(3)}) 0%, rgba(11,17,32,0) 60%)`,
                }}
              />
            )}

            {/* Slide Content Overlay */}
            {(current.title || current.subtitle || current.link) && (
              <div className="absolute inset-0 flex flex-col justify-end sm:justify-center p-4 pb-8 sm:p-8 lg:p-12 max-w-2xl">
                {current.title && (
                  <h2 className="font-display text-lg sm:text-2xl lg:text-4xl font-bold text-white tracking-tight leading-tight drop-shadow-xs">
                    {current.title}
                  </h2>
                )}
                {current.subtitle && (
                  <p className="mt-1 sm:mt-2 text-xs sm:text-sm lg:text-base text-slate-100/90 leading-snug line-clamp-2 max-w-xl">
                    {current.subtitle}
                  </p>
                )}
                {current.link && (
                  <div className="mt-2.5 sm:mt-4">
                    {isExternalLink ? (
                      <a
                        href={current.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-3d btn-3d-green inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap"
                      >
                        <span>{current.buttonText || 'Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      </a>
                    ) : (
                      <Link
                        to={current.link}
                        className="btn-3d btn-3d-green inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap"
                      >
                        <span>{current.buttonText || 'Explore'}</span>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Video Mute / Unmute Toggle (Video Slides Only) */}
        {isVideoSlide && !videoError && (
          <button
            type="button"
            onClick={toggleVideoMute}
            aria-label={muted ? 'Unmute banner video' : 'Mute banner video'}
            title={muted ? 'Unmute video' : 'Mute video'}
            className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-900/75 hover:bg-slate-900/95 text-white border border-white/20 backdrop-blur-xs text-[11px] font-semibold transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#12B83B]" />}
            <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound On'}</span>
          </button>
        )}

        {/* Thin Gradient Accent Strip at Bottom Edge */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#12B83B] via-[#10B981] to-[#2563EB] z-10"
          aria-hidden="true"
        />

        {/* Desktop Hover Prev / Next Controls */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous slide"
              className="hidden sm:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#111827] shadow-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next slide"
              className="hidden sm:flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#111827] shadow-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Dot Indicators */}
            <div
              className="absolute bottom-2.5 sm:bottom-3.5 right-4 sm:right-6 z-20 flex items-center gap-1.5"
              role="tablist"
              aria-label="Banner slides"
            >
              {slides.map((_, i) => {
                const active = i === safeIndex;
                return (
                  <button
                    key={i}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => goTo(i)}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      active
                        ? 'w-6 bg-[#12B83B] shadow-[0_0_8px_rgba(18,184,59,0.65)]'
                        : 'w-2 bg-white/60 hover:bg-white'
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
