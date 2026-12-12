import React, { useEffect, useRef, useState } from 'react';
import {
  Music,
  Pause,
  Play,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { formatCmsSaveError, saveAdminCmsState } from '../../services/cmsService';
import { DEFAULT_BACKGROUND_MUSIC } from '../../services/seedData';
import type { BackgroundMusicConfig, WebsitePublicSettings } from '../../types';
import { uploadBackgroundAudio } from '../../utils/audioUpload';
import { isSafeUrl } from '../../utils/validation';

export function BackgroundMusicModule({
  settings,
  onRefresh,
}: {
  settings: WebsitePublicSettings;
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const initialMusic = settings.backgroundMusic || DEFAULT_BACKGROUND_MUSIC;

  const [enabled, setEnabled] = useState<boolean>(Boolean(initialMusic.enabled));
  const [audioUrl, setAudioUrl] = useState<string>(initialMusic.audioUrl || '');
  const [fileName, setFileName] = useState<string>(initialMusic.fileName || '');
  const [volume, setVolume] = useState<number>(
    Number.isFinite(initialMusic.volume) ? Math.max(0, Math.min(100, initialMusic.volume)) : 45
  );

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const remote = settings.backgroundMusic || DEFAULT_BACKGROUND_MUSIC;
    setEnabled(Boolean(remote.enabled));
    setAudioUrl(remote.audioUrl || '');
    setFileName(remote.fileName || '');
    setVolume(
      Number.isFinite(remote.volume) ? Math.max(0, Math.min(100, remote.volume)) : 45
    );
  }, [settings.backgroundMusic]);

  useEffect(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
    }
  }, [volume]);

  useEffect(() => {
    const audioEl = previewAudioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, []);

  function stopPreview() {
    const audio = previewAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setPreviewPlaying(false);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopPreview();
    setUploading(true);
    setUploadProgress(5);
    try {
      const result = await uploadBackgroundAudio(file, {
        onProgress: (pct) => setUploadProgress(pct),
      });
      setAudioUrl(result.url);
      setFileName(result.fileName);
      notify(
        'অডিও আপলোড সম্পন্ন হয়েছে',
        'success',
        `${result.fileName} — এখন প্রিভিউ শুনে "সেভ ও পাবলিশ" করুন।`
      );
    } catch (err) {
      notify(
        'অডিও আপলোড ব্যর্থ হয়েছে',
        'error',
        err instanceof Error ? err.message : 'Unable to upload audio file.'
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  function togglePreviewPlayback() {
    const audio = previewAudioRef.current;
    if (!audio || !audioUrl.trim()) return;
    if (previewPlaying) {
      audio.pause();
      setPreviewPlaying(false);
      return;
    }
    audio.volume = Math.max(0, Math.min(1, volume / 100));
    void audio.play().catch((err) => {
      notify(
        'প্রিভিউ প্লে করা যায়নি',
        'error',
        err instanceof Error ? err.message : 'Audio could not be played.'
      );
    });
  }

  async function handleSaveAndPublish(e: React.FormEvent) {
    e.preventDefault();
    const cleanUrl = audioUrl.trim();
    if (enabled && !cleanUrl) {
      notify(
        'অডিও ফাইল প্রয়োজন',
        'error',
        'ব্যাকগ্রাউন্ড মিউজিক চালু করতে প্রথমে একটি অডিও ফাইল আপলোড করুন।'
      );
      return;
    }
    if (cleanUrl && !isSafeUrl(cleanUrl)) {
      notify('অবৈধ অডিও লিঙ্ক', 'error', 'সঠিক অডিও URL দিন অথবা ডিভাইস থেকে আপলোড করুন।');
      return;
    }

    setSaving(true);
    try {
      const nextMusic: BackgroundMusicConfig = {
        enabled,
        audioUrl: cleanUrl,
        fileName: fileName.trim(),
        volume: Math.max(0, Math.min(100, Math.round(volume))),
      };
      await saveAdminCmsState({
        settings: {
          ...settings,
          backgroundMusic: nextMusic,
        },
        activityAction: 'Updated background music',
        activityTarget: nextMusic.enabled
          ? `${nextMusic.fileName || 'Custom audio'} (${nextMusic.volume}%)`
          : 'Disabled',
      });
      await onRefresh();
      notify(
        'সেভ ও পাবলিশ সম্পন্ন',
        'success',
        nextMusic.enabled
          ? 'ব্যাকগ্রাউন্ড মিউজিক এখন ওয়েবসাইটে লাইভ আছে।'
          : 'ব্যাকগ্রাউন্ড মিউজিক বন্ধ করা হয়েছে।'
      );
    } catch (err) {
      notify('সেভ ব্যর্থ হয়েছে', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMusic() {
    stopPreview();
    setConfirmDeleteOpen(false);
    setSaving(true);
    try {
      const cleared: BackgroundMusicConfig = {
        enabled: false,
        audioUrl: '',
        fileName: '',
        volume,
      };
      setEnabled(false);
      setAudioUrl('');
      setFileName('');
      await saveAdminCmsState({
        settings: {
          ...settings,
          backgroundMusic: cleared,
        },
        activityAction: 'Deleted background music',
        activityTarget: 'Background Music',
      });
      await onRefresh();
      notify('মিউজিক ডিলিট করা হয়েছে', 'success', 'ওয়েবসাইট থেকে ব্যাকগ্রাউন্ড মিউজিক বন্ধ ও মুছে ফেলা হয়েছে।');
    } catch (err) {
      notify('ডিলিট ব্যর্থ হয়েছে', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111827]">
          ব্যাকগ্রাউন্ড মিউজিক (Background Music)
        </h1>
        <p className="text-xs text-[#4B5563] mt-0.5">
          মোবাইল বা কম্পিউটার থেকে অডিও আপলোড করুন, ভলিউম ঠিক করুন ও প্রিভিউ শুনে পাবলিশ করুন।
        </p>
      </div>

      <form onSubmit={handleSaveAndPublish} className="cyber-card p-5 sm:p-6 space-y-6">
        {/* Enable / Disable Toggle */}
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                enabled ? 'bg-[#12B83B]/15 text-[#0F9D32]' : 'bg-slate-200/70 text-[#6B7280]'
              }`}
            >
              <Music className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#111827]">
                ব্যাকগ্রাউন্ড মিউজিক {enabled ? 'চালু (Enabled)' : 'বন্ধ (Disabled)'}
              </p>
              <p className="text-xs text-[#4B5563]">
                চালু থাকলে ভিজিটর স্ক্রিনে প্রথমবার টাচ বা ক্লিক করার সাথে সাথে মিউজিক লুপে চলবে।
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Enable background music"
            onClick={() => setEnabled((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              enabled ? 'bg-[#12B83B]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Upload Audio File */}
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-[#374151]">
            অডিও ফাইল (MP3, WAV, M4A, OGG, AAC)
          </label>

          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
              onChange={(e) => void handleFileSelect(e)}
              className="hidden"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={uploading || saving}
                onClick={() => fileInputRef.current?.click()}
                className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {audioUrl ? <RefreshCw className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                <span>
                  {uploading
                    ? `আপলোড হচ্ছে ${uploadProgress}%`
                    : audioUrl
                    ? 'গান পরিবর্তন করুন (Replace)'
                    : 'অডিও ফাইল আপলোড করুন'}
                </span>
              </button>

              {audioUrl && (
                <button
                  type="button"
                  disabled={uploading || saving}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>গান ডিলিট করুন</span>
                </button>
              )}
            </div>

            {uploading && (
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#12B83B] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            {audioUrl ? (
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-lg bg-[#12B83B]/10 text-[#0F9D32] shrink-0">
                    <Music className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111827] truncate">
                      {fileName || 'Uploaded Audio Track'}
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7280] truncate">{audioUrl}</p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#6B7280]">
                এখনো কোনো গান আপলোড করা হয়নি। মোবাইল বা কম্পিউটার থেকে অডিও বেছে নিন।
              </p>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                অথবা সরাসরি অডিও URL দিন (Optional)
              </label>
              <input
                type="text"
                value={audioUrl}
                onChange={(e) => {
                  stopPreview();
                  setAudioUrl(e.target.value);
                  if (!fileName) setFileName('External Audio');
                }}
                placeholder="https://example.com/music.mp3"
                className="w-full px-3 py-2 min-h-[40px] rounded-xl bg-white border border-slate-300 text-xs font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
              />
              {audioUrl.trim().startsWith('/uploads/') && (
                <p className="mt-1.5 text-[11px] text-amber-700">
                  সতর্কতা: এই অডিও পাথটি পুরনো <span className="font-mono">/uploads/</span> এ আছে যা Netlify লাইভ সাইটে চলবে না। সরাসরি https:// অডিও URL দিন অথবা পুনরায় আপলোড করুন।
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Volume Slider + Live Preview */}
        <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
              {volume === 0 ? (
                <VolumeX className="w-4 h-4 text-rose-500" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#12B83B]" />
              )}
              <span>ভলিউম কন্ট্রোল (Volume)</span>
            </label>
            <span className="px-2.5 py-0.5 rounded-lg bg-white border border-slate-200 text-xs font-mono font-bold text-[#111827] tabular-nums">
              {volume}%
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Background music volume"
            className="w-full accent-[#12B83B] cursor-pointer h-2"
          />

          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#4B5563]">
              সেভ করার আগে ভলিউম ও সাউন্ড প্রিভিউ শুনে দেখুন:
            </div>
            <button
              type="button"
              disabled={!audioUrl.trim()}
              onClick={togglePreviewPlayback}
              className="btn-3d btn-3d-blue inline-flex items-center gap-2 px-4 min-h-[40px] text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {previewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{previewPlaying ? 'প্রিভিউ থামান' : 'প্রিভিউ শুনুন'}</span>
            </button>
          </div>

          <audio
            ref={previewAudioRef}
            src={audioUrl.trim() && isSafeUrl(audioUrl) ? audioUrl.trim() : undefined}
            loop
            preload="metadata"
            onPlay={() => setPreviewPlaying(true)}
            onPause={() => setPreviewPlaying(false)}
            onEnded={() => setPreviewPlaying(false)}
            onError={() => {
              setPreviewPlaying(false);
            }}
            className="hidden"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={saving || uploading}
            className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-xs sm:text-sm font-semibold disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'সেভ হচ্ছে...' : 'সেভ ও পাবলিশ (Save & Publish)'}</span>
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="ব্যাকগ্রাউন্ড মিউজিক ডিলিট করবেন?"
        description="এটি করলে আপলোড করা গানটি মুছে যাবে এবং ওয়েবসাইটে ব্যাকগ্রাউন্ড মিউজিক বন্ধ হয়ে যাবে।"
        confirmLabel="ডিলিট করুন"
        onConfirm={() => void handleDeleteMusic()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
