import React, { useEffect, useState } from 'react';
import { Download, Globe, RefreshCw, RotateCcw, Save, Sparkles, Upload } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useToast } from '../../components/Toast';
import { formatCmsSaveError, importCmsBackup, saveAdminCmsState } from '../../services/cmsService';
import type { BottomNavTabConfig, CmsStateSnapshot, WebsitePublicSettings } from '../../types';

const ACCENT_PRESETS = ['#12B83B', '#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED'];

export function SiteSettingsModule({
  cms,
  onRefresh,
}: {
  cms: CmsStateSnapshot;
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const [form, setForm] = useState<WebsitePublicSettings>(cms.settings);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setForm(cms.settings);
  }, [cms.settings]);

  const navTabs: BottomNavTabConfig[] =
    form.bottomNavItems && form.bottomNavItems.length > 0
      ? form.bottomNavItems
      : [
          { id: 'home', label: 'Home', to: '/', enabled: true },
          { id: 'services', label: 'Services', to: '/gaming-store', matchPrefix: '/gaming-store', enabled: true },
          { id: 'track', label: 'Track', to: '/track-order', matchPrefix: '/track-order', enabled: true },
          { id: 'contact', label: 'Contact', to: '/contact', matchPrefix: '/contact', enabled: true },
        ];

  function updateNavTab(id: BottomNavTabConfig['id'], patch: Partial<BottomNavTabConfig>) {
    setForm((prev) => ({
      ...prev,
      bottomNavItems: navTabs.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAdminCmsState({
        settings: form,
        paymentSettings: {
          ...cms.paymentSettings,
          currency: form.currency || cms.paymentSettings.currency || 'BDT',
        },
        activityAction: 'Updated Site Settings',
        activityTarget: form.siteName,
      });
      await onRefresh();
      notify('Site settings saved', 'success', 'Changes are live across all devices.');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handlePushVersionAlert() {
    const nextVersion = (Number(form.appVersion ?? cms.settings.appVersion) || 1) + 1;
    const nextForm = { ...form, appVersion: nextVersion };
    setForm(nextForm);
    setSaving(true);
    try {
      await saveAdminCmsState({
        settings: nextForm,
        activityAction: 'Published App Update Alert',
        activityTarget: `v${nextVersion}`,
      });
      await onRefresh();
      notify(
        'Update alert pushed',
        'success',
        `Live app version bumped to v${nextVersion}. Visitors will see "New update available".`
      );
    } catch (err) {
      notify('Update alert failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      ...cms,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `ff-lala-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    notify('Backup exported', 'success', 'Downloaded complete JSON snapshot.');
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<CmsStateSnapshot>;
      await importCmsBackup(parsed);
      await onRefresh();
      notify('Backup restored', 'success', 'Catalog, settings, and banners updated.');
    } catch (err) {
      notify('Import failed', 'error', formatCmsSaveError(err));
    } finally {
      setImporting(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Dedicated Site Logo / Branding Section */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#111827] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#12B83B]" />
              <span>Site Logo / Branding</span>
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              ডিভাইস থেকে সরাসরি PNG, JPG, WebP বা SVG লোগো আপলোড করুন অথবা URL দিন — সেভ করলে Navbar, Footer এবং Favicon-এ সাথে সাথে আপডেট হবে।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(form.siteLogoUrl || form.faviconUrl) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setForm({ ...form, siteLogoUrl: '', faviconUrl: '' })}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#4B5563] hover:text-[#111827] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Logo & Branding'}</span>
            </button>
          </div>
        </div>

        {(form.siteLogoUrl?.trim().startsWith('/uploads/') ||
          form.faviconUrl?.trim().startsWith('/uploads/')) && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 leading-relaxed">
            <strong>গুরুত্বপূর্ণ সতর্কতা:</strong> আপনার লোগো অথবা ফ্যাভিকনটি পুরনো লোকাল{' '}
            <span className="font-mono">/uploads/</span> পাথে সংরক্ষিত আছে—এই কারণে Netlify লাইভ
            ওয়েবসাইটে ডিফল্ট আইকন দেখাচ্ছে। নিচের <strong>Replace</strong> বাটনে ক্লিক করে ছবিটি
            আবার আপলোড করুন এবং <strong>Save Logo &amp; Branding</strong> চাপুন।
          </div>
        )}

        {/* Live Preview Strip (Navbar, Footer & Browser Tab Favicon before saving) */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#4B5563]">
            Live Preview (সেভ করার আগে লাইভ প্রিভিউ)
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Navbar / Header
              </span>
              <div className="pt-1 flex items-center min-h-[36px] overflow-hidden">
                <BrandLogo
                  siteName={form.siteName || 'FF LALA HUB'}
                  logoUrl={form.siteLogoUrl}
                  size="header"
                />
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Footer Branding
              </span>
              <div className="pt-1 flex items-center min-h-[36px] overflow-hidden">
                <BrandLogo
                  siteName={form.siteName || 'FF LALA HUB'}
                  logoUrl={form.siteLogoUrl}
                  size="footer"
                />
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Browser Tab / Favicon
              </span>
              <div className="pt-1">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 max-w-full">
                  {form.faviconUrl || form.siteLogoUrl ? (
                    <img
                      src={form.faviconUrl || form.siteLogoUrl}
                      alt="Favicon preview"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-4 h-4 rounded-xs object-contain shrink-0"
                    />
                  ) : (
                    <Globe className="w-4 h-4 text-[#12B83B] shrink-0" />
                  )}
                  <span className="text-xs font-medium text-[#111827] truncate">
                    {form.pageTitle || form.siteName || 'FF LALA HUB'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <ImageUploadField
              label="Site Logo Image"
              value={form.siteLogoUrl || ''}
              onChange={(url) => setForm({ ...form, siteLogoUrl: url })}
              aspect="logo"
              maxWidth={800}
              preserveAlphaPng
              uploadLabel="Upload Logo (PNG/JPG/WebP/SVG)"
              resetLabel="Reset Logo"
              helperText="Navbar, Footer & Admin"
            />
            {form.siteLogoUrl && form.faviconUrl !== form.siteLogoUrl && (
              <button
                type="button"
                onClick={() => setForm({ ...form, faviconUrl: form.siteLogoUrl })}
                className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                + এই লোগোটিই Favicon হিসেবেও ব্যবহার করুন
              </button>
            )}
          </div>
          <ImageUploadField
            label="Site Favicon (Browser & Search Tab Icon)"
            value={form.faviconUrl || ''}
            onChange={(url) => setForm({ ...form, faviconUrl: url })}
            aspect="square"
            maxWidth={256}
            preserveAlphaPng
            uploadLabel="Upload Favicon (PNG/WebP/SVG)"
            resetLabel="Reset Favicon"
            helperText="Browser tab & PWA icon"
          />
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#111827]">Brand & Appearance</h2>
            <p className="text-xs text-[#6B7280]">Customize website identity, accent color, title, and footer note.</p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Site Settings'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">Website Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={form.siteName}
              onChange={(e) => setForm({ ...form, siteName: e.target.value })}
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">Browser Page Title</label>
            <input
              type="text"
              maxLength={100}
              value={form.pageTitle || ''}
              onChange={(e) => setForm({ ...form, pageTitle: e.target.value })}
              placeholder={form.siteName}
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">Tagline</label>
            <input
              type="text"
              maxLength={120}
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">Default Currency Label</label>
            <input
              type="text"
              maxLength={12}
              value={form.currency || 'BDT'}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              placeholder="BDT / USD / Tk"
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#374151]">Primary Accent Color</label>
          <div className="flex flex-wrap items-center gap-2.5">
            {ACCENT_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setForm({ ...form, primaryAccentColor: hex })}
                aria-label={`Select color ${hex}`}
                className={`w-9 h-9 rounded-xl border-2 transition-transform cursor-pointer ${
                  (form.primaryAccentColor || '#12B83B').toUpperCase() === hex
                    ? 'border-[#111827] scale-110'
                    : 'border-white shadow-xs'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <input
              type="color"
              value={form.primaryAccentColor || '#12B83B'}
              onChange={(e) => setForm({ ...form, primaryAccentColor: e.target.value })}
              className="w-11 h-10 rounded-xl border border-slate-300 bg-white p-1 cursor-pointer"
            />
            <input
              type="text"
              maxLength={12}
              value={form.primaryAccentColor || '#12B83B'}
              onChange={(e) => setForm({ ...form, primaryAccentColor: e.target.value })}
              className="w-28 px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
            <button
              type="button"
              onClick={() => setForm({ ...form, primaryAccentColor: '#12B83B' })}
              className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl border border-slate-200 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#374151] mb-1.5">Footer Note</label>
          <input
            type="text"
            maxLength={200}
            value={form.footerNote || ''}
            onChange={(e) => setForm({ ...form, footerNote: e.target.value })}
            className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
          />
        </div>
      </div>

      {/* Bottom Navigation Tabs */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#111827]">Bottom Navigation Tabs</h3>
          <p className="text-xs text-[#6B7280]">Customize tab names or temporarily hide tabs from visitors.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {navTabs.map((tab) => (
            <div
              key={tab.id}
              className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center gap-3"
            >
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tab.enabled}
                  onChange={(e) => updateNavTab(tab.id, { enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#12B83B]"
                />
                <span className="uppercase text-[11px] text-[#6B7280] w-14">{tab.id}</span>
              </label>
              <input
                type="text"
                maxLength={24}
                value={tab.label}
                onChange={(e) => updateNavTab(tab.id, { label: e.target.value })}
                className="flex-1 min-w-0 px-3 min-h-[40px] rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#111827]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Announcement Bar & Maintenance Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-[#111827]">Announcement Bar</h3>
              <p className="text-xs text-[#6B7280]">Pinned promo or notice bar below the header.</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.announcementBar?.enabled)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    announcementBar: {
                      enabled: e.target.checked,
                      text: form.announcementBar?.text || '',
                    },
                  })
                }
                className="w-4 h-4 accent-[#12B83B]"
              />
              <span>Enabled</span>
            </label>
          </div>
          <textarea
            rows={2}
            maxLength={240}
            value={form.announcementBar?.text || ''}
            onChange={(e) =>
              setForm({
                ...form,
                announcementBar: {
                  enabled: Boolean(form.announcementBar?.enabled),
                  text: e.target.value,
                },
              })
            }
            placeholder="Flash Offer: Instant Free Fire Diamond delivery active!"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
          />
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-[#111827]">Maintenance Mode</h3>
              <p className="text-xs text-[#6B7280]">Temporarily pause public storefront pages.</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.maintenanceMode?.enabled)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    maintenanceMode: {
                      enabled: e.target.checked,
                      message: form.maintenanceMode?.message || '',
                    },
                  })
                }
                className="w-4 h-4 accent-rose-600"
              />
              <span className={form.maintenanceMode?.enabled ? 'text-rose-600' : ''}>Active</span>
            </label>
          </div>
          <textarea
            rows={2}
            maxLength={280}
            value={form.maintenanceMode?.message || ''}
            onChange={(e) =>
              setForm({
                ...form,
                maintenanceMode: {
                  enabled: Boolean(form.maintenanceMode?.enabled),
                  message: e.target.value,
                },
              })
            }
            placeholder="We are upgrading servers. Check back in a few minutes."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
          />
        </div>
      </div>

      {/* Live App Version & Visitor Update Alert */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#111827]">
            Live App Version &amp; Visitor Auto-Update (v{form.appVersion ?? 1})
          </h3>
          <p className="text-xs text-[#6B7280]">
            Data changes sync live automatically. Bump the app version to show a &ldquo;New update available&rdquo; refresh banner to active visitors.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handlePushVersionAlert()}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-[#12B83B]/40 bg-[#12B83B]/10 hover:bg-[#12B83B]/15 text-xs font-semibold text-[#0E8A2B] cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Notify Visitors &ldquo;New Update&rdquo;</span>
        </button>
      </div>

      {/* JSON Backup Export / Import */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#111827]">Backup & Restore (JSON)</h3>
          <p className="text-xs text-[#6B7280]">
            Download a full backup of your tools, packages, banners, settings, and orders, or restore from a JSON file.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#111827] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#2563EB]" />
            <span>Export Backup</span>
          </button>
          <label className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-[#12B83B]/40 bg-[#12B83B]/10 hover:bg-[#12B83B]/15 text-xs font-semibold text-[#0E8A2B] cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{importing ? 'Restoring...' : 'Import Backup'}</span>
            <input
              type="file"
              accept="application/json,.json"
              disabled={importing}
              onChange={(e) => void handleImportJson(e)}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </form>
  );
}
