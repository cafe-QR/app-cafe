import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Check, Coffee, Minus, Plus, ShoppingBag } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  APP_NAME,
  Cafe,
  COFFEE_IMAGE_URL,
  FOOD_IMAGE_URL,
  formatINR,
  getMenuPhoto,
  isSubscriptionActive,
  isValidFirestoreId,
  MenuItem,
  OrderItem,
  OrderType,
  roundMoney,
} from '../types';

interface Props {
  cafeId: string;
}

export const PublicOrderPage: React.FC<Props> = ({ cafeId }) => {
  const initialTable = useMemo(() => {
    const t = new URLSearchParams(window.location.search).get('table')?.trim() || '';
    return t.slice(0, 40);
  }, []);

  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orderType, setOrderType] = useState<OrderType>(initialTable ? 'dine_in' : 'takeaway');
  const [tableOrRef, setTableOrRef] = useState(initialTable);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placedOrderNumber, setPlacedOrderNumber] = useState<number | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!isValidFirestoreId(cafeId)) {
        setError('Invalid cafe link.');
        setLoading(false);
        return;
      }
      try {
        const cafeSnap = await getDoc(doc(db, 'cafes', cafeId));
        if (!cafeSnap.exists()) {
          setError('Cafe not found.');
          setLoading(false);
          return;
        }
        const cafeData = { id: cafeSnap.id, ...cafeSnap.data() } as Cafe;
        setCafe(cafeData);

        const menuSnap = await getDocs(query(collection(db, 'cafes', cafeId, 'menu'), limit(100)));
        const items = menuSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as MenuItem))
          .filter((m) => m.available);
        setMenu(items);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `cafes/${cafeId}`);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [cafeId]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(menu.map((m) => m.category)))],
    [menu]
  );

  const visibleMenu = useMemo(
    () => (category === 'All' ? menu : menu.filter((m) => m.category === category)),
    [menu, category]
  );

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

  const subtotal = roundMoney(cartItems.reduce((sum, i) => sum + i.qty * i.price, 0));
  const gstRate = cafe?.gstRate ?? 0;
  const gstAmount = roundMoney((subtotal * gstRate) / 100);
  const total = roundMoney(subtotal + gstAmount);

  const adjustQty = (id: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, Math.min(99, (prev[id] || 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cafe || cartItems.length === 0 || !customerName.trim()) return;
    setPlacing(true);
    setError('');
    const orderNumber = 10000 + Math.floor(Date.now() % 89999);
    const orderId = `web-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'cafes', cafe.id, 'orders', orderId), {
        cafeId: cafe.id,
        ownerId: cafe.ownerId,
        orderNumber,
        source: 'website',
        orderType,
        tableOrRef: tableOrRef.trim().slice(0, 40),
        customerName: customerName.trim().slice(0, 80),
        customerPhone: customerPhone.trim().slice(0, 24),
        notes: notes.trim().slice(0, 240),
        items: cartItems.slice(0, 30),
        subtotal,
        discount: 0,
        gstRate,
        gstAmount,
        total,
        status: 'new',
        paymentMode: 'pending',
        paymentStatus: 'unpaid',
        kotPrinted: false,
        billPrinted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPlacedOrderNumber(orderNumber);
      setCart({});
      setNotes('');
    } catch {
      setError('Unable to place order right now. The cafe may be paused or offline.');
    } finally {
      setPlacing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF5EE] flex items-center justify-center p-6 text-sm text-[#7A6658]">
        Loading menu...
      </div>
    );
  }

  if (!cafe || (error && !placedOrderNumber)) {
    return (
      <div className="min-h-screen bg-[#FAF5EE] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E8DED1] rounded-3xl p-6 max-w-sm w-full text-center shadow-sm">
          <h1 className="font-display text-lg font-bold text-[#2B1810]">Storefront unavailable</h1>
          <p className="mt-2 text-sm text-[#6B574A]">{error || 'Cafe could not be loaded.'}</p>
        </div>
      </div>
    );
  }

  const accepting = cafe.acceptingOrders && isSubscriptionActive(cafe);

  if (placedOrderNumber) {
    return (
      <div className="min-h-screen bg-[#FAF5EE] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E8DED1] rounded-3xl p-8 max-w-md w-full text-center shadow-sm">
          <div className="w-12 h-12 rounded-full bg-[#EAF3EE] text-[#1F5C41] mx-auto flex items-center justify-center">
            <Check className="w-6 h-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[#2B1810]">Order sent!</h1>
          <p className="mt-1 text-sm text-[#6B574A]">
            Your order{' '}
            <span className="font-mono font-bold text-[#2B1810]">#{placedOrderNumber}</span> has
            been sent directly to {cafe.name}.
          </p>
          <p className="mt-3 text-xs text-[#7A6658]">Pay at the counter or on delivery.</p>
          <button
            type="button"
            onClick={() => setPlacedOrderNumber(null)}
            className="mt-6 px-5 min-h-[44px] rounded-xl bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3A2217]"
          >
            Place another order
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF5EE] text-[#241610]">
      {/* Standalone customer website header */}
      <header className="bg-white border-b border-[#E8DED1]">
        <div className="max-w-5xl mx-auto px-5 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#2B1810]">{cafe.name}</h1>
            <p className="text-sm text-[#6B574A]">{cafe.tagline}</p>
            {cafe.address && <p className="text-xs text-[#7A6658] mt-0.5">{cafe.address}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {initialTable && (
              <span className="px-2.5 py-1 rounded-full bg-[#FBEFE5] text-[#8F420F] text-xs font-semibold">
                {initialTable}
              </span>
            )}
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                accepting ? 'bg-[#EAF3EE] text-[#1F5C41]' : 'bg-red-50 text-red-700'
              }`}
            >
              {accepting ? 'Open for orders' : 'Currently closed'}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-6 space-y-6">
        {/* Visual mood strip */}
        <div className="grid grid-cols-2 gap-3 h-36 sm:h-48">
          <div className="rounded-2xl overflow-hidden bg-[#EADFD5] border border-[#E8DED1]">
            <img
              src={COFFEE_IMAGE_URL}
              alt="Fresh espresso and cold brew coffee"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="rounded-2xl overflow-hidden bg-[#EADFD5] border border-[#E8DED1]">
            <img
              src={FOOD_IMAGE_URL}
              alt="Fresh cafe bites and bakery items"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Menu column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 border transition-colors ${
                    category === cat
                      ? 'bg-[#2B1810] text-white border-[#2B1810]'
                      : 'bg-white text-[#5A473C] border-[#E8DED1]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {visibleMenu.length === 0 ? (
              <div className="bg-white border border-[#E8DED1] rounded-2xl p-8 text-center text-sm text-[#7A6658]">
                Menu is being updated. Please check back shortly.
              </div>
            ) : (
              <div className="bg-white border border-[#E8DED1] rounded-2xl divide-y divide-[#F1E9DF] shadow-sm overflow-hidden">
                {visibleMenu.map((item) => {
                  const qty = cart[item.id] || 0;
                  return (
                    <div key={item.id} className="p-4 flex items-center justify-between gap-3">
                      <img
                        src={getMenuPhoto(item)}
                        alt={item.name}
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-[#E8DED1]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                              item.isVeg ? 'border-[#1F5C41]' : 'border-red-700'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                item.isVeg ? 'bg-[#1F5C41]' : 'bg-red-700'
                              }`}
                            />
                          </span>
                          <p className="text-[11px] text-[#7A6658] truncate">{item.category}</p>
                        </div>
                        <p className="font-semibold text-[#2B1810] text-sm truncate">{item.name}</p>
                        {item.description && (
                          <p className="text-xs text-[#7A6658] mt-0.5 line-clamp-1">
                            {item.description}
                          </p>
                        )}
                        <p className="mt-1 font-mono text-sm font-bold text-[#2B1810] tabular-nums">
                          {formatINR(item.price)}
                        </p>
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={!accepting}
                          onClick={() => adjustQty(item.id, 1)}
                          className="px-4 min-h-[38px] rounded-xl bg-[#2B1810] text-white text-xs font-semibold hover:bg-[#3A2217] disabled:opacity-40 shrink-0"
                        >
                          Add
                        </button>
                      ) : (
                        <div className="flex items-center gap-1 bg-[#FAF5EE] border border-[#E8DED1] rounded-xl p-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Remove one ${item.name}`}
                            onClick={() => adjustQty(item.id, -1)}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-white text-[#2B1810]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold text-[#2B1810] tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add one ${item.name}`}
                            onClick={() => adjustQty(item.id, 1)}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-white text-[#2B1810]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Checkout column */}
          <form
            onSubmit={(e) => void handlePlaceOrder(e)}
            className="lg:col-span-5 bg-white border border-[#E8DED1] rounded-2xl p-5 space-y-4 shadow-sm lg:sticky lg:top-6"
          >
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#C8641F]" />
              <h2 className="font-display text-base font-bold text-[#2B1810]">Your order</h2>
            </div>

            {cartItems.length === 0 ? (
              <p className="text-xs text-[#7A6658] py-4 text-center">
                Add items from the menu to start ordering.
              </p>
            ) : (
              <div className="space-y-1.5 text-xs border-b border-[#F1E9DF] pb-3">
                {cartItems.map((i) => (
                  <div key={i.itemId || i.name} className="flex justify-between tabular-nums">
                    <span className="text-[#2B1810]">
                      {i.qty}× {i.name}
                    </span>
                    <span className="font-mono font-semibold text-[#2B1810]">
                      {formatINR(roundMoney(i.qty * i.price))}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[#F1E9DF] flex justify-between text-[#6B574A] tabular-nums">
                  <span>Subtotal</span>
                  <span>{formatINR(subtotal)}</span>
                </div>
                {gstRate > 0 && (
                  <div className="flex justify-between text-[#6B574A] tabular-nums">
                    <span>GST ({gstRate}%)</span>
                    <span>{formatINR(gstAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-[#2B1810] pt-1 tabular-nums">
                  <span>Total</span>
                  <span>{formatINR(total)}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1 p-1 bg-[#FAF5EE] border border-[#E8DED1] rounded-xl">
              {(['dine_in', 'takeaway', 'delivery'] as OrderType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setOrderType(t)}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    orderType === t ? 'bg-[#2B1810] text-white shadow-sm' : 'text-[#5A473C]'
                  }`}
                >
                  {t === 'dine_in' ? 'Dine-In' : t === 'takeaway' ? 'Takeaway' : 'Delivery'}
                </button>
              ))}
            </div>

            <input
              type="text"
              required
              maxLength={80}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Your name *"
              className="w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 text-sm text-[#2B1810]"
            />
            <input
              type="tel"
              maxLength={24}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone number"
              className="w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 text-sm text-[#2B1810]"
            />
            <input
              type="text"
              maxLength={40}
              value={tableOrRef}
              onChange={(e) => setTableOrRef(e.target.value)}
              placeholder={
                orderType === 'dine_in'
                  ? 'Table number (e.g. Table 04)'
                  : orderType === 'delivery'
                  ? 'Address / Flat No.'
                  : 'Pickup time note'
              }
              className="w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 text-sm text-[#2B1810]"
            />
            <input
              type="text"
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any special cooking instructions?"
              className="w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 text-sm text-[#2B1810]"
            />

            {error && <p className="text-xs text-red-700">{error}</p>}

            <button
              type="submit"
              disabled={!accepting || cartItems.length === 0 || placing}
              className="w-full min-h-[48px] rounded-xl bg-[#C8641F] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50"
            >
              {placing ? 'Sending order...' : `Place Order · ${formatINR(total)}`}
            </button>
          </form>
        </div>
      </main>

      <footer className="py-6 text-center text-[11px] text-[#8C786A] flex items-center justify-center gap-1.5">
        <Coffee className="w-3.5 h-3.5 text-[#C8641F]" />
        <span>Orders sync live with {APP_NAME} counter POS</span>
      </footer>
    </div>
  );
};
