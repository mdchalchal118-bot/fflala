import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  MessageSquareText,
  PackageCheck,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../components/Toast';
import { SecurePaySettingsCard } from '../components/SecurePaySettingsCard';
import {
  addAdminPaymentSmsRecords,
  deleteAdminPaymentSmsRecord,
  formatCmsSaveError,
  saveAdminCmsState,
  syncPendingOrdersWithSms,
  updateAdminOrderStatus,
  updateAdminPaymentSmsStatus,
} from '../../services/cmsService';
import type {
  Order,
  OrderStatus,
  PaymentMethodConfig,
  PaymentSettings,
  PaymentSmsProvider,
  PaymentSmsRecord,
} from '../../types';
import { parsePaymentSmsText } from '../../utils/paymentSmsParser';
import { formatTimestamp } from '../../utils/validation';

const ALL_STATUSES: OrderStatus[] = [
  'Pending',
  'Payment Review',
  'Confirmed',
  'Processing',
  'Completed',
  'Cancelled',
];

const QUICK_CHANNELS: Array<{
  id: string;
  name: string;
  accountType: string;
  instructions: string;
}> = [
  {
    id: 'bkash',
    name: 'bKash',
    accountType: 'Personal (Send Money)',
    instructions: 'bKash-এ Send Money করে Transaction ID (TrxID) নিচের ঘরে দিয়ে সাবমিট করুন।',
  },
  {
    id: 'nagad',
    name: 'Nagad',
    accountType: 'Personal (Send Money)',
    instructions: 'Nagad-এ Send Money করে Transaction ID (TrxID) নিচের ঘরে দিয়ে সাবমিট করুন।',
  },
  {
    id: 'rocket',
    name: 'Rocket',
    accountType: 'Personal (Send Money)',
    instructions: 'Rocket-এ Send Money করে Transaction ID (TrxID) নিচের ঘরে দিয়ে সাবমিট করুন।',
  },
];

export function OrdersModule({
  orders,
  paymentSettings,
  smsRecords,
  onRefresh,
}: {
  orders: Order[];
  paymentSettings: PaymentSettings;
  smsRecords: PaymentSmsRecord[];
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<'orders' | 'sms' | 'payments'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING_QUEUE' | OrderStatus>('ALL');
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('Pending');
  const [internalNotes, setInternalNotes] = useState('');
  const [publicNote, setPublicNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [syncingQueue, setSyncingQueue] = useState(false);

  // Payment channels state
  const [payForm, setPayForm] = useState<PaymentSettings>(paymentSettings);

  // SMS Auto-Verify state
  const [rawSmsInput, setRawSmsInput] = useState('');
  const [manualProvider, setManualProvider] = useState<PaymentSmsProvider>('bKash');
  const [manualTrxId, setManualTrxId] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualSender, setManualSender] = useState('');
  const [savingSms, setSavingSms] = useState(false);
  const [smsFilter, setSmsFilter] = useState<'ALL' | 'unmatched' | 'matched' | 'ignored'>('ALL');

  useEffect(() => {
    setPayForm(paymentSettings);
  }, [paymentSettings]);

  const pendingQueueCount = useMemo(
    () => orders.filter((o) => o.status === 'Pending' || o.status === 'Payment Review').length,
    [orders]
  );

  const publicChannelsCount = useMemo(
    () => payForm.methods.filter((m) => m.isEnabled).length,
    [payForm.methods]
  );

  const parsedSmsPreview = useMemo(() => parsePaymentSmsText(rawSmsInput), [rawSmsInput]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'PENDING_QUEUE'
          ? o.status === 'Pending' || o.status === 'Payment Review'
          : o.status === statusFilter;
      const matchSearch =
        !q ||
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.gameUidOrGuildId.toLowerCase().includes(q) ||
        o.paymentReference.toLowerCase().includes(q) ||
        o.paymentMethod.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [orders, search, statusFilter]);

  const filteredSmsRecords = useMemo(() => {
    return smsRecords.filter((rec) => smsFilter === 'ALL' || rec.status === smsFilter);
  }, [smsRecords, smsFilter]);

  function openInspect(order: Order) {
    setActiveOrder(order);
    setNextStatus(order.status);
    setInternalNotes(order.internalNotes || '');
    setPublicNote(`Order status: ${order.status}`);
  }

  async function handleQuickStatus(order: Order, targetStatus: OrderStatus) {
    setRowBusyId(order.id);
    const defaultNote =
      targetStatus === 'Confirmed'
        ? 'Payment approved by Admin.'
        : targetStatus === 'Cancelled'
        ? 'Order rejected / cancelled by Admin.'
        : 'Moved back to Pending verification queue.';
    try {
      await updateAdminOrderStatus({
        orderId: order.id,
        orderCode: order.orderCode,
        status: targetStatus,
        internalNotes: order.internalNotes || '',
        publicNote: defaultNote,
      });
      await onRefresh();
      notify(
        `Order ${targetStatus}`,
        targetStatus === 'Cancelled' ? 'info' : 'success',
        `${order.orderCode} marked as ${targetStatus}`
      );
    } catch (err) {
      notify('Status update failed', 'error', formatCmsSaveError(err));
    } finally {
      setRowBusyId(null);
    }
  }

  async function handleUpdateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!activeOrder) return;
    setSaving(true);
    try {
      await updateAdminOrderStatus({
        orderId: activeOrder.id,
        orderCode: activeOrder.orderCode,
        status: nextStatus,
        internalNotes,
        publicNote,
      });
      await onRefresh();
      setActiveOrder(null);
      notify('Order updated', 'success', `${activeOrder.orderCode} -> ${nextStatus}`);
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncPendingQueue() {
    setSyncingQueue(true);
    try {
      const res = await syncPendingOrdersWithSms();
      await onRefresh();
      if (res.matchedCount > 0) {
        notify(
          'Pending Queue Synced',
          'success',
          `${res.matchedCount} pending order(s) auto-verified: ${res.matchedCodes.join(', ')}`
        );
      } else {
        notify('Queue Checked', 'info', 'No new TrxID + exact amount matches found.');
      }
    } catch (err) {
      notify('Sync failed', 'error', formatCmsSaveError(err));
    } finally {
      setSyncingQueue(false);
    }
  }

  async function handleSaveParsedSms() {
    if (parsedSmsPreview.length === 0) {
      notify('No SMS parsed', 'error', 'Paste valid bKash, Nagad, or Rocket SMS containing TrxID and amount.');
      return;
    }
    setSavingSms(true);
    try {
      const res = await addAdminPaymentSmsRecords(parsedSmsPreview);
      setRawSmsInput('');
      await onRefresh();
      notify(
        'SMS Saved & Synced',
        'success',
        `Added ${res.added} SMS${res.skippedDuplicates ? ` (${res.skippedDuplicates} duplicate skipped)` : ''}${res.matchedCount > 0 ? ` · Auto-verified ${res.matchedCount} order(s)!` : ''}`
      );
    } catch (err) {
      notify('SMS save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSavingSms(false);
    }
  }

  async function handleAddManualSms(e: React.FormEvent) {
    e.preventDefault();
    const amountNum = Number(manualAmount);
    if (!manualTrxId.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      notify('Invalid SMS fields', 'error', 'Enter valid TrxID and positive amount.');
      return;
    }
    setSavingSms(true);
    try {
      const res = await addAdminPaymentSmsRecords([
        {
          provider: manualProvider,
          trxId: manualTrxId.trim(),
          amount: amountNum,
          senderNumber: manualSender.trim() || undefined,
          rawMessage: `Manual entry (${manualProvider}) · TrxID: ${manualTrxId.trim()} · ${amountNum} BDT`,
        },
      ]);
      setManualTrxId('');
      setManualAmount('');
      setManualSender('');
      await onRefresh();
      notify(
        'SMS Record Added',
        'success',
        res.matchedCount > 0
          ? `Saved & auto-verified ${res.matchedCount} pending order(s): ${res.matchedCodes.join(', ')}`
          : res.skippedDuplicates > 0
          ? 'This TrxID + Amount already exists.'
          : 'Saved and ready for Instant Pay auto-verification.'
      );
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSavingSms(false);
    }
  }

  async function handleToggleSmsIgnore(rec: PaymentSmsRecord) {
    setRowBusyId(rec.id);
    try {
      const next = rec.status === 'ignored' ? 'unmatched' : 'ignored';
      await updateAdminPaymentSmsStatus(rec, next);
      await onRefresh();
      notify('SMS updated', 'success', `Marked as ${next}`);
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    } finally {
      setRowBusyId(null);
    }
  }

  async function handleDeleteSms(rec: PaymentSmsRecord) {
    setRowBusyId(rec.id);
    try {
      await deleteAdminPaymentSmsRecord(rec);
      await onRefresh();
      notify('SMS record deleted', 'info');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    } finally {
      setRowBusyId(null);
    }
  }

  function updateMethod(index: number, patch: Partial<PaymentMethodConfig>) {
    setPayForm((prev) => ({
      ...prev,
      methods: prev.methods.map((m, idx) => (idx === index ? { ...m, ...patch } : m)),
    }));
  }

  function addNamedChannel(template: (typeof QUICK_CHANNELS)[number]) {
    const exists = payForm.methods.some(
      (m) => m.name.trim().toLowerCase() === template.name.toLowerCase()
    );
    if (exists) {
      notify('Already added', 'info', `${template.name} is already in your payment channels list.`);
      return;
    }
    setPayForm((prev) => ({
      ...prev,
      methods: [
        ...prev.methods,
        {
          id: `${template.id}-${Date.now()}`,
          name: template.name,
          accountNumber: '',
          accountType: template.accountType,
          instructions: template.instructions,
          isEnabled: false,
        },
      ],
    }));
  }

  function addPaymentMethod() {
    setPayForm((prev) => ({
      ...prev,
      methods: [
        ...prev.methods,
        {
          id: `pay-${Date.now()}`,
          name: 'Custom Method',
          accountNumber: '',
          accountType: 'Personal',
          instructions: 'Send payment and submit your Transaction ID.',
          isEnabled: false,
        },
      ],
    }));
  }

  function removePaymentMethod(index: number) {
    setPayForm((prev) => ({
      ...prev,
      methods: prev.methods.filter((_, idx) => idx !== index),
    }));
  }

  async function handleSavePayments(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAdminCmsState({
        paymentSettings: payForm,
        activityAction: 'Updated Payment Channels',
        activityTarget: `${publicChannelsCount} Public / ${payForm.methods.length} Total`,
      });
      await onRefresh();
      notify(
        'Payment channels saved',
        'success',
        `${publicChannelsCount} Public · ${payForm.methods.length - publicChannelsCount} Unpublished`
      );
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  const orderTypeLabel = (orderType: Order['orderType']) => {
    if (orderType === 'FREE_FIRE_TOPUP') return 'Free Fire Top-Up';
    if (orderType === 'GUILD_GLORY_BOT') return 'Guild Glory Bot';
    return 'Tool Access';
  };

  return (
    <div className="space-y-5">
      {/* Module Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white border border-slate-200 w-fit">
        <button
          type="button"
          onClick={() => setSubTab('orders')}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer ${
            subTab === 'orders' ? 'bg-[#12B83B] text-white' : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          <PackageCheck className="w-3.5 h-3.5" />
          <span>Customer Orders ({orders.length})</span>
          {pendingQueueCount > 0 && (
            <span
              className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                subTab === 'orders' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingQueueCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('sms')}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer ${
            subTab === 'sms' ? 'bg-[#12B83B] text-white' : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          <span>SMS Auto-Verify ({smsRecords.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('payments')}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer ${
            subTab === 'payments' ? 'bg-[#12B83B] text-white' : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payment Channels ({publicChannelsCount} Public)</span>
        </button>
      </div>

      {/* TAB 1: Customer Orders + Pending Verification Queue + One-Click Actions */}
      {subTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search order code, UID, TrxID, method..."
                  className="w-full pl-10 pr-4 min-h-[44px] rounded-xl bg-white border border-slate-300 text-xs text-[#111827] focus:outline-none focus:border-[#12B83B]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | 'PENDING_QUEUE' | OrderStatus)
                }
                className="px-3.5 min-h-[44px] rounded-xl bg-white border border-slate-300 text-xs font-semibold text-[#111827]"
              >
                <option value="ALL">All Statuses ({orders.length})</option>
                <option value="PENDING_QUEUE">Pending Queue ({pendingQueueCount})</option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={syncingQueue}
              onClick={() => void handleSyncPendingQueue()}
              className="btn-3d btn-3d-blue inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
              <span>{syncingQueue ? 'Syncing Queue...' : 'Sync Pending Queue'}</span>
            </button>
          </div>

          {/* Mobile cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filtered.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-[#4B5563]">
                No orders found.
              </div>
            ) : (
              filtered.map((ord) => {
                const busy = rowBusyId === ord.id;
                const isFree = Number(ord.amount) <= 0;
                return (
                  <div key={ord.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#2563EB]">{ord.orderCode}</span>
                      <div className="flex items-center gap-1.5">
                        {ord.verifiedBy === 'auto_sms' && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-[#0E8A2B]">
                            Auto-SMS
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            ord.status === 'Confirmed' || ord.status === 'Completed'
                              ? 'bg-emerald-50 text-[#0E8A2B]'
                              : ord.status === 'Cancelled'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-bold text-[#111827]">{ord.productName}</p>
                      <p className="text-xs text-[#6B7280]">
                        {orderTypeLabel(ord.orderType)} · {ord.customerName} · {ord.gameUidOrGuildId}
                      </p>
                      <p className="text-xs font-mono text-[#4B5563] mt-1">
                        {ord.paymentMethod}: {ord.paymentReference}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="font-display text-sm font-bold text-[#12B83B] tabular-nums">
                        {isFree ? 'FREE' : `${ord.amount} ${ord.currency}`}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy || ord.status === 'Confirmed'}
                          onClick={() => void handleQuickStatus(ord, 'Confirmed')}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#0E8A2B] disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy || ord.status === 'Pending'}
                          onClick={() => void handleQuickStatus(ord, 'Pending')}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 disabled:opacity-50"
                        >
                          <Clock className="w-3 h-3" />
                          Pending
                        </button>
                        <button
                          type="button"
                          disabled={busy || ord.status === 'Cancelled'}
                          onClick={() => void handleQuickStatus(ord, 'Cancelled')}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700 disabled:opacity-50"
                        >
                          <XCircle className="w-3 h-3" />
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => openInspect(ord)}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 text-[11px] font-semibold text-[#111827]"
                        >
                          <Eye className="w-3 h-3 text-[#2563EB]" />
                          Review
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block rounded-2xl bg-white border border-slate-200 shadow-xs p-5 overflow-x-auto">
            {filtered.length === 0 ? (
              <p className="text-sm text-[#4B5563] py-10 text-center">No orders found.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#6B7280]">
                    <th className="pb-3 font-semibold">Order ID</th>
                    <th className="pb-3 font-semibold">Type &amp; Package</th>
                    <th className="pb-3 font-semibold">Customer / ID</th>
                    <th className="pb-3 font-semibold">Payment Ref</th>
                    <th className="pb-3 font-semibold">Amount</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th className="pb-3 font-semibold">Date</th>
                    <th className="pb-3 font-semibold text-right">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filtered.map((ord) => {
                    const busy = rowBusyId === ord.id;
                    const isFree = Number(ord.amount) <= 0;
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-3 font-mono font-semibold text-[#2563EB]">{ord.orderCode}</td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[#111827]">{ord.productName}</p>
                          <p className="text-[11px] text-[#4B5563]">{orderTypeLabel(ord.orderType)}</p>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="text-[#111827] font-medium">{ord.customerName}</p>
                          <p className="font-mono text-[11px] text-[#4B5563]">{ord.gameUidOrGuildId}</p>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="text-[#111827] font-medium">{ord.paymentMethod}</p>
                          <p className="font-mono text-[11px] text-[#4B5563]">{ord.paymentReference}</p>
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#12B83B]">
                          {isFree ? 'FREE' : `${ord.amount} ${ord.currency}`}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`font-semibold ${
                                ord.status === 'Completed' || ord.status === 'Confirmed'
                                  ? 'text-[#12B83B]'
                                  : ord.status === 'Cancelled'
                                  ? 'text-rose-600'
                                  : 'text-amber-700'
                              }`}
                            >
                              {ord.status}
                            </span>
                            {ord.verifiedBy === 'auto_sms' && (
                              <span className="inline-block w-fit px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-[#0E8A2B]">
                                Auto-SMS
                              </span>
                            )}
                            {ord.verifiedBy === 'free_claim' && (
                              <span className="inline-block w-fit px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-bold text-[#2563EB]">
                                Free Claim
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-[#4B5563]">{formatTimestamp(ord.createdAt)}</td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy || ord.status === 'Confirmed'}
                              onClick={() => void handleQuickStatus(ord, 'Confirmed')}
                              title="Approve order"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-[#0E8A2B] font-semibold cursor-pointer disabled:opacity-45"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy || ord.status === 'Pending'}
                              onClick={() => void handleQuickStatus(ord, 'Pending')}
                              title="Set Pending"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 font-semibold cursor-pointer disabled:opacity-45"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              Pending
                            </button>
                            <button
                              type="button"
                              disabled={busy || ord.status === 'Cancelled'}
                              onClick={() => void handleQuickStatus(ord, 'Cancelled')}
                              title="Reject / Cancel order"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer disabled:opacity-45"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => openInspect(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#111827] font-semibold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                              Review
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SMS Auto-Verify Ingestion & Matching Queue */}
      {subTab === 'sms' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#111827] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#12B83B]" />
                  <span>Paste bKash / Nagad / Rocket Confirmation SMS</span>
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  একসাথে এক বা একাধিক পেমেন্ট SMS পেস্ট করুন। TrxID ও সঠিক Amount মিলে গেলে Pending অর্ডারগুলো অটোমেটিক Verified হয়ে যাবে।
                </p>
              </div>
              <button
                type="button"
                disabled={syncingQueue}
                onClick={() => void handleSyncPendingQueue()}
                className="btn-3d btn-3d-blue inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
                <span>Run Auto-Match Sync</span>
              </button>
            </div>

            <textarea
              rows={4}
              value={rawSmsInput}
              onChange={(e) => setRawSmsInput(e.target.value)}
              placeholder={`Example:\nYou have received Tk 250.00 from 017XXXXXXXX. Fee Tk 0.00. Balance Tk 1,250.00. TrxID BGH7X9K2M1 at 12/12/2026 10:30`}
              className="w-full p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
            />

            {parsedSmsPreview.length > 0 && (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-2">
                <p className="text-xs font-bold text-[#0E8A2B]">
                  Detected {parsedSmsPreview.length} SMS Transaction(s):
                </p>
                <div className="flex flex-wrap gap-2">
                  {parsedSmsPreview.map((item, idx) => (
                    <span
                      key={`${item.trxId}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-xs font-mono text-[#111827]"
                    >
                      <strong className="text-[#2563EB]">{item.provider}</strong>
                      <span>· {item.trxId} ·</span>
                      <strong className="text-[#12B83B]">{item.amount} BDT</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingSms || parsedSmsPreview.length === 0}
                onClick={() => void handleSaveParsedSms()}
                className="btn-3d btn-3d-green inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingSms
                    ? 'Saving & Syncing...'
                    : `Save ${parsedSmsPreview.length || ''} SMS & Auto-Match`}
                </span>
              </button>
            </div>
          </div>

          {/* Quick Manual SMS Entry */}
          <form
            onSubmit={handleAddManualSms}
            className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3"
          >
            <h4 className="font-display text-sm font-bold text-[#111827]">
              Quick Add Single SMS Transaction
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Provider</label>
                <select
                  value={manualProvider}
                  onChange={(e) => setManualProvider(e.target.value as PaymentSmsProvider)}
                  className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-semibold text-[#111827]"
                >
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Rocket">Rocket</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">TrxID *</label>
                <input
                  type="text"
                  required
                  value={manualTrxId}
                  onChange={(e) => setManualTrxId(e.target.value)}
                  placeholder="e.g. BGH7X9K2M1"
                  className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Amount (BDT) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  placeholder="250"
                  className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-semibold text-[#111827]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Sender (Optional)</label>
                <input
                  type="text"
                  value={manualSender}
                  onChange={(e) => setManualSender(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSms}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#111827] cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#12B83B]" />
                <span>Add SMS Record & Sync</span>
              </button>
            </div>
          </form>

          {/* Stored SMS Records List */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-sm font-bold text-[#111827]">
                Stored Payment SMS Records ({smsRecords.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'unmatched', 'matched', 'ignored'] as const).map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => setSmsFilter(statusKey)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                      smsFilter === statusKey
                        ? 'bg-[#12B83B] text-white'
                        : 'bg-slate-100 text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {statusKey}
                  </button>
                ))}
              </div>
            </div>

            {filteredSmsRecords.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-6 text-center">
                No payment SMS records stored yet. Paste or add a payment SMS above to enable auto-verification.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredSmsRecords.map((rec) => {
                  const busy = rowBusyId === rec.id;
                  return (
                    <div
                      key={rec.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] font-bold">
                            {rec.provider}
                          </span>
                          <span className="font-mono font-bold text-[#111827]">{rec.trxId}</span>
                          <span className="font-bold text-[#12B83B]">{rec.amount} BDT</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              rec.status === 'matched'
                                ? 'bg-emerald-50 text-[#0E8A2B]'
                                : rec.status === 'ignored'
                                ? 'bg-slate-100 text-[#6B7280]'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {rec.status}
                          </span>
                          {rec.matchedOrderCode && (
                            <span className="font-mono text-[11px] text-[#2563EB]">
                              → {rec.matchedOrderCode}
                            </span>
                          )}
                        </div>
                        {rec.rawMessage && (
                          <p className="text-[11px] text-[#6B7280] truncate">{rec.rawMessage}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {rec.status !== 'matched' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleSmsIgnore(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-[#4B5563]"
                          >
                            <Ban className="w-3 h-3" />
                            <span>{rec.status === 'ignored' ? 'Restore' : 'Ignore'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteSms(rec)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="Delete SMS Record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SecurePay BD + Payment Method Visibility Controls (Public / Unpublished) */}
      {subTab === 'payments' && (
        <div className="space-y-5">
          <SecurePaySettingsCard paymentSettings={paymentSettings} onRefresh={onRefresh} />

          <form onSubmit={handleSavePayments} className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#111827]">
                  Instant Pay Visibility & Account Settings
                </p>
              <p className="text-xs text-[#6B7280]">
                Toggle each method between <strong>Public</strong> (visible on customer checkout) and <strong>Unpublished</strong> (hidden from customers).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_CHANNELS.map((tpl) => {
                const exists = payForm.methods.some(
                  (m) => m.name.trim().toLowerCase() === tpl.name.toLowerCase()
                );
                if (exists) return null;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => addNamedChannel(tpl)}
                    className="inline-flex items-center gap-1 px-3 min-h-[40px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#111827]"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#12B83B]" />
                    <span>Add {tpl.name}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={addPaymentMethod}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#111827]"
              >
                <Plus className="w-4 h-4 text-[#12B83B]" />
                <span>Add Custom</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-3d btn-3d-green inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>

          {publicChannelsCount === 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                All payment methods are currently <strong>Unpublished</strong>. Set at least one method (e.g., bKash) to <strong>Public</strong> so customers can complete Paid orders.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {payForm.methods.map((method, idx) => (
              <div
                key={method.id}
                className={`rounded-2xl bg-white border p-4 space-y-3 transition-colors ${
                  method.isEnabled ? 'border-emerald-300 shadow-xs' : 'border-slate-200 bg-slate-50/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Clear Public / Unpublished Toggle */}
                  <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => updateMethod(idx, { isEnabled: true })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        method.isEnabled
                          ? 'bg-[#12B83B] text-white shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Public</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateMethod(idx, { isEnabled: false })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        !method.isEnabled
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Unpublished</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold ${
                        method.isEnabled ? 'text-[#0E8A2B]' : 'text-amber-700'
                      }`}
                    >
                      {method.isEnabled ? 'Visible on Checkout' : 'Hidden from Users'}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePaymentMethod(idx)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                      title="Delete channel"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Method Name</label>
                    <input
                      type="text"
                      required
                      value={method.name}
                      onChange={(e) => updateMethod(idx, { name: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-semibold text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Account Type</label>
                    <input
                      type="text"
                      value={method.accountType}
                      onChange={(e) => updateMethod(idx, { accountType: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Account Number</label>
                  <input
                    type="text"
                    value={method.accountNumber}
                    onChange={(e) => updateMethod(idx, { accountNumber: e.target.value })}
                    className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Instructions</label>
                  <textarea
                    rows={2}
                    value={method.instructions}
                    onChange={(e) => updateMethod(idx, { instructions: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                  />
                </div>
              </div>
            ))}
          </div>
        </form>
        </div>
      )}

      {/* Inspect Order Modal */}
      <AnimatePresence>
        {activeOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveOrder(null)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#2563EB]">{activeOrder.orderCode}</p>
                  <h3 className="font-display text-lg font-bold text-[#111827]">
                    {activeOrder.productName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveOrder(null)}
                  className="p-1.5 rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <p className="text-[#6B7280]">Customer</p>
                  <p className="text-[#111827] font-semibold">{activeOrder.customerName}</p>
                </div>
                <div>
                  <p className="text-[#6B7280]">Contact</p>
                  <p className="text-[#111827] font-medium">{activeOrder.contactInfo}</p>
                </div>
                <div>
                  <p className="text-[#6B7280]">UID / Guild / Access ID</p>
                  <p className="font-mono font-semibold text-[#2563EB]">{activeOrder.gameUidOrGuildId}</p>
                </div>
                <div>
                  <p className="text-[#6B7280]">Payment Reference</p>
                  <p className="font-mono font-semibold text-[#111827]">
                    {activeOrder.paymentMethod}: {activeOrder.paymentReference}
                  </p>
                </div>
                {activeOrder.guildDetails && (
                  <div className="col-span-2">
                    <p className="text-[#6B7280]">Guild Details</p>
                    <p className="text-[#111827]">{activeOrder.guildDetails}</p>
                  </div>
                )}
                {activeOrder.customerNotes && (
                  <div className="col-span-2">
                    <p className="text-[#6B7280]">Customer Notes</p>
                    <p className="text-[#111827]">{activeOrder.customerNotes}</p>
                  </div>
                )}
              </div>

              <form onSubmit={handleUpdateOrder} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1">Order Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => {
                      const st = e.target.value as OrderStatus;
                      setNextStatus(st);
                      setPublicNote(`Order status updated to ${st}.`);
                    }}
                    className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                  >
                    {ALL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1">
                    Public Tracker Status Note
                  </label>
                  <input
                    type="text"
                    maxLength={280}
                    value={publicNote}
                    onChange={(e) => setPublicNote(e.target.value)}
                    className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1">
                    Internal Admin Notes (Private)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={900}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveOrder(null)}
                    className="px-4 min-h-[42px] rounded-xl border border-slate-300 text-xs font-medium text-[#4B5563]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-3d btn-3d-green px-5 min-h-[42px] text-xs font-semibold cursor-pointer"
                  >
                    {saving ? 'Updating...' : 'Save Order Update'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
