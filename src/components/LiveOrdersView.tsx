import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Printer, Search, Volume2, VolumeX } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Cafe,
  CafeOrder,
  formatINR,
  formatTimeAgo,
  getSafeOrderTypeLabel,
  getSafeStatusLabel,
  OrderStatus,
  PaymentMode,
} from '../types';
import { PrintMode } from './ThermalPrintModal';

interface Props {
  cafe: Cafe;
  orders: CafeOrder[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenPrint: (order: CafeOrder, mode: PrintMode) => void;
  onOpenQuickPOS: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

const FILTER_TABS: { id: 'all' | OrderStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'completed', label: 'Completed' },
];

export const LiveOrdersView: React.FC<Props> = ({
  cafe,
  orders,
  soundEnabled,
  onToggleSound,
  onOpenPrint,
  onOpenQuickPOS,
  onNotify,
}) => {
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'website' | 'pos'>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payModeByOrder, setPayModeByOrder] = useState<Record<string, PaymentMode>>({});

  const counts = useMemo(() => {
    return {
      newCount: orders.filter((o) => o.status === 'new').length,
      prepCount: orders.filter((o) => o.status === 'preparing').length,
      readyCount: orders.filter((o) => o.status === 'ready').length,
      websiteCount: orders.filter((o) => o.source === 'website').length,
    };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== 'all' && o.status !== filter) return false;
      if (sourceFilter !== 'all' && o.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        String(o.orderNumber).includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.tableOrRef.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, sourceFilter, search]);

  const updateOrderStatus = async (order: CafeOrder, nextStatus: OrderStatus) => {
    setBusyId(order.id);
    const path = `cafes/${cafe.id}/orders/${order.id}`;
    try {
      if (nextStatus === 'completed') {
        const mode =
          payModeByOrder[order.id] ||
          (order.paymentMode === 'pending' ? 'upi' : order.paymentMode);
        await updateDoc(doc(db, 'cafes', cafe.id, 'orders', order.id), {
          status: 'completed',
          paymentMode: mode,
          paymentStatus: 'paid',
          updatedAt: serverTimestamp(),
        });
        onNotify(`Order #${order.orderNumber} completed (${mode.toUpperCase()})`, 'success');
      } else {
        await updateDoc(doc(db, 'cafes', cafe.id, 'orders', order.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        onNotify(`Order #${order.orderNumber} marked ${getSafeStatusLabel(nextStatus)}`, 'info');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#241610]">Orders</h1>
          <p className="text-sm text-[#6E584B] mt-1 tabular-nums">
            {counts.newCount} new · {counts.prepCount} preparing · {counts.readyCount} ready · {counts.websiteCount} from website
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center gap-2 px-3 min-h-[40px] rounded-xl border border-[#E8DDD0] bg-white text-xs font-semibold text-[#241610] hover:bg-[#FAF5EE] whitespace-nowrap"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-700" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#9A8476]" />
            )}
            <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickPOS}
            className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] whitespace-nowrap"
          >
            <span>+ New Order</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-[#EFE6DA] rounded-xl overflow-x-auto no-scrollbar">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id ? 'bg-[#2B1810] text-white shadow-sm' : 'text-[#6E584B] hover:text-[#241610]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
          <select
            aria-label="Filter by order source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'website' | 'pos')}
            className="min-h-[40px] rounded-xl border border-[#E8DDD0] bg-white px-3 text-xs font-semibold text-[#241610]"
          >
            <option value="all">All sources</option>
            <option value="website">Website only</option>
            <option value="pos">Counter POS</option>
          </select>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-[#8C7567] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search # or guest..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-[#E8DDD0] bg-white text-xs text-[#241610]"
            />
          </div>
        </div>
      </div>

      {/* Orders Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E8DDD0] rounded-2xl p-10 text-center shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#241610]">
            {orders.length === 0 ? 'No orders yet' : 'No matching orders'}
          </h2>
          <p className="mt-1.5 text-sm text-[#6E584B] max-w-md mx-auto">
            {orders.length === 0
              ? 'Counter POS orders and website QR orders will appear here live with sound alerts.'
              : 'Try changing the status filter or search query.'}
          </p>
          {orders.length === 0 && (
            <button
              type="button"
              onClick={onOpenQuickPOS}
              className="mt-5 px-5 min-h-[44px] rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:bg-[var(--accent-hover)]"
            >
              Punch First Order
            </button>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((order) => {
            const isTerminal = order.status === 'completed' || order.status === 'cancelled';
            const badgeClass =
              order.status === 'new'
                ? 'bg-amber-50 text-amber-800'
                : order.status === 'preparing'
                ? 'bg-blue-50 text-blue-800'
                : order.status === 'ready'
                ? 'bg-emerald-50 text-emerald-800'
                : order.status === 'cancelled'
                ? 'bg-red-50 text-red-700'
                : 'bg-[#F3ECE2] text-[#6E584B]';

            return (
              <article
                key={order.id}
                className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-4 hover:shadow-md transition-shadow overflow-hidden"
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-base font-bold text-[#241610] tabular-nums">
                          #{order.orderNumber}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}>
                          {getSafeStatusLabel(order.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#6E584B] break-words">
                        {order.source === 'website' ? 'Website QR' : 'Counter POS'} · {getSafeOrderTypeLabel(order.orderType)}
                        {order.tableOrRef ? ` · ${order.tableOrRef}` : ''} · {formatTimeAgo(order.createdAt)}
                      </p>
                    </div>
                    <p className="font-mono text-base font-bold text-[#241610] tabular-nums shrink-0">
                      {formatINR(order.total)}
                    </p>
                  </div>

                  <p className="mt-2.5 text-sm font-semibold text-[#241610] break-words">
                    {order.customerName}
                    {order.customerPhone ? (
                      <span className="font-normal text-[#6E584B]"> · {order.customerPhone}</span>
                    ) : null}
                  </p>

                  <ul className="mt-3 pt-3 border-t border-[#F3ECE2] space-y-1.5 text-sm text-[#241610]">
                    {order.items.map((item, i) => (
                      <li key={`${item.name}-${i}`} className="flex items-start justify-between gap-3">
                        <span className="min-w-0 break-words">
                          <span className="font-mono text-xs font-bold text-[var(--accent-text)] mr-1.5 tabular-nums">
                            {item.qty}×
                          </span>
                          <span>{item.name}</span>
                        </span>
                        <span className="font-mono text-xs text-[#6E584B] tabular-nums shrink-0">
                          {formatINR(item.price * item.qty)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.notes && (
                    <p className="mt-2.5 text-xs text-[#6E584B] bg-[#FAF5EE] rounded-lg px-3 py-2 border border-[#EFE6DA] break-words">
                      Note: {order.notes}
                    </p>
                  )}

                  <p className="mt-2.5 text-[11px] text-[#8C7567] tabular-nums break-words">
                    {order.kotPrinted ? 'KOT printed' : 'KOT pending'} ·{' '}
                    {order.billPrinted ? 'Bill printed' : 'Bill pending'} ·{' '}
                    {order.paymentStatus === 'paid'
                      ? `Paid (${order.paymentMode.toUpperCase()})`
                      : 'Payment due'}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#F3ECE2] space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPrint(order, 'kot')}
                      className="min-w-0 inline-flex items-center justify-center gap-1.5 px-2 min-h-[38px] rounded-xl border border-[#E8DDD0] bg-white text-xs font-semibold text-[#241610] hover:bg-[#FAF5EE]"
                    >
                      <Printer className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{order.kotPrinted ? 'Reprint KOT' : 'KOT Print'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPrint(order, 'bill')}
                      className="min-w-0 inline-flex items-center justify-center gap-1.5 px-2 min-h-[38px] rounded-xl border border-[#E8DDD0] bg-white text-xs font-semibold text-[#241610] hover:bg-[#FAF5EE]"
                    >
                      <Printer className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{order.billPrinted ? 'Reprint Bill' : 'Print Bill'}</span>
                    </button>
                  </div>

                  {!isTerminal && (
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
                      {order.status === 'new' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void updateOrderStatus(order, 'preparing')}
                            className="flex-1 min-h-[40px] rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-60"
                          >
                            Accept &amp; Prepare
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void updateOrderStatus(order, 'cancelled')}
                            className="px-3 min-h-[40px] rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {order.status === 'preparing' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => void updateOrderStatus(order, 'ready')}
                          className="flex-1 min-h-[40px] rounded-xl bg-[#2B1810] text-white text-xs font-semibold hover:bg-[#3D2418] disabled:opacity-60"
                        >
                          Mark Ready
                        </button>
                      )}

                      {order.status === 'ready' && (
                        <>
                          <select
                            aria-label="Payment method"
                            value={
                              payModeByOrder[order.id] ||
                              (order.paymentMode === 'pending' ? 'upi' : order.paymentMode)
                            }
                            onChange={(e) =>
                              setPayModeByOrder((prev) => ({
                                ...prev,
                                [order.id]: e.target.value as PaymentMode,
                              }))
                            }
                            className="min-h-[40px] rounded-xl border border-[#E8DDD0] bg-white px-2.5 text-xs font-semibold text-[#241610]"
                          >
                            <option value="upi">UPI</option>
                            <option value="cash">Cash</option>
                            <option value="card">Card</option>
                          </select>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void updateOrderStatus(order, 'completed')}
                            className="flex-1 min-h-[40px] rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60"
                          >
                            Complete &amp; Paid
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
