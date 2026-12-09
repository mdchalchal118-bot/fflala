import { useEffect, useRef } from 'react';
import type { BackgroundMusicConfig } from '../types';
import { isSafeUrl } from '../utils/validation';

interface BackgroundMusicPlayerProps {
  config?: BackgroundMusicConfig;
}

export function BackgroundMusicPlayer({ config }: BackgroundMusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const unlockedRef = useRef(false);

  const enabled = Boolean(config?.enabled && config?.audioUrl && isSafeUrl(config.audioUrl));
  const audioUrl = enabled ? (config?.audioUrl || '').trim() : '';
  const targetVolume = Math.max(
    0,
    Math.min(1, ((Number.isFinite(config?.volume) ? Number(config?.volume) : 45) || 0) / 100)
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!enabled || !audioUrl) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore reset errors before metadata load
      }
      return;
    }

    audio.loop = true;
    audio.volume = targetVolume;

    let disposed = false;

    const detachListeners = () => {
      window.removeEventListener('click', handleFirstInteraction, true);
      window.removeEventListener('touchend', handleFirstInteraction, true);
      window.removeEventListener('keydown', handleFirstInteraction, true);
    };

    const tryStartPlayback = () => {
      if (disposed || !audioRef.current) return;
      const el = audioRef.current;
      el.loop = true;
      el.volume = targetVolume;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            unlockedRef.current = true;
            detachListeners();
          })
          .catch(() => {
            // Autoplay blocked until an explicit user gesture succeeds
          });
      }
    };

    function handleFirstInteraction() {
      tryStartPlayback();
    }

    if (unlockedRef.current) {
      tryStartPlayback();
    }

    if (!unlockedRef.current || audio.paused) {
      window.addEventListener('click', handleFirstInteraction, { capture: true, passive: true });
      window.addEventListener('touchend', handleFirstInteraction, { capture: true, passive: true });
      window.addEventListener('keydown', handleFirstInteraction, { capture: true, passive: true });
    }

    return () => {
      disposed = true;
      detachListeners();
    };
  }, [enabled, audioUrl, targetVolume]);

  if (!enabled || !audioUrl) {
    return null;
  }

  return (
    <audio
      ref={audioRef}
      src={audioUrl}
      loop
      preload="auto"
      playsInline
      className="hidden"
      aria-hidden="true"
    />
  );
}
