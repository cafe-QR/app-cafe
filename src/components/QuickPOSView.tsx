import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import {
  ArrowRight,
  CakeSlice,
  Clock,
  Coffee,
  CupSoda,
  Flame,
  LayoutGrid,
  Minus,
  PauseCircle,
  Percent,
  Pizza,
  Plus,
  Printer,
  Sandwich,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  Utensils,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Cafe,
  CafeOrder,
  CafeTable,
  formatINR,
  getMenuPhoto,
  HeldOrder,
  MenuItem,
  OrderItem,
  OrderType,
  PaymentMode,
  roundMoney,
} from '../types';
import { PrintMode } from './ThermalPrintModal';

interface Props {
  cafe: Cafe;
  menu: MenuItem[];
  tables: CafeTable[];
  selectedTableLabel: string;
  onSelectTableLabel: (label: string) => void;
  newOrdersCount: number;
  onOpenOrdersQueue: () => void;
  onOrderCreated: (order: CafeOrder, openPrintMode?: PrintMode) => void;
  onGoToMenu: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

function getCategoryIcon(cat: string): React.ComponentType<{ className?: string }> {
  const c = cat.toLowerCase();
  if (c === 'all') return LayoutGrid;
  if (c.includes('coffee') || c.includes('tea') || c.includes('hot')) return Coffee;
  if (c.includes('pizza')) return Pizza;
  if (c.includes('burger') || c.includes('sandwich') || c.includes('food')) return Sandwich;
  if (c.includes('shake') || c.includes('cold') || c.includes('drink') || c.includes('beverage')) return CupSoda;
  if (c.includes('snack') || c.includes('side') || c.includes('fries')) return Flame;
  if (c.includes('dessert') || c.includes('bakery') || c.includes('cake')) return CakeSlice;
  return Utensils;
}

export const QuickPOSView: React.FC<Props> = ({
  cafe,
  menu,
  tables,
  selectedTableLabel,
  onSelectTableLabel,
  newOrdersCount,
  onOpenOrdersQueue,
  onOrderCreated,
  onGoToMenu,
  onNotify,
}) => {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [showCustomerFields, setShowCustomerFields] = useState(false);
  const [notes, setNotes] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [showDiscount, setShowDiscount] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [submitting, setSubmitting] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => {
    try {
      const raw = localStorage.getItem(`cafeqr_held_${cafe.id}`);
      return raw ? (JSON.parse(raw) as HeldOrder[]) : [];
    } catch {
      return [];
    }
  });
  const [showHeldDrawer, setShowHeldDrawer] = useState(false);
  const [nowLabel, setNowLabel] = useState('');

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setNowLabel(
        now.toLocaleString('en-IN', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      );
    };
    tick();
    const timer = window.setInterval(tick, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(`cafeqr_held_${cafe.id}`, JSON.stringify(heldOrders));
    } catch {
      // Ignore storage quota errors
    }
  }, [heldOrders, cafe.id]);

  const availableMenu = useMemo(() => menu.filter((m) => m.available), [menu]);
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(availableMenu.map((m) => m.category)))],
    [availableMenu]
  );

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availableMenu.filter((m) => {
      if (selectedCategory !== 'All' && m.category !== selectedCategory) return false;
      if (vegOnly && !m.isVeg) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [availableMenu, selectedCategory, vegOnly, search]);

  const cartItems: OrderItem[] = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = menu.find((m) => m.id === id);
        if (!item) return null;
        return { itemId: item.id, name: item.name, qty, price: item.price };
      })
      .filter(Boolean) as OrderItem[];
  }, [cart, menu]);

  const itemCount = useMemo(() => cartItems.reduce((s, i) => s + i.qty, 0), [cartItems]);
  const subtotal = useMemo(
    () => roundMoney(cartItems.reduce((sum, i) => sum + i.price * i.qty, 0)),
    [cartItems]
  );
  const rawDiscount = Math.max(0, Number(discountInput) || 0);
  const discount = roundMoney(Math.min(subtotal, rawDiscount));
  const taxable = roundMoney(Math.max(0, subtotal - discount));
  const gstAmount = roundMoney((taxable * cafe.gstRate) / 100);
  const total = roundMoney(taxable + gstAmount);

  const adjustQty = (id: string, delta: number, name?: string) => {
    setCart((prev) => {
      const current = prev[id] || 0;
      const next = Math.max(0, Math.min(99, current + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
    if (delta > 0 && name) {
      onNotify(`Added ${name}`, 'info');
    }
  };

  const handleClear = () => {
    setCart({});
    setNotes('');
    setDiscountInput('0');
    setCustomerName('');
    setCustomerPhone('');
    setShowCustomerFields(false);
    setShowDiscount(false);
    onNotify('Order cleared', 'info');
  };

  const handleHoldOrder = () => {
    if (cartItems.length === 0) return;
    const held: HeldOrder = {
      id: `hold-${Date.now()}`,
      createdAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      orderType,
      tableOrRef: selectedTableLabel,
      customerName,
      customerPhone,
      notes,
      discount: discountInput,
      paymentMode,
      cart,
      itemCount,
      total,
    };
    setHeldOrders((prev) => [held, ...prev].slice(0, 10));
    setCart({});
    setNotes('');
    setDiscountInput('0');
    setCustomerName('');
    setCustomerPhone('');
    onNotify(`Held order (${itemCount} items · ${formatINR(total)})`, 'warning');
  };

  const handleRecallHeld = (held: HeldOrder) => {
    setCart(held.cart);
    setOrderType(held.orderType);
    onSelectTableLabel(held.tableOrRef);
    setCustomerName(held.customerName);
    setCustomerPhone(held.customerPhone);
    setNotes(held.notes);
    setDiscountInput(held.discount);
    setPaymentMode(held.paymentMode);
    setHeldOrders((prev) => prev.filter((h) => h.id !== held.id));
    setShowHeldDrawer(false);
    onNotify('Recalled held order', 'success');
  };

  const handlePlaceOrder = async (printAfter?: PrintMode, overrideMode?: PaymentMode) => {
    if (cartItems.length === 0) {
      onNotify('Add at least one item to place an order', 'warning');
      return;
    }
    setSubmitting(true);
    const chosenMode = overrideMode || paymentMode;
    const orderNumber = cafe.nextOrderNumber || 1001;
    const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      const batch = writeBatch(db);
      const orderRef = doc(db, 'cafes', cafe.id, 'orders', orderId);
      const cafeRef = doc(db, 'cafes', cafe.id);

      const payload = {
        cafeId: cafe.id,
        ownerId: cafe.ownerId,
        orderNumber,
        source: 'pos' as const,
        orderType,
        tableOrRef: orderType === 'dine_in' ? selectedTableLabel.slice(0, 40) : 'Counter',
        customerName: (customerName.trim() || 'Walk-in Customer').slice(0, 80),
        customerPhone: customerPhone.trim().slice(0, 24),
        notes: notes.trim().slice(0, 240),
        items: cartItems.slice(0, 30),
        subtotal,
        discount,
        gstRate: cafe.gstRate,
        gstAmount,
        total,
        status: chosenMode === 'pending' ? 'new' : 'preparing',
        paymentMode: chosenMode,
        paymentStatus: chosenMode === 'pending' ? 'unpaid' : 'paid',
        kotPrinted: false,
        billPrinted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(orderRef, payload);
      batch.update(cafeRef, {
        nextOrderNumber: orderNumber + 1,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const nowTs = Timestamp.now();
      setCart({});
      setNotes('');
      setDiscountInput('0');
      setCustomerName('');
      setCustomerPhone('');
      setShowCustomerFields(false);
      setShowDiscount(false);
      setMobileCartOpen(false);

      onNotify(`Order #${orderNumber} placed (${formatINR(total)})`, 'success');
      onOrderCreated(
        {
          ...payload,
          id: orderId,
          createdAt: nowTs,
          updatedAt: nowTs,
        } as CafeOrder,
        printAfter
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/orders/${orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (availableMenu.length === 0) {
    return (
      <div className="bg-white border border-[#E8DDD0] rounded-2xl p-10 text-center shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
          <Coffee className="w-6 h-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-semibold text-[#241610]">
          Your counter menu is empty
        </h1>
        <p className="mt-2 text-sm text-[#6E584B] max-w-md mx-auto">
          Add your cafe items or load the starter menu so staff can punch counter orders, print KOT tickets, and sync with your website.
        </p>
        <button
          type="button"
          onClick={onGoToMenu}
          className="mt-5 px-5 min-h-[44px] rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:bg-[var(--accent-hover)] transition-colors"
        >
          Open Menu Manager
        </button>
      </div>
    );
  }

  const cartPanelBody = (
    <div className="flex flex-col h-full">
      {/* Cart header */}
      <div className="px-5 py-4 border-b border-[#EFE6DA] flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#241610]">Current Order</h2>
          <p className="text-xs text-[#6E584B] tabular-nums">
            #{cafe.nextOrderNumber || 1001} ·{' '}
            {orderType === 'dine_in' ? selectedTableLabel : 'Takeaway Counter'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3ECE2] rounded-xl shrink-0">
          {(['dine_in', 'takeaway'] as OrderType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                orderType === t
                  ? 'bg-[#2B1810] text-white shadow-sm'
                  : 'text-[#6E584B] hover:text-[#241610]'
              }`}
            >
              {t === 'dine_in' ? 'Dine-In' : 'Takeaway'}
            </button>
          ))}
        </div>
      </div>

      {/* Table selector + Customer row */}
      <div className="px-5 py-3 border-b border-[#EFE6DA] space-y-2.5 bg-[#FCF9F5]">
        {orderType === 'dine_in' && (
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="pos-table-select" className="text-xs font-medium text-[#6E584B]">
              Table
            </label>
            <select
              id="pos-table-select"
              value={selectedTableLabel}
              onChange={(e) => onSelectTableLabel(e.target.value)}
              className="min-h-[34px] rounded-lg border border-[#E8DDD0] bg-white px-2.5 text-xs font-semibold text-[#241610] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {(tables.length > 0
                ? tables.map((t) => t.label)
                : ['Table 01', 'Table 02', 'Table 03', 'Table 04', 'Table 05', 'Table 06']
              ).map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCustomerFields((s) => !s)}
            className="flex items-center gap-2 text-left text-xs min-w-0"
          >
            <span className="w-7 h-7 rounded-full bg-[#EFE6DA] text-[#2B1810] flex items-center justify-center shrink-0">
              <UserPlus className="w-3.5 h-3.5" />
            </span>
            <span className="truncate">
              <span className="block font-semibold text-[#241610] truncate">
                {customerName.trim() || 'Walk-in Customer'}
              </span>
              <span className="text-[11px] font-medium text-[var(--accent-text)]">
                {showCustomerFields ? 'Hide details' : 'Add Name / Phone >'}
              </span>
            </span>
          </button>

          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear current order"
              className="p-2 rounded-lg text-[#8C7567] hover:text-red-700 hover:bg-red-50 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {showCustomerFields && (
          <div className="grid grid-cols-2 gap-2 pt-1 animate-slide-up">
            <input
              type="text"
              maxLength={80}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Guest name"
              className="min-h-[36px] rounded-lg border border-[#E8DDD0] bg-white px-2.5 text-xs text-[#241610] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <input
              type="tel"
              maxLength={24}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone number"
              className="min-h-[36px] rounded-lg border border-[#E8DDD0] bg-white px-2.5 text-xs text-[#241610] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>
        )}
      </div>

      {/* Scrollable cart items */}
      <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2.5 min-h-[120px] max-h-[320px] lg:max-h-none">
        {cartItems.length === 0 ? (
          <div className="py-10 text-center">
            <ShoppingBag className="w-8 h-8 text-[#D6C7B7] mx-auto" />
            <p className="mt-2 text-xs font-medium text-[#6E584B]">No items in bill yet</p>
            <p className="mt-0.5 text-[11px] text-[#9A8476]">Tap any menu card + to add items</p>
          </div>
        ) : (
          cartItems.map((item) => {
            const meta = menu.find((m) => m.id === item.itemId);
            const photo = getMenuPhoto({
              name: item.name,
              category: meta?.category || '',
              imageUrl: meta?.imageUrl,
            });
            return (
              <div
                key={item.itemId || item.name}
                className="flex items-center gap-3 pb-2.5 border-b border-[#F3ECE2] last:border-b-0"
              >
                <img
                  src={photo}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-[#E8DDD0] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#241610] truncate">{item.name}</p>
                  <p className="text-[11px] font-mono text-[#6E584B] tabular-nums">
                    {formatINR(item.price)}
                  </p>
                </div>
                <div className="flex items-center border border-[#E8DDD0] rounded-lg bg-[#FCF9F5] shrink-0">
                  <button
                    type="button"
                    aria-label={`Remove one ${item.name}`}
                    onClick={() => item.itemId && adjustQty(item.itemId, -1)}
                    className="w-7 h-7 flex items-center justify-center text-[#241610] hover:bg-[#EFE6DA] rounded-l-lg"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-mono font-bold text-[#241610] tabular-nums">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    aria-label={`Add one ${item.name}`}
                    onClick={() => item.itemId && adjustQty(item.itemId, 1)}
                    className="w-7 h-7 flex items-center justify-center text-[#241610] hover:bg-[#EFE6DA] rounded-r-lg"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <span className="w-14 text-right font-mono text-xs font-bold text-[#241610] tabular-nums shrink-0">
                  {formatINR(item.qty * item.price)}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Billing Summary & Controls */}
      <div className="px-5 py-4 border-t border-[#EFE6DA] bg-white space-y-3">
        <div className="space-y-1 text-xs tabular-nums">
          <div className="flex justify-between text-[#6E584B]">
            <span>Subtotal</span>
            <span className="font-mono font-medium text-[#241610]">{formatINR(subtotal)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span className="font-mono font-medium">-{formatINR(discount)}</span>
            </div>
          )}
          {cafe.gstRate > 0 && (
            <div className="flex justify-between text-[#6E584B]">
              <span>GST ({cafe.gstRate}%)</span>
              <span className="font-mono font-medium text-[#241610]">{formatINR(gstAmount)}</span>
            </div>
          )}
        </div>

        {/* Espresso Total Banner */}
        <div className="rounded-xl bg-[#2B1810] text-white px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">Total</p>
            <p className="text-[10px] text-[#D8C5B8]">
              {cafe.gstRate > 0 ? 'Incl. of all taxes' : 'No tax applied'}
            </p>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums">{formatINR(total)}</p>
        </div>

        {/* Add Discount toggle */}
        <div>
          <button
            type="button"
            onClick={() => setShowDiscount((s) => !s)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[#E8DDD0] text-xs font-medium text-[#241610] hover:bg-[#FAF5EE]"
          >
            <span className="inline-flex items-center gap-2">
              <Percent className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{discount > 0 ? `Discount applied: ${formatINR(discount)}` : 'Add Discount'}</span>
            </span>
            <span className="text-[#8C7567]">{showDiscount ? 'Done' : '>'}</span>
          </button>
          {showDiscount && (
            <div className="mt-2 grid grid-cols-2 gap-2 animate-slide-up">
              <input
                type="number"
                min="0"
                max={subtotal}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder="Discount in ₹"
                aria-label="Discount amount in rupees"
                className="min-h-[36px] rounded-lg border border-[#E8DDD0] px-2.5 font-mono text-xs tabular-nums"
              />
              <input
                type="text"
                maxLength={240}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kitchen note..."
                className="min-h-[36px] rounded-lg border border-[#E8DDD0] px-2.5 text-xs"
              />
            </div>
          )}
        </div>

        {/* Payment method selector */}
        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'upi', label: 'UPI' },
            { id: 'cash', label: 'Cash' },
            { id: 'card', label: 'Card' },
          ] as { id: PaymentMode; label: string }[]).map((pm) => {
            const active = paymentMode === pm.id;
            return (
              <button
                key={pm.id}
                type="button"
                onClick={() => setPaymentMode(pm.id)}
                className={`min-h-[38px] rounded-xl text-xs font-semibold border transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] shadow-sm'
                    : 'border-[#E8DDD0] bg-white text-[#241610] hover:bg-[#FAF5EE]'
                }`}
              >
                {pm.label}
              </button>
            );
          })}
        </div>

        {/* KOT Print + Pending Payment */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={cartItems.length === 0 || submitting}
            onClick={() => void handlePlaceOrder('kot')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl border border-[#E8DDD0] bg-white text-xs font-semibold text-[#241610] hover:bg-[#FAF5EE] disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>KOT Print</span>
          </button>
          <button
            type="button"
            disabled={cartItems.length === 0 || submitting}
            onClick={() => void handlePlaceOrder(undefined, 'pending')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl bg-[#2B1810] text-white text-xs font-semibold hover:bg-[#3D2418] disabled:opacity-50"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Pay</span>
          </button>
        </div>

        {/* Primary Place Order CTA */}
        <button
          type="button"
          disabled={cartItems.length === 0 || submitting}
          onClick={() => void handlePlaceOrder('bill')}
          className="w-full min-h-[46px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50"
        >
          <span>{submitting ? 'Placing Order...' : `Place Order • ${formatINR(total)}`}</span>
          {!submitting && <ArrowRight className="w-4 h-4" />}
        </button>

        {/* Hold & Clear actions */}
        <div className="flex items-center justify-between pt-1 text-xs font-medium text-[#6E584B]">
          <button
            type="button"
            disabled={cartItems.length === 0}
            onClick={handleHoldOrder}
            className="inline-flex items-center gap-1.5 hover:text-[#241610] disabled:opacity-40"
          >
            <PauseCircle className="w-3.5 h-3.5" />
            <span>Hold Order</span>
          </button>
          {heldOrders.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHeldDrawer(true)}
              className="text-[var(--accent-text)] font-semibold hover:underline"
            >
              Held ({heldOrders.length})
            </button>
          )}
          <button
            type="button"
            disabled={cartItems.length === 0}
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 hover:text-red-700 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start">
      {/* Left: Counter Catalog & Filters */}
      <div className="flex-1 min-w-0 w-full space-y-4">
        {/* Workspace Header Strip */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#241610] tracking-tight">
              New Order
            </h1>
            <p className="text-xs text-[#6E584B] mt-0.5 flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {selectedTableLabel} · {orderType === 'dine_in' ? 'Dine-In' : 'Takeaway'} · {nowLabel}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-none sm:w-64">
              <Search className="w-4 h-4 text-[#8C7567] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search coffee, pizza, burger..."
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#E8DDD0] bg-white text-sm text-[#241610] placeholder:text-[#9A8476] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <button
              type="button"
              onClick={onOpenOrdersQueue}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#2B1810] text-white text-xs font-semibold hover:bg-[#3D2418] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Order Queue</span>
              <span className="px-2 py-0.5 rounded-full bg-white/20 font-mono text-[11px] tabular-nums">
                {newOrdersCount}
              </span>
            </button>
          </div>
        </div>

        {/* Category Filter Pills with Icons */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => {
            const Icon = getCategoryIcon(cat);
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#2B1810] text-white border-[#2B1810] shadow-sm'
                    : 'bg-white text-[#241610] border-[#E8DDD0] hover:bg-[#F3ECE2]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{cat}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
              vegOnly
                ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                : 'bg-white border-[#E8DDD0] text-[#6E584B] hover:bg-[#F3ECE2]'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-sm border border-emerald-600 flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            </span>
            <span>Veg only</span>
          </button>
        </div>

        {/* Menu Cards Grid */}
        {visibleItems.length === 0 ? (
          <div className="bg-white border border-[#E8DDD0] rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-[#241610]">No matching menu items</p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearch('');
                setVegOnly(false);
              }}
              className="mt-3 text-xs font-semibold text-[var(--accent-text)] hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {visibleItems.map((item) => {
              const qty = cart[item.id] || 0;
              return (
                <article
                  key={item.id}
                  className={`group bg-white rounded-xl overflow-hidden transition-colors flex flex-col justify-between min-w-0 ${
                    qty > 0
                      ? 'ring-2 ring-[var(--accent)] border border-transparent'
                      : 'border border-[#E4D9CB] hover:border-[#CDBCAE]'
                  }`}
                >
                  <div>
                    <div className="relative h-28 sm:h-32 overflow-hidden bg-[#EFE6DA]">
                      <img
                        src={getMenuPhoto(item)}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span
                        title={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
                        className={`absolute top-2 left-2 w-4 h-4 rounded-sm bg-white/95 border flex items-center justify-center ${
                          item.isVeg ? 'border-emerald-600' : 'border-red-600'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            item.isVeg ? 'bg-emerald-600' : 'bg-red-600'
                          }`}
                        />
                      </span>
                    </div>

                    <div className="p-2.5 pb-1.5 min-w-0">
                      <h3 className="font-display text-[13px] sm:text-sm font-bold text-[#241610] truncate">
                        {item.name}
                      </h3>
                      <p className="text-[11px] text-[#6E584B] truncate mt-0.5">
                        {item.description || item.category}
                      </p>
                    </div>
                  </div>

                  <div className="px-2.5 pb-2.5 flex items-center justify-between gap-1.5 min-w-0">
                    <span className="font-mono text-xs sm:text-sm font-bold text-[#241610] tabular-nums truncate">
                      {formatINR(item.price)}
                    </span>

                    {qty === 0 ? (
                      <button
                        type="button"
                        aria-label={`Add ${item.name}`}
                        onClick={() => adjustQty(item.id, 1, item.name)}
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#2B1810] hover:bg-[var(--accent)] text-white flex items-center justify-center transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </button>
                    ) : (
                      <div className="inline-flex items-center bg-[var(--accent-soft)] border border-[var(--accent)]/40 rounded-lg p-0.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Decrease ${item.name}`}
                          onClick={() => adjustQty(item.id, -1)}
                          className="w-5 h-5 sm:w-6 sm:h-6 rounded bg-white text-[#241610] flex items-center justify-center"
                        >
                          <Minus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        </button>
                        <span className="w-4 sm:w-5 text-center font-mono text-[11px] sm:text-xs font-bold text-[var(--accent-text)] tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase ${item.name}`}
                          onClick={() => adjustQty(item.id, 1)}
                          className="w-5 h-5 sm:w-6 sm:h-6 rounded bg-[var(--accent)] text-white flex items-center justify-center"
                        >
                          <Plus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Fixed Desktop Order Panel */}
      <aside className="hidden lg:flex flex-col w-[350px] xl:w-[380px] shrink-0 bg-white border border-[#E4D9CB] rounded-xl sticky top-4 overflow-hidden max-h-[calc(100vh-2rem)]">
        {cartPanelBody}
      </aside>

      {/* Mobile Floating Cart Trigger Bar */}
      {itemCount > 0 && (
        <div className="lg:hidden fixed bottom-[76px] left-3 right-3 z-30 animate-slide-up">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="w-full min-h-[50px] rounded-2xl bg-[#2B1810] text-white px-4 flex items-center justify-between shadow-lg"
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold">
              <span className="px-2 py-0.5 rounded-full bg-[var(--accent)] font-mono tabular-nums">
                {itemCount}
              </span>
              <span>View Current Bill</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums">
              {formatINR(total)}
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      )}

      {/* Mobile Cart Bottom Sheet */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end">
          <div className="w-full max-h-[90vh] bg-white rounded-t-3xl overflow-hidden flex flex-col animate-slide-up">
            <div className="pt-2.5 pb-1 flex items-center justify-between px-5 border-b border-[#EFE6DA]">
              <span className="w-8" />
              <span className="w-10 h-1.5 rounded-full bg-[#D9CBB9]" />
              <button
                type="button"
                aria-label="Close cart"
                onClick={() => setMobileCartOpen(false)}
                className="p-2 rounded-lg text-[#6E584B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pb-safe">{cartPanelBody}</div>
          </div>
        </div>
      )}

      {/* Held Orders Drawer */}
      {showHeldDrawer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E8DDD0] shadow-xl overflow-hidden animate-slide-up">
            <div className="px-5 py-4 border-b border-[#EFE6DA] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#241610]">Held Orders</h3>
              <button
                type="button"
                onClick={() => setShowHeldDrawer(false)}
                aria-label="Close held orders"
                className="p-1.5 rounded-lg text-[#6E584B] hover:bg-[#FAF5EE]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              {heldOrders.length === 0 ? (
                <p className="text-sm text-[#6E584B] text-center py-6">No held orders right now.</p>
              ) : (
                heldOrders.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 rounded-xl border border-[#E8DDD0] bg-[#FCF9F5] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#241610] truncate">
                        {h.tableOrRef} · {h.customerName || 'Walk-in'}
                      </p>
                      <p className="text-xs text-[#6E584B] tabular-nums">
                        {h.itemCount} items · {formatINR(h.total)} · {h.createdAt}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRecallHeld(h)}
                        className="px-3 min-h-[34px] rounded-lg bg-[var(--accent)] text-white text-xs font-semibold"
                      >
                        Recall
                      </button>
                      <button
                        type="button"
                        aria-label="Delete held order"
                        onClick={() => setHeldOrders((prev) => prev.filter((x) => x.id !== h.id))}
                        className="p-2 text-[#8C7567] hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
