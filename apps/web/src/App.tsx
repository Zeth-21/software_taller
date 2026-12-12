import {
  BarChart3,
  ClipboardList,
  LogOut,
  Package,
  Truck,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/auth-context';
import { DashboardKpisPage } from '@/pages/DashboardKpisPage';
import { InventoryPage } from '@/pages/InventoryPage';
import { LoginPage } from '@/pages/LoginPage';
import { OrdersKanbanPage } from '@/pages/OrdersKanbanPage';
import { RoadsidePage } from '@/pages/RoadsidePage';

type NavTab = 'orders' | 'inventory' | 'roadside' | 'dashboard';

export function App() {
  const { user, isLoading, logout } = useAuth();
  const [tab, setTab] = useState<NavTab>('orders');
  const [online, setOnline] = useState(navigator.onLine);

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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Cargando AutoServicio Total...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const allNavItems: { id: NavTab; label: string; icon: typeof ClipboardList; visible: boolean }[] = [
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
    <div className="flex min-h-screen flex-col bg-slate-50 pb-16 md:flex-row md:pb-0">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">AutoServicio Total</p>
            <p className="text-[11px] text-slate-500">SGIT Edge PWA</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between text-xs">
            <Badge>{user.role}</Badge>
            <span className="inline-flex items-center gap-1 text-slate-500">
              {online ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" /> Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-red-600" /> Offline
                </>
              )}
            </span>
          </div>
          <p className="truncate text-xs font-medium text-slate-700">{user.fullName}</p>
          <Button variant="outline" size="sm" className="w-full" onClick={logout}>
            <LogOut className="h-3.5 w-3.5" /> Cerrar Sesión
          </Button>
        </div>
      </aside>

      {/* Header Mobile */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <div className="flex items-center gap-2">
          <Wrench className="h-5 w-5 text-blue-700" />
          <span className="text-sm font-bold text-slate-900">AutoServicio Total</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge>{user.role}</Badge>
          <button onClick={logout} className="text-slate-500">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-6">
        {tab === 'orders' && <OrdersKanbanPage />}
        {tab === 'inventory' && <InventoryPage />}
        {tab === 'roadside' && <RoadsidePage />}
        {tab === 'dashboard' && <DashboardKpisPage />}
      </main>

      {/* Bottom Nav Mobile PWA */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium ${
                active ? 'text-blue-700' : 'text-slate-500'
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
