import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { Armchair, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Cafe, CafeOrder, CafeTable, formatINR } from '../types';

interface Props {
  cafe: Cafe;
  tables: CafeTable[];
  orders: CafeOrder[];
  selectedTableLabel: string;
  onSelectForOrder: (label: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

const DEFAULT_TABLES = [
  { label: 'Table 01', seats: 4, zone: 'Indoor' },
  { label: 'Table 02', seats: 2, zone: 'Window' },
  { label: 'Table 03', seats: 6, zone: 'Family' },
  { label: 'Table 04', seats: 4, zone: 'Indoor' },
  { label: 'Table 05', seats: 2, zone: 'Window' },
  { label: 'Table 06', seats: 4, zone: 'Outdoor' },
  { label: 'Table 07', seats: 6, zone: 'Outdoor' },
  { label: 'Table 08', seats: 4, zone: 'Indoor' },
];

export const TablesView: React.FC<Props> = ({
  cafe,
  tables,
  orders,
  selectedTableLabel,
  onSelectForOrder,
  onNotify,
}) => {
  const [label, setLabel] = useState('');
  const [seats, setSeats] = useState('4');
  const [zone, setZone] = useState('Indoor');
  const [saving, setSaving] = useState(false);

  const activeOrderByTable = useMemo(() => {
    const map = new Map<string, CafeOrder>();
    orders.forEach((o) => {
      if (o.orderType === 'dine_in' && o.status !== 'completed' && o.status !== 'cancelled') {
        const key = o.tableOrRef.toLowerCase().trim();
        if (!map.has(key)) map.set(key, o);
      }
    });
    return map;
  }, [orders]);

  const handleLoadDefaults = async () => {
    setSaving(true);
    try {
      const batch = writeBatch(db);
      DEFAULT_TABLES.forEach((t, idx) => {
        const ref = doc(db, 'cafes', cafe.id, 'tables', `tbl-${idx + 1}`);
        batch.set(ref, {
          ownerId: cafe.ownerId,
          ...t,
          status: 'available',
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      onNotify('Loaded 8 default cafe tables', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/tables`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setSaving(true);
    const id = `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    try {
      await setDoc(doc(db, 'cafes', cafe.id, 'tables', id), {
        ownerId: cafe.ownerId,
        label: label.trim().slice(0, 32),
        seats: Math.max(1, Math.min(30, Number(seats) || 4)),
        zone: zone.trim().slice(0, 24) || 'Indoor',
        status: 'available',
        updatedAt: serverTimestamp(),
      });
      setLabel('');
      onNotify(`Added ${label.trim()}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cafes/${cafe.id}/tables/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const cycleStatus = async (tbl: CafeTable) => {
    const next: CafeTable['status'] =
      tbl.status === 'available' ? 'occupied' : tbl.status === 'occupied' ? 'reserved' : 'available';
    try {
      await updateDoc(doc(db, 'cafes', cafe.id, 'tables', tbl.id), {
        ownerId: cafe.ownerId,
        label: tbl.label,
        seats: tbl.seats,
        zone: tbl.zone || 'Indoor',
        status: next,
        updatedAt: serverTimestamp(),
      });
      onNotify(`${tbl.label} marked ${next}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cafes/${cafe.id}/tables/${tbl.id}`);
    }
  };

  const handleDelete = async (tbl: CafeTable) => {
    try {
      await deleteDoc(doc(db, 'cafes', cafe.id, 'tables', tbl.id));
      onNotify(`Removed ${tbl.label}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cafes/${cafe.id}/tables/${tbl.id}`);
    }
  };

  const stats = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    tables.forEach((t) => {
      const liveOrd = activeOrderByTable.get(t.label.toLowerCase().trim());
      if (liveOrd || t.status === 'occupied') occupied++;
      else if (t.status === 'reserved') reserved++;
      else available++;
    });
    return { available, occupied, reserved };
  }, [tables, activeOrderByTable]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#241610]">Tables</h1>
          <p className="text-sm text-[#6E584B] mt-1 tabular-nums">
            {stats.available} available · {stats.occupied} occupied · {stats.reserved} reserved
          </p>
        </div>

        {tables.length === 0 && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleLoadDefaults()}
            className="px-4 min-h-[42px] rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] whitespace-nowrap"
          >
            {saving ? 'Creating...' : 'Load 8 Default Tables'}
          </button>
        )}
      </div>

      {/* Floor Map Grid */}
      {tables.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {tables.map((tbl) => {
            const liveOrd = activeOrderByTable.get(tbl.label.toLowerCase().trim());
            const effectiveStatus = liveOrd ? 'occupied' : tbl.status;
            const selected = selectedTableLabel === tbl.label;

            return (
              <div
                key={tbl.id}
                className={`min-w-0 rounded-2xl p-4 transition-all flex flex-col justify-between gap-3 border shadow-sm ${
                  selected
                    ? 'bg-[#2B1810] text-white border-[#2B1810]'
                    : 'bg-white text-[#241610] border-[#E8DDD0] hover:shadow-md'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      selected ? 'bg-white/15 text-white' : 'bg-[#F5EDE3] text-[#6E584B]'
                    }`}
                  >
                    <Armchair className="w-5 h-5" />
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${tbl.label}`}
                    onClick={() => void handleDelete(tbl)}
                    className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                      selected ? 'text-white/60 hover:text-white' : 'text-[#A08B7D] hover:text-red-700'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold truncate" title={tbl.label}>
                    {tbl.label}
                  </h2>
                  <p className={`text-xs truncate ${selected ? 'text-[#E1CFC1]' : 'text-[#6E584B]'}`}>
                    {tbl.seats} seats · {tbl.zone || 'Indoor'}
                  </p>
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        effectiveStatus === 'available'
                          ? 'bg-emerald-500'
                          : effectiveStatus === 'occupied'
                          ? 'bg-amber-500'
                          : 'bg-blue-500'
                      }`}
                    />
                    <span className="capitalize truncate">{effectiveStatus}</span>
                  </div>
                  {liveOrd && (
                    <p
                      className={`mt-1 font-mono text-xs font-semibold tabular-nums truncate ${
                        selected ? 'text-[#FDE3CE]' : 'text-[#241610]'
                      }`}
                    >
                      Bill: {formatINR(liveOrd.total)}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void cycleStatus(tbl)}
                    className={`min-w-0 min-h-[36px] px-1.5 rounded-lg text-[11px] font-semibold border transition-colors truncate ${
                      selected
                        ? 'border-white/25 text-white hover:bg-white/10'
                        : 'border-[#E8DDD0] text-[#241610] hover:bg-[#FAF5EE]'
                    }`}
                  >
                    Status
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectForOrder(tbl.label)}
                    className="min-w-0 min-h-[36px] px-1.5 rounded-lg text-[11px] font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] truncate"
                  >
                    Order
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Table Form */}
      <form
        onSubmit={(e) => void handleAddTable(e)}
        className="bg-white border border-[#E8DDD0] rounded-2xl p-5 grid sm:grid-cols-12 gap-3 items-end shadow-sm"
      >
        <div className="sm:col-span-5">
          <label htmlFor="tbl-label" className="block text-xs font-medium text-[#6E584B]">
            Table label
          </label>
          <input
            id="tbl-label"
            type="text"
            required
            maxLength={32}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Table 09 or Patio 1"
            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#E8DDD0] px-3 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="tbl-seats" className="block text-xs font-medium text-[#6E584B]">
            Seats
          </label>
          <input
            id="tbl-seats"
            type="number"
            min="1"
            max="30"
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#E8DDD0] px-3 font-mono text-sm"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="tbl-zone" className="block text-xs font-medium text-[#6E584B]">
            Zone
          </label>
          <select
            id="tbl-zone"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#E8DDD0] bg-white px-3 text-sm"
          >
            <option value="Indoor">Indoor</option>
            <option value="Window">Window</option>
            <option value="Outdoor">Outdoor</option>
            <option value="Family">Family</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3D2418] disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>
      </form>
    </div>
  );
};
