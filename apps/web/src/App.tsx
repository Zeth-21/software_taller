import {
  BarChart3,
  ClipboardList,
  LogOut,
  Package,
  Truck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/auth-context';
import { LoginPage } from '@/pages/LoginPage';

const AdminVoiceCopilot = lazy(() =>
  import('@/components/chat/AdminVoiceCopilot').then((m) => ({ default: m.AdminVoiceCopilot })),
);
const DashboardKpisPage = lazy(() =>
  import('@/pages/DashboardKpisPage').then((m) => ({ default: m.DashboardKpisPage })),
);
const InventoryPage = lazy(() =>
  import('@/pages/InventoryPage').then((m) => ({ default: m.InventoryPage })),
);
const OrdersKanbanPage = lazy(() =>
  import('@/pages/OrdersKanbanPage').then((m) => ({ default: m.OrdersKanbanPage })),
);
const RoadsidePage = lazy(() =>
  import('@/pages/RoadsidePage').then((m) => ({ default: m.RoadsidePage })),
);

type NavTab = 'orders' | 'inventory' | 'roadside' | 'dashboard';

export function App() {
  const { user, isLoading, logout } = useAuth();
  const [tab, setTab] = useState<NavTab>('orders');
  const [showLanding, setShowLanding] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    if (!user) {
      setShowLanding(false);
    }
  }, [user]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0B0D] font-display text-lg uppercase tracking-widest text-[#F5B400]">
        Cargando CarFix Pro...
      </div>
    );
  }

  if (!user || showLanding) {
    return (
      <LoginPage onReturnToPanel={user ? () => setShowLanding(false) : undefined} />
    );
  }

  const allNavItems: { id: NavTab; label: string; icon: typeof ClipboardList; visible: boolean }[] =
    [
      { id: 'orders', label: 'Órdenes', icon: ClipboardList, visible: true },
      { id: 'inventory', label: 'Inventario', icon: Package, visible: user.role !== 'CLIENTE' },
      { id: 'roadside', label: 'Auxilio 24/7', icon: Truck, visible: true },
      {
        id: 'dashboard',
        label: 'KPIs & Staff',
        icon: BarChart3,
        visible: user.role === 'ADMIN' || user.role === 'RECEPCION',
      },
    ];
  const navItems = allNavItems.filter((item) => item.visible);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0B0D] pb-16 text-zinc-100 md:flex-row md:pb-0">
      {/* Sidebar Desktop — Carbon & Racing Gold */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#24272F] bg-[#111216] p-4 md:sticky md:top-0 md:flex md:h-screen">
        <button
          type="button"
          onClick={() => setShowLanding(true)}
          title="Ir a la página principal"
          className="mb-6 flex w-full cursor-pointer items-center gap-2.5 border-b border-[#24272F] pb-4 text-left transition hover:opacity-85 focus:outline-none"
        >
          <img
            src="/images/carfix-emblem.png"
            alt="Logo CarFix Pro"
            className="h-8 w-auto object-contain"
          />
          <div className="leading-none">
            <p className="font-display text-xl font-extrabold uppercase tracking-wider text-white">
              CARFIX <span className="text-[#F5B400]">PRO</span>
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
              GARAGE OS
            </p>
          </div>
        </button>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-sm border-l-2 px-3 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                  active
                    ? 'border-[#F5B400] bg-[#F5B400]/10 text-[#F5B400]'
                    : 'border-transparent text-zinc-400 hover:bg-[#1A1C22] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-[#24272F] pt-4">
          <div className="flex items-center justify-between text-xs">
            <Badge>{user.role}</Badge>
            <span className="inline-flex items-center gap-1 text-zinc-400">
              {online ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" /> Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-red-400" /> Offline
                </>
              )}
            </span>
          </div>
          <p className="truncate text-xs font-medium text-zinc-300">{user.fullName}</p>
          <Button variant="secondary" size="sm" className="w-full" onClick={logout}>
            <LogOut className="h-3.5 w-3.5" /> Cerrar Sesión
          </Button>
        </div>
      </aside>

      {/* Header Mobile */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#24272F] bg-[#111216] px-4 py-2.5 md:hidden">
        <button
          type="button"
          onClick={() => setShowLanding(true)}
          title="Ir a la página principal"
          className="flex cursor-pointer items-center gap-2 text-left transition hover:opacity-85 focus:outline-none"
        >
          <img
            src="/images/carfix-emblem.png"
            alt="Logo CarFix Pro"
            className="h-7 w-auto object-contain"
          />
          <span className="font-display text-lg font-extrabold uppercase tracking-wider text-white">
            CARFIX <span className="text-[#F5B400]">PRO</span>
          </span>
        </button>
        <div className="flex items-center gap-2">
          <Badge>{user.role}</Badge>
          <button
            type="button"
            onClick={logout}
            aria-label="Cerrar sesión"
            className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-zinc-400 transition hover:bg-[#1A1C22] hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-6">
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-8 w-56 animate-pulse rounded-sm bg-[#1A1C22]" />
              <div className="grid gap-4 md:grid-cols-3">
                <div className="h-48 animate-pulse rounded-sm bg-[#14161B]" />
                <div className="h-48 animate-pulse rounded-sm bg-[#14161B]" />
                <div className="h-48 animate-pulse rounded-sm bg-[#14161B]" />
              </div>
            </div>
          }
        >
          {tab === 'orders' && <OrdersKanbanPage />}
          {tab === 'inventory' && <InventoryPage />}
          {tab === 'roadside' && <RoadsidePage />}
          {tab === 'dashboard' && <DashboardKpisPage />}
        </Suspense>
      </main>

      {/* Bottom Nav Mobile PWA */}
      <Suspense fallback={null}>
        <AdminVoiceCopilot onNavigate={(nextTab) => setTab(nextTab)} />
      </Suspense>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[#24272F] bg-[#111216] md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-1 flex-col items-center gap-1 py-2 text-[10px] font-bold uppercase tracking-wider ${
                active ? 'text-[#F5B400]' : 'text-zinc-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
