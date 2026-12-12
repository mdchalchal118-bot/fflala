import { Activity, ArrowRight, Bell, Check, Gem, Layers, PackageCheck, ShoppingBag } from 'lucide-react';
import type {
  ActivityLogEntry,
  AdminNotification,
  BannerSlideItem,
  ContactMessage,
  GloryPackage,
  Order,
  ServiceCategoryCard,
  Tool,
  TopupProduct,
} from '../../types';
import { formatTimestamp } from '../../utils/validation';
import type { AdminSection } from '../../layouts/AdminLayout';

export function OverviewModule({
  tools,
  serviceCategories,
  banners,
  topupProducts,
  gloryPackages,
  orders,
  messages,
  notifications,
  activityLog,
  onMarkNotifRead,
  onNavigate,
}: {
  tools: Tool[];
  serviceCategories: ServiceCategoryCard[];
  banners: BannerSlideItem[];
  topupProducts: TopupProduct[];
  gloryPackages: GloryPackage[];
  orders: Order[];
  messages: ContactMessage[];
  notifications: AdminNotification[];
  activityLog: ActivityLogEntry[];
  onMarkNotifRead: (id: string) => void;
  onNavigate: (section: AdminSection) => void;
}) {
  const totalCards = tools.length + serviceCategories.length;
  const publishedCards =
    tools.filter((t) => t.status === 'PUBLIC' && t.isPublished).length +
    serviceCategories.filter((s) => s.isPublished).length;
  const draftCards = totalCards - publishedCards;
  const outOfStockCount =
    tools.filter((t) => t.inStock === false).length +
    serviceCategories.filter((s) => s.inStock === false).length +
    topupProducts.filter((p) => !p.inStock).length +
    gloryPackages.filter((g) => !g.inStock).length;
  const totalPackages = topupProducts.length + gloryPackages.length;
  const pendingOrders = orders.filter(
    (o) => o.status === 'Pending' || o.status === 'Payment Review'
  ).length;
  const unreadMessages = messages.filter((m) => m.status === 'unread').length;

  const stats = [
    { label: 'Total Cards', value: totalCards, section: 'cards' as AdminSection },
    { label: 'Published', value: publishedCards, section: 'cards' as AdminSection },
    { label: 'Drafts', value: draftCards, section: 'cards' as AdminSection },
    { label: 'Out of Stock', value: outOfStockCount, section: 'services' as AdminSection },
    { label: 'Total Packages', value: totalPackages, section: 'services' as AdminSection },
    { label: 'Total Orders', value: orders.length, section: 'orders' as AdminSection },
    { label: 'Pending Orders', value: pendingOrders, section: 'orders' as AdminSection },
    { label: 'Active Banners', value: banners.filter((b) => b.active).length, section: 'banners' as AdminSection },
  ];

  const shortcuts: { label: string; desc: string; section: AdminSection; icon: typeof Layers }[] = [
    { label: 'Manage Banners', desc: 'Upload slider banners & speed', section: 'banners', icon: Layers },
    { label: 'Tools & Cards', desc: 'Add/edit tool cards & download files', section: 'cards', icon: ShoppingBag },
    { label: 'Services & Packages', desc: 'Main service cards (Public/Private) & packages', section: 'services', icon: Gem },
    { label: `Orders (${pendingOrders} pending)`, desc: 'Review payments & statuses', section: 'orders', icon: PackageCheck },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((stat) => (
          <button
            key={stat.label}
            type="button"
            onClick={() => onNavigate(stat.section)}
            className="text-left p-4 rounded-2xl bg-white border border-slate-200 hover:border-[#12B83B]/40 shadow-xs transition-all flex items-center justify-between gap-2 cursor-pointer"
          >
            <div>
              <p className="text-[11px] font-medium text-[#6B7280]">{stat.label}</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-[#111827] tabular-nums mt-0.5">
                {stat.value}
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          </button>
        ))}
      </div>

      {/* Quick Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.section)}
              className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-[#12B83B]/45 text-left transition-all flex items-start gap-3 cursor-pointer"
            >
              <div className="p-2.5 rounded-xl bg-[#12B83B]/10 text-[#12B83B] shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111827] truncate">{item.label}</p>
                <p className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-1">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Orders */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111827]">Recent Orders</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-semibold text-[#12B83B] hover:text-[#0F9D32]"
            >
              View All ({orders.length})
            </button>
          </div>

          {orders.length === 0 ? (
            <p className="text-sm text-[#4B5563] py-6 text-center">No customer orders submitted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#6B7280]">
                    <th className="pb-2.5 font-semibold">Order Code</th>
                    <th className="pb-2.5 font-semibold">Package</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {orders.slice(0, 6).map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-mono font-semibold text-[#2563EB]">{ord.orderCode}</td>
                      <td className="py-2.5 text-[#111827] font-medium">{ord.productName}</td>
                      <td className="py-2.5 text-[#4B5563]">{ord.status}</td>
                      <td className="py-2.5 text-right font-semibold text-[#12B83B]">
                        {ord.amount} {ord.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {unreadMessages > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="w-full p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-[#1D4ED8] flex items-center justify-between"
            >
              <span>{unreadMessages} unread contact message(s) waiting</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Notifications + Activity Log */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#12B83B]" />
              <h2 className="font-display text-base font-bold text-[#111827]">Notifications</h2>
            </div>

            {notifications.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">No notifications yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {notifications.slice(0, 6).map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                      n.isRead
                        ? 'bg-slate-50 border-slate-200 text-[#4B5563]'
                        : 'bg-[#12B83B]/5 border-[#12B83B]/30 text-[#111827]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold">{n.title}</p>
                      <p className="text-[#4B5563]">{n.message}</p>
                      <p className="text-[11px] text-[#6B7280] tabular-nums">
                        {formatTimestamp(n.createdAt)}
                      </p>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => onMarkNotifRead(n.id)}
                        title="Mark read"
                        className="p-1.5 rounded hover:bg-[#12B83B]/15 text-[#12B83B] shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#2563EB]" />
              <h2 className="font-display text-base font-bold text-[#111827]">Recent Activity Log</h2>
            </div>
            {activityLog.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">No logged admin actions yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {activityLog.slice(0, 8).map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#111827] truncate">{entry.action}</p>
                      <p className="text-[11px] text-[#6B7280] truncate">{entry.target}</p>
                    </div>
                    <span className="text-[10px] text-[#6B7280] shrink-0 tabular-nums">
                      {formatTimestamp(entry.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
