import React, { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { useToast } from './Toast';
import { compressAndUploadImage } from '../utils/imageUpload';
import { formatBytes } from '../utils/validation';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  aspect?: 'banner' | 'square' | 'logo';
  maxWidth?: number;
  preserveAlphaPng?: boolean;
  helperText?: string;
  uploadLabel?: string;
  resetLabel?: string;
}

const ACCEPTED_LOGO_TYPES =
  'image/png,image/jpeg,image/webp,image/svg+xml,image/gif,.png,.jpg,.jpeg,.webp,.svg,.gif';

export function ImageUploadField({
  label,
  value,
  onChange,
  aspect = 'banner',
  maxWidth = 1200,
  preserveAlphaPng = false,
  helperText,
  uploadLabel,
  resetLabel = 'Remove',
}: ImageUploadFieldProps) {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const rawSize = file.size;
    setUploading(true);
    setProgress(5);
    setStatusNote(null);

    try {
      const result = await compressAndUploadImage(file, {
        maxWidth,
        preserveAlphaPng,
        onProgress: (pct) => setProgress(pct),
      });
      onChange(result.url);

      const wasCompressed = rawSize > result.sizeBytes * 1.15;
      const summary = wasCompressed
        ? `${file.name}: ${formatBytes(rawSize)} → অপ্টিমাইজড ${formatBytes(result.sizeBytes)}`
        : `${file.name} (${formatBytes(result.sizeBytes)}) প্রস্তুত`;
      setStatusNote(
        result.usedLocalDataUrl
          ? `${summary} · Save চাপলে ডাটাবেজে স্থায়ীভাবে সেভ হবে।`
          : `${summary} · Firebase Storage-এ আপলোড সম্পন্ন — এখন Save দিন।`
      );

      notify(
        'Image ready',
        'success',
        result.usedLocalDataUrl
          ? 'অপ্টিমাইজড ইমেজ প্রস্তুত — স্থায়ী করতে এখন Save বাটনে ক্লিক করুন।'
          : 'Uploaded to Firebase Storage for all visitors.'
      );
    } catch (err) {
      notify(
        'Upload failed',
        'error',
        err instanceof Error ? err.message : 'Unable to upload image.'
      );
    } finally {
      setUploading(false);
      setProgress(0);
    }
  }

  const previewFrameClass =
    aspect === 'logo'
      ? 'h-20 w-44 rounded-xl bg-white border border-slate-200 p-2 flex items-center justify-center'
      : aspect === 'square'
      ? 'w-24 h-24 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden'
      : 'w-full aspect-[16/10] max-w-[260px] rounded-xl bg-slate-100 border border-slate-200 overflow-hidden';

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-[#374151]">{label}</label>
        {helperText && <span className="text-[11px] text-[#6B7280]">{helperText}</span>}
      </div>

      <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
          <div className={previewFrameClass}>
            {value ? (
              <SafeImage
                src={value}
                alt={label}
                fallbackLabel={label}
                className={
                  aspect === 'logo'
                    ? 'max-h-full max-w-full object-contain'
                    : 'w-full h-full object-cover object-center'
                }
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-[#6B7280] gap-1">
                <ImagePlus className="w-5 h-5 text-[#12B83B]" />
                <span className="text-[11px]">Default</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1">
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_LOGO_TYPES}
              onChange={(e) => void handleFileSelect(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {value ? <RefreshCw className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
              <span>
                {uploading
                  ? `Uploading ${progress}%`
                  : value
                  ? 'Replace'
                  : uploadLabel || 'Upload from device'}
              </span>
            </button>

            {value && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  onChange('');
                  setStatusNote(null);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{resetLabel}</span>
              </button>
            )}
          </div>
        </div>

        {uploading && (
          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-[#12B83B] transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {statusNote && (
          <p className="text-[11px] font-medium text-[#0E8A2B] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {statusNote}
          </p>
        )}

        <div>
          <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
            Or paste Image URL / Path (Optional)
          </label>
          <input
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setStatusNote(null);
            }}
            placeholder="https://... অথবা /icon-192x192.png"
            className="w-full px-3 py-2 min-h-[40px] rounded-xl bg-white border border-slate-300 text-xs font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
          />
          {value.trim().startsWith('/uploads/') && (
            <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] font-medium text-amber-900 leading-relaxed">
              সতর্কতা: এই ছবিটি পুরনো <span className="font-mono">/uploads/</span> পাথে সেভ করা আছে, যা Netlify লাইভ সাইটে দেখা যাবে না। এখনই উপরের <strong>Replace</strong> বাটনে ক্লিক করে ছবিটি পুনরায় আপলোড করুন এবং <strong>Save</strong> দিন।
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
