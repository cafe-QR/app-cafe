import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Armchair,
  BarChart3,
  BookOpen,
  Boxes,
  ClipboardList,
  Coffee,
  CreditCard,
  LayoutGrid,
  LogOut,
  MoreHorizontal,
  Plus,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AuthScreen } from './components/AuthScreen';
import { CustomersView } from './components/CustomersView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryView } from './components/InventoryView';
import { LiveOrdersView } from './components/LiveOrdersView';
import { MenuManagerView } from './components/MenuManagerView';
import { OnboardingView } from './components/OnboardingView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PublicOrderPage } from './components/PublicOrderPage';
import { QuickPOSView } from './components/QuickPOSView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { SubscriptionView } from './components/SubscriptionView';
import { TablesView } from './components/TablesView';
import { PrintMode, ThermalPrintModal } from './components/ThermalPrintModal';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  ADMIN_EMAIL,
  APP_NAME,
  applyThemePreset,
  Cafe,
  CafeAppSettings,
  CafeOrder,
  CafePrivate,
  CafeTable,
  getDaysRemaining,
  InventoryItem,
  isSubscriptionActive,
  MenuItem,
  OWNER_ADMIN_UID,
  StaffMember,
  ThemeId,
} from './types';

type TabId =
  | 'pos'
  | 'orders'
  | 'menu'
  | 'tables'
  | 'inventory'
  | 'customers'
  | 'reports'
  | 'subscription'
  | 'settings'
  | 'admin';

type ToastTone = 'success' | 'info' | 'warning';

function playOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Audio playback blocked by browser policy
  }
}

export default function App() {
  const orderParam = new URLSearchParams(window.location.search).get('order');
  if (orderParam) {
    return (
      <ErrorBoundary>
        <PublicOrderPage cafeId={orderParam} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <CafeQRApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}

function CafeQRApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [cafePrivate, setCafePrivate] = useState<CafePrivate | null>(null);
  const [appSettings, setAppSettings] = useState<CafeAppSettings | null>(null);
  const [cafeLoaded, setCafeLoaded] = useState(false);
  const [cafeSynced, setCafeSynced] = useState(false);

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  const [activeTab, setActiveTab] = useState<TabId>('pos');
  const [moreOpen, setMoreOpen] = useState(false);
  const [selectedTableLabel, setSelectedTableLabel] = useState('Table 01');
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() => {
    try {
      const saved = window.localStorage.getItem('cafeqr_theme') as ThemeId | null;
      return saved || 'caramel';
    } catch {
      return 'caramel';
    }
  });
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [printTarget, setPrintTarget] = useState<{ order: CafeOrder; mode: PrintMode } | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: ToastTone } | null>(null);

  const prevOrderIdsRef = useRef<Set<string> | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string, tone: ToastTone = 'success') => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    applyThemePreset(activeTheme);
    try {
      window.localStorage.setItem('cafeqr_theme', activeTheme);
    } catch {
      // ignore storage errors
    }
  }, [activeTheme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Strict owner-only admin authorization (matches Firestore rules exactly)
  const isAdmin = Boolean(
    user &&
      ((user.email === ADMIN_EMAIL && user.emailVerified) || user.uid === OWNER_ADMIN_UID)
  );
  const activeSub = isSubscriptionActive(cafe);
  const daysLeft = getDaysRemaining(cafe);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCafe(null);
        setCafePrivate(null);
        setAppSettings(null);
        setMenu([]);
        setOrders([]);
        setTables([]);
        setInventory([]);
        setStaff([]);
        setCafeLoaded(false);
        setCafeSynced(false);
        setActiveTab('pos');
        setMoreOpen(false);
        setPrintTarget(null);
        setToast(null);
        prevOrderIdsRef.current = null;
      }
    });
    return unsub;
  }, []);

  // Load owner's cafe
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(collection(db, 'cafes'), where('ownerId', '==', user.uid), limit(1));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setCafe(null);
          setCafeSynced(false);
        } else {
          const d = snap.docs[0];
          setCafe({ id: d.id, ...d.data() } as Cafe);
          setCafeSynced(!snap.metadata.hasPendingWrites && !d.metadata.hasPendingWrites);
        }
        setCafeLoaded(true);
      },
      (error) => {
        setCafeLoaded(true);
        handleFirestoreError(error, OperationType.LIST, 'cafes');
      }
    );
    return unsub;
  }, [authReady, user]);

  // Load private cafe config (wait until parent cafe is committed on server)
  useEffect(() => {
    if (!user || !cafe || !cafeSynced) return;
    const path = `cafes/${cafe.id}/private/config`;
    const unsub = onSnapshot(
      doc(db, 'cafes', cafe.id, 'private', 'config'),
      (snap) => {
        if (snap.exists()) setCafePrivate(snap.data() as CafePrivate);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
    return unsub;
  }, [user, cafe?.id, cafeSynced]);

  // Load Cafe-QR settings (theme, website sync, printer status)
  useEffect(() => {
    if (!user || !cafe || !cafeSynced) return;
    const path = `cafes/${cafe.id}/settings/preferences`;
    const unsub = onSnapshot(
      doc(db, 'cafes', cafe.id, 'settings', 'preferences'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as CafeAppSettings;
          setAppSettings(data);
          if (data.themeColor) {
            setActiveTheme(data.themeColor);
          }
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
    return unsub;
  }, [user, cafe?.id, cafeSynced]);

  // Load menu
  useEffect(() => {
    if (!user || !cafe || !cafeSynced) return;
    const path = `cafes/${cafe.id}/menu`;
    const unsub = onSnapshot(
      query(collection(db, 'cafes', cafe.id, 'menu'), limit(100)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as MenuItem));
        items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
        setMenu(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
    return unsub;
  }, [user, cafe?.id, cafeSynced]);

  // Load tables
  useEffect(() => {
    if (!user || !cafe || !cafeSynced) return;
    const path = `cafes/${cafe.id}/tables`;
    const unsub = onSnapshot(
      query(collection(db, 'cafes', cafe.id, 'tables'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CafeTable));
        list.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
        setTables(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
    return unsub;
  }, [user, cafe?.id, cafeSynced]);

  // Load inventory
  useEffect(() => {
    if (!user || !cafe || !cafeSynced) return;
    const path = `cafes/${cafe.id}/inventory`;
    const unsub = onSnapshot(
      query(collection(db, 'cafes', cafe.id, 'inventory'), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as InventoryItem));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setInventory(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
    return unsub;
  }, [user, cafe?.id, cafeSynced]);

  // Load staff members
  useEffect(() => {
    if (!user || !cafe || !cafeSynced) return;
    const path = `cafes/${cafe.id}/staff`;
    const unsub = onSnapshot(
      query(collection(db, 'cafes', cafe.id, 'staff'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as StaffMember));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setStaff(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
    return unsub;
  }, [user, cafe?.id, cafeSynced]);

  // Load live orders (only when subscription is active or admin)
  useEffect(() => {
    if (!user || !cafe || !cafeSynced || (!activeSub && !isAdmin)) return;
    const path = `cafes/${cafe.id}/orders`;
    const unsub = onSnapshot(
      query(collection(db, 'cafes', cafe.id, 'orders'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CafeOrder));
        if (prevOrderIdsRef.current !== null && soundEnabled) {
          const hasNewWebOrder = list.some(
            (o) => !prevOrderIdsRef.current!.has(o.id) && o.source === 'website' && o.status === 'new'
          );
          if (hasNewWebOrder) {
            playOrderChime();
            notify('New website order received', 'info');
          }
        }
        prevOrderIdsRef.current = new Set(list.map((o) => o.id));
        setOrders(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
    return unsub;
  }, [user, cafe?.id, cafeSynced, activeSub, isAdmin, soundEnabled, notify]);

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const goTab = (tab: TabId) => {
    if (tab === 'admin' && !isAdmin) return;
    setActiveTab(tab);
    setMoreOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF5EE] flex items-center justify-center text-sm font-medium text-[#7A6658]">
        Loading {APP_NAME}...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!cafeLoaded) {
    return (
      <div className="min-h-screen bg-[#FAF5EE] flex items-center justify-center text-sm font-medium text-[#7A6658]">
        Opening workspace...
      </div>
    );
  }

  if (!cafe) {
    return (
      <OnboardingView
        user={user}
        onCreated={() => {
          setActiveTab(isAdmin ? 'pos' : 'subscription');
        }}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const locked = !activeSub && !isAdmin;
  const visibleTab: TabId =
    activeTab === 'admin' && !isAdmin
      ? 'pos'
      : locked && activeTab !== 'settings' && activeTab !== 'subscription'
      ? 'subscription'
      : activeTab;

  const newOrdersCount = orders.filter((o) => o.status === 'new').length;
  const lowStockCount = inventory.filter((i) => i.stock <= i.minStock).length;
  const activeStaffLead = staff.find((s) => s.active);

  const sidebarNav: {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'pos', label: 'POS', icon: LayoutGrid },
    { id: 'orders', label: 'Orders', icon: ClipboardList, badge: newOrdersCount },
    { id: 'menu', label: 'Menu', icon: BookOpen },
    { id: 'tables', label: 'Tables', icon: Armchair },
    { id: 'inventory', label: 'Inventory', icon: Boxes, badge: lowStockCount },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'subscription', label: 'Plan', icon: CreditCard },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ id: 'admin' as TabId, label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const isMoreActive =
    visibleTab === 'inventory' ||
    visibleTab === 'customers' ||
    visibleTab === 'reports' ||
    visibleTab === 'subscription' ||
    visibleTab === 'settings' ||
    visibleTab === 'admin';

  return (
    <div className="min-h-screen bg-[#FAF5EE] text-[#241610] flex overflow-x-clip">
      {/* Desktop Deep Espresso Sidebar */}
      <aside className="hidden lg:flex flex-col w-56 shrink-0 bg-[#2B1810] text-[#F5ECE2] sticky top-0 h-screen">
        {/* Brand lockup */}
        <div className="px-4 py-4 flex items-center gap-2.5 border-b border-white/10">
          <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
            <Coffee className="w-4.5 h-4.5 text-[#E08E45]" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold tracking-tight text-white leading-tight truncate">
              {APP_NAME}
            </p>
            <p className="text-[11px] text-[#C9B3A1] truncate">
              Counter POS
            </p>
          </div>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto no-scrollbar">
          {sidebarNav.map((item) => {
            const Icon = item.icon;
            const active = visibleTab === item.id;
            const disabled = locked && item.id !== 'subscription' && item.id !== 'settings';
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => goTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#FAF5EE] text-[#2B1810] font-semibold'
                    : disabled
                    ? 'text-white/25 cursor-not-allowed'
                    : 'text-[#EADFD5]/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#2B1810]' : disabled ? 'text-white/25' : 'text-[#C9B3A1]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0 ${
                      active
                        ? 'bg-[#2B1810] text-white'
                        : item.id === 'orders'
                        ? 'bg-[#C8641F] text-white'
                        : 'bg-white/15 text-[#F5ECE2]'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-white/10 space-y-2">
          <PWAInstallButton variant="sidebar" />
          <div className="flex items-center justify-between gap-2 pt-1 px-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold text-white shrink-0">
                {(activeStaffLead?.name || cafe.name).slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {activeStaffLead ? activeStaffLead.name : cafe.name}
                </p>
                <p className="text-[11px] text-[#C9B3A1] truncate tabular-nums">
                  {activeSub
                    ? `${daysLeft}d left`
                    : isAdmin
                    ? 'Admin'
                    : 'Plan expired'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-lg text-[#C9B3A1] hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#FAF5EE]/95 backdrop-blur-md border-b border-[#E4D9CB] px-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2B1810] flex items-center justify-center shrink-0">
              <Coffee className="w-4 h-4 text-[#E08E45]" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#2B1810] leading-tight truncate">
                {cafe.name}
              </p>
              <p className="text-[10px] font-medium text-[#7A6658] leading-tight tabular-nums truncate">
                {APP_NAME} · {activeSub ? `${daysLeft}d left` : isAdmin ? 'Admin' : 'Plan required'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => goTab(visibleTab === 'settings' ? 'pos' : 'settings')}
              aria-label="Settings"
              className="w-9 h-9 rounded-lg bg-white border border-[#E4D9CB] flex items-center justify-center text-[#2B1810]"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Workspace Content */}
        <main
          className={`flex-1 w-full mx-auto min-w-0 pb-24 lg:pb-6 ${
            visibleTab === 'pos'
              ? 'max-w-[1600px] px-3.5 sm:px-5 py-4'
              : 'max-w-6xl px-3.5 sm:px-6 lg:px-8 py-5 lg:py-6'
          }`}
        >
          {visibleTab === 'pos' && (
            <QuickPOSView
              cafe={cafe}
              menu={menu}
              tables={tables}
              selectedTableLabel={selectedTableLabel}
              onSelectTableLabel={setSelectedTableLabel}
              newOrdersCount={newOrdersCount}
              onOpenOrdersQueue={() => goTab('orders')}
              onOrderCreated={(order, openPrintMode) => {
                if (openPrintMode) setPrintTarget({ order, mode: openPrintMode });
                notify(`Order #${order.orderNumber} placed`, 'success');
              }}
              onGoToMenu={() => goTab('menu')}
              onNotify={notify}
            />
          )}

          {visibleTab === 'orders' && (
            <LiveOrdersView
              cafe={cafe}
              orders={orders}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onOpenPrint={(order, mode) => setPrintTarget({ order, mode })}
              onOpenQuickPOS={() => goTab('pos')}
              onNotify={notify}
            />
          )}

          {visibleTab === 'menu' && (
            <MenuManagerView cafe={cafe} menu={menu} onNotify={notify} />
          )}

          {visibleTab === 'tables' && (
            <TablesView
              cafe={cafe}
              tables={tables}
              orders={orders}
              selectedTableLabel={selectedTableLabel}
              onSelectForOrder={(label) => {
                setSelectedTableLabel(label);
                goTab('pos');
              }}
              onNotify={notify}
            />
          )}

          {visibleTab === 'inventory' && (
            <InventoryView cafe={cafe} inventory={inventory} onNotify={notify} />
          )}

          {visibleTab === 'customers' && <CustomersView orders={orders} />}

          {visibleTab === 'reports' && <ReportsView cafe={cafe} orders={orders} />}

          {visibleTab === 'subscription' && (
            <SubscriptionView user={user} cafe={cafe} isGateMode={locked} />
          )}

          {visibleTab === 'settings' && (
            <SettingsView
              cafe={cafe}
              cafePrivate={cafePrivate}
              appSettings={appSettings}
              staff={staff}
              activeTheme={activeTheme}
              onChangeTheme={(theme) => setActiveTheme(theme)}
              onNavigateTab={(tab) => goTab(tab)}
              onSignOut={() => void handleSignOut()}
              onNotify={notify}
            />
          )}

          {visibleTab === 'admin' && isAdmin && (
            <AdminConsoleView adminUser={user} onNotify={notify} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white border-t border-[#E4D9CB] grid grid-cols-5 items-center px-1"
      >
        <button
          type="button"
          disabled={locked}
          onClick={() => goTab('orders')}
          className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold min-w-0 ${
            visibleTab === 'orders'
              ? 'text-[#2B1810]'
              : locked
              ? 'text-[#CBBFB4]'
              : 'text-[#8C786A]'
          }`}
        >
          <span className="relative">
            <ClipboardList className="w-5 h-5" />
            {newOrdersCount > 0 && !locked && (
              <span
                className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center tabular-nums"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {newOrdersCount}
              </span>
            )}
          </span>
          <span className="truncate">Orders</span>
        </button>

        <button
          type="button"
          disabled={locked}
          onClick={() => goTab('menu')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold min-w-0 ${
            visibleTab === 'menu'
              ? 'text-[#2B1810]'
              : locked
              ? 'text-[#CBBFB4]'
              : 'text-[#8C786A]'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="truncate">Menu</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            disabled={locked}
            onClick={() => goTab('pos')}
            aria-label="New Order POS"
            className={`-mt-5 w-13 h-13 rounded-full flex items-center justify-center text-white shadow-md ring-4 ring-[#FAF5EE] transition-transform active:scale-95 ${
              locked ? 'opacity-40 cursor-not-allowed' : ''
            }`}
            style={{
              backgroundColor: visibleTab === 'pos' ? '#2B1810' : 'var(--accent)',
            }}
          >
            <Plus className="w-6 h-6" />
          </button>
        </div>

        <button
          type="button"
          disabled={locked}
          onClick={() => goTab('tables')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold min-w-0 ${
            visibleTab === 'tables'
              ? 'text-[#2B1810]'
              : locked
              ? 'text-[#CBBFB4]'
              : 'text-[#8C786A]'
          }`}
        >
          <Armchair className="w-5 h-5" />
          <span className="truncate">Tables</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold min-w-0 ${
            isMoreActive || moreOpen ? 'text-[#2B1810]' : 'text-[#8C786A]'
          }`}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="truncate">More</span>
        </button>
      </nav>

      {/* Mobile "More" Sheet */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/45">
          <div
            className="absolute inset-0"
            onClick={() => setMoreOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-lg bg-[#FAF5EE] rounded-t-2xl border-t border-[#E4D9CB] shadow-2xl p-5 pb-safe animate-slide-up space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#2B1810] truncate">More</h2>
                <p className="text-xs text-[#7A6658] truncate">{cafe.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="w-9 h-9 rounded-lg bg-white border border-[#E4D9CB] flex items-center justify-center text-[#5A473C] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'inventory' as TabId, label: 'Inventory', icon: Boxes, note: `${lowStockCount} low` },
                { id: 'customers' as TabId, label: 'Customers', icon: Users, note: 'Guest list' },
                { id: 'reports' as TabId, label: 'Reports', icon: BarChart3, note: 'Sales & GST' },
                { id: 'subscription' as TabId, label: 'Yearly Plan', icon: CreditCard, note: activeSub ? `${daysLeft}d left` : 'Unpaid' },
                { id: 'settings' as TabId, label: 'Settings', icon: Settings, note: 'Sync & QR' },
                ...(isAdmin
                  ? [{ id: 'admin' as TabId, label: 'Admin', icon: ShieldCheck, note: 'Payments' }]
                  : []),
              ].map((item) => {
                const Icon = item.icon;
                const disabled = locked && item.id !== 'subscription' && item.id !== 'settings';
                const active = visibleTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => goTab(item.id)}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 min-w-0 transition-colors ${
                      active
                        ? 'bg-[#2B1810] border-[#2B1810] text-white'
                        : disabled
                        ? 'bg-white/60 border-[#E4D9CB] text-[#B8A89A] cursor-not-allowed'
                        : 'bg-white border-[#E4D9CB] text-[#2B1810]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.label}</p>
                      <p
                        className={`text-[11px] truncate ${
                          active ? 'text-[#EADFD5]/80' : 'text-[#7A6658]'
                        }`}
                      >
                        {item.note}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#E4D9CB] flex items-center justify-between gap-3">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void handleSignOut();
                }}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 shrink-0"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold truncate border animate-slide-up ${
            toast.tone === 'warning'
              ? 'bg-amber-600 text-white border-amber-700'
              : toast.tone === 'info'
              ? 'bg-[#2B1810] text-white border-[#402619]'
              : 'bg-[#1F5C41] text-white border-[#164530]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Thermal Print Preview Modal */}
      {printTarget && (
        <ThermalPrintModal
          cafe={cafe}
          cafePrivate={cafePrivate}
          order={printTarget.order}
          initialMode={printTarget.mode}
          onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
}
