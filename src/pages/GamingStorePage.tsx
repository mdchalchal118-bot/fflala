import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Copy,
  Gem,
  Shield,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { BannerSlider } from '../components/BannerSlider';
import { CardBanner } from '../components/CardBanner';
import { useToast } from '../components/Toast';
import { resolveCardBanner } from '../config/banners';
import { useCmsState } from '../hooks/useCmsState';
import { submitPublicOrder } from '../services/cmsService';
import type { GloryPackage, OrderType, TopupProduct } from '../types';
import { isSafeAppLink, openExternalUrl } from '../utils/validation';

type CheckoutTarget =
  | { kind: 'TOPUP'; product: TopupProduct }
  | { kind: 'GLORY'; pkg: GloryPackage };

export function GamingStorePage() {
  const { notify } = useToast();
  const { cms, loading } = useCmsState();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedSlug = searchParams.get('service');

  const paymentSettings = cms.paymentSettings;
  const currencyDefault = cms.settings.currency || paymentSettings.currency || 'BDT';

  const [checkoutTarget, setCheckoutTarget] = useState<CheckoutTarget | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [gameUidOrGuildId, setGameUidOrGuildId] = useState('');
  const [guildDetails, setGuildDetails] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);

  const servicesSlides = useMemo(
    () =>
      (cms.banners || [])
        .filter((b) => b.active && (b.page === 'services' || b.page === 'both'))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [cms.banners]
  );

  const enabledPayments = useMemo(
    () => (paymentSettings.methods || []).filter((m) => m.isEnabled),
    [paymentSettings]
  );

  const activePaymentConfig = useMemo(
    () => enabledPayments.find((m) => m.name === paymentMethod) || enabledPayments[0],
    [enabledPayments, paymentMethod]
  );

  const publicTopups = useMemo(
    () =>
      (cms.topupProducts || [])
        .filter((p) => p.isEnabled)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [cms.topupProducts]
  );

  const publicGlories = useMemo(
    () =>
      (cms.gloryPackages || [])
        .filter((g) => g.isEnabled)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [cms.gloryPackages]
  );

  function getPackagesForCategory(slug: string, kind: 'topup' | 'glory' | 'custom') {
    if (kind === 'glory' || slug === 'glory-bot') {
      const items = publicGlories.filter(
        (g) => (g.serviceCategoryId || 'glory-bot') === slug
      );
      return { type: 'glory' as const, items };
    }
    if (slug === 'diamond') {
      const items = publicTopups.filter(
        (p) =>
          p.serviceCategoryId === 'diamond' ||
          (!p.serviceCategoryId &&
            (p.productType === 'DIAMOND_TOPUP' ||
              p.productType === 'WEEKLY_MEMBERSHIP' ||
              p.productType === 'MONTHLY_MEMBERSHIP'))
      );
      return { type: 'topup' as const, items };
    }
    if (slug === 'level-up') {
      const items = publicTopups.filter(
        (p) =>
          p.serviceCategoryId === 'level-up' ||
          (!p.serviceCategoryId &&
            (p.productType === 'CUSTOM' || p.name.toLowerCase().includes('level up')))
      );
      return { type: 'topup' as const, items };
    }
    // Custom category: show topup + glory products assigned to this custom slug
    const topupItems = publicTopups.filter((p) => p.serviceCategoryId === slug);
    const gloryItems = publicGlories.filter((g) => g.serviceCategoryId === slug);
    if (gloryItems.length > 0 && topupItems.length === 0) {
      return { type: 'glory' as const, items: gloryItems };
    }
    return { type: 'topup' as const, items: topupItems };
  }

  const serviceCards = useMemo(() => {
    return (cms.serviceCategories || [])
      .filter((s) => s.isPublished)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999))
      .map((cat) => {
        const pkgSet = getPackagesForCategory(cat.slug, cat.kind);
        const prices = pkgSet.items.map((i) => i.price).filter((n) => Number.isFinite(n));
        const minPrice = prices.length ? Math.min(...prices) : null;
        const meta =
          cat.fromPriceText?.trim() ||
          (minPrice !== null ? `From ${minPrice} ${currencyDefault}` : cat.categoryLabel);
        return {
          ...cat,
          meta,
          countLabel: `${pkgSet.items.length} ${pkgSet.items.length === 1 ? 'Package' : 'Packages'}`,
          Icon:
            cat.slug === 'glory-bot'
              ? Shield
              : cat.slug === 'level-up'
              ? TrendingUp
              : Gem,
        };
      });
  }, [cms.serviceCategories, publicTopups, publicGlories, currencyDefault]);

  const activeCategory = serviceCards.find((s) => s.slug === selectedSlug) || null;
  const activePackages = activeCategory
    ? getPackagesForCategory(activeCategory.slug, activeCategory.kind)
    : null;

  function openCategory(slug: string, detailsLink?: string) {
    if (
      detailsLink &&
      isSafeAppLink(detailsLink) &&
      !detailsLink.startsWith('/gaming-store?service=')
    ) {
      if (/^https?:\/\//i.test(detailsLink)) {
        openExternalUrl(detailsLink);
        return;
      }
    }
    setSearchParams({ service: slug });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeCategory() {
    setSearchParams({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openCheckout(target: CheckoutTarget) {
    const link = target.kind === 'GLORY' ? target.pkg.purchaseLink : target.product.purchaseLink;
    if (link && isSafeAppLink(link) && /^https?:\/\//i.test(link)) {
      openExternalUrl(link);
      return;
    }
    setCheckoutTarget(target);
    setConfirmedCode(null);
    if (!paymentMethod && enabledPayments[0]) {
      setPaymentMethod(enabledPayments[0].name);
    }
  }

  function closeCheckout() {
    setCheckoutTarget(null);
  }

  async function handleOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!checkoutTarget) return;

    const isGlory = checkoutTarget.kind === 'GLORY';
    if (isGlory && gameUidOrGuildId.trim().length < 3) {
      notify('Invalid Guild ID', 'error', 'Enter a valid Free Fire Guild ID.');
      return;
    }
    if (!isGlory && !/^[a-zA-Z0-9_-]{4,32}$/.test(gameUidOrGuildId.trim())) {
      notify('Invalid Player UID', 'error', 'Enter a valid Free Fire UID (4–32 characters).');
      return;
    }

    const orderType: OrderType = isGlory ? 'GUILD_GLORY_BOT' : 'FREE_FIRE_TOPUP';
    const productId = isGlory ? checkoutTarget.pkg.id : checkoutTarget.product.id;
    const productName = isGlory ? checkoutTarget.pkg.name : checkoutTarget.product.name;
    const amount = isGlory ? checkoutTarget.pkg.price : checkoutTarget.product.price;
    const currency =
      (isGlory ? checkoutTarget.pkg.currency : checkoutTarget.product.currency) || currencyDefault;

    setSubmitting(true);
    try {
      const { orderCode } = await submitPublicOrder({
        orderType,
        productId,
        productName,
        amount,
        currency,
        customerName,
        gameUidOrGuildId: gameUidOrGuildId.trim(),
        guildDetails: isGlory ? guildDetails : undefined,
        contactInfo,
        paymentMethod: paymentMethod || activePaymentConfig?.name || 'Manual Transfer',
        paymentReference,
        customerNotes,
      });
      setConfirmedCode(orderCode);
      setCustomerName('');
      setGameUidOrGuildId('');
      setGuildDetails('');
      setContactInfo('');
      setPaymentReference('');
      setCustomerNotes('');
      notify('Order submitted', 'success', `Order Code: ${orderCode}`);
    } catch (err) {
      notify(
        'Order submission failed',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <AnimatePresence mode="wait">
        {!activeCategory ? (
          /* VIEW 1: SERVICES BANNER SLIDER + MAIN SERVICE CARDS */
          <motion.section
            key="services-overview"
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            <BannerSlider
              slides={servicesSlides}
              autoPlayMs={cms.settings.sliderAutoPlayMs || 4000}
              bannerSettings={cms.settings.bannerSettings}
            />

            <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-gradient-to-br from-[#12B83B]/15 to-[#2563EB]/15 text-[#0F9D32] shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
                      Services
                    </h1>
                    <p className="text-xs sm:text-sm text-[#4B5563]">
                      Choose a service category to view packages and place an order.
                    </p>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="cyber-card overflow-hidden animate-pulse bg-white">
                      <div className="aspect-[16/10] w-full bg-slate-200/70" />
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="h-3 w-1/2 bg-slate-200 rounded" />
                        <div className="h-5 w-3/4 bg-slate-200 rounded" />
                        <div className="h-9 w-full bg-slate-100 rounded-lg" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : serviceCards.length === 0 ? (
                <div className="cyber-card p-10 text-center space-y-2">
                  <Sparkles className="w-8 h-8 text-[#12B83B] mx-auto" />
                  <p className="font-display text-base font-semibold text-[#111827]">
                    No services published yet
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
                  {serviceCards.map((service, index) => {
                    const Icon = service.Icon;
                    const outOfStock = service.inStock === false;
                    const isBlue = service.accent === 'blue';
                    const bannerUrl = resolveCardBanner(service.id, service.imageUrl);
                    return (
                      <motion.div
                        key={service.id}
                        role="button"
                        tabIndex={outOfStock ? -1 : 0}
                        aria-disabled={outOfStock}
                        onClick={() => {
                          if (!outOfStock) openCategory(service.slug, service.detailsLink);
                        }}
                        onKeyDown={(e) => {
                          if (!outOfStock && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            openCategory(service.slug, service.detailsLink);
                          }
                        }}
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.1 }}
                        transition={{
                          duration: 0.34,
                          delay: index * 0.07,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className={`cyber-card ${
                          isBlue ? 'cyber-card-blue' : 'cyber-card-green'
                        } group min-w-0 flex flex-col overflow-hidden text-left ${
                          outOfStock ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        {bannerUrl && (
                          <div className="relative w-full shrink-0">
                            <CardBanner
                              src={bannerUrl}
                              alt={service.title}
                              fallbackLabel={service.title}
                            />
                            {outOfStock ? (
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                                Out of Stock
                              </span>
                            ) : service.badgeText ? (
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#111827]/85 text-white text-[10px] font-bold">
                                {service.badgeText}
                              </span>
                            ) : null}
                          </div>
                        )}

                        <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0 w-full">
                          <div className="space-y-2 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold tracking-[0.03em] uppercase ${
                                  isBlue
                                    ? 'bg-blue-50 text-[#1D4ED8]'
                                    : 'bg-[#12B83B]/12 text-[#0E8A2B]'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span>{service.countLabel}</span>
                              </span>
                              <span className="font-display text-xs font-bold text-[#0F9D32] tabular-nums shrink-0">
                                {service.meta}
                              </span>
                            </div>
                            <h2 className="font-display text-base sm:text-lg font-semibold text-[#111827] group-hover:text-[#0F9D32] transition-colors">
                              {service.title}
                            </h2>
                            {service.subtitle && (
                              <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                                {service.subtitle}
                              </p>
                            )}
                          </div>

                          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#0F9D32]">
                            <span>
                              {outOfStock
                                ? 'Currently Out of Stock'
                                : service.buttonText || 'View Packages'}
                            </span>
                            <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.section>
        ) : (
          /* VIEW 2: SELECTED CATEGORY PACKAGES VIEW */
          <motion.section
            key={`packages-${activeCategory.slug}`}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 space-y-5 sm:space-y-6 pt-1"
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={closeCategory}
                  className="btn-3d btn-3d-glass inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] text-xs sm:text-sm font-semibold text-[#111827] hover:text-[#0F9D32] hover:border-[#12B83B]/45 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Back to Services</span>
                </button>
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
                  {activeCategory.title}
                </h1>
                {activeCategory.subtitle && (
                  <p className="text-xs sm:text-sm text-[#4B5563] mt-1">
                    {activeCategory.subtitle}
                  </p>
                )}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="cyber-card overflow-hidden animate-pulse bg-white">
                    <div className="aspect-[16/10] w-full bg-slate-200/70" />
                    <div className="p-3 sm:p-4 space-y-2.5">
                      <div className="h-3 w-1/2 bg-slate-200 rounded" />
                      <div className="h-4 w-3/4 bg-slate-200 rounded" />
                      <div className="h-8 w-full bg-slate-100 rounded-lg" />
                    </div>
                  </div>
                ))}
              </div>
            ) : activePackages?.type === 'glory' ? (
              activePackages.items.length === 0 ? (
                <div className="cyber-card p-10 text-center space-y-2">
                  <Shield className="w-8 h-8 text-[#2563EB] mx-auto" />
                  <p className="font-display text-base font-semibold text-[#111827]">
                    No Glory Bot packages active
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
                  {activePackages.items.map((pkg, index) => {
                    const outOfStock = !pkg.inStock;
                    const displayCurrency = pkg.currency || currencyDefault;
                    return (
                      <motion.div
                        key={pkg.id}
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.1 }}
                        transition={{
                          duration: 0.34,
                          delay: Math.min((index % 6) * 0.06, 0.3),
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className={`cyber-card cyber-card-blue group min-w-0 flex flex-col overflow-hidden ${
                          outOfStock ? 'opacity-70 grayscale-[0.25]' : ''
                        }`}
                      >
                        {resolveCardBanner(pkg.id, pkg.imageUrl) && (
                          <div className="relative shrink-0">
                            <CardBanner
                              src={resolveCardBanner(pkg.id, pkg.imageUrl)}
                              alt={pkg.name}
                              fallbackLabel={pkg.name}
                            />
                            {outOfStock ? (
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                                Out of Stock
                              </span>
                            ) : pkg.discountBadge ? (
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#12B83B] text-white text-[10px] font-bold">
                                {pkg.discountBadge}
                              </span>
                            ) : null}
                          </div>
                        )}

                        <div className="flex-1 p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5 min-w-0">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] min-w-0">
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] font-semibold truncate">
                                {pkg.gloryTarget}
                              </span>
                              <span className="hidden sm:inline-flex items-center gap-1 text-[#4B5563] font-medium shrink-0">
                                <Clock className="w-3 h-3 text-[#2563EB]" />
                                {pkg.estimatedTime}
                              </span>
                            </div>
                            <h2 className="font-display text-xs sm:text-base font-semibold text-[#111827] line-clamp-1">
                              {pkg.name}
                            </h2>
                            <p className="text-[11px] sm:text-xs text-[#4B5563] leading-relaxed line-clamp-2">
                              {pkg.description}
                            </p>
                          </div>
                          <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0">
                              {pkg.oldPrice && pkg.oldPrice > pkg.price && (
                                <p className="text-[11px] text-[#6B7280] line-through tabular-nums">
                                  {pkg.oldPrice} {displayCurrency}
                                </p>
                              )}
                              <p className="font-display text-sm sm:text-base font-bold text-[#0F9D32] tabular-nums truncate">
                                {pkg.price} {displayCurrency}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => openCheckout({ kind: 'GLORY', pkg })}
                              className="btn-3d btn-3d-green w-full sm:w-auto px-4 py-2 min-h-[38px] text-[11px] sm:text-xs font-semibold tracking-[0.01em] whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {outOfStock ? 'Out of Stock' : pkg.buttonText || 'Purchase'}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )
            ) : !activePackages || activePackages.items.length === 0 ? (
              <div className="cyber-card p-10 text-center space-y-2">
                <Gem className="w-8 h-8 text-[#12B83B] mx-auto" />
                <p className="font-display text-base font-semibold text-[#111827]">
                  No packages in this category yet
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
                {activePackages.items.map((product, index) => {
                  const outOfStock = !product.inStock;
                  const displayCurrency = product.currency || currencyDefault;
                  return (
                    <motion.div
                      key={product.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.1 }}
                      transition={{
                        duration: 0.34,
                        delay: Math.min((index % 6) * 0.06, 0.3),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`cyber-card cyber-card-green group min-w-0 flex flex-col overflow-hidden ${
                        outOfStock ? 'opacity-70 grayscale-[0.25]' : ''
                      }`}
                    >
                      {resolveCardBanner(product.id, product.imageUrl) && (
                        <div className="relative shrink-0">
                          <CardBanner
                            src={resolveCardBanner(product.id, product.imageUrl)}
                            alt={product.name}
                            fallbackLabel={product.name}
                          />
                          {outOfStock ? (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                              Out of Stock
                            </span>
                          ) : product.discountBadge ? (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#12B83B] text-white text-[10px] font-bold">
                              {product.discountBadge}
                            </span>
                          ) : null}
                        </div>
                      )}

                      <div className="flex-1 p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5 min-w-0">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] min-w-0">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] font-semibold truncate">
                              {product.bonusText ||
                                (activeCategory.slug === 'level-up' ? 'Rank Pass' : 'UID Top-Up')}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md font-semibold shrink-0 hidden sm:inline ${
                                product.inStock
                                  ? 'bg-[#12B83B]/12 text-[#0E8A2B]'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {product.inStock ? 'In Stock' : 'Out of Stock'}
                            </span>
                          </div>
                          <h2 className="font-display text-xs sm:text-base font-semibold text-[#111827] line-clamp-1">
                            {product.name}
                          </h2>
                          <p className="text-[11px] sm:text-xs text-[#4B5563] leading-relaxed line-clamp-2">
                            {product.description}
                          </p>
                        </div>
                        <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0">
                            {product.oldPrice && product.oldPrice > product.price && (
                              <p className="text-[11px] text-[#6B7280] line-through tabular-nums">
                                {product.oldPrice} {displayCurrency}
                              </p>
                            )}
                            <p className="font-display text-sm sm:text-base font-bold text-[#0F9D32] tabular-nums truncate">
                              {product.price} {displayCurrency}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => openCheckout({ kind: 'TOPUP', product })}
                            className="btn-3d btn-3d-green w-full sm:w-auto px-4 py-2 min-h-[38px] text-[11px] sm:text-xs font-semibold tracking-[0.01em] whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {outOfStock ? 'Out of Stock' : product.buttonText || 'Purchase'}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Unified Service Order Checkout Modal */}
      <AnimatePresence>
        {checkoutTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeCheckout}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative z-10 w-full max-w-lg rounded-[18px] bg-white border border-slate-200 p-6 shadow-2xl my-8"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#2563EB]">
                    {checkoutTarget.kind === 'GLORY' ? 'Glory Bot Order' : 'Free Fire Service Order'}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#111827] mt-0.5">
                    {checkoutTarget.kind === 'GLORY'
                      ? checkoutTarget.pkg.name
                      : checkoutTarget.product.name}
                  </h2>
                  <p className="font-display text-sm font-bold text-[#0F9D32] tabular-nums mt-1">
                    Total:{' '}
                    {checkoutTarget.kind === 'GLORY'
                      ? `${checkoutTarget.pkg.price} ${checkoutTarget.pkg.currency || currencyDefault}`
                      : `${checkoutTarget.product.price} ${checkoutTarget.product.currency || currencyDefault}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeCheckout}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {confirmedCode ? (
                <div className="py-6 space-y-5">
                  <div className="flex items-center gap-3 text-[#12B83B]">
                    <CheckCircle2 className="w-6 h-6 shrink-0" />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#111827]">
                        Order Submitted
                      </h3>
                      <p className="text-xs text-[#4B5563]">
                        Save your Order Code to track status anytime.
                      </p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                      {confirmedCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(confirmedCode);
                        notify('Copied Order Code', 'success', confirmedCode);
                      }}
                      className="btn-3d btn-3d-glass inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/track-order?code=${confirmedCode}`}
                      className="btn-3d btn-3d-green flex-1 text-center px-4 py-2.5 text-sm font-semibold"
                    >
                      Track Order
                    </Link>
                    <button
                      type="button"
                      onClick={closeCheckout}
                      className="btn-3d btn-3d-glass px-4 py-2.5 text-sm font-medium"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleOrderSubmit} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Full name"
                        className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        {checkoutTarget.kind === 'GLORY' ? 'Guild ID *' : 'Free Fire UID *'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={64}
                        value={gameUidOrGuildId}
                        onChange={(e) => setGameUidOrGuildId(e.target.value)}
                        placeholder={
                          checkoutTarget.kind === 'GLORY' ? 'e.g. 3019485712' : 'e.g. 2481920451'
                        }
                        className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                      />
                    </div>
                  </div>

                  {checkoutTarget.kind === 'GLORY' && (
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                        Guild Details (Name, Level, Open Slots) *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={350}
                        value={guildDetails}
                        onChange={(e) => setGuildDetails(e.target.value)}
                        placeholder="e.g. Guild Name · Level 5 · 2 open slots"
                        className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                      Contact (WhatsApp / Telegram / Email) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={contactInfo}
                      onChange={(e) => setContactInfo(e.target.value)}
                      placeholder="WhatsApp number or Telegram handle"
                      className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-[#4B5563]">
                      Payment Method *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {enabledPayments.map((method) => (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setPaymentMethod(method.name)}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                            paymentMethod === method.name
                              ? 'bg-[#12B83B]/10 border-[#12B83B] text-[#111827]'
                              : 'bg-[#F8FAFC] border-slate-300 text-[#4B5563] hover:text-[#111827]'
                          }`}
                        >
                          {method.name}
                        </button>
                      ))}
                    </div>

                    {activePaymentConfig && (
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#111827]">
                            {activePaymentConfig.name} ({activePaymentConfig.accountType})
                          </span>
                          <span className="font-mono font-semibold text-[#2563EB] select-all">
                            {activePaymentConfig.accountNumber}
                          </span>
                        </div>
                        <p className="text-[#4B5563] leading-relaxed">
                          {activePaymentConfig.instructions}
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                      Transaction ID / Payment Reference *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="Paste TrxID or sender number"
                      className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm font-mono text-[#111827] focus:outline-none focus:border-[#12B83B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                      Notes (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Any delivery note"
                      className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827] focus:outline-none focus:border-[#12B83B]"
                    />
                  </div>

                  <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>Orders are verified manually by Admin before delivery.</span>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-3d btn-3d-green w-full py-2.5 text-sm font-semibold disabled:opacity-60"
                  >
                    {submitting ? 'Submitting...' : 'Confirm & Submit Order'}
                  </button>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
