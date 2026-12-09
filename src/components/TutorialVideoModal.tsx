import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, PlayCircle, X } from 'lucide-react';
import { extractYouTubeVideoId } from '../utils/validation';

interface TutorialVideoModalProps {
  open: boolean;
  title: string;
  videoUrl?: string;
  onClose: () => void;
}

export function TutorialVideoModal({
  open,
  title,
  videoUrl,
  onClose,
}: TutorialVideoModalProps) {
  const videoId = extractYouTubeVideoId(videoUrl);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && videoId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`${title} টিউটোরিয়াল ভিডিও`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-200 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                  <PlayCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#111827] truncate">
                    কীভাবে ডাউনলোড করবেন
                  </h2>
                  <p className="text-[11px] text-[#6B7280] truncate">{title}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close tutorial video"
                className="p-2 rounded-xl text-[#4B5563] hover:text-[#111827] hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950 aspect-video w-full">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
                title={`${title} — Tutorial Video`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <div className="px-4 py-3 sm:px-5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <p className="text-[11px] text-[#4B5563]">
                ভিডিও প্লে না হলে সরাসরি YouTube-এ দেখতে পারেন।
              </p>
              {videoUrl && (
                <a
                  href={videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-slate-400 text-xs font-semibold text-[#111827] shrink-0 transition-colors"
                >
                  <span>YouTube-এ খুলুন</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#2563EB]" />
                </a>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
