import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  PackageX,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ImageUploadField } from '../../components/ImageUploadField';
import { SafeImage } from '../../components/SafeImage';
import { useToast } from '../../components/Toast';
import { formatCmsSaveError, saveAdminCmsState } from '../../services/cmsService';
import type {
  GloryPackage,
  ServiceCategoryCard,
  TopupProduct,
  TopupProductType,
} from '../../types';

interface UnifiedPackageItem {
  uid: string;
  kind: 'topup' | 'glory';
  id: string;
  serviceCategoryId: string;
  name: string;
  subtitle: string;
  description: string;
  price: number;
  oldPrice?: number;
  discountBadge?: string;
  buttonText?: string;
  purchaseLink?: string;
  currency: string;
  imageUrl?: string;
  isEnabled: boolean;
  inStock: boolean;
  sortOrder: number;
  rawTopup?: TopupProduct;
  rawGlory?: GloryPackage;
}

interface PackageFormState {
  id?: string;
  kind: 'topup' | 'glory';
  serviceCategoryId: string;
  name: string;
  productType: TopupProductType;
  bonusText: string;
  gloryTarget: string;
  estimatedTime: string;
  description: string;
  price: number;
  oldPrice: string;
  discountBadge: string;
  buttonText: string;
  purchaseLink: string;
  currency: string;
  imageUrl: string;
  isEnabled: boolean;
  inStock: boolean;
  sortOrder: number;
}

export function ServicesPackagesModule({
  serviceCategories,
  topupProducts,
  gloryPackages,
  defaultCurrency,
  onRefresh,
}: {
  serviceCategories: ServiceCategoryCard[];
  topupProducts: TopupProduct[];
  gloryPackages: GloryPackage[];
  defaultCurrency: string;
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PackageFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedPackageItem | null>(null);
  const [saving, setSaving] = useState(false);

  const unifiedList: UnifiedPackageItem[] = useMemo(() => {
    const topups: UnifiedPackageItem[] = topupProducts.map((p) => ({
      uid: `topup:${p.id}`,
      kind: 'topup',
      id: p.id,
      serviceCategoryId:
        p.serviceCategoryId ||
        (p.name.toLowerCase().includes('level up') ? 'level-up' : 'diamond'),
      name: p.name,
      subtitle: p.bonusText || p.productType,
      description: p.description,
      price: p.price,
      oldPrice: p.oldPrice,
      discountBadge: p.discountBadge,
      buttonText: p.buttonText,
      purchaseLink: p.purchaseLink,
      currency: p.currency || defaultCurrency,
      imageUrl: p.imageUrl,
      isEnabled: p.isEnabled,
      inStock: p.inStock,
      sortOrder: p.sortOrder ?? 99,
      rawTopup: p,
    }));

    const glories: UnifiedPackageItem[] = gloryPackages.map((g) => ({
      uid: `glory:${g.id}`,
      kind: 'glory',
      id: g.id,
      serviceCategoryId: g.serviceCategoryId || 'glory-bot',
      name: g.name,
      subtitle: `${g.gloryTarget} · ${g.estimatedTime}`,
      description: g.description,
      price: g.price,
      oldPrice: g.oldPrice,
      discountBadge: g.discountBadge,
      buttonText: g.buttonText,
      purchaseLink: g.purchaseLink,
      currency: g.currency || defaultCurrency,
      imageUrl: g.imageUrl,
      isEnabled: g.isEnabled,
      inStock: g.inStock,
      sortOrder: g.sortOrder ?? 99,
      rawGlory: g,
    }));

    return [...topups, ...glories].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [topupProducts, gloryPackages, defaultCurrency]);

  const filtered = useMemo(() => {
    if (catFilter === 'ALL') return unifiedList;
    return unifiedList.filter((item) => item.serviceCategoryId === catFilter);
  }, [unifiedList, catFilter]);

  function openCreate() {
    const defaultSlug =
      catFilter !== 'ALL'
        ? catFilter
        : serviceCategories[0]?.slug || 'diamond';
    const isGlory = defaultSlug === 'glory-bot';
    setForm({
      kind: isGlory ? 'glory' : 'topup',
      serviceCategoryId: defaultSlug,
      name: '',
      productType: defaultSlug === 'level-up' ? 'CUSTOM' : 'DIAMOND_TOPUP',
      bonusText: '',
      gloryTarget: '+10,000 Guild Glory',
      estimatedTime: '12-24 Hours',
      description: '',
      price: 100,
      oldPrice: '',
      discountBadge: '',
      buttonText: 'Purchase',
      purchaseLink: '',
      currency: defaultCurrency || 'BDT',
      imageUrl: '',
      isEnabled: true,
      inStock: true,
      sortOrder: unifiedList.length + 1,
    });
    setModalOpen(true);
  }

  function openEdit(item: UnifiedPackageItem) {
    if (item.kind === 'topup' && item.rawTopup) {
      const p = item.rawTopup;
      setForm({
        id: p.id,
        kind: 'topup',
        serviceCategoryId: item.serviceCategoryId,
        name: p.name,
        productType: p.productType,
        bonusText: p.bonusText || '',
        gloryTarget: '',
        estimatedTime: '',
        description: p.description,
        price: p.price,
        oldPrice: p.oldPrice ? String(p.oldPrice) : '',
        discountBadge: p.discountBadge || '',
        buttonText: p.buttonText || 'Purchase',
        purchaseLink: p.purchaseLink || '',
        currency: p.currency || defaultCurrency,
        imageUrl: p.imageUrl || '',
        isEnabled: p.isEnabled,
        inStock: p.inStock,
        sortOrder: p.sortOrder ?? 1,
      });
    } else if (item.kind === 'glory' && item.rawGlory) {
      const g = item.rawGlory;
      setForm({
        id: g.id,
        kind: 'glory',
        serviceCategoryId: item.serviceCategoryId,
        name: g.name,
        productType: 'CUSTOM',
        bonusText: '',
        gloryTarget: g.gloryTarget,
        estimatedTime: g.estimatedTime,
        description: g.description,
        price: g.price,
        oldPrice: g.oldPrice ? String(g.oldPrice) : '',
        discountBadge: g.discountBadge || '',
        buttonText: g.buttonText || 'Purchase',
        purchaseLink: g.purchaseLink || '',
        currency: g.currency || defaultCurrency,
        imageUrl: g.imageUrl || '',
        isEnabled: g.isEnabled,
        inStock: g.inStock,
        sortOrder: g.sortOrder ?? 1,
      });
    }
    setModalOpen(true);
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const parsedOldPrice = form.oldPrice.trim() ? Number(form.oldPrice) : undefined;
      if (form.kind === 'topup') {
        const id = form.id || `ff-${Date.now()}`;
        const nextRecord: TopupProduct = {
          id,
          name: form.name.trim(),
          productType: form.productType,
          serviceCategoryId: form.serviceCategoryId,
          bonusText: form.bonusText.trim() || undefined,
          description: form.description.trim(),
          price: Math.max(1, Number(form.price) || 1),
          oldPrice: parsedOldPrice && parsedOldPrice > 0 ? parsedOldPrice : undefined,
          discountBadge: form.discountBadge.trim() || undefined,
          buttonText: form.buttonText.trim() || undefined,
          purchaseLink: form.purchaseLink.trim() || undefined,
          currency: form.currency.trim() || defaultCurrency,
          imageUrl: form.imageUrl.trim() || undefined,
          isEnabled: form.isEnabled,
          inStock: form.inStock,
          sortOrder: Number(form.sortOrder) || 1,
        };
        const nextTopups = form.id
          ? topupProducts.map((p) => (p.id === form.id ? nextRecord : p))
          : [...topupProducts, nextRecord];
        await saveAdminCmsState({
          topupProducts: nextTopups,
          activityAction: form.id ? 'Updated package' : 'Added package',
          activityTarget: nextRecord.name,
        });
      } else {
        const id = form.id || `glory-${Date.now()}`;
        const nextRecord: GloryPackage = {
          id,
          name: form.name.trim(),
          serviceCategoryId: form.serviceCategoryId,
          gloryTarget: form.gloryTarget.trim() || '+10,000 Guild Glory',
          estimatedTime: form.estimatedTime.trim() || '12-24 Hours',
          description: form.description.trim(),
          price: Math.max(1, Number(form.price) || 1),
          oldPrice: parsedOldPrice && parsedOldPrice > 0 ? parsedOldPrice : undefined,
          discountBadge: form.discountBadge.trim() || undefined,
          buttonText: form.buttonText.trim() || undefined,
          purchaseLink: form.purchaseLink.trim() || undefined,
          currency: form.currency.trim() || defaultCurrency,
          imageUrl: form.imageUrl.trim() || undefined,
          isEnabled: form.isEnabled,
          inStock: form.inStock,
          sortOrder: Number(form.sortOrder) || 1,
        };
        const nextGlories = form.id
          ? gloryPackages.map((g) => (g.id === form.id ? nextRecord : g))
          : [...gloryPackages, nextRecord];
        await saveAdminCmsState({
          gloryPackages: nextGlories,
          activityAction: form.id ? 'Updated glory package' : 'Added glory package',
          activityTarget: nextRecord.name,
        });
      }

      await onRefresh();
      setModalOpen(false);
      notify(form.id ? 'Package updated' : 'Package created', 'success', form.name);
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePublish(item: UnifiedPackageItem) {
    try {
      if (item.kind === 'topup') {
        await saveAdminCmsState({
          topupProducts: topupProducts.map((p) =>
            p.id === item.id ? { ...p, isEnabled: !p.isEnabled } : p
          ),
          activityAction: item.isEnabled ? 'Unpublished package' : 'Published package',
          activityTarget: item.name,
        });
      } else {
        await saveAdminCmsState({
          gloryPackages: gloryPackages.map((g) =>
            g.id === item.id ? { ...g, isEnabled: !g.isEnabled } : g
          ),
          activityAction: item.isEnabled ? 'Unpublished package' : 'Published package',
          activityTarget: item.name,
        });
      }
      await onRefresh();
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleToggleStock(item: UnifiedPackageItem) {
    try {
      if (item.kind === 'topup') {
        await saveAdminCmsState({
          topupProducts: topupProducts.map((p) =>
            p.id === item.id ? { ...p, inStock: !p.inStock } : p
          ),
          activityAction: item.inStock ? 'Marked Out of Stock' : 'Marked In Stock',
          activityTarget: item.name,
        });
      } else {
        await saveAdminCmsState({
          gloryPackages: gloryPackages.map((g) =>
            g.id === item.id ? { ...g, inStock: !g.inStock } : g
          ),
          activityAction: item.inStock ? 'Marked Out of Stock' : 'Marked In Stock',
          activityTarget: item.name,
        });
      }
      await onRefresh();
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleDuplicate(item: UnifiedPackageItem) {
    try {
      if (item.kind === 'topup' && item.rawTopup) {
        const copy: TopupProduct = {
          ...item.rawTopup,
          id: `ff-${Date.now()}`,
          name: `${item.rawTopup.name} (Copy)`,
          isEnabled: false,
          sortOrder: unifiedList.length + 1,
        };
        await saveAdminCmsState({
          topupProducts: [...topupProducts, copy],
          activityAction: 'Duplicated package',
          activityTarget: copy.name,
        });
      } else if (item.kind === 'glory' && item.rawGlory) {
        const copy: GloryPackage = {
          ...item.rawGlory,
          id: `glory-${Date.now()}`,
          name: `${item.rawGlory.name} (Copy)`,
          isEnabled: false,
          sortOrder: unifiedList.length + 1,
        };
        await saveAdminCmsState({
          gloryPackages: [...gloryPackages, copy],
          activityAction: 'Duplicated package',
          activityTarget: copy.name,
        });
      }
      await onRefresh();
      notify('Duplicated as Draft', 'success');
    } catch (err) {
      notify('Duplicate failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleMove(index: number, dir: -1 | 1) {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= filtered.length) return;
    try {
      const a = filtered[index];
      const b = filtered[swapIdx];
      const orderA = b.sortOrder;
      const orderB = a.sortOrder;

      const nextTopups = topupProducts.map((p) => {
        if (a.kind === 'topup' && p.id === a.id) return { ...p, sortOrder: orderA };
        if (b.kind === 'topup' && p.id === b.id) return { ...p, sortOrder: orderB };
        return p;
      });
      const nextGlories = gloryPackages.map((g) => {
        if (a.kind === 'glory' && g.id === a.id) return { ...g, sortOrder: orderA };
        if (b.kind === 'glory' && g.id === b.id) return { ...g, sortOrder: orderB };
        return g;
      });

      await saveAdminCmsState({
        topupProducts: nextTopups,
        gloryPackages: nextGlories,
        activityAction: 'Reordered packages',
        activityTarget: a.name,
      });
      await onRefresh();
    } catch (err) {
      notify('Reorder failed', 'error', formatCmsSaveError(err));
    }
  }

  async function confirmDeleteSingle() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      if (deleteTarget.kind === 'topup') {
        await saveAdminCmsState({
          topupProducts: topupProducts.filter((p) => p.id !== deleteTarget.id),
          activityAction: 'Deleted package',
          activityTarget: deleteTarget.name,
        });
      } else {
        await saveAdminCmsState({
          gloryPackages: gloryPackages.filter((g) => g.id !== deleteTarget.id),
          activityAction: 'Deleted package',
          activityTarget: deleteTarget.name,
        });
      }
      setDeleteTarget(null);
      await onRefresh();
      notify('Package deleted', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  function toggleSelect(uid: string) {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  function toggleSelectAll() {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((item) => item.uid));
    }
  }

  async function runBulkAction(action: 'publish' | 'unpublish' | 'stock_out' | 'stock_in' | 'delete') {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    setSaving(true);
    try {
      let nextTopups = [...topupProducts];
      let nextGlories = [...gloryPackages];

      if (action === 'delete') {
        nextTopups = nextTopups.filter((p) => !idSet.has(`topup:${p.id}`));
        nextGlories = nextGlories.filter((g) => !idSet.has(`glory:${g.id}`));
      } else {
        const updateItem = <T extends { isEnabled: boolean; inStock: boolean }>(item: T): T => {
          if (action === 'publish') return { ...item, isEnabled: true };
          if (action === 'unpublish') return { ...item, isEnabled: false };
          if (action === 'stock_out') return { ...item, inStock: false };
          if (action === 'stock_in') return { ...item, inStock: true };
          return item;
        };
        nextTopups = nextTopups.map((p) => (idSet.has(`topup:${p.id}`) ? updateItem(p) : p));
        nextGlories = nextGlories.map((g) => (idSet.has(`glory:${g.id}`) ? updateItem(g) : g));
      }

      await saveAdminCmsState({
        topupProducts: nextTopups,
        gloryPackages: nextGlories,
        activityAction: `Bulk ${action}`,
        activityTarget: `${selectedIds.length} package(s)`,
      });
      setSelectedIds([]);
      setBulkDeleteOpen(false);
      await onRefresh();
      notify('Bulk update completed', 'success', `${idSet.size} package(s) updated.`);
    } catch (err) {
      notify('Bulk update failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Category filter + Add */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCatFilter('ALL')}
            className={`px-3.5 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              catFilter === 'ALL'
                ? 'bg-[#12B83B] text-white'
                : 'bg-white border border-slate-200 text-[#4B5563]'
            }`}
          >
            All ({unifiedList.length})
          </button>
          {serviceCategories.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => setCatFilter(svc.slug)}
              className={`px-3.5 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === svc.slug
                  ? 'bg-[#12B83B] text-white'
                  : 'bg-white border border-slate-200 text-[#4B5563]'
              }`}
            >
              {svc.title}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Package</span>
        </button>
      </div>

      {/* Multi-select Bulk Actions Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={toggleSelectAll}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer"
        >
          {selectedIds.length > 0 && selectedIds.length === filtered.length ? (
            <CheckSquare className="w-4 h-4 text-[#12B83B]" />
          ) : (
            <Square className="w-4 h-4 text-[#6B7280]" />
          )}
          <span>
            {selectedIds.length > 0
              ? `${selectedIds.length} selected`
              : 'Select multiple packages'}
          </span>
        </button>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void runBulkAction('publish')}
              className="px-2.5 min-h-[34px] rounded-lg bg-[#12B83B]/10 text-[#0E8A2B] text-xs font-semibold"
            >
              Publish
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void runBulkAction('unpublish')}
              className="px-2.5 min-h-[34px] rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold"
            >
              Unpublish
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void runBulkAction('stock_out')}
              className="px-2.5 min-h-[34px] rounded-lg bg-slate-100 text-[#374151] text-xs font-semibold"
            >
              Out of Stock
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void runBulkAction('stock_in')}
              className="px-2.5 min-h-[34px] rounded-lg bg-blue-50 text-[#1D4ED8] text-xs font-semibold"
            >
              In Stock
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setBulkDeleteOpen(true)}
              className="px-2.5 min-h-[34px] rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold"
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {/* Packages List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item, idx) => {
          const isChecked = selectedIds.includes(item.uid);
          return (
            <div
              key={item.uid}
              className={`rounded-2xl bg-white border shadow-xs overflow-hidden flex flex-col ${
                isChecked
                  ? 'border-[#12B83B] ring-2 ring-[#12B83B]/15'
                  : !item.isEnabled
                  ? 'border-amber-200'
                  : !item.inStock
                  ? 'border-rose-200'
                  : 'border-slate-200'
              }`}
            >
              <div className="p-4 flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => toggleSelect(item.uid)}
                  className="pt-1 text-[#4B5563] cursor-pointer shrink-0"
                  aria-label={`Select ${item.name}`}
                >
                  {isChecked ? (
                    <CheckSquare className="w-5 h-5 text-[#12B83B]" />
                  ) : (
                    <Square className="w-5 h-5 text-[#9CA3AF]" />
                  )}
                </button>

                {item.imageUrl && (
                  <div className="w-20 aspect-[16/10] rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.name}
                      fallbackLabel={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] text-[10px] font-bold">
                      {item.serviceCategoryId}
                    </span>
                    {!item.isEnabled && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                        Draft
                      </span>
                    )}
                    {!item.inStock && (
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                        Out of Stock
                      </span>
                    )}
                    {item.discountBadge && (
                      <span className="px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold">
                        {item.discountBadge}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#111827] truncate">{item.name}</h3>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-sm font-extrabold text-[#12B83B]">
                      {item.price} {item.currency}
                    </span>
                    {item.oldPrice && item.oldPrice > item.price && (
                      <span className="text-xs text-[#9CA3AF] line-through">
                        {item.oldPrice} {item.currency}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === filtered.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePublish(item)}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#374151]"
                  >
                    {item.isEnabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-[#12B83B]" />}
                    <span>{item.isEnabled ? 'Draft' : 'Publish'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleStock(item)}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#374151]"
                  >
                    <PackageX className={`w-3.5 h-3.5 ${item.inStock ? 'text-[#6B7280]' : 'text-rose-600'}`} />
                    <span>{item.inStock ? 'Stock Out' : 'In Stock'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleDuplicate(item)}
                    className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563]"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#111827]"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="p-2 rounded-lg border border-rose-200 bg-white text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ADD / EDIT PACKAGE MODAL */}
      <AnimatePresence>
        {modalOpen && form && (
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
                  {form.id ? 'Edit Package' : 'Add Package'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-lg text-[#4B5563]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveForm} className="mt-4 space-y-4">
                <ImageUploadField
                  label="Package Card Image"
                  value={form.imageUrl}
                  onChange={(url) => setForm({ ...form, imageUrl: url })}
                  aspect="banner"
                  maxWidth={1200}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Service Category
                    </label>
                    <select
                      value={form.serviceCategoryId}
                      onChange={(e) => {
                        const slug = e.target.value;
                        const svc = serviceCategories.find((s) => s.slug === slug);
                        setForm({
                          ...form,
                          serviceCategoryId: slug,
                          kind: form.id
                            ? form.kind
                            : svc?.kind === 'glory'
                            ? 'glory'
                            : 'topup',
                        });
                      }}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-semibold text-[#111827]"
                    >
                      {serviceCategories.map((svc) => (
                        <option key={svc.id} value={svc.slug}>
                          {svc.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Package Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    />
                  </div>
                </div>

                {form.kind === 'topup' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Package Type
                      </label>
                      <select
                        value={form.productType}
                        onChange={(e) =>
                          setForm({ ...form, productType: e.target.value as TopupProductType })
                        }
                        className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                      >
                        <option value="DIAMOND_TOPUP">Diamond Top-Up</option>
                        <option value="WEEKLY_MEMBERSHIP">Weekly Membership</option>
                        <option value="MONTHLY_MEMBERSHIP">Monthly Membership</option>
                        <option value="CUSTOM">Level Up / Special Pass</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Bonus / Delivery Note
                      </label>
                      <input
                        type="text"
                        value={form.bonusText}
                        onChange={(e) => setForm({ ...form, bonusText: e.target.value })}
                        placeholder="Instant UID delivery"
                        className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Glory Target
                      </label>
                      <input
                        type="text"
                        value={form.gloryTarget}
                        onChange={(e) => setForm({ ...form, gloryTarget: e.target.value })}
                        className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Estimated Time
                      </label>
                      <input
                        type="text"
                        value={form.estimatedTime}
                        onChange={(e) => setForm({ ...form, estimatedTime: e.target.value })}
                        className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">Description *</label>
                  <textarea
                    rows={2}
                    required
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Price *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={form.price}
                      onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm font-bold text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Old Price (Optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.oldPrice}
                      onChange={(e) => setForm({ ...form, oldPrice: e.target.value })}
                      placeholder="Struck-through"
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Discount Badge
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={form.discountBadge}
                      onChange={(e) => setForm({ ...form, discountBadge: e.target.value })}
                      placeholder="-20% / HOT"
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Currency</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={form.currency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Button Text</label>
                    <input
                      type="text"
                      maxLength={32}
                      value={form.buttonText}
                      onChange={(e) => setForm({ ...form, buttonText: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Custom Purchase Link
                    </label>
                    <input
                      type="text"
                      value={form.purchaseLink}
                      onChange={(e) => setForm({ ...form, purchaseLink: e.target.value })}
                      placeholder="Leave blank for built-in checkout"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Sort Order</label>
                    <input
                      type="number"
                      min={1}
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isEnabled}
                      onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#12B83B]"
                    />
                    <span>Published</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.inStock}
                      onChange={(e) => setForm({ ...form, inStock: e.target.checked })}
                      className="w-4 h-4 accent-[#12B83B]"
                    />
                    <span>Available (In Stock)</span>
                  </label>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-[#4B5563]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-3d btn-3d-green px-5 min-h-[42px] text-xs font-semibold cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Package'}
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
        title="Delete Package"
        description={`Delete package "${deleteTarget?.name}" permanently?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteSingle()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        destructive
        loading={saving}
        title="Delete Selected Packages"
        description={`Delete ${selectedIds.length} selected package(s) permanently?`}
        confirmLabel="Delete All"
        onConfirm={() => void runBulkAction('delete')}
        onCancel={() => setBulkDeleteOpen(false)}
      />
    </div>
  );
}
