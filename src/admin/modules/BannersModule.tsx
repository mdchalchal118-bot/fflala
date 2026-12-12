import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Upload,
  X,
  Monitor,
  Smartphone,
  Sun,
} from 'lucide-react';
import { BannerSlider, extractYouTubeVideoId } from '../../components/BannerSlider';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ImageUploadField } from '../../components/ImageUploadField';
import { SafeImage } from '../../components/SafeImage';
import { useToast } from '../../components/Toast';
import { formatCmsSaveError, saveAdminCmsState } from '../../services/cmsService';
import { DEFAULT_BANNER_SETTINGS } from '../../services/seedData';
import type {
  BannerMediaType,
  BannerObjectFit,
  BannerSettings,
  BannerSlideItem,
  BannerWidthMode,
  WebsitePublicSettings,
} from '../../types';
import { uploadBannerVideo } from '../../utils/videoUpload';

interface BannerFormState {
  id?: string;
  mediaType: BannerMediaType;
  image: string;
  videoUrl: string;
  title: string;
  subtitle: string;
  buttonText: string;
  link: string;
  brightness: number;
  overlayOpacity?: number;
  fitMode?: BannerObjectFit;
  page: 'home' | 'services' | 'both';
  active: boolean;
  sortOrder: number;
}

const EMPTY_BANNER: BannerFormState = {
  mediaType: 'image',
  image: '',
  videoUrl: '',
  title: '',
  subtitle: '',
  buttonText: 'Explore',
  link: '/',
  brightness: 100,
  overlayOpacity: undefined,
  fitMode: undefined,
  page: 'both',
  active: true,
  sortOrder: 1,
};

export function BannersModule({
  banners,
  settings,
  onRefresh,
}: {
  banners: BannerSlideItem[];
  settings: WebsitePublicSettings;
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const [autoPlayMs, setAutoPlayMs] = useState<number>(settings.sliderAutoPlayMs || 4000);
  const [bannerSettings, setBannerSettings] = useState<BannerSettings>({
    ...DEFAULT_BANNER_SETTINGS,
    ...(settings.bannerSettings || {}),
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<BannerFormState>(EMPTY_BANNER);
  const [saving, setSaving] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<BannerSlideItem | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const videoFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAutoPlayMs(settings.sliderAutoPlayMs || 4000);
    setBannerSettings({
      ...DEFAULT_BANNER_SETTINGS,
      ...(settings.bannerSettings || {}),
    });
  }, [settings.sliderAutoPlayMs, settings.bannerSettings]);

  const sorted = [...banners].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  const previewSlides = sorted.filter((b) => b.active);

  async function persistBanners(nextList: BannerSlideItem[], action: string, target: string) {
    await saveAdminCmsState({
      banners: nextList,
      activityAction: action,
      activityTarget: target,
    });
    await onRefresh();
  }

  async function handleSaveBannerSettings() {
    setSavingSettings(true);
    try {
      const clampedSpeed = Math.max(1500, Math.min(20000, Number(autoPlayMs) || 4000));
      const sanitized: BannerSettings = {
        mobileHeightPx: Math.max(120, Math.min(600, Number(bannerSettings.mobileHeightPx) || 210)),
        desktopHeightPx: Math.max(120, Math.min(600, Number(bannerSettings.desktopHeightPx) || 340)),
        widthMode: bannerSettings.widthMode === 'full' ? 'full' : 'boxed',
        maxWidthPx: Math.max(600, Math.min(1440, Number(bannerSettings.maxWidthPx) || 1280)),
        objectFit: bannerSettings.objectFit || 'smart',
        borderRadiusPx: Math.max(0, Math.min(40, Number(bannerSettings.borderRadiusPx) ?? 20)),
        bannerSettingsVersion: 2,
      };
      setBannerSettings(sanitized);
      setAutoPlayMs(clampedSpeed);
      await saveAdminCmsState({
        settings: {
          ...settings,
          sliderAutoPlayMs: clampedSpeed,
          bannerSettings: sanitized,
        },
        activityAction: 'Updated banner size & layout',
        activityTarget: `${sanitized.mobileHeightPx}px / ${sanitized.desktopHeightPx}px (${sanitized.widthMode})`,
      });
      await onRefresh();
      notify('Banner layout saved', 'success', 'Live banner dimensions updated for all visitors.');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleResetDefault() {
    const resetVal: BannerSettings = { ...DEFAULT_BANNER_SETTINGS };
    setBannerSettings(resetVal);
    setAutoPlayMs(4000);
    setSavingSettings(true);
    try {
      await saveAdminCmsState({
        settings: {
          ...settings,
          sliderAutoPlayMs: 4000,
          bannerSettings: resetVal,
        },
        activityAction: 'Reset banner layout to default',
        activityTarget: '210px mobile / 340px desktop',
      });
      await onRefresh();
      notify('Reset to default', 'success', 'Banner sizing restored to recommended defaults.');
    } catch (err) {
      notify('Reset failed', 'error', formatCmsSaveError(err));
    } finally {
      setSavingSettings(false);
    }
  }

  function openCreate() {
    setForm({
      ...EMPTY_BANNER,
      sortOrder: sorted.length + 1,
    });
    setModalOpen(true);
  }

  function openEdit(item: BannerSlideItem) {
    setForm({
      id: item.id,
      mediaType: item.mediaType === 'video' ? 'video' : 'image',
      image: item.image || '',
      videoUrl: item.videoUrl || '',
      title: item.title || '',
      subtitle: item.subtitle || '',
      buttonText: item.buttonText || '',
      link: item.link || '',
      brightness: Number.isFinite(Number(item.brightness)) ? Number(item.brightness) : 100,
      overlayOpacity:
        item.overlayOpacity !== undefined && Number.isFinite(Number(item.overlayOpacity))
          ? Number(item.overlayOpacity)
          : undefined,
      fitMode: item.fitMode,
      page: item.page || 'both',
      active: item.active !== false,
      sortOrder: item.sortOrder || 1,
    });
    setModalOpen(true);
  }

  async function handleVideoFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVideoUploading(true);
    setVideoProgress(5);
    try {
      const res = await uploadBannerVideo(file, {
        onProgress: (pct) => setVideoProgress(pct),
      });
      setForm((prev) => ({ ...prev, mediaType: 'video', videoUrl: res.url }));
      notify(
        'Video uploaded',
        'success',
        `${(res.sizeBytes / (1024 * 1024)).toFixed(1)} MB ready`
      );
    } catch (err) {
      notify('Video upload failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setVideoUploading(false);
      setVideoProgress(0);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.mediaType === 'image' && !form.image.trim()) {
      notify('Image required', 'error', 'Upload a banner image or paste an image URL.');
      return;
    }
    if (form.mediaType === 'video' && !form.videoUrl.trim()) {
      notify('Video required', 'error', 'Upload an MP4/WebM video or paste a video / YouTube URL.');
      return;
    }

    setSaving(true);
    try {
      const id = form.id || `banner-${Date.now()}`;
      const record: BannerSlideItem = {
        id,
        mediaType: form.mediaType,
        image: form.image.trim(),
        videoUrl: form.mediaType === 'video' ? form.videoUrl.trim() : '',
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        buttonText: form.buttonText.trim(),
        link: form.link.trim(),
        brightness: Math.max(20, Math.min(200, Math.round(Number(form.brightness) || 100))),
        ...(form.overlayOpacity !== undefined
          ? { overlayOpacity: Math.max(0, Math.min(100, Math.round(Number(form.overlayOpacity)))) }
          : {}),
        ...(form.fitMode ? { fitMode: form.fitMode } : {}),
        page: form.page,
        active: form.active,
        sortOrder: Number(form.sortOrder) || 1,
      };
      const next = form.id
        ? sorted.map((b) => (b.id === form.id ? record : b))
        : [...sorted, record];
      await persistBanners(next, form.id ? 'Updated banner' : 'Added banner', record.title || id);
      setModalOpen(false);
      notify(form.id ? 'Banner updated' : 'Banner added', 'success');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: BannerSlideItem) {
    try {
      const next = sorted.map((b) => (b.id === item.id ? { ...b, active: !b.active } : b));
      await persistBanners(next, item.active ? 'Hid banner' : 'Activated banner', item.title || item.id);
      notify(item.active ? 'Banner hidden' : 'Banner active', 'success');
    } catch (err) {
      notify('Failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleMove(index: number, dir: -1 | 1) {
    const swapIndex = index + dir;
    if (swapIndex < 0 || swapIndex >= sorted.length) return;
    try {
      const copy = [...sorted];
      const [moved] = copy.splice(index, 1);
      copy.splice(swapIndex, 0, moved);
      const reindexed = copy.map((b, i) => ({ ...b, sortOrder: i + 1 }));
      await persistBanners(reindexed, 'Reordered banners', moved.title || moved.id);
    } catch (err) {
      notify('Reorder failed', 'error', formatCmsSaveError(err));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const next = sorted.filter((b) => b.id !== deleteTarget.id);
      await persistBanners(next, 'Deleted banner', deleteTarget.title || deleteTarget.id);
      setDeleteTarget(null);
      notify('Banner deleted', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  const detectedYouTubeId = form.mediaType === 'video' ? extractYouTubeVideoId(form.videoUrl) : null;

  return (
    <div className="space-y-6">
      {/* Banner Size, Layout & Playback Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#12B83B]/10 text-[#12B83B] flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#111827]">
                Banner Size & Layout Controls
              </h2>
              <p className="text-xs text-[#6B7280]">
                Adjust height on mobile & desktop, width mode, media fit, corner roundness, and slide speed.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-semibold cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Banner Slide</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Mobile Height Slider */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#111827]">Mobile Height</label>
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-mono font-bold text-[#12B83B]">
                {bannerSettings.mobileHeightPx}px
              </span>
            </div>
            <input
              type="range"
              min={120}
              max={600}
              step={5}
              value={bannerSettings.mobileHeightPx}
              onChange={(e) =>
                setBannerSettings((prev) => ({ ...prev, mobileHeightPx: Number(e.target.value) }))
              }
              className="w-full accent-[#12B83B] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#6B7280] mt-1">
              <span>120px</span>
              <span>Default 210px</span>
              <span>600px</span>
            </div>
          </div>

          {/* Desktop Height Slider */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#111827]">Desktop Height</label>
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-mono font-bold text-[#2563EB]">
                {bannerSettings.desktopHeightPx}px
              </span>
            </div>
            <input
              type="range"
              min={120}
              max={600}
              step={5}
              value={bannerSettings.desktopHeightPx}
              onChange={(e) =>
                setBannerSettings((prev) => ({ ...prev, desktopHeightPx: Number(e.target.value) }))
              }
              className="w-full accent-[#2563EB] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#6B7280] mt-1">
              <span>120px</span>
              <span>Default 340px</span>
              <span>600px</span>
            </div>
          </div>

          {/* Corner Roundness Slider */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#111827]">Corner Roundness</label>
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-mono font-bold text-[#111827]">
                {bannerSettings.borderRadiusPx}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={bannerSettings.borderRadiusPx}
              onChange={(e) =>
                setBannerSettings((prev) => ({ ...prev, borderRadiusPx: Number(e.target.value) }))
              }
              className="w-full accent-[#12B83B] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#6B7280] mt-1">
              <span>0px Square</span>
              <span>Default 20px</span>
              <span>40px</span>
            </div>
          </div>

          {/* Width Mode + Boxed Max Width */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-2.5">
            <label className="block text-xs font-semibold text-[#111827]">Container Width</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['boxed', 'full'] as BannerWidthMode[]).map((mode) => {
                const active = bannerSettings.widthMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setBannerSettings((prev) => ({ ...prev, widthMode: mode }))}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#12B83B] text-white border-[#12B83B]'
                        : 'bg-white text-[#4B5563] border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {mode === 'full' ? 'Full Width' : 'Boxed (Centered)'}
                  </button>
                );
              })}
            </div>
            {bannerSettings.widthMode === 'boxed' && (
              <div className="pt-1">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#4B5563]">Max Width</span>
                  <span className="font-mono font-bold text-[#111827]">
                    {bannerSettings.maxWidthPx}px
                  </span>
                </div>
                <input
                  type="range"
                  min={600}
                  max={1440}
                  step={20}
                  value={bannerSettings.maxWidthPx}
                  onChange={(e) =>
                    setBannerSettings((prev) => ({ ...prev, maxWidthPx: Number(e.target.value) }))
                  }
                  className="w-full accent-[#12B83B] cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Image / Video Object Fit */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-2.5">
            <label className="block text-xs font-semibold text-[#111827]">Image / Video Fit</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(['smart', 'contain', 'cover', 'fill'] as BannerObjectFit[]).map((fit) => {
                const active = (bannerSettings.objectFit || 'smart') === fit;
                return (
                  <button
                    key={fit}
                    type="button"
                    onClick={() => setBannerSettings((prev) => ({ ...prev, objectFit: fit }))}
                    className={`min-h-[36px] rounded-lg text-[11px] font-semibold capitalize border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-white text-[#4B5563] border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {fit === 'smart' ? 'Smart Fit' : fit}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Smart Fit auto-adapts to any size without cropping; Contain shows full media; Cover fills fixed frame.
            </p>
          </div>

          {/* Auto-Slide Speed */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 flex flex-col justify-between gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Auto-Slide Interval (ms)
              </label>
              <input
                type="number"
                min={1500}
                max={20000}
                step={500}
                value={autoPlayMs}
                onChange={(e) => setAutoPlayMs(Number(e.target.value))}
                className="w-full px-3 min-h-[38px] rounded-lg bg-white border border-slate-300 text-xs font-mono text-[#111827]"
              />
            </div>
            <p className="text-[11px] text-[#6B7280]">
              {(Math.max(1500, autoPlayMs) / 1000).toFixed(1)}s per slide
            </p>
          </div>
        </div>

        {/* Live Preview Inside Admin */}
        <div className="rounded-xl bg-[#F3F6FB] border border-slate-200/90 p-3 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-[#111827] block">
                Live Banner Preview ({bannerSettings.widthMode === 'full' ? 'Full Width' : `Boxed ${bannerSettings.maxWidthPx}px`})
              </span>
              <span className="text-[11px] font-mono text-[#6B7280]">
                Mobile {bannerSettings.mobileHeightPx}px · Desktop {bannerSettings.desktopHeightPx}px ·{' '}
                {bannerSettings.objectFit}
              </span>
            </div>

            <div className="inline-flex items-center rounded-lg bg-white border border-slate-200 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                  previewViewport === 'desktop'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                  previewViewport === 'mobile'
                    ? 'bg-[#12B83B] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white py-2">
            {previewSlides.length > 0 ? (
              <div className={previewViewport === 'mobile' ? 'max-w-[390px] mx-auto' : 'w-full'}>
                <BannerSlider
                  slides={previewSlides}
                  autoPlayMs={autoPlayMs}
                  bannerSettings={bannerSettings}
                  forceMobilePreview={previewViewport === 'mobile'}
                />
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-[#6B7280]">
                Activate at least one banner slide below to preview.
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={savingSettings}
            onClick={() => void handleResetDefault()}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#4B5563] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Default</span>
          </button>
          <button
            type="button"
            disabled={savingSettings}
            onClick={() => void handleSaveBannerSettings()}
            className="btn-3d btn-3d-green inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingSettings ? 'Saving...' : 'Save Banner Layout'}</span>
          </button>
        </div>
      </div>

      {/* Banner Slides List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sorted.map((item, idx) => {
          const isVideo = item.mediaType === 'video' && Boolean(item.videoUrl);
          const ytId = isVideo ? extractYouTubeVideoId(item.videoUrl) : null;
          return (
            <div
              key={item.id}
              className={`rounded-2xl bg-white border shadow-xs overflow-hidden flex flex-col ${
                item.active ? 'border-slate-200' : 'border-amber-200 opacity-75'
              }`}
            >
              <div className="relative aspect-[16/8] bg-slate-950 overflow-hidden">
                {isVideo ? (
                  ytId ? (
                    <SafeImage
                      src={item.image || `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`}
                      alt={item.title || 'YouTube banner video'}
                      fallbackLabel={item.title || 'YouTube Video Banner'}
                      style={
                        (item.brightness ?? 100) !== 100
                          ? { filter: `brightness(${item.brightness}%)` }
                          : undefined
                      }
                      className="w-full h-full object-contain object-center"
                    />
                  ) : (
                    <video
                      src={item.videoUrl}
                      poster={item.image || undefined}
                      muted
                      playsInline
                      preload="metadata"
                      style={
                        (item.brightness ?? 100) !== 100
                          ? { filter: `brightness(${item.brightness}%)` }
                          : undefined
                      }
                      className="w-full h-full object-contain object-center"
                    />
                  )
                ) : (
                  <SafeImage
                    src={item.image}
                    alt={item.title || 'Banner slide'}
                    fallbackLabel={item.title || 'Banner'}
                    style={
                      (item.brightness ?? 100) !== 100
                        ? { filter: `brightness(${item.brightness}%)` }
                        : undefined
                    }
                    className={`w-full h-full ${
                      (item.fitMode || bannerSettings.objectFit || 'smart') === 'cover'
                        ? 'object-cover'
                        : (item.fitMode || bannerSettings.objectFit || 'smart') === 'fill'
                        ? 'object-fill'
                        : 'object-contain'
                    } object-center`}
                  />
                )}
                <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-white/95 text-[#111827] text-[10px] font-bold uppercase shadow-xs">
                    {item.page}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shadow-xs ${
                      isVideo ? 'bg-[#2563EB] text-white' : 'bg-slate-900/80 text-white'
                    }`}
                  >
                    {isVideo ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                    <span>{isVideo ? (ytId ? 'YouTube' : 'Video') : 'Image'}</span>
                  </span>
                  {(item.brightness ?? 100) !== 100 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold shadow-xs">
                      <Sun className="w-3 h-3" />
                      <span>{item.brightness}%</span>
                    </span>
                  )}
                  {!item.active && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold uppercase">
                      Hidden
                    </span>
                  )}
                  {(item.image?.trim().startsWith('/uploads/') ||
                    item.videoUrl?.trim().startsWith('/uploads/')) && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-bold">
                      Re-upload media for Netlify
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#111827] line-clamp-1">
                    {item.title || (isVideo ? '(Video-only banner)' : '(Image-only banner)')}
                  </h3>
                  {item.subtitle && (
                    <p className="text-xs text-[#6B7280] line-clamp-2 mt-0.5">{item.subtitle}</p>
                  )}
                  {isVideo && item.videoUrl && (
                    <p className="text-[11px] font-mono text-[#12B83B] truncate mt-1">
                      {item.videoUrl}
                    </p>
                  )}
                  {item.link && (
                    <p className="text-[11px] font-mono text-[#2563EB] truncate mt-0.5">{item.link}</p>
                  )}
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMove(idx, -1)}
                      className="p-2 rounded-lg border border-slate-200 text-[#4B5563] hover:text-[#111827] disabled:opacity-40 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sorted.length - 1}
                      onClick={() => void handleMove(idx, 1)}
                      className="p-2 rounded-lg border border-slate-200 text-[#4B5563] hover:text-[#111827] disabled:opacity-40 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(item)}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg border border-slate-200 text-xs font-semibold text-[#4B5563] hover:text-[#111827] cursor-pointer"
                    >
                      {item.active ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-[#12B83B]" />
                      )}
                      <span>{item.active ? 'Hide' : 'Show'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg border border-slate-200 text-xs font-semibold text-[#111827] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="p-2 min-h-[36px] rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="Delete banner"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Slide Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-xl rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  {form.id ? 'Edit Banner Slide' : 'Add Banner Slide'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-lg text-[#4B5563] hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                {/* Media Type Selector */}
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    Banner Content Type *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, mediaType: 'image' }))}
                      className={`inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        form.mediaType === 'image'
                          ? 'bg-[#12B83B] text-white border-[#12B83B]'
                          : 'bg-[#F8FAFC] text-[#4B5563] border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span>Image Banner</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, mediaType: 'video' }))}
                      className={`inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        form.mediaType === 'video'
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-[#F8FAFC] text-[#4B5563] border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <Film className="w-4 h-4" />
                      <span>Video / YouTube</span>
                    </button>
                  </div>
                </div>

                {form.mediaType === 'image' ? (
                  <ImageUploadField
                    label="Banner Image *"
                    value={form.image}
                    onChange={(url) => setForm({ ...form, image: url })}
                    aspect="banner"
                    maxWidth={1600}
                  />
                ) : (
                  <div className="space-y-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-[#111827]">
                          Upload Video (MP4, WebM, OGG, MOV)
                        </label>
                        <button
                          type="button"
                          disabled={videoUploading}
                          onClick={() => videoFileRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{videoUploading ? `${videoProgress}%` : 'Choose Video File'}</span>
                        </button>
                        <input
                          ref={videoFileRef}
                          type="file"
                          accept="video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.ogg,.mov"
                          onChange={(e) => void handleVideoFilePicked(e)}
                          className="hidden"
                        />
                      </div>

                      {videoUploading && (
                        <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden mb-2">
                          <div
                            className="h-full bg-[#2563EB] transition-all duration-200"
                            style={{ width: `${videoProgress}%` }}
                          />
                        </div>
                      )}

                      <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                        Or Paste Direct Video URL / YouTube Link *
                      </label>
                      <input
                        type="text"
                        maxLength={1800}
                        value={form.videoUrl}
                        onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                        placeholder="https://youtube.com/watch?v=... or https://.../promo.mp4"
                        className="w-full px-3 min-h-[42px] rounded-xl bg-white border border-slate-300 text-xs font-mono text-[#111827]"
                      />

                      {form.videoUrl.trim() && (
                        <p className="mt-1.5 text-[11px] font-medium text-[#12B83B]">
                          {detectedYouTubeId
                            ? `Detected YouTube video (${detectedYouTubeId}) — renders muted, looped, privacy-enhanced embed.`
                            : 'Detected direct video stream — autoplays muted inline & pauses off-screen.'}
                        </p>
                      )}
                    </div>

                    <ImageUploadField
                      label="Optional Fallback / Poster Image"
                      value={form.image}
                      onChange={(url) => setForm({ ...form, image: url })}
                      aspect="banner"
                      maxWidth={1600}
                    />
                  </div>
                )}

                {/* Banner Brightness, Overlay Darkness & Crisp Frame Controls */}
                <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3.5 sm:p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="text-xs font-bold text-[#111827]">
                        ব্যানার ব্রাইটনেস ও ফ্রেম কন্ট্রোল (Brightness & Fit)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          brightness: 100,
                          overlayOpacity: undefined,
                          fitMode: undefined,
                        }))
                      }
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  {/* Live Slide Preview Inside Modal */}
                  {(form.image.trim() || form.videoUrl.trim()) && (
                    <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                      <BannerSlider
                        slides={[
                          {
                            mediaType: form.mediaType,
                            image: form.image.trim(),
                            videoUrl: form.videoUrl.trim(),
                            title: form.title.trim(),
                            subtitle: form.subtitle.trim(),
                            buttonText: form.buttonText.trim(),
                            link: form.link.trim(),
                            brightness: form.brightness,
                            overlayOpacity: form.overlayOpacity,
                            fitMode: form.fitMode || 'smart',
                          },
                        ]}
                        bannerSettings={{
                          ...bannerSettings,
                          widthMode: 'full',
                          borderRadiusPx: 10,
                          mobileHeightPx: 165,
                          desktopHeightPx: 210,
                        }}
                      />
                    </div>
                  )}

                  {/* Brightness Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#374151]">
                        ব্যানার ব্রাইটনেস (Brightness)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] font-bold text-[#111827] tabular-nums">
                        {form.brightness}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={160}
                      step={5}
                      value={form.brightness}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, brightness: Number(e.target.value) }))
                      }
                      aria-label="Banner brightness"
                      className="w-full accent-[#12B83B] cursor-pointer"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[75, 100, 120, 140].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, brightness: preset }))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            form.brightness === preset
                              ? 'bg-[#12B83B] text-white border-[#12B83B]'
                              : 'bg-white text-[#4B5563] border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {preset === 100 ? '100% Normal' : `${preset}%`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Overlay Darkness Slider */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/80">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#374151]">
                        ডার্ক ওভারলে (Overlay Shade)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] font-bold text-[#111827] tabular-nums">
                          {form.overlayOpacity === undefined
                            ? 'Auto'
                            : `${form.overlayOpacity}%`}
                        </span>
                        {form.overlayOpacity !== undefined && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({ ...prev, overlayOpacity: undefined }))
                            }
                            className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      step={5}
                      value={
                        form.overlayOpacity !== undefined
                          ? form.overlayOpacity
                          : form.title.trim() || form.subtitle.trim() || form.link.trim()
                          ? 38
                          : 0
                      }
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, overlayOpacity: Number(e.target.value) }))
                      }
                      aria-label="Banner overlay shade"
                      className="w-full accent-[#2563EB] cursor-pointer"
                    />
                    <p className="text-[11px] text-[#6B7280]">
                      ছবি একদম উজ্জ্বল রাখতে 0% দিন; আর ব্যানারের ওপর সাদা লেখা স্পষ্ট করতে 25%-50% রাখুন।
                    </p>
                  </div>

                  {/* Per-Banner Fit Mode */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/80">
                    <label className="block text-xs font-semibold text-[#374151]">
                      ফ্রেম ফিট মোড (Frame Fit)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {(
                        [
                          { id: undefined, label: 'Auto' },
                          { id: 'smart', label: 'Smart No-Crop' },
                          { id: 'contain', label: 'Contain' },
                          { id: 'cover', label: 'Cover' },
                          { id: 'fill', label: 'Fill' },
                        ] as Array<{ id: BannerObjectFit | undefined; label: string }>
                      ).map((opt) => {
                        const active = form.fitMode === opt.id;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, fitMode: opt.id }))}
                            className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-white text-[#4B5563] border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Title</label>
                    <input
                      type="text"
                      maxLength={90}
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Target Page</label>
                    <select
                      value={form.page}
                      onChange={(e) =>
                        setForm({ ...form, page: e.target.value as 'home' | 'services' | 'both' })
                      }
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    >
                      <option value="both">Home & Services (Both)</option>
                      <option value="home">Home Page Only</option>
                      <option value="services">Services Page Only</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">Subtitle</label>
                  <input
                    type="text"
                    maxLength={180}
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Button Text</label>
                    <input
                      type="text"
                      maxLength={32}
                      value={form.buttonText}
                      onChange={(e) => setForm({ ...form, buttonText: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Link / Route</label>
                    <input
                      type="text"
                      maxLength={240}
                      value={form.link}
                      onChange={(e) => setForm({ ...form, link: e.target.value })}
                      placeholder="/gaming-store?service=diamond"
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Sort Order</label>
                    <input
                      type="number"
                      min={1}
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    className="w-4 h-4 accent-[#12B83B]"
                  />
                  <span>Active (Show in public slider)</span>
                </label>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-[#4B5563] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || videoUploading}
                    className="btn-3d btn-3d-green px-5 min-h-[42px] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Banner'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        destructive
        loading={saving}
        title="Delete Banner Slide"
        description={`Delete banner "${deleteTarget?.title || deleteTarget?.id}" permanently?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
