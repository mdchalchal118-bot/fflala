import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, KeyRound, LogOut, Mail, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useToast } from '../../components/Toast';
import {
  changeAdminPasswordApi,
  deleteAdminMessage,
  formatCmsSaveError,
  saveAdminCmsState,
  updateAdminMessageStatus,
} from '../../services/cmsService';
import type { ContactMessage, WebsitePublicSettings } from '../../types';
import { formatTimestamp } from '../../utils/validation';

export function ContactLinksModule({
  settings,
  messages,
  onRefresh,
}: {
  settings: WebsitePublicSettings;
  messages: ContactMessage[];
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  async function handleSaveLinks(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAdminCmsState({
        settings: {
          ...settings,
          whatsappUrl: form.whatsappUrl,
          telegramUrl: form.telegramUrl,
          facebookUrl: form.facebookUrl,
          contactEmail: form.contactEmail,
          phoneNumber: form.phoneNumber,
          discordUrl: form.discordUrl,
          githubUrl: form.githubUrl,
          youtubeUrl: form.youtubeUrl,
        },
        activityAction: 'Updated Contact & Social Links',
        activityTarget: 'Contact channels',
      });
      await onRefresh();
      notify('Contact links saved', 'success');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkRead(id: string) {
    try {
      await updateAdminMessageStatus(id, 'read');
      await onRefresh();
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleDeleteMsg(id: string) {
    try {
      await deleteAdminMessage(id);
      await onRefresh();
      notify('Message deleted', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveLinks}
        className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#111827]">Contact & Social Links</h2>
            <p className="text-xs text-[#6B7280]">
              Only filled channels appear on the public Contact page. Leave blank to hide a channel.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-xs font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Contact Links'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">WhatsApp Link or Number</label>
            <input
              type="text"
              value={form.whatsappUrl || ''}
              onChange={(e) => setForm({ ...form, whatsappUrl: e.target.value })}
              placeholder="https://wa.me/8801..."
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">Telegram Link</label>
            <input
              type="text"
              value={form.telegramUrl || ''}
              onChange={(e) => setForm({ ...form, telegramUrl: e.target.value })}
              placeholder="https://t.me/username"
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">Facebook Page / Profile URL</label>
            <input
              type="text"
              value={form.facebookUrl || ''}
              onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
              placeholder="https://facebook.com/..."
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">Phone Number</label>
            <input
              type="text"
              value={form.phoneNumber || ''}
              onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
              placeholder="+8801XXXXXXXXX"
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">Support Email</label>
            <input
              type="email"
              value={form.contactEmail || ''}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              placeholder="support@example.com"
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">Discord Invite URL</label>
            <input
              type="text"
              value={form.discordUrl || ''}
              onChange={(e) => setForm({ ...form, discordUrl: e.target.value })}
              placeholder="https://discord.gg/..."
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">GitHub URL</label>
            <input
              type="text"
              value={form.githubUrl || ''}
              onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
              placeholder="https://github.com/..."
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">YouTube URL</label>
            <input
              type="text"
              value={form.youtubeUrl || ''}
              onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value })}
              placeholder="https://youtube.com/@..."
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
            />
          </div>
        </div>
      </form>

      {/* Contact Messages Inbox */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-[#2563EB]" />
          <h3 className="font-display text-base font-bold text-[#111827]">
            Contact Messages Inbox ({messages.length})
          </h3>
        </div>

        {messages.length === 0 ? (
          <p className="text-xs text-[#6B7280] py-6 text-center">No messages received yet.</p>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-4 rounded-xl border text-xs space-y-2 ${
                  msg.status === 'unread'
                    ? 'bg-blue-50/40 border-blue-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#111827]">{msg.subject}</p>
                    <p className="text-[11px] text-[#6B7280]">
                      {msg.name} · {msg.email} · {formatTimestamp(msg.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {msg.status === 'unread' && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(msg.id)}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg bg-[#12B83B]/10 text-[#0E8A2B] font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark Read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteMsg(msg.id)}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[#374151] leading-relaxed whitespace-pre-wrap">{msg.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SecurityModule({
  onLogout,
  isFirebaseAdmin,
  firebaseEmail,
}: {
  onLogout: () => Promise<void>;
  isFirebaseAdmin: boolean;
  firebaseEmail?: string | null;
}) {
  const { notify } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 4) {
      notify('Password too short', 'error', 'Use at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('Passwords do not match', 'error', 'Confirm the new password carefully.');
      return;
    }

    setSaving(true);
    try {
      await changeAdminPasswordApi(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify('Admin password updated', 'success', 'Use the new password next time you log in.');
    } catch (err) {
      notify('Password update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleChangePassword}
        className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="p-2 rounded-xl bg-[#12B83B]/10 text-[#12B83B]">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#111827]">Change Admin Password</h2>
            <p className="text-xs text-[#6B7280]">
              Stored securely using scrypt hashing on the backend server.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#374151] mb-1">Current Password *</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">New Password *</label>
            <input
              type="password"
              required
              minLength={4}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">Confirm New Password *</label>
            <input
              type="password"
              required
              minLength={4}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Updating Password...' : 'Update Admin Password'}</span>
        </button>
      </form>

      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#12B83B]">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="font-display text-base font-bold text-[#111827]">Access Configuration</h3>
          </div>
          <p className="text-xs text-[#4B5563] leading-relaxed">
            Tap timing (5 taps within 3 seconds) and failed-attempt lockout settings (5 attempts / 30s) are centralized in{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-[#111827] font-mono">
              src/config/adminConfig.ts
            </code>
            . Password verification and hashed credentials live in{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-[#111827] font-mono">
              server/cmsStore.ts
            </code>
            .
          </p>
          {isFirebaseAdmin && firebaseEmail && (
            <p className="text-[11px] text-[#0E8A2B] bg-[#12B83B]/10 rounded-xl px-3 py-2 font-medium">
              Google Admin active ({firebaseEmail})
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#111827]">Session Actions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#111827]"
            >
              <ArrowLeft className="w-4 h-4 text-[#2563EB]" />
              <span>Exit Admin</span>
            </Link>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout Session</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
