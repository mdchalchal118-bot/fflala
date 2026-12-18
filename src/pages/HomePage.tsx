import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Download, ExternalLink, Lock, Wrench } from 'lucide-react';
import { BannerSlider } from '../components/BannerSlider';
import { CardBanner } from '../components/CardBanner';
import { useToast } from '../components/Toast';
import { ToolCheckoutModal } from '../components/ToolCheckoutModal';
import { TutorialVideoButton } from '../components/TutorialVideoButton';
import { TutorialVideoModal } from '../components/TutorialVideoModal';
import { resolveCardBanner } from '../config/banners';
import { useCmsState } from '../hooks/useCmsState';
import { recordToolDownload } from '../services/cmsService';
import { fetchFileById, triggerFileDownload } from '../services/firestoreService';
import type { Tool } from '../types';
import { isPaidTool, markToolUnlocked, readUnlockedToolsMap } from '../utils/unlockedTools';
import {
  extractYouTubeVideoId,
  isSafeAppLink,
  isSafeUrl,
  isValidHttpUrl,
  openExternalUrl,
} from '../utils/validation';

export function HomePage() {
  const { notify } = useToast();
  const { cms, loading } = useCmsState();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [tutorialModalTool, setTutorialModalTool] = useState<Tool | null>(null);
  const [checkoutTool, setCheckoutTool] = useState<Tool | null>(null);
  const [unlockedMap, setUnlockedMap] = useState<Record<string, string>>(() =>
    readUnlockedToolsMap()
  );

  const homeSlides = useMemo(
    () =>
      (cms.banners || [])
        .filter((b) => b.active && (b.page === 'home' || b.page === 'both'))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [cms.banners]
  );

  const publicTools = useMemo(
    () =>
      (cms.tools || [])
        .filter((t) => t.status === 'PUBLIC' && t.isPublished)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [cms.tools]
  );

  async function handleDownload(tool: Tool) {
    if (tool.inStock === false) return;
    setDownloadingId(tool.id);
    try {
      if (tool.downloadLink && isValidHttpUrl(tool.downloadLink)) {
        const link = document.createElement('a');
        link.href = tool.downloadLink.trim();
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('download', '');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        void recordToolDownload(tool.id);
        notify('Opening download', 'success', tool.name);
        return;
      }

      if (tool.downloadFileId) {
        const localFile = cms.files.find((f) => f.id === tool.downloadFileId) || null;
        const remoteFile = localFile || (await fetchFileById(tool.downloadFileId).catch(() => null));

        if (remoteFile) {
          triggerFileDownload(remoteFile);
          void recordToolDownload(tool.id);
          notify('Download started', 'success', `${remoteFile.fileName} (${remoteFile.sizeLabel})`);
          return;
        }
      }

      if (tool.downloadUrl && isSafeUrl(tool.downloadUrl)) {
        const link = document.createElement('a');
        link.href = tool.downloadUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('download', '');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        void recordToolDownload(tool.id);
        notify('Opening download', 'success', tool.name);
        return;
      }

      notify('No file attached', 'info', 'Open Details to view setup instructions.');
    } catch (err) {
      notify(
        'Download blocked',
        'error',
        err instanceof Error ? err.message : 'Unable to download this file.'
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Hero Banner Slider (supports Image + Video + Admin size/width controls) */}
      <BannerSlider
        slides={homeSlides}
        autoPlayMs={cms.settings.sliderAutoPlayMs || 4000}
        bannerSettings={cms.settings.bannerSettings}
      />

      {/* Home Page: ONLY the Tools section */}
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 space-y-4 sm:space-y-5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-br from-[#12B83B]/15 to-[#2563EB]/15 text-[#0F9D32] shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#111827]">
                FF LALA HUB <span className="text-[#0F9D32]">Tools</span>
              </h1>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="cyber-card overflow-hidden animate-pulse">
                <div className="aspect-[16/10] w-full bg-slate-200/70" />
                <div className="p-3 sm:p-4 space-y-2.5">
                  <div className="h-2.5 w-1/2 bg-slate-200 rounded" />
                  <div className="h-4 w-3/4 bg-slate-200 rounded" />
                  <div className="h-8 w-full bg-slate-100 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : publicTools.length === 0 ? (
          <div className="cyber-card p-8 text-center">
            <p className="text-sm text-[#4B5563]">No tools published yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
            {publicTools.map((tool, index) => {
              const outOfStock = tool.inStock === false;
              const hasDownload = Boolean(
                isValidHttpUrl(tool.downloadLink) ||
                  tool.downloadFileId ||
                  (tool.downloadUrl && isSafeUrl(tool.downloadUrl))
              );
              const hasTutorialVideo = isValidHttpUrl(tool.videoLink);
              const isYouTubeTutorial = Boolean(extractYouTubeVideoId(tool.videoLink));
              const bannerUrl = resolveCardBanner(tool.id, tool.thumbnailUrl);
              const categoryLabel = tool.categoryName?.trim() || '';
              const versionLabel = tool.version?.trim() || '';
              const shortDesc = tool.shortDescription?.trim() || '';
              const detailsHref =
                tool.detailsLink && isSafeAppLink(tool.detailsLink)
                  ? tool.detailsLink
                  : `/tools/${tool.id}`;
              const isExternalDetails = /^https?:\/\//i.test(detailsHref);
              const paid = isPaidTool(tool);
              const isUnlocked = !paid || Boolean(unlockedMap[tool.id]);
              const toolCurrency = tool.currency || cms.settings.currency || 'BDT';
              const showActionBtn = hasDownload || paid;

              return (
                <motion.article
                  key={tool.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{
                    duration: 0.34,
                    delay: Math.min((index % 6) * 0.06, 0.3),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className={`cyber-card cyber-card-green group min-w-0 flex flex-col overflow-hidden ${
                    outOfStock ? 'opacity-70 grayscale-[0.25]' : ''
                  }`}
                >
                  {bannerUrl && (
                    <div className="relative shrink-0">
                      {isExternalDetails ? (
                        <a href={detailsHref} target="_blank" rel="noopener noreferrer" className="block">
                          <CardBanner src={bannerUrl} alt={tool.name} fallbackLabel={tool.name} />
                        </a>
                      ) : (
                        <Link to={detailsHref} className="block">
                          <CardBanner src={bannerUrl} alt={tool.name} fallbackLabel={tool.name} />
                        </Link>
                      )}

                      {outOfStock ? (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold shadow-xs">
                          Out of Stock
                        </span>
                      ) : tool.badgeText ? (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#111827]/85 text-white text-[10px] font-bold shadow-xs">
                          {tool.badgeText}
                        </span>
                      ) : null}
                    </div>
                  )}

                  <div className="flex-1 p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5 min-w-0">
                    <div className="space-y-1.5 min-w-0">
                      {(categoryLabel || versionLabel || (!bannerUrl && (outOfStock || tool.badgeText)) || paid || !paid) && (
                        <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {categoryLabel && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] font-semibold tracking-[0.02em] truncate">
                                {categoryLabel}
                              </span>
                            )}
                            {paid ? (
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold tabular-nums shrink-0 ${
                                  isUnlocked
                                    ? 'bg-emerald-50 text-[#0E8A2B]'
                                    : 'bg-indigo-50 text-indigo-700'
                                }`}
                              >
                                {isUnlocked
                                  ? 'Unlocked'
                                  : `${tool.price} ${toolCurrency}`}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#0E8A2B] font-bold shrink-0">
                                FREE
                              </span>
                            )}
                            {!bannerUrl && outOfStock ? (
                              <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                                Out of Stock
                              </span>
                            ) : !bannerUrl && tool.badgeText ? (
                              <span className="px-2 py-0.5 rounded-md bg-[#111827]/85 text-white text-[10px] font-bold">
                                {tool.badgeText}
                              </span>
                            ) : null}
                          </div>
                          {versionLabel && (
                            <span className="px-1.5 py-0.5 rounded-md bg-[#12B83B]/10 font-mono text-[10px] sm:text-[11px] font-semibold text-[#0E8A2B] tabular-nums shrink-0 ml-auto">
                              v{versionLabel}
                            </span>
                          )}
                        </div>
                      )}

                      {isExternalDetails ? (
                        <a
                          href={detailsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block min-w-0"
                        >
                          <h2 className="font-display text-xs sm:text-base font-semibold text-[#111827] group-hover:text-[#0F9D32] transition-colors line-clamp-1">
                            {tool.name}
                          </h2>
                        </a>
                      ) : (
                        <Link to={detailsHref} className="block min-w-0">
                          <h2 className="font-display text-xs sm:text-base font-semibold text-[#111827] group-hover:text-[#0F9D32] transition-colors line-clamp-1">
                            {tool.name}
                          </h2>
                        </Link>
                      )}

                      {shortDesc && (
                        <p className="text-[11px] sm:text-xs text-[#4B5563] leading-relaxed line-clamp-2">
                          {shortDesc}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
                      {showActionBtn && (
                        <button
                          type="button"
                          disabled={downloadingId === tool.id || outOfStock}
                          onClick={() => {
                            if (paid && !isUnlocked) {
                              setCheckoutTool(tool);
                            } else {
                              void handleDownload(tool);
                            }
                          }}
                          className={`btn-3d ${
                            paid && !isUnlocked ? 'btn-3d-blue' : 'btn-3d-green'
                          } inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] text-[11px] sm:text-xs font-semibold tracking-[0.01em] whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
                        >
                          {paid && !isUnlocked ? (
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {outOfStock
                              ? 'Out of Stock'
                              : downloadingId === tool.id
                              ? 'Loading...'
                              : paid && !isUnlocked
                              ? tool.buttonText || `Buy · ${tool.price} ${toolCurrency}`
                              : tool.buttonText || 'Download'}
                          </span>
                        </button>
                      )}

                      {isExternalDetails ? (
                        <a
                          href={detailsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`btn-3d btn-3d-glass inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] text-[11px] sm:text-xs font-semibold tracking-[0.01em] whitespace-nowrap ${
                            !showActionBtn ? 'sm:col-span-2' : ''
                          }`}
                        >
                          <span>Details</span>
                          <ExternalLink className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#2563EB] shrink-0" />
                        </a>
                      ) : (
                        <Link
                          to={detailsHref}
                          className={`btn-3d btn-3d-glass inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] text-[11px] sm:text-xs font-semibold tracking-[0.01em] whitespace-nowrap ${
                            !showActionBtn ? 'sm:col-span-2' : ''
                          }`}
                        >
                          <span>Details</span>
                          <ExternalLink className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#2563EB] shrink-0" />
                        </Link>
                      )}

                      {hasTutorialVideo && (
                        <TutorialVideoButton
                          size="card"
                          className="sm:col-span-2 w-full"
                          onClick={() => {
                            if (isYouTubeTutorial) {
                              setTutorialModalTool(tool);
                            } else {
                              openExternalUrl(tool.videoLink);
                            }
                          }}
                        />
                      )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      <TutorialVideoModal
        open={Boolean(tutorialModalTool)}
        title={tutorialModalTool?.name || ''}
        videoUrl={tutorialModalTool?.videoLink}
        onClose={() => setTutorialModalTool(null)}
      />

      <ToolCheckoutModal
        tool={checkoutTool}
        paymentSettings={cms.paymentSettings}
        defaultCurrency={cms.settings.currency || 'BDT'}
        onClose={() => setCheckoutTool(null)}
        onUnlocked={(id, code) => setUnlockedMap(markToolUnlocked(id, code))}
        onStartDownload={(unlockedTool) => void handleDownload(unlockedTool)}
      />
    </div>
  );
}
