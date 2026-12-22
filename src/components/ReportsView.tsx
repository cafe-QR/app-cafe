import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import {
  Cafe,
  CafeOrder,
  formatDateTime,
  formatINR,
  roundMoney,
  sanitizeCsvCell,
} from '../types';

interface Props {
  cafe: Cafe;
  orders: CafeOrder[];
}

type RangeId = 'today' | '7d' | '30d' | 'all';

export const ReportsView: React.FC<Props> = ({ cafe, orders }) => {
  const [range, setRange] = useState<RangeId>('7d');

  const scopedOrders = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      const ms = o.createdAt?.toMillis?.() ?? now;
      if (range === 'today') return ms >= startOfToday.getTime();
      if (range === '7d') return ms >= now - 7 * 24 * 60 * 60 * 1000;
      if (range === '30d') return ms >= now - 30 * 24 * 60 * 60 * 1000;
      return true;
    });
  }, [orders, range]);

  const stats = useMemo(() => {
    const revenue = roundMoney(scopedOrders.reduce((s, o) => s + o.total, 0));
    const gstTotal = roundMoney(scopedOrders.reduce((s, o) => s + o.gstAmount, 0));
    const discounts = roundMoney(scopedOrders.reduce((s, o) => s + o.discount, 0));
    const count = scopedOrders.length;
    const avg = count > 0 ? roundMoney(revenue / count) : 0;

    const websiteOrders = scopedOrders.filter((o) => o.source === 'website');
    const posOrders = scopedOrders.filter((o) => o.source === 'pos');

    const byPayment: Record<string, number> = { upi: 0, cash: 0, card: 0, pending: 0 };
    scopedOrders.forEach((o) => {
      byPayment[o.paymentMode] = roundMoney((byPayment[o.paymentMode] || 0) + o.total);
    });

    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
    scopedOrders.forEach((o) => {
      o.items.forEach((item) => {
        const cur = itemMap.get(item.name) || { name: item.name, qty: 0, revenue: 0 };
        cur.qty += item.qty;
        cur.revenue = roundMoney(cur.revenue + item.qty * item.price);
        itemMap.set(item.name, cur);
      });
    });
    const topItems = Array.from(itemMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    const dayMap = new Map<string, number>();
    scopedOrders.forEach((o) => {
      const d = o.createdAt?.toDate?.() ?? new Date();
      const key = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      dayMap.set(key, roundMoney((dayMap.get(key) || 0) + o.total));
    });
    const dailyData = Array.from(dayMap.entries())
      .map(([day, total]) => ({ day, total }))
      .reverse();

    const cgst = roundMoney(gstTotal / 2);
    const sgst = roundMoney(gstTotal - cgst);

    return {
      revenue,
      gstTotal,
      cgst,
      sgst,
      discounts,
      count,
      avg,
      websiteCount: websiteOrders.length,
      websiteRev: roundMoney(websiteOrders.reduce((s, o) => s + o.total, 0)),
      posCount: posOrders.length,
      posRev: roundMoney(posOrders.reduce((s, o) => s + o.total, 0)),
      byPayment,
      topItems,
      dailyData,
    };
  }, [scopedOrders]);

  const handleExportCsv = () => {
    const header = [
      'Order #', 'Date', 'Source', 'Type', 'Customer', 'Status',
      'Payment Mode', 'Payment Status', 'Subtotal', 'Discount', 'GST', 'Total',
    ];
    const rows = scopedOrders.map((o) => [
      o.orderNumber, formatDateTime(o.createdAt), o.source, o.orderType,
      o.customerName, o.status, o.paymentMode, o.paymentStatus,
      o.subtotal.toFixed(2), o.discount.toFixed(2), o.gstAmount.toFixed(2), o.total.toFixed(2),
    ]);
    const csv = [header, ...rows].map((line) => line.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${cafe.id}-cafeqr-sales-${range}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#241610]">Reports</h1>
          <p className="text-sm text-[#6E584B] mt-1">
            Daily sales, GST tax totals, payment breakdown, and top sellers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#EFE6DA] rounded-xl">
            {([
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 days' },
              { id: '30d', label: '30 days' },
              { id: 'all', label: 'All' },
            ] as { id: RangeId; label: string }[]).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRange(tab.id)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  range === tab.id ? 'bg-[#2B1810] text-white shadow-sm' : 'text-[#6E584B] hover:text-[#241610]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={scopedOrders.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl border border-[#E8DDD0] bg-white text-xs font-semibold text-[#241610] hover:bg-[#FAF5EE] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-[#6E584B] truncate">Total sales</p>
          <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#241610] tabular-nums truncate">
            {formatINR(stats.revenue)}
          </p>
        </div>
        <div className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-[#6E584B] truncate">Orders</p>
          <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#241610] tabular-nums truncate">
            {stats.count}
          </p>
        </div>
        <div className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-[#6E584B] truncate">Average bill</p>
          <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#241610] tabular-nums truncate">
            {formatINR(stats.avg)}
          </p>
        </div>
        <div className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-[#6E584B] truncate">Website QR orders</p>
          <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-[var(--accent-text)] tabular-nums truncate">
            {stats.websiteCount}
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-[#6E584B] tabular-nums truncate">
            {formatINR(stats.websiteRev)}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E8DDD0] rounded-2xl p-5 shadow-sm">
          <h2 className="font-display text-base font-bold text-[#241610]">Revenue trend</h2>
          {stats.dailyData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[#6E584B]">
              No sales data in this period yet.
            </div>
          ) : (
            <div className="h-64 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE6DA" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#6E584B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#6E584B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    formatter={(value: unknown) => [formatINR(Number(value) || 0), 'Sales']}
                    contentStyle={{ borderRadius: '12px', borderColor: '#E8DDD0', fontSize: '12px' }}
                  />
                  <Bar dataKey="total" fill="#2B1810" radius={[8, 8, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E8DDD0] rounded-2xl p-5 shadow-sm space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#241610]">Payment modes</h2>
            <dl className="mt-3 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between"><dt className="text-[#6E584B]">UPI</dt><dd className="font-mono font-semibold text-[#241610]">{formatINR(stats.byPayment.upi || 0)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#6E584B]">Cash</dt><dd className="font-mono font-semibold text-[#241610]">{formatINR(stats.byPayment.cash || 0)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#6E584B]">Card</dt><dd className="font-mono font-semibold text-[#241610]">{formatINR(stats.byPayment.card || 0)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#6E584B]">Pending</dt><dd className="font-mono font-semibold text-amber-700">{formatINR(stats.byPayment.pending || 0)}</dd></div>
            </dl>
          </div>
          <div className="pt-4 border-t border-[#F3ECE2]">
            <h2 className="font-display text-base font-bold text-[#241610]">Tax &amp; channels</h2>
            <dl className="mt-3 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between"><dt className="text-[#6E584B]">CGST</dt><dd className="font-mono text-[#241610]">{formatINR(stats.cgst)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#6E584B]">SGST</dt><dd className="font-mono text-[#241610]">{formatINR(stats.sgst)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#6E584B]">Discounts</dt><dd className="font-mono text-[#241610]">{formatINR(stats.discounts)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#6E584B]">POS / Website</dt><dd className="font-mono text-[#241610]">{stats.posCount} / {stats.websiteCount}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E8DDD0] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[#EFE6DA]">
          <h2 className="font-display text-base font-bold text-[#241610]">Top selling items</h2>
        </div>
        {stats.topItems.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#6E584B] text-center">No item sales in this period yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EFE6DA] text-left text-xs font-medium text-[#6E584B] bg-[#FCF9F5]">
                  <th className="px-5 py-3">Item</th>
                  <th className="px-5 py-3 text-right">Qty Sold</th>
                  <th className="px-5 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE2]">
                {stats.topItems.map((item) => (
                  <tr key={item.name}>
                    <td className="px-5 py-3 font-semibold text-[#241610]">{item.name}</td>
                    <td className="px-5 py-3 text-right font-mono text-[#6E584B] tabular-nums">{item.qty}</td>
                    <td className="px-5 py-3 text-right font-mono font-bold text-[#241610] tabular-nums">{formatINR(item.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
