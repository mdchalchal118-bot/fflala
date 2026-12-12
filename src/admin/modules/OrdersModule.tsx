import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CreditCard, Eye, PackageCheck, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { formatCmsSaveError, saveAdminCmsState, updateAdminOrderStatus } from '../../services/cmsService';
import type { Order, OrderStatus, PaymentMethodConfig, PaymentSettings } from '../../types';
import { formatTimestamp } from '../../utils/validation';

const ALL_STATUSES: OrderStatus[] = [
  'Pending',
  'Payment Review',
  'Confirmed',
  'Processing',
  'Completed',
  'Cancelled',
];

export function OrdersModule({
  orders,
  paymentSettings,
  onRefresh,
}: {
  orders: Order[];
  paymentSettings: PaymentSettings;
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<'orders' | 'payments'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('Pending');
  const [internalNotes, setInternalNotes] = useState('');
  const [publicNote, setPublicNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [payForm, setPayForm] = useState<PaymentSettings>(paymentSettings);

  useEffect(() => {
    setPayForm(paymentSettings);
  }, [paymentSettings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus = statusFilter === 'ALL' || o.status === statusFilter;
      const matchSearch =
        !q ||
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.gameUidOrGuildId.toLowerCase().includes(q) ||
        o.paymentReference.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [orders, search, statusFilter]);

  function openInspect(order: Order) {
    setActiveOrder(order);
    setNextStatus(order.status);
    setInternalNotes(order.internalNotes || '');
    setPublicNote(`Order status: ${order.status}`);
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

  function updateMethod(index: number, patch: Partial<PaymentMethodConfig>) {
    setPayForm((prev) => ({
      ...prev,
      methods: prev.methods.map((m, idx) => (idx === index ? { ...m, ...patch } : m)),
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
          isEnabled: true,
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
        activityTarget: `${payForm.methods.length} method(s)`,
      });
      await onRefresh();
      notify('Payment channels saved', 'success');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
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
        </button>
        <button
          type="button"
          onClick={() => setSubTab('payments')}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer ${
            subTab === 'payments' ? 'bg-[#12B83B] text-white' : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payment Channels ({payForm.methods.length})</span>
        </button>
      </div>

      {subTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order code, UID, Guild ID, TrxID..."
                className="w-full pl-10 pr-4 min-h-[44px] rounded-xl bg-white border border-slate-300 text-xs text-[#111827] focus:outline-none focus:border-[#12B83B]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | OrderStatus)}
              className="px-3.5 min-h-[44px] rounded-xl bg-white border border-slate-300 text-xs font-semibold text-[#111827]"
            >
              <option value="ALL">All Statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Mobile cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filtered.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-[#4B5563]">
                No orders found.
              </div>
            ) : (
              filtered.map((ord) => (
                <div key={ord.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#2563EB]">{ord.orderCode}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-bold text-[#111827]">
                      {ord.status}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#111827]">{ord.productName}</p>
                    <p className="text-xs text-[#6B7280]">
                      {ord.customerName} · {ord.gameUidOrGuildId}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="font-display text-sm font-bold text-[#12B83B] tabular-nums">
                      {ord.amount} {ord.currency}
                    </span>
                    <button
                      type="button"
                      onClick={() => openInspect(ord)}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 text-xs font-semibold text-[#111827]"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Review</span>
                    </button>
                  </div>
                </div>
              ))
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
                    <th className="pb-3 font-semibold text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filtered.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3 font-mono font-semibold text-[#2563EB]">{ord.orderCode}</td>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#111827]">{ord.productName}</p>
                        <p className="text-[11px] text-[#4B5563]">
                          {ord.orderType === 'FREE_FIRE_TOPUP' ? 'Free Fire Top-Up' : 'Guild Glory Bot'}
                        </p>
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
                        {ord.amount} {ord.currency}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`font-semibold ${
                            ord.status === 'Completed'
                              ? 'text-[#12B83B]'
                              : ord.status === 'Cancelled'
                              ? 'text-rose-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-[#4B5563]">{formatTimestamp(ord.createdAt)}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openInspect(ord)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#111827] font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {subTab === 'payments' && (
        <form onSubmit={handleSavePayments} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#6B7280]">
              Configure manual payment numbers (bKash, Nagad, Rocket, etc.) displayed during order checkout.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addPaymentMethod}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#111827]"
              >
                <Plus className="w-4 h-4 text-[#12B83B]" />
                <span>Add Channel</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-3d btn-3d-green inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Channels'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {payForm.methods.map((method, idx) => (
              <div
                key={method.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={method.isEnabled}
                      onChange={(e) => updateMethod(idx, { isEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#12B83B]"
                    />
                    <span>Enabled</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => removePaymentMethod(idx)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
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
                  <p className="text-[#6B7280]">UID / Guild ID</p>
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
