import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckSquare,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FolderOpen,
  Layers,
  Lock,
  Package,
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
  PricingMode,
  ServiceCategoryCard,
  TopupProduct,
  TopupProductType,
} from '../../types';
import { slugify } from '../../utils/validation';

interface UnifiedPackageItem {
  uid: string;
  kind: 'topup' | 'glory';
  id: string;
  serviceCategoryId: string;
  name: string;
  subtitle: string;
  description: string;
  price: number;
  pricingMode: PricingMode;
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
  pricingMode: PricingMode;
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

interface ServiceCatFormState {
  id?: string;
  title: string;
  slug: string;
  subtitle: string;
  categoryLabel: string;
  fromPriceText: string;
  badgeText: string;
  imageUrl: string;
  buttonText: string;
  detailsLink: string;
  kind: 'topup' | 'glory' | 'custom';
  accent: 'green' | 'blue';
  sortOrder: number;
  isPublished: boolean;
  inStock: boolean;
}

const EMPTY_SVC_CAT: ServiceCatFormState = {
  title: '',
  slug: '',
  subtitle: '',
  categoryLabel: 'Service',
  fromPriceText: '',
  badgeText: '',
  imageUrl: '',
  buttonText: 'View Packages',
  detailsLink: '',
  kind: 'custom',
  accent: 'green',
  sortOrder: 1,
  isPublished: true,
  inStock: true,
};

function matchesServiceCategory(item: UnifiedPackageItem, cat: ServiceCategoryCard): boolean {
  if (cat.kind === 'glory' || cat.slug === 'glory-bot') {
    return item.kind === 'glory' && (item.serviceCategoryId || 'glory-bot') === cat.slug;
  }
  if (cat.slug === 'diamond') {
    return (
      item.kind === 'topup' &&
      (item.serviceCategoryId === 'diamond' ||
        (!item.rawTopup?.serviceCategoryId &&
          (item.rawTopup?.productType === 'DIAMOND_TOPUP' ||
            item.rawTopup?.productType === 'WEEKLY_MEMBERSHIP' ||
            item.rawTopup?.productType === 'MONTHLY_MEMBERSHIP')))
    );
  }
  if (cat.slug === 'level-up') {
    return (
      item.kind === 'topup' &&
      (item.serviceCategoryId === 'level-up' ||
        (!item.rawTopup?.serviceCategoryId &&
          (item.rawTopup?.productType === 'CUSTOM' ||
            item.name.toLowerCase().includes('level up'))))
    );
  }
  return item.serviceCategoryId === cat.slug;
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

  // Level 1 (null) = Main Service Cards ONLY; Level 2 (slug) = Packages inside that Main Card
  const [activeCardSlug, setActiveCardSlug] = useState<string | null>(null);
  const [cardVisibilityFilter, setCardVisibilityFilter] = useState<'ALL' | 'PUBLIC' | 'PRIVATE'>(
    'ALL'
  );

  // Main Service Card modal + delete
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [svcForm, setSvcForm] = useState<ServiceCatFormState>(EMPTY_SVC_CAT);
  const [deleteSvcTarget, setDeleteSvcTarget] = useState<ServiceCategoryCard | null>(null);

  // Inner Package selection, modal + delete
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PackageFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedPackageItem | null>(null);
  const [saving, setSaving] = useState(false);

  const sortedSvcCats = useMemo(
    () => [...serviceCategories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [serviceCategories]
  );

  const filteredSvcCats = useMemo(() => {
    if (cardVisibilityFilter === 'PUBLIC') {
      return sortedSvcCats.filter((s) => s.isPublished);
    }
    if (cardVisibilityFilter === 'PRIVATE') {
      return sortedSvcCats.filter((s) => !s.isPublished);
    }
    return sortedSvcCats;
  }, [sortedSvcCats, cardVisibilityFilter]);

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
      pricingMode: p.pricingMode === 'free' || Number(p.price) <= 0 ? 'free' : 'paid',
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
      pricingMode: g.pricingMode === 'free' || Number(g.price) <= 0 ? 'free' : 'paid',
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

  const activeCategory = useMemo(
    () => sortedSvcCats.find((c) => c.slug === activeCardSlug) || null,
    [sortedSvcCats, activeCardSlug]
  );

  const activeCategoryPackages = useMemo(() => {
    if (!activeCategory) return [];
    return unifiedList.filter((item) => matchesServiceCategory(item, activeCategory));
  }, [unifiedList, activeCategory]);

  // ---------------------------------------------------------------------------
  // Main Service Card CRUD Handlers
  // ---------------------------------------------------------------------------
  function openCreateSvcCat() {
    setSvcForm({
      ...EMPTY_SVC_CAT,
      sortOrder: sortedSvcCats.length + 1,
    });
    setSvcModalOpen(true);
  }

  function openEditSvcCat(item: ServiceCategoryCard) {
    setSvcForm({
      id: item.id,
      title: item.title,
      slug: item.slug,
      subtitle: item.subtitle || '',
      categoryLabel: item.categoryLabel || 'Service',
      fromPriceText: item.fromPriceText || '',
      badgeText: item.badgeText || '',
      imageUrl: item.imageUrl || '',
      buttonText: item.buttonText || 'View Packages',
      detailsLink: item.detailsLink || '',
      kind: item.kind,
      accent: item.accent || 'green',
      sortOrder: item.sortOrder ?? 1,
      isPublished: item.isPublished,
      inStock: item.inStock !== false,
    });
    setSvcModalOpen(true);
  }

  async function handleSaveSvcCat(e: React.FormEvent) {
    e.preventDefault();
    if (!svcForm.title.trim()) return;
    setSaving(true);
    try {
      const slugVal = slugify(svcForm.slug || svcForm.title) || `svc-${Date.now()}`;
      const id = svcForm.id || `svc-${slugVal}`;
      const record: ServiceCategoryCard = {
        id,
        slug: slugVal,
        title: svcForm.title.trim(),
        subtitle: svcForm.subtitle.trim(),
        categoryLabel: svcForm.categoryLabel.trim() || 'Service',
        fromPriceText: svcForm.fromPriceText.trim() || undefined,
        badgeText: svcForm.badgeText.trim() || undefined,
        imageUrl: svcForm.imageUrl.trim(),
        buttonText: svcForm.buttonText.trim() || 'View Packages',
        detailsLink: svcForm.detailsLink.trim() || undefined,
        kind: svcForm.kind,
        accent: svcForm.accent,
        sortOrder: Number(svcForm.sortOrder) || 1,
        isPublished: svcForm.isPublished,
        inStock: svcForm.inStock,
      };
      const next = svcForm.id
        ? sortedSvcCats.map((s) => (s.id === svcForm.id ? record : s))
        : [...sortedSvcCats, record];

      await saveAdminCmsState({
        serviceCategories: next,
        activityAction: svcForm.id ? 'Updated service card' : 'Added service card',
        activityTarget: record.title,
      });
      await onRefresh();
      setSvcModalOpen(false);
      notify(svcForm.id ? 'মেইন সার্ভিস কার্ড আপডেট হয়েছে' : 'মেইন সার্ভিস কার্ড যোগ হয়েছে', 'success');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleSvcPublish(item: ServiceCategoryCard) {
    setSaving(true);
    try {
      const nextPublished = !item.isPublished;
      const next = sortedSvcCats.map((s) =>
        s.id === item.id ? { ...s, isPublished: nextPublished } : s
      );
      await saveAdminCmsState({
        serviceCategories: next,
        activityAction: nextPublished ? 'Made service card Public' : 'Made service card Private',
        activityTarget: item.title,
      });
      await onRefresh();
      notify(
        nextPublished ? 'কার্ডটি Public করা হয়েছে' : 'কার্ডটি Private করা হয়েছে',
        'success',
        nextPublished
          ? `"${item.title}" এখন লাইভ Services পেজে দেখা যাবে।`
          : `"${item.title}" এখন পাবলিক পেজ থেকে লুকানো (Private) আছে।`
      );
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleSvcStock(item: ServiceCategoryCard) {
    setSaving(true);
    try {
      const next = sortedSvcCats.map((s) =>
        s.id === item.id ? { ...s, inStock: s.inStock === false } : s
      );
      await saveAdminCmsState({
        serviceCategories: next,
        activityAction:
          item.inStock === false ? 'Marked service In Stock' : 'Marked service Out of Stock',
        activityTarget: item.title,
      });
      await onRefresh();
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicateSvc(item: ServiceCategoryCard) {
    setSaving(true);
    try {
      const copy: ServiceCategoryCard = {
        ...item,
        id: `svc-${Date.now()}`,
        slug: `${item.slug}-copy-${Date.now().toString().slice(-3)}`,
        title: `${item.title} (Copy)`,
        isPublished: false,
        sortOrder: sortedSvcCats.length + 1,
      };
      await saveAdminCmsState({
        serviceCategories: [...sortedSvcCats, copy],
        activityAction: 'Duplicated service card',
        activityTarget: copy.title,
      });
      await onRefresh();
      notify('কার্ডটি Private অবস্থায় ডুপ্লিকেট হয়েছে', 'success');
    } catch (err) {
      notify('Duplicate failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleMoveSvc(index: number, dir: -1 | 1) {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= filteredSvcCats.length) return;
    setSaving(true);
    try {
      const targetA = filteredSvcCats[index];
      const targetB = filteredSvcCats[swapIdx];
      const idxA = sortedSvcCats.findIndex((s) => s.id === targetA.id);
      const idxB = sortedSvcCats.findIndex((s) => s.id === targetB.id);
      if (idxA === -1 || idxB === -1) return;

      const copy = [...sortedSvcCats];
      [copy[idxA], copy[idxB]] = [copy[idxB], copy[idxA]];
      const reindexed = copy.map((s, i) => ({ ...s, sortOrder: i + 1 }));
      await saveAdminCmsState({
        serviceCategories: reindexed,
        activityAction: 'Reordered service cards',
        activityTarget: targetA.title,
      });
      await onRefresh();
    } catch (err) {
      notify('Reorder failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteSvc() {
    if (!deleteSvcTarget) return;
    setSaving(true);
    try {
      const next = sortedSvcCats.filter((s) => s.id !== deleteSvcTarget.id);
      await saveAdminCmsState({
        serviceCategories: next,
        activityAction: 'Deleted service card',
        activityTarget: deleteSvcTarget.title,
      });
      if (activeCardSlug === deleteSvcTarget.slug) {
        setActiveCardSlug(null);
      }
      setDeleteSvcTarget(null);
      await onRefresh();
      notify('মেইন সার্ভিস কার্ড ডিলিট হয়েছে', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Inner Packages CRUD Handlers (Inside a specific Main Service Card)
  // ---------------------------------------------------------------------------
  function enterCategory(slug: string) {
    setSelectedIds([]);
    setActiveCardSlug(slug);
  }

  function exitCategory() {
    setSelectedIds([]);
    setActiveCardSlug(null);
  }

  function openCreatePackage() {
    const defaultSlug = activeCategory?.slug || sortedSvcCats[0]?.slug || 'diamond';
    const isGlory = activeCategory?.kind === 'glory' || defaultSlug === 'glory-bot';
    setForm({
      kind: isGlory ? 'glory' : 'topup',
      serviceCategoryId: defaultSlug,
      name: '',
      productType: defaultSlug === 'level-up' ? 'CUSTOM' : 'DIAMOND_TOPUP',
      bonusText: '',
      gloryTarget: '+10,000 Guild Glory',
      estimatedTime: '12-24 Hours',
      description: '',
      pricingMode: 'paid',
      price: 100,
      oldPrice: '',
      discountBadge: '',
      buttonText: 'Purchase',
      purchaseLink: '',
      currency: defaultCurrency || 'BDT',
      imageUrl: '',
      isEnabled: true,
      inStock: true,
      sortOrder: activeCategoryPackages.length + 1,
    });
    setModalOpen(true);
  }

  function openEditPackage(item: UnifiedPackageItem) {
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
        pricingMode: p.pricingMode === 'free' || Number(p.price) <= 0 ? 'free' : 'paid',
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
        pricingMode: g.pricingMode === 'free' || Number(g.price) <= 0 ? 'free' : 'paid',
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
    if (form.pricingMode === 'paid' && (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0)) {
      notify('Valid price required', 'error', 'Paid packages must have price greater than 0.');
      return;
    }
    setSaving(true);
    try {
      const parsedOldPrice = form.oldPrice.trim() ? Number(form.oldPrice) : undefined;
      const effectivePrice =
        form.pricingMode === 'free' ? 0 : Math.max(1, Number(form.price) || 1);
      if (form.kind === 'topup') {
        const id = form.id || `ff-${Date.now()}`;
        const nextRecord: TopupProduct = {
          id,
          name: form.name.trim(),
          productType: form.productType,
          serviceCategoryId: form.serviceCategoryId,
          bonusText: form.bonusText.trim() || undefined,
          description: form.description.trim(),
          pricingMode: form.pricingMode,
          price: effectivePrice,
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
          pricingMode: form.pricingMode,
          price: effectivePrice,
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
      notify(form.id ? 'প্যাকেজ আপডেট হয়েছে' : 'নতুন প্যাকেজ যোগ হয়েছে', 'success', form.name);
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePublish(item: UnifiedPackageItem) {
    try {
      const nextEnabled = !item.isEnabled;
      if (item.kind === 'topup') {
        await saveAdminCmsState({
          topupProducts: topupProducts.map((p) =>
            p.id === item.id ? { ...p, isEnabled: nextEnabled } : p
          ),
          activityAction: nextEnabled ? 'Published package' : 'Set package Private',
          activityTarget: item.name,
        });
      } else {
        await saveAdminCmsState({
          gloryPackages: gloryPackages.map((g) =>
            g.id === item.id ? { ...g, isEnabled: nextEnabled } : g
          ),
          activityAction: nextEnabled ? 'Published package' : 'Set package Private',
          activityTarget: item.name,
        });
      }
      await onRefresh();
      notify(
        nextEnabled ? 'প্যাকেজ Public করা হয়েছে' : 'প্যাকেজ Private করা হয়েছে',
        'success'
      );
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
      notify('প্যাকেজটি Private অবস্থায় ডুপ্লিকেট হয়েছে', 'success');
    } catch (err) {
      notify('Duplicate failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleMove(index: number, dir: -1 | 1) {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= activeCategoryPackages.length) return;
    try {
      const a = activeCategoryPackages[index];
      const b = activeCategoryPackages[swapIdx];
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
      notify('প্যাকেজ ডিলিট হয়েছে', 'success');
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
    if (selectedIds.length === activeCategoryPackages.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(activeCategoryPackages.map((item) => item.uid));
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
      notify('বাল্ক আপডেট সম্পন্ন হয়েছে', 'success', `${idSet.size}টি প্যাকেজ আপডেট হয়েছে।`);
    } catch (err) {
      notify('Bulk update failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  const publicCardsCount = sortedSvcCats.filter((s) => s.isPublished).length;
  const privateCardsCount = sortedSvcCats.length - publicCardsCount;

  return (
    <div className="space-y-5">
      <AnimatePresence mode="wait">
        {!activeCategory ? (
          /* =================================================================
             LEVEL 1: MAIN SERVICE CARDS ONLY (NO PACKAGES SHOWN OUTSIDE)
             ================================================================= */
          <motion.div
            key="main-service-cards"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* Header Info & Add Button */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#12B83B]/10 text-[#12B83B] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#111827]">
                    মেইন সার্ভিস কার্ডসমূহ (Main Service Cards)
                  </h2>
                </div>
                <p className="text-xs text-[#4B5563] leading-relaxed">
                  এখানে ওয়েবসাইটের <strong>Services</strong> পেজের মেইন কার্ডগুলো দেখা যাচ্ছে। এখান থেকেই প্রতিটি মেইন কার্ড সরাসরি{' '}
                  <strong>Public</strong> বা <strong>Private</strong> করতে পারবেন, অথবা কার্ডের{' '}
                  <strong>ভিতরের প্যাকেজ</strong> বাটনে ক্লিক করে ওই কার্ডের প্যাকেজগুলো দেখতে ও এডিট করতে পারবেন।
                </p>
              </div>

              <button
                type="button"
                onClick={openCreateSvcCat}
                className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Main Card</span>
              </button>
            </div>

            {/* Status Filter Bar */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'ALL', label: `সব মেইন কার্ড (${sortedSvcCats.length})` },
                  { id: 'PUBLIC', label: `Public / লাইভ (${publicCardsCount})` },
                  { id: 'PRIVATE', label: `Private / লুকানো (${privateCardsCount})` },
                ] as const
              ).map((tab) => {
                const active = cardVisibilityFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCardVisibilityFilter(tab.id)}
                    className={`px-3.5 min-h-[38px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#12B83B] text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Main Service Cards Grid */}
            {filteredSvcCats.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-2.5">
                <Layers className="w-8 h-8 text-[#9CA3AF] mx-auto" />
                <p className="font-display text-sm font-bold text-[#111827]">
                  এই ক্যাটাগরিতে কোনো মেইন সার্ভিস কার্ড নেই
                </p>
                <p className="text-xs text-[#6B7280]">
                  উপরের Add Main Card বাটনে ক্লিক করে নতুন সার্ভিস কার্ড তৈরি করুন।
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredSvcCats.map((svc, idx) => {
                  const innerPackages = unifiedList.filter((item) =>
                    matchesServiceCategory(item, svc)
                  );
                  const publicPkgCount = innerPackages.filter((p) => p.isEnabled).length;
                  const isPrivate = !svc.isPublished;
                  const isOutOfStock = svc.inStock === false;

                  return (
                    <div
                      key={svc.id}
                      className={`rounded-2xl border shadow-xs overflow-hidden flex flex-col transition-all ${
                        isPrivate
                          ? 'bg-amber-50/35 border-amber-300'
                          : isOutOfStock
                          ? 'bg-white border-rose-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      {/* Clickable Main Card Body -> Opens Inside Packages */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => enterCategory(svc.slug)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            enterCategory(svc.slug);
                          }
                        }}
                        className="p-4 flex items-start gap-3.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                      >
                        {svc.imageUrl ? (
                          <div className="w-24 sm:w-28 aspect-[16/10] rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                            <SafeImage
                              src={svc.imageUrl}
                              alt={svc.title}
                              fallbackLabel={svc.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="w-24 sm:w-28 aspect-[16/10] rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                            <Layers className="w-6 h-6 text-[#9CA3AF]" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isPrivate ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Private (লুকানো)</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#12B83B]/12 text-[#0E8A2B] border border-[#12B83B]/25 text-[10px] font-bold">
                                <Eye className="w-2.5 h-2.5" />
                                <span>Public (লাইভ)</span>
                              </span>
                            )}

                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] text-[10px] font-bold">
                              <Package className="w-2.5 h-2.5" />
                              <span>
                                {innerPackages.length} প্যাকেজ ({publicPkgCount} Public)
                              </span>
                            </span>

                            {isOutOfStock && (
                              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-bold">
                                Out of Stock
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#111827] truncate">
                              {svc.title}
                            </h3>
                            <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0" />
                          </div>

                          {svc.subtitle && (
                            <p className="text-xs text-[#6B7280] line-clamp-2">{svc.subtitle}</p>
                          )}
                          <p className="text-[11px] font-mono text-[#6B7280]">
                            {svc.categoryLabel} · {svc.slug}
                          </p>
                        </div>
                      </div>

                      {/* Main Card Controls Footer */}
                      <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => enterCategory(svc.slug)}
                            className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>ভিতরের প্যাকেজ ({innerPackages.length})</span>
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleToggleSvcPublish(svc)}
                            className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                              isPrivate
                                ? 'bg-[#12B83B] hover:bg-[#0F9D32] text-white border-[#12B83B]'
                                : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                            }`}
                          >
                            {isPrivate ? (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>Make Public</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>Make Private</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleToggleSvcStock(svc)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#374151] cursor-pointer"
                          >
                            <PackageX
                              className={`w-3.5 h-3.5 ${
                                isOutOfStock ? 'text-rose-600' : 'text-[#6B7280]'
                              }`}
                            />
                            <span>{isOutOfStock ? 'In Stock' : 'Stock Out'}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0 || saving}
                            onClick={() => void handleMoveSvc(idx, -1)}
                            className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === filteredSvcCats.length - 1 || saving}
                            onClick={() => void handleMoveSvc(idx, 1)}
                            className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDuplicateSvc(svc)}
                            className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] cursor-pointer"
                            title="Duplicate"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditSvcCat(svc)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#111827] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteSvcTarget(svc)}
                            className="p-2 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete Card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : (
          /* =================================================================
             LEVEL 2: INSIDE A SPECIFIC MAIN SERVICE CARD (ITS PACKAGES ONLY)
             ================================================================= */
          <motion.div
            key={`inside-${activeCategory.slug}`}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* Top Back + Active Main Card Header */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={exitCategory}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-[#111827] cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-4 h-4 text-[#2563EB]" />
                  <span>মেইন কার্ডে ফিরে যান (Back)</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleToggleSvcPublish(activeCategory)}
                    className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      !activeCategory.isPublished
                        ? 'bg-[#12B83B] text-white border-[#12B83B]'
                        : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {activeCategory.isPublished ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>মেইন কার্ড Private করুন</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>মেইন কার্ড Public করুন</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditSvcCat(activeCategory)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#111827] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Edit Main Card</span>
                  </button>

                  <button
                    type="button"
                    onClick={openCreatePackage}
                    className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[40px] text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Package</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3.5 pt-3 border-t border-slate-100">
                {activeCategory.imageUrl && (
                  <div className="w-20 aspect-[16/10] rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                    <SafeImage
                      src={activeCategory.imageUrl}
                      alt={activeCategory.title}
                      fallbackLabel={activeCategory.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeCategory.isPublished ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#12B83B]/12 text-[#0E8A2B] text-[10px] font-bold">
                        <Eye className="w-2.5 h-2.5" />
                        <span>Main Card: Public</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" />
                        <span>Main Card: Private (লুকানো)</span>
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] text-[10px] font-bold">
                      ভিতরে {activeCategoryPackages.length}টি প্যাকেজ
                    </span>
                  </div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#111827] truncate">
                    {activeCategory.title} — ভিতরের প্যাকেজসমূহ
                  </h2>
                  {activeCategory.subtitle && (
                    <p className="text-xs text-[#6B7280] line-clamp-1">{activeCategory.subtitle}</p>
                  )}
                </div>
              </div>

              {!activeCategory.isPublished && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  <strong>নোট:</strong> এই মেইন কার্ডটি বর্তমানে <strong>Private</strong> করা আছে। তাই
                  ভিজিটররা পাবলিক Services পেজে এই কার্ডটি বা এর ভেতরের কোনো প্যাকেজ দেখতে পাবে না।
                </div>
              )}
            </div>

            {/* Multi-select Bulk Actions Bar */}
            {activeCategoryPackages.length > 0 && (
              <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer"
                >
                  {selectedIds.length > 0 &&
                  selectedIds.length === activeCategoryPackages.length ? (
                    <CheckSquare className="w-4 h-4 text-[#12B83B]" />
                  ) : (
                    <Square className="w-4 h-4 text-[#6B7280]" />
                  )}
                  <span>
                    {selectedIds.length > 0
                      ? `${selectedIds.length}টি সিলেক্টেড`
                      : 'একাধিক প্যাকেজ সিলেক্ট করুন'}
                  </span>
                </button>

                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void runBulkAction('publish')}
                      className="px-2.5 min-h-[34px] rounded-lg bg-[#12B83B]/10 text-[#0E8A2B] text-xs font-semibold cursor-pointer"
                    >
                      Make Public
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void runBulkAction('unpublish')}
                      className="px-2.5 min-h-[34px] rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold cursor-pointer"
                    >
                      Make Private
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void runBulkAction('stock_out')}
                      className="px-2.5 min-h-[34px] rounded-lg bg-slate-100 text-[#374151] text-xs font-semibold cursor-pointer"
                    >
                      Out of Stock
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void runBulkAction('stock_in')}
                      className="px-2.5 min-h-[34px] rounded-lg bg-blue-50 text-[#1D4ED8] text-xs font-semibold cursor-pointer"
                    >
                      In Stock
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setBulkDeleteOpen(true)}
                      className="px-2.5 min-h-[34px] rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Inner Packages Grid */}
            {activeCategoryPackages.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-3">
                <Package className="w-8 h-8 text-[#9CA3AF] mx-auto" />
                <p className="font-display text-sm font-bold text-[#111827]">
                  "{activeCategory.title}" কার্ডের ভেতরে এখনো কোনো প্যাকেজ নেই
                </p>
                <button
                  type="button"
                  onClick={openCreatePackage}
                  className="btn-3d btn-3d-green inline-flex items-center gap-2 px-4 min-h-[42px] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>প্রথম প্যাকেজ যোগ করুন</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeCategoryPackages.map((item, idx) => {
                  const isChecked = selectedIds.includes(item.uid);
                  const isPkgPrivate = !item.isEnabled;
                  return (
                    <div
                      key={item.uid}
                      className={`rounded-2xl border shadow-xs overflow-hidden flex flex-col ${
                        isChecked
                          ? 'bg-white border-[#12B83B] ring-2 ring-[#12B83B]/15'
                          : isPkgPrivate
                          ? 'bg-amber-50/30 border-amber-200'
                          : !item.inStock
                          ? 'bg-white border-rose-200'
                          : 'bg-white border-slate-200'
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
                            {isPkgPrivate ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Private</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#12B83B]/12 text-[#0E8A2B] text-[10px] font-bold">
                                <Eye className="w-2.5 h-2.5" />
                                <span>Public</span>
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
                          <h3 className="font-display text-sm font-bold text-[#111827] truncate">
                            {item.name}
                          </h3>
                          <div className="flex items-baseline gap-2 tabular-nums">
                            {item.pricingMode === 'free' || item.price <= 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#0E8A2B] border border-emerald-200 text-xs font-extrabold">
                                FREE
                              </span>
                            ) : (
                              <>
                                <span className="font-display text-sm font-extrabold text-[#12B83B]">
                                  {item.price} {item.currency}
                                </span>
                                {item.oldPrice && item.oldPrice > item.price && (
                                  <span className="text-xs text-[#9CA3AF] line-through">
                                    {item.oldPrice} {item.currency}
                                  </span>
                                )}
                              </>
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
                            className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeCategoryPackages.length - 1}
                            onClick={() => void handleMove(idx, 1)}
                            className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleTogglePublish(item)}
                            className={`inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              isPkgPrivate
                                ? 'bg-[#12B83B] text-white border-[#12B83B]'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                          >
                            {isPkgPrivate ? (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>Make Public</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Make Private</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleStock(item)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#374151] cursor-pointer"
                          >
                            <PackageX
                              className={`w-3.5 h-3.5 ${
                                item.inStock ? 'text-[#6B7280]' : 'text-rose-600'
                              }`}
                            />
                            <span>{item.inStock ? 'Stock Out' : 'In Stock'}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDuplicate(item)}
                            className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] cursor-pointer"
                            title="Duplicate"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPackage(item)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#111827] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-2 rounded-lg border border-rose-200 bg-white text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ADD / EDIT MAIN SERVICE CARD MODAL */}
      <AnimatePresence>
        {svcModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSvcModalOpen(false)}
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
                  {svcForm.id ? 'Edit Main Service Card' : 'Add Main Service Card'}
                </h2>
                <button
                  type="button"
                  onClick={() => setSvcModalOpen(false)}
                  className="p-2 rounded-lg text-[#4B5563] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveSvcCat} className="mt-4 space-y-4">
                <ImageUploadField
                  label="Main Card Thumbnail"
                  value={svcForm.imageUrl}
                  onChange={(url) => setSvcForm({ ...svcForm, imageUrl: url })}
                  aspect="banner"
                  maxWidth={1200}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Title *</label>
                    <input
                      type="text"
                      required
                      value={svcForm.title}
                      onChange={(e) => setSvcForm({ ...svcForm, title: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Slug</label>
                    <input
                      type="text"
                      value={svcForm.slug}
                      onChange={(e) => setSvcForm({ ...svcForm, slug: e.target.value })}
                      placeholder="diamond / level-up / glory-bot"
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Subtitle <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={svcForm.subtitle}
                    onChange={(e) => setSvcForm({ ...svcForm, subtitle: e.target.value })}
                    className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Label</label>
                    <input
                      type="text"
                      value={svcForm.categoryLabel}
                      onChange={(e) => setSvcForm({ ...svcForm, categoryLabel: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Badge Text</label>
                    <input
                      type="text"
                      value={svcForm.badgeText}
                      onChange={(e) => setSvcForm({ ...svcForm, badgeText: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">From Price Text</label>
                    <input
                      type="text"
                      value={svcForm.fromPriceText}
                      onChange={(e) => setSvcForm({ ...svcForm, fromPriceText: e.target.value })}
                      placeholder="From 95 BDT"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Button Text</label>
                    <input
                      type="text"
                      value={svcForm.buttonText}
                      onChange={(e) => setSvcForm({ ...svcForm, buttonText: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Kind</label>
                    <select
                      value={svcForm.kind}
                      onChange={(e) =>
                        setSvcForm({ ...svcForm, kind: e.target.value as 'topup' | 'glory' | 'custom' })
                      }
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    >
                      <option value="topup">Top-Up / Pass</option>
                      <option value="glory">Glory Bot</option>
                      <option value="custom">Custom Category</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Sort Order</label>
                    <input
                      type="number"
                      min={1}
                      value={svcForm.sortOrder}
                      onChange={(e) => setSvcForm({ ...svcForm, sortOrder: Number(e.target.value) })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                {/* Explicit Public vs Private Visibility Switch */}
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-2">
                  <span className="block text-xs font-bold text-[#111827]">
                    ভিজিবিলিটি স্ট্যাটাস (Visibility)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSvcForm({ ...svcForm, isPublished: true })}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                        svcForm.isPublished
                          ? 'bg-[#12B83B] text-white border-[#12B83B]'
                          : 'bg-white text-[#4B5563] border-slate-200'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Public (লাইভ)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSvcForm({ ...svcForm, isPublished: false })}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                        !svcForm.isPublished
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white text-[#4B5563] border-slate-200'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Private (লুকানো)</span>
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={svcForm.inStock}
                    onChange={(e) => setSvcForm({ ...svcForm, inStock: e.target.checked })}
                    className="w-4 h-4 accent-[#12B83B]"
                  />
                  <span>In Stock (অর্ডার নেওয়া চালু)</span>
                </label>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setSvcModalOpen(false)}
                    className="px-4 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-[#4B5563] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-3d btn-3d-green px-5 min-h-[42px] text-xs font-semibold cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Main Card'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
                  className="p-2 rounded-lg text-[#4B5563] cursor-pointer"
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
                      Parent Main Service Card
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
                      {sortedSvcCats.map((svc) => (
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

                {/* Free vs Paid Pricing Mode */}
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#111827]">
                      Pricing Mode (ফ্রি নাকি পেইড)
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 w-48">
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            pricingMode: 'free',
                            price: 0,
                            buttonText:
                              form.buttonText === 'Purchase' ? 'Claim Free' : form.buttonText,
                          })
                        }
                        className={`min-h-[34px] rounded-lg border text-xs font-semibold cursor-pointer ${
                          form.pricingMode === 'free'
                            ? 'bg-[#12B83B] text-white border-[#12B83B]'
                            : 'bg-white text-[#4B5563] border-slate-200'
                        }`}
                      >
                        Free (0 BDT)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            pricingMode: 'paid',
                            price: form.price > 0 ? form.price : 100,
                            buttonText:
                              form.buttonText === 'Claim Free' ? 'Purchase' : form.buttonText,
                          })
                        }
                        className={`min-h-[34px] rounded-lg border text-xs font-semibold cursor-pointer ${
                          form.pricingMode === 'paid'
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-white text-[#4B5563] border-slate-200'
                        }`}
                      >
                        Paid (Instant Pay)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Price {form.pricingMode === 'free' ? '(Free)' : '*'}
                    </label>
                    <input
                      type="number"
                      min={form.pricingMode === 'free' ? 0 : 1}
                      required={form.pricingMode === 'paid'}
                      disabled={form.pricingMode === 'free'}
                      value={form.pricingMode === 'free' ? 0 : form.price}
                      onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm font-bold text-[#111827] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Old Price (Optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={form.pricingMode === 'free'}
                      value={form.oldPrice}
                      onChange={(e) => setForm({ ...form, oldPrice: e.target.value })}
                      placeholder="Struck-through"
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827] disabled:opacity-60"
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

                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-2">
                  <span className="block text-xs font-bold text-[#111827]">
                    প্যাকেজ ভিজিবিলিটি (Visibility)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, isEnabled: true })}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                        form.isEnabled
                          ? 'bg-[#12B83B] text-white border-[#12B83B]'
                          : 'bg-white text-[#4B5563] border-slate-200'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Public (লাইভ)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, isEnabled: false })}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                        !form.isEnabled
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white text-[#4B5563] border-slate-200'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Private (লুকানো)</span>
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.inStock}
                    onChange={(e) => setForm({ ...form, inStock: e.target.checked })}
                    className="w-4 h-4 accent-[#12B83B]"
                  />
                  <span>Available (In Stock)</span>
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
        open={Boolean(deleteSvcTarget)}
        destructive
        loading={saving}
        title="Delete Main Service Card"
        description={`মেইন কার্ড "${deleteSvcTarget?.title}" স্থায়ীভাবে ডিলিট করবেন?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteSvc()}
        onCancel={() => setDeleteSvcTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        destructive
        loading={saving}
        title="Delete Package"
        description={`প্যাকেজ "${deleteTarget?.name}" স্থায়ীভাবে ডিলিট করবেন?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteSingle()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        destructive
        loading={saving}
        title="Delete Selected Packages"
        description={`সিলেক্ট করা ${selectedIds.length}টি প্যাকেজ স্থায়ীভাবে ডিলিট করবেন?`}
        confirmLabel="Delete All"
        onConfirm={() => void runBulkAction('delete')}
        onCancel={() => setBulkDeleteOpen(false)}
      />
    </div>
  );
}
