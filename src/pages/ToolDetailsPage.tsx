import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Check, Code2, Download, FileText, Lock } from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { useToast } from '../components/Toast';
import { ToolCheckoutModal } from '../components/ToolCheckoutModal';
import { TutorialVideoButton } from '../components/TutorialVideoButton';
import { TutorialVideoModal } from '../components/TutorialVideoModal';
import { useCmsState } from '../hooks/useCmsState';
import { recordToolDownload } from '../services/cmsService';
import {
  fetchFileById,
  fetchToolById,
  triggerFileDownload,
} from '../services/firestoreService';
import type { ManagedFile, Tool } from '../types';
import { isPaidTool, markToolUnlocked, readUnlockedToolsMap } from '../utils/unlockedTools';
import {
  extractYouTubeVideoId,
  isSafeUrl,
  isValidHttpUrl,
  openExternalUrl,
} from '../utils/validation';

export function ToolDetailsPage() {
  const { toolId } = useParams<{ toolId: string }>();
  const { notify } = useToast();
  const { cms, loading: cmsLoading } = useCmsState();

  const [directTool, setDirectTool] = useState<Tool | null>(null);
  const [attachedFile, setAttachedFile] = useState<ManagedFile | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [activeScreenshot, setActiveScreenshot] = useState<string>('');
  const [tutorialModalOpen, setTutorialModalOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [unlockedMap, setUnlockedMap] = useState<Record<string, string>>(() =>
    readUnlockedToolsMap()
  );

  const cmsTool =
    cms.tools.find(
      (t) =>
        (t.id === toolId || t.slug === toolId) && t.status === 'PUBLIC' && t.isPublished
    ) || null;

  const tool = cmsTool || directTool;

  useEffect(() => {
    let active = true;
    setDirectTool(null);
    setAttachedFile(null);
    setActiveScreenshot('');
    setTutorialModalOpen(false);

    async function resolveDetails() {
      if (!toolId) return;
      if (cmsTool) {
        setActiveScreenshot(cmsTool.screenshots?.[0] || cmsTool.thumbnailUrl || '');
        if (cmsTool.downloadFileId) {
          const localFile = cms.files.find((f) => f.id === cmsTool.downloadFileId) || null;
          if (localFile) {
            setAttachedFile(localFile);
          } else {
            fetchFileById(cmsTool.downloadFileId)
              .then((f) => {
                if (active && f) setAttachedFile(f);
              })
              .catch(() => {});
          }
        } else {
          setAttachedFile(null);
        }
        return;
      }

      if (!cmsLoading) {
        try {
          const remote = await fetchToolById(toolId);
          if (active && remote && remote.status === 'PUBLIC' && remote.isPublished) {
            setDirectTool(remote);
            setActiveScreenshot(remote.screenshots?.[0] || remote.thumbnailUrl || '');
          }
        } catch {
          // Ignore
        }
      }
    }
    void resolveDetails();
    return () => {
      active = false;
    };
  }, [toolId, cmsTool, cmsLoading, cms.files]);

  async function handleDownload() {
    if (!tool || tool.inStock === false) return;
    setDownloading(true);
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
        notify('Opening download link', 'success', tool.name);
        return;
      }
      if (attachedFile) {
        triggerFileDownload(attachedFile);
        void recordToolDownload(tool.id);
        notify('Download started', 'success', attachedFile.fileName);
        return;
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
        notify('Opening download link', 'success', tool.name);
        return;
      }
      notify('No public file attached', 'info', 'This tool currently does not have a public package.');
    } catch (err) {
      notify(
        'Download failed',
        'error',
        err instanceof Error ? err.message : 'Could not download file.'
      );
    } finally {
      setDownloading(false);
    }
  }

  if (cmsLoading && !tool) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6 animate-pulse">
        <div className="h-5 w-32 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 aspect-[16/10] bg-white border border-slate-200 rounded-[18px]" />
          <div className="lg:col-span-5 h-72 bg-white border border-slate-200 rounded-[18px]" />
        </div>
      </div>
    );
  }

  if (!tool) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#111827]">Tool not found</h1>
        <p className="text-sm text-[#4B5563]">
          This tool may be unpublished, draft, or removed by the administrator.
        </p>
        <Link
          to="/"
          className="btn-3d btn-3d-green inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Tools
        </Link>
      </div>
    );
  }

  const outOfStock = tool.inStock === false;
  const hasDownload = Boolean(
    isValidHttpUrl(tool.downloadLink) ||
      attachedFile ||
      (tool.downloadUrl && isSafeUrl(tool.downloadUrl))
  );
  const hasTutorialVideo = isValidHttpUrl(tool.videoLink);
  const isYouTubeTutorial = Boolean(extractYouTubeVideoId(tool.videoLink));
  const hasSourceCode = Boolean(tool.sourceCodeUrl && isSafeUrl(tool.sourceCodeUrl));

  const galleryImages = Array.from(
    new Set(
      [tool.thumbnailUrl, ...(tool.screenshots || [])].filter(
        (img): img is string => Boolean(img && isSafeUrl(img))
      )
    )
  );
  const hasImages = galleryImages.length > 0;
  const primaryImage =
    activeScreenshot && galleryImages.includes(activeScreenshot)
      ? activeScreenshot
      : galleryImages[0] || '';

  const categoryLabel = tool.categoryName?.trim() || '';
  const versionLabel = tool.version?.trim() || '';
  const releaseDateLabel = tool.releaseDate?.trim() || '';
  const badgeLabel = tool.badgeText?.trim() || '';
  const shortDesc = tool.shortDescription?.trim() || '';
  const descriptionText = tool.description?.trim() || '';
  const featuresList = Array.isArray(tool.features)
    ? tool.features.map((f) => String(f || '').trim()).filter(Boolean)
    : [];
  const installInstructionsText = tool.installInstructions?.trim() || '';

  const attachedSize = attachedFile?.sizeLabel?.trim() || '';
  const resolvedFileSize =
    (attachedSize && attachedSize !== 'File' && attachedSize !== 'External' ? attachedSize : '') ||
    tool.fileSize?.trim() ||
    '';
  const resolvedFormat = attachedFile?.extension?.trim().toUpperCase() || tool.fileFormat?.trim() || '';
  const paid = isPaidTool(tool);
  const isUnlocked = !paid || Boolean(unlockedMap[tool.id]);
  const toolCurrency = tool.currency || cms.settings.currency || 'BDT';

  const detailStats: Array<{ label: string; value: string; tone?: 'danger' | 'default' }> = [];
  detailStats.push({
    label: 'Access',
    value: paid ? `${tool.price} ${toolCurrency}${isUnlocked ? ' · Unlocked' : ''}` : 'Free',
  });
  if (resolvedFileSize) detailStats.push({ label: 'File Size', value: resolvedFileSize });
  if (resolvedFormat) detailStats.push({ label: 'Format', value: resolvedFormat });
  if (typeof tool.downloadCount === 'number' && tool.downloadCount > 0) {
    detailStats.push({ label: 'Downloads', value: String(tool.downloadCount) });
  }
  if (outOfStock) {
    detailStats.push({ label: 'Status', value: 'Out of Stock', tone: 'danger' });
  }

  const hasActions = hasDownload || paid || hasTutorialVideo || hasSourceCode;
  const hasOverviewCard = Boolean(descriptionText || featuresList.length > 0);
  const hasInstallCard = Boolean(installInstructionsText);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 sm:space-y-10"
    >
      <div>
        <Link
          to="/"
          className="btn-3d btn-3d-glass inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#111827] hover:text-[#12B83B]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Tools
        </Link>
      </div>

      <div className={hasImages ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 items-start' : 'max-w-3xl'}>
        {hasImages && (
          <div className="lg:col-span-7 space-y-4">
            <div className="cyber-card cyber-card-green aspect-[16/10] overflow-hidden relative">
              <SafeImage
                src={primaryImage}
                alt={tool.name}
                fallbackLabel={tool.name}
                className="w-full h-full object-cover object-center"
              />
              {outOfStock && (
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-rose-600 text-white text-xs font-bold">
                  Out of Stock
                </span>
              )}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#12B83B] via-[#10B981] to-[#2563EB]"
                aria-hidden="true"
              />
            </div>
            {galleryImages.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {galleryImages.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setActiveScreenshot(img)}
                    className={`aspect-[4/3] rounded-xl overflow-hidden border transition-all ${
                      primaryImage === img
                        ? 'border-[#12B83B] ring-2 ring-[#12B83B]/20'
                        : 'border-slate-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <SafeImage
                      src={img}
                      alt={`${tool.name} preview ${idx + 1}`}
                      className="w-full h-full object-cover object-center"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div
          className={`${
            hasImages ? 'lg:col-span-5' : 'w-full'
          } cyber-card cyber-card-green p-6 space-y-6`}
        >
          <div className="space-y-2">
            {(categoryLabel || versionLabel || releaseDateLabel || (!hasImages && outOfStock) || badgeLabel) && (
              <div className="flex items-center flex-wrap gap-2 text-xs text-[#6B7280] tabular-nums">
                {categoryLabel && (
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] font-semibold tracking-[0.02em]">
                    {categoryLabel}
                  </span>
                )}
                {versionLabel && (
                  <>
                    {categoryLabel && <span aria-hidden="true">·</span>}
                    <span>Version {versionLabel}</span>
                  </>
                )}
                {releaseDateLabel && (
                  <>
                    {(categoryLabel || versionLabel) && <span aria-hidden="true">·</span>}
                    <span>Updated {releaseDateLabel}</span>
                  </>
                )}
                {!hasImages && outOfStock && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                    Out of Stock
                  </span>
                )}
                {badgeLabel && (
                  <span className="px-2 py-0.5 rounded-md bg-[#12B83B]/12 text-[#0E8A2B] text-[10px] font-bold">
                    {badgeLabel}
                  </span>
                )}
              </div>
            )}
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827]">
              {tool.name}
            </h1>
            {shortDesc && (
              <p className="text-sm text-[#4B5563] leading-relaxed">{shortDesc}</p>
            )}
          </div>

          {detailStats.length > 0 && (
            <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-100 text-sm tabular-nums">
              {detailStats.map((stat) => (
                <div key={stat.label}>
                  <p className="text-xs text-[#6B7280]">{stat.label}</p>
                  <p
                    className={`font-semibold mt-0.5 ${
                      stat.tone === 'danger' ? 'text-rose-600' : 'text-[#111827]'
                    }`}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {hasActions && (
            <div className="space-y-3">
              {(hasDownload || paid) && (
                <button
                  type="button"
                  disabled={downloading || outOfStock}
                  onClick={() => {
                    if (paid && !isUnlocked) {
                      setCheckoutOpen(true);
                    } else {
                      void handleDownload();
                    }
                  }}
                  className={`btn-3d ${
                    paid && !isUnlocked ? 'btn-3d-blue' : 'btn-3d-green'
                  } w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
                >
                  {paid && !isUnlocked ? (
                    <Lock className="w-4 h-4 shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {outOfStock
                      ? 'Out of Stock'
                      : downloading
                      ? 'Preparing Download...'
                      : paid && !isUnlocked
                      ? tool.buttonText?.trim() || `Buy · ${tool.price} ${toolCurrency}`
                      : tool.buttonText?.trim() || 'Download'}
                  </span>
                </button>
              )}

              {hasTutorialVideo && (
                <TutorialVideoButton
                  size="detail"
                  className="w-full"
                  onClick={() => {
                    if (isYouTubeTutorial) {
                      setTutorialModalOpen(true);
                    } else {
                      openExternalUrl(tool.videoLink);
                    }
                  }}
                />
              )}

              {hasSourceCode && tool.sourceCodeUrl && (
                <a
                  href={tool.sourceCodeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-3d btn-3d-glass w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold"
                >
                  <Code2 className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span>View Source Code</span>
                </a>
              )}
            </div>
          )}

          <TutorialVideoModal
            open={tutorialModalOpen}
            title={tool.name}
            videoUrl={tool.videoLink}
            onClose={() => setTutorialModalOpen(false)}
          />

          <ToolCheckoutModal
            tool={checkoutOpen ? tool : null}
            paymentSettings={cms.paymentSettings}
            defaultCurrency={cms.settings.currency || 'BDT'}
            onClose={() => setCheckoutOpen(false)}
            onUnlocked={(id, code) => setUnlockedMap(markToolUnlocked(id, code))}
            onStartDownload={() => void handleDownload()}
          />
        </div>
      </div>

      {(hasOverviewCard || hasInstallCard) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {hasOverviewCard && (
            <div
              className={`${
                hasInstallCard ? 'lg:col-span-7' : 'lg:col-span-12'
              } space-y-6 cyber-card p-6`}
            >
              {descriptionText && (
                <div className="space-y-3">
                  <h2 className="font-display text-xl font-semibold text-[#111827]">Overview</h2>
                  <p className="text-sm text-[#4B5563] leading-relaxed whitespace-pre-line">
                    {descriptionText}
                  </p>
                </div>
              )}

              {featuresList.length > 0 && (
                <div
                  className={`space-y-3 ${
                    descriptionText ? 'pt-4 border-t border-slate-100' : ''
                  }`}
                >
                  <h3 className="font-display text-base font-semibold text-[#111827]">
                    Key Features
                  </h3>
                  <ul className="space-y-2">
                    {featuresList.map((feat, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-[#4B5563]">
                        <Check className="w-4 h-4 text-[#12B83B] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {hasInstallCard && (
            <div
              className={`${
                hasOverviewCard ? 'lg:col-span-5' : 'lg:col-span-12'
              } cyber-card p-6 space-y-4`}
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#2563EB]" />
                <h2 className="font-display text-lg font-semibold text-[#111827]">
                  Installation Instructions
                </h2>
              </div>
              <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#111827] font-mono leading-relaxed whitespace-pre-wrap overflow-x-auto">
                {installInstructionsText}
              </pre>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
