import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Users,
  ArrowLeftRight,
  Receipt,
  CreditCard,
  Wallet,
  MessageSquareWarning,
  FileText,
  ShieldCheck,
  CalendarDays,
  ClipboardList,
  Package,
  ShoppingCart,
  HeartHandshake,
  PhoneCall,
  FolderArchive,
  UserCog,
  Settings,
  Layers,
  Menu,
  X,
  LogOut,
  Building2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CORE_MENUS, type CoreMenuId, type MenuId } from '../types';

const MENU_ICONS: Record<CoreMenuId, ReactNode> = {
  dashboard: <LayoutDashboard className="w-4 h-4 shrink-0" />,
  residents: <Users className="w-4 h-4 shrink-0" />,
  mutations: <ArrowLeftRight className="w-4 h-4 shrink-0" />,
  'dues-bills': <Receipt className="w-4 h-4 shrink-0" />,
  'dues-payments': <CreditCard className="w-4 h-4 shrink-0" />,
  cashbook: <Wallet className="w-4 h-4 shrink-0" />,
  complaints: <MessageSquareWarning className="w-4 h-4 shrink-0" />,
  letters: <FileText className="w-4 h-4 shrink-0" />,
  patrol: <ShieldCheck className="w-4 h-4 shrink-0" />,
  agendas: <CalendarDays className="w-4 h-4 shrink-0" />,
  'activity-notes': <ClipboardList className="w-4 h-4 shrink-0" />,
  assets: <Package className="w-4 h-4 shrink-0" />,
  procurements: <ShoppingCart className="w-4 h-4 shrink-0" />,
  'social-aid': <HeartHandshake className="w-4 h-4 shrink-0" />,
  contacts: <PhoneCall className="w-4 h-4 shrink-0" />,
  archives: <FolderArchive className="w-4 h-4 shrink-0" />,
  officers: <UserCog className="w-4 h-4 shrink-0" />,
  settings: <Settings className="w-4 h-4 shrink-0" />,
};

const GROUPS: ('Utama' | 'Kependudukan' | 'Keuangan' | 'Layanan & Keamanan' | 'Kegiatan & Logistik' | 'Administrasi')[] = [
  'Utama',
  'Kependudukan',
  'Keuangan',
  'Layanan & Keamanan',
  'Kegiatan & Logistik',
  'Administrasi',
];

export function AppShell({ children }: { children: ReactNode }) {
  const { settings, officer, user, activeMenu, setActiveMenu, canAccess, logout, toasts, dismissToast } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const activeLabel = (() => {
    if (activeMenu.startsWith('custom:')) {
      const id = activeMenu.replace('custom:', '');
      return settings.customMenus.find((m) => m.id === id)?.label || 'Menu Kustom';
    }
    return CORE_MENUS.find((m) => m.id === activeMenu)?.label || 'Dashboard RT/RW';
  })();

  const handleSelect = (id: MenuId) => {
    setActiveMenu(id);
    setSidebarOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center text-white shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate leading-tight">
              {settings.orgName || 'WargaRapi'}
            </p>
            <p className="text-[11px] text-slate-500 truncate leading-tight">
              {settings.kelurahan ? `Kel. ${settings.kelurahan}` : 'Manajemen RT/RW'}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {GROUPS.map((group) => {
          const items = CORE_MENUS.filter((m) => m.group === group && canAccess(m.id));
          if (items.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              <p className="px-2.5 text-[11px] font-medium text-slate-400 tracking-wide">{group}</p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = activeMenu === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[13px] rounded-lg transition-colors whitespace-nowrap text-left cursor-pointer ${
                        isActive
                          ? 'bg-accent-soft text-accent font-medium'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      {MENU_ICONS[item.id]}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {settings.customMenus.length > 0 && (
          <div className="space-y-1">
            <p className="px-2.5 text-[11px] font-medium text-slate-400 tracking-wide">Menu Tambahan</p>
            <div className="space-y-0.5">
              {settings.customMenus.map((cm) => {
                const menuId: MenuId = `custom:${cm.id}`;
                if (!canAccess(menuId)) return null;
                const isActive = activeMenu === menuId;
                return (
                  <button
                    key={cm.id}
                    type="button"
                    onClick={() => handleSelect(menuId)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[13px] rounded-lg transition-colors whitespace-nowrap text-left cursor-pointer ${
                      isActive
                        ? 'bg-accent-soft text-accent font-medium'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Layers className="w-4 h-4 shrink-0" />
                    <span className="truncate">{cm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-slate-200 shrink-0 space-y-2">
        <div className="px-2 py-1.5 flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">
            {(officer?.name || user?.displayName || 'P').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-900 truncate">{officer?.name || user?.displayName || 'Pengurus'}</p>
            <p className="text-[11px] text-slate-500 truncate">{officer?.position || 'Pengurus RT/RW'}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full z-50">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline truncate max-w-[180px]">{settings.orgName}</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {canAccess('settings') && activeMenu !== 'settings' && (
              <button
                type="button"
                onClick={() => handleSelect('settings')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Pengaturan
              </button>
            )}
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-[calc(100vw-2rem)] no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-3 rounded-lg border text-sm flex items-start justify-between gap-3 bg-white ${
                t.type === 'error'
                  ? 'border-rose-200 text-rose-800'
                  : t.type === 'info'
                    ? 'border-slate-200 text-slate-800'
                    : 'border-emerald-200 text-emerald-800'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
