import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, ExternalLink, Mail, MessageSquare, Phone, Send } from 'lucide-react';
import { useToast } from '../components/Toast';
import { useCmsState } from '../hooks/useCmsState';
import { submitPublicContactMessage } from '../services/cmsService';
import { isSafeUrl } from '../utils/validation';

export function ContactPage() {
  const { notify } = useToast();
  const { cms, loading } = useCmsState();
  const settings = cms.settings;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 animate-pulse space-y-6">
        <div className="h-8 w-56 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 h-64 bg-white border border-slate-200 rounded-[18px]" />
          <div className="lg:col-span-7 h-80 bg-white border border-slate-200 rounded-[18px]" />
        </div>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) {
      notify('Message too short', 'error', 'Please enter at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await submitPublicContactMessage({ name, email, subject, message });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      notify('Message sent', 'success', 'Your inquiry has been delivered.');
    } catch (err) {
      notify(
        'Failed to send message',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  const channels = [
    { label: 'WhatsApp', url: settings.whatsappUrl, desc: 'Direct chat support' },
    { label: 'Telegram', url: settings.telegramUrl, desc: 'Fast order & tool updates' },
    { label: 'Facebook', url: settings.facebookUrl, desc: 'Official page & community' },
    { label: 'Discord', url: settings.discordUrl, desc: 'Community & guild coordination' },
    { label: 'GitHub', url: settings.githubUrl, desc: 'Open source repositories' },
    { label: 'YouTube', url: settings.youtubeUrl, desc: 'Guides & showcases' },
  ].filter((c) => isSafeUrl(c.url));

  const displayBrand =
    !settings.siteName || settings.siteName.trim().toUpperCase() === 'LALA DIGITAL'
      ? 'FF LALA HUB'
      : settings.siteName;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8 sm:space-y-10">
      <div className="max-w-2xl space-y-2">
        <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#12B83B]">
          Contact {displayBrand}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827]">
          Direct Support &amp; Inquiries
        </h1>
        <p className="text-sm text-[#4B5563] leading-relaxed">
          Reach out for custom software requests, tool support, or manual payment order follow-ups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Configurable Direct Channels (NO visible admin links) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="cyber-card p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#111827]">Direct Channels</h2>

            {settings.contactEmail && (
              <a
                href={`mailto:${settings.contactEmail}`}
                className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#12B83B]/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Mail className="w-4 h-4 text-[#12B83B] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6B7280]">Email</p>
                    <p className="text-sm font-medium text-[#111827] truncate">
                      {settings.contactEmail}
                    </p>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-[#6B7280] shrink-0" />
              </a>
            )}

            {settings.phoneNumber && (
              <a
                href={`tel:${settings.phoneNumber.replace(/\s+/g, '')}`}
                className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#12B83B]/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Phone className="w-4 h-4 text-[#12B83B] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6B7280]">Phone</p>
                    <p className="text-sm font-medium text-[#111827] truncate">
                      {settings.phoneNumber}
                    </p>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-[#6B7280] shrink-0" />
              </a>
            )}

            {!settings.contactEmail && !settings.phoneNumber && channels.length === 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#4B5563] leading-relaxed">
                Send a message using the form and we will reply as soon as possible.
              </div>
            )}

            {channels.map((ch) => (
              <a
                key={ch.label}
                href={ch.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#2563EB]/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <MessageSquare className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">{ch.label}</p>
                    <p className="text-xs text-[#4B5563]">{ch.desc}</p>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-[#6B7280]" />
              </a>
            ))}
          </div>
        </div>

        {/* Right: Validated Contact Form */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-7 cyber-card cyber-card-green p-6 sm:p-8"
        >
          {sent ? (
            <div className="py-10 text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-[#12B83B] mx-auto" />
              <h2 className="font-display text-xl font-semibold text-[#111827]">
                Message Received
              </h2>
              <p className="text-sm text-[#4B5563] max-w-md mx-auto">
                Thank you for reaching out. Your message has been saved for review.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="btn-3d btn-3d-green px-4 py-2 text-sm font-semibold"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#111827]">Send a Message</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] placeholder-slate-400 focus:outline-none focus:border-[#12B83B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={200}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] placeholder-slate-400 focus:outline-none focus:border-[#12B83B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Tool inquiry, custom project, or order support"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] placeholder-slate-400 focus:outline-none focus:border-[#12B83B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  Message *
                </label>
                <textarea
                  rows={5}
                  required
                  minLength={5}
                  maxLength={3000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your message here..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] placeholder-slate-400 focus:outline-none focus:border-[#12B83B]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-3d btn-3d-green inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Sending...' : 'Send Message'}</span>
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </div>
  );
}
