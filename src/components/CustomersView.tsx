import React, { useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { CafeOrder, formatDateShort, formatINR, roundMoney } from '../types';

interface Props {
  orders: CafeOrder[];
}

interface CustomerRow {
  key: string;
  name: string;
  phone: string;
  orderCount: number;
  totalSpent: number;
  lastVisitMs: number;
  lastOrder: CafeOrder;
  channels: Set<string>;
}

export const CustomersView: React.FC<Props> = ({ orders }) => {
  const [search, setSearch] = useState('');

  const customers = useMemo(() => {
    const map = new Map<string, CustomerRow>();
    orders.forEach((o) => {
      if (o.status === 'cancelled') return;
      const cleanName = o.customerName.trim() || 'Walk-in Customer';
      const cleanPhone = o.customerPhone.trim();
      const key = cleanPhone ? `ph:${cleanPhone}` : `nm:${cleanName.toLowerCase()}`;
      const existing = map.get(key);
      const ms = o.createdAt?.toMillis?.() ?? 0;
      if (!existing) {
        map.set(key, {
          key,
          name: cleanName,
          phone: cleanPhone,
          orderCount: 1,
          totalSpent: o.total,
          lastVisitMs: ms,
          lastOrder: o,
          channels: new Set([o.source]),
        });
      } else {
        existing.orderCount += 1;
        existing.totalSpent = roundMoney(existing.totalSpent + o.total);
        existing.channels.add(o.source);
        if (ms > existing.lastVisitMs) {
          existing.lastVisitMs = ms;
          existing.lastOrder = o;
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const repeatCount = customers.filter((c) => c.orderCount > 1).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#241610]">Customers</h1>
          <p className="text-sm text-[#6E584B] mt-1 tabular-nums">
            Automatically built from your counter and synced website orders · {repeatCount} repeat guests
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#8C7567] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or phone..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#E8DDD0] bg-white text-sm"
          />
        </div>
      </div>

      <div className="bg-white border border-[#E8DDD0] rounded-2xl overflow-hidden shadow-sm">
        {visible.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <Users className="w-8 h-8 text-[#D6C7B7] mx-auto" />
            <p className="mt-2 text-sm font-medium text-[#241610]">No customers yet</p>
            <p className="mt-1 text-xs text-[#6E584B]">
              Add a guest name or phone number on counter orders or receive website orders to build your guest list.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EFE6DA] text-left text-xs font-medium text-[#6E584B] bg-[#FCF9F5]">
                  <th className="px-5 py-3">Guest</th>
                  <th className="px-5 py-3">Source</th>
                  <th className="px-5 py-3 text-right">Orders</th>
                  <th className="px-5 py-3 text-right">Total Spend</th>
                  <th className="px-5 py-3 text-right">Last Visit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE2]">
                {visible.map((c) => (
                  <tr key={c.key} className="hover:bg-[#FCF9F5] transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#241610]">{c.name}</p>
                      <p className="text-xs font-mono text-[#6E584B]">{c.phone || 'No phone recorded'}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#6E584B] whitespace-nowrap">
                      {Array.from(c.channels)
                        .map((s) => (s === 'website' ? 'Website' : 'POS'))
                        .join(' · ')}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[#241610] tabular-nums">
                      {c.orderCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-[#241610] tabular-nums">
                      {formatINR(c.totalSpent)}
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-[#6E584B] tabular-nums whitespace-nowrap">
                      {formatDateShort(c.lastOrder.createdAt)}
                    </td>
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
