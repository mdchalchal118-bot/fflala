import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Check, Code2, Download, FileText } from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { useToast } from '../components/Toast';
import { TutorialVideoButton } from '../components/TutorialVideoButton';
import { TutorialVideoModal } from '../components/TutorialVideoModal';
import { CARD_BANNER_IMAGES, resolveCardBanner } from '../config/banners';
import { useCmsState } from '../hooks/useCmsState';
import { recordToolDownload } from '../services/cmsService';
import {
  fetchFileById,
  fetchToolById,
  triggerFileDownload,
} from '../services/firestoreService';
import type { ManagedFile, Tool } from '../types';
import { extractYouTubeVideoId, isSafeUrl, isValidHttpUrl } from '../utils/validation';

export function ToolDetailsPage() {
  const { toolId } = useParams<{ toolId: string }>();
  const { notify } = useToast();
  const { cms, loading: cmsLoading } = useCmsState();

  const [fallbackTool, setFallbackTool] = useState<Tool | null>(null);
  const [attachedFile, setAttachedFile] = useState<ManagedFile | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [activeScreenshot, setActiveScreenshot] = useState<string>('');
  const [tutorialModalOpen, setTutorialModalOpen] = useState(false);

  const cmsTool =
    cms.tools.find(
      (t) =>
        (t.id === toolId || t.slug === toolId) && t.status === 'PUBLIC' && t.isPublished
    ) || null;

  const tool = cmsTool || fallbackTool;

  useEffect(() => {
    let active = true;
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
            setFallbackTool(remote);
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
  const hasTutorialVideo = Boolean(extractYouTubeVideoId(tool.videoLink));
  const galleryImages = Array.from(
    new Set([tool.thumbnailUrl, ...(tool.screenshots || [])].filter(Boolean))
  ) as string[];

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="cyber-card cyber-card-green aspect-[16/10] overflow-hidden relative">
            <SafeImage
              src={
                activeScreenshot ||
                resolveCardBanner(tool.id, tool.thumbnailUrl, CARD_BANNER_IMAGES.automationTool)
              }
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
                    activeScreenshot === img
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

        <div className="lg:col-span-5 cyber-card cyber-card-green p-6 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center flex-wrap gap-2 text-xs text-[#6B7280] tabular-nums">
              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] font-semibold tracking-[0.02em]">
                {tool.categoryName}
              </span>
              <span aria-hidden="true">·</span>
              <span>Version {tool.version}</span>
              <span aria-hidden="true">·</span>
              <span>Updated {tool.releaseDate}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827]">
              {tool.name}
            </h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">{tool.shortDescription}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-100 text-sm tabular-nums">
            <div>
              <p className="text-xs text-[#6B7280]">File Size</p>
              <p className="font-semibold text-[#111827] mt-0.5">
                {attachedFile?.sizeLabel || tool.fileSize || 'Package'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Format</p>
              <p className="font-semibold text-[#111827] mt-0.5">
                {attachedFile?.extension.toUpperCase() || tool.fileFormat || 'Archive'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Downloads</p>
              <p className="font-semibold text-[#111827] mt-0.5">{tool.downloadCount}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Availability</p>
              <p
                className={`font-semibold mt-0.5 ${
                  outOfStock ? 'text-rose-600' : 'text-[#12B83B]'
                }`}
              >
                {outOfStock ? 'Out of Stock' : 'Available'}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {hasDownload && (
              <button
                type="button"
                disabled={downloading || outOfStock}
                onClick={() => void handleDownload()}
                className="btn-3d btn-3d-green w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {outOfStock
                    ? 'Out of Stock'
                    : downloading
                    ? 'Preparing Download...'
                    : tool.buttonText || 'Download Package'}
                </span>
              </button>
            )}

            {hasTutorialVideo && (
              <TutorialVideoButton
                size="detail"
                className="w-full"
                onClick={() => setTutorialModalOpen(true)}
              />
            )}

            {tool.sourceCodeUrl && isSafeUrl(tool.sourceCodeUrl) && (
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
          <TutorialVideoModal
            open={tutorialModalOpen}
            title={tool.name}
            videoUrl={tool.videoLink}
            onClose={() => setTutorialModalOpen(false)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6 cyber-card p-6">
          <div className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-[#111827]">Overview</h2>
            <p className="text-sm text-[#4B5563] leading-relaxed whitespace-pre-line">
              {tool.description}
            </p>
          </div>

          {tool.features && tool.features.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h3 className="font-display text-base font-semibold text-[#111827]">Key Features</h3>
              <ul className="space-y-2">
                {tool.features.map((feat, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-[#4B5563]">
                    <Check className="w-4 h-4 text-[#12B83B] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 cyber-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#2563EB]" />
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Installation Instructions
            </h2>
          </div>
          <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#111827] font-mono leading-relaxed whitespace-pre-wrap overflow-x-auto">
            {tool.installInstructions || 'Download the file above and follow the included README.'}
          </pre>
        </div>
      </div>
    </motion.div>
  );
}
