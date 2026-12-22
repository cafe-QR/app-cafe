import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { Minus, Plus, Search, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Cafe, InventoryItem } from '../types';

interface Props {
  cafe: Cafe;
  inventory: InventoryItem[];
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

const STARTER_STOCK = [
  { name: 'Espresso Coffee Beans', unit: 'kg', stock: 8, minStock: 3, costPerUnit: 850 },
  { name: 'Full Cream Milk', unit: 'L', stock: 18, minStock: 8, costPerUnit: 68 },
  { name: 'Mozzarella Cheese', unit: 'kg', stock: 4, minStock: 2, costPerUnit: 460 },
  { name: 'Pizza Bases (8-inch)', unit: 'pcs', stock: 24, minStock: 10, costPerUnit: 22 },
  { name: 'Burger Buns', unit: 'pcs', stock: 12, minStock: 15, costPerUnit: 12 },
  { name: 'Takeaway Paper Cups', unit: 'pcs', stock: 140, minStock: 50, costPerUnit: 4 },
];

export const InventoryView: React.FC<Props> = ({ cafe, inventory, onNotify }) => {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [stock, setStock] = useState('10');
  const [minStock, setMinStock] = useState('5');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((i) => !q || i.name.toLowerCase().includes(q));
  }, [inventory, search]);

  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    inventory.forEach((i) => {
      if (i.stock <= 0) out++;
      else if (i.stock <= i.minStock) low++;
    });
    return { total: inventory.length, low, out };
  }, [inventory]);

  const handleLoadStarter = async () => {
    setSaving(true);
    try {
      const batch = writeBatch(db);
      STARTER_STOCK.forEach((item, idx) => {
        batch.set(doc(db, 'cafes', cafe.id, 'inventory', `inv-${idx + 1}`), {
          ownerId: cafe.ownerId,
          ...item,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      onNotify('Starter inventory loaded', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/inventory`);
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const id = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    try {
      await setDoc(doc(db, 'cafes', cafe.id, 'inventory', id), {
        ownerId: cafe.ownerId,
        name: name.trim().slice(0, 80),
        unit: unit.trim().slice(0, 24) || 'pcs',
        stock: Math.max(0, Number(stock) || 0),
        minStock: Math.max(0, Number(minStock) || 0),
        updatedAt: serverTimestamp(),
      });
      setName('');
      onNotify(`Added ${name.trim()} to inventory`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cafes/${cafe.id}/inventory/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const adjustStock = async (item: InventoryItem, delta: number) => {
    const next = Math.max(0, Math.round((item.stock + delta) * 100) / 100);
    try {
      await updateDoc(doc(db, 'cafes', cafe.id, 'inventory', item.id), {
        ownerId: cafe.ownerId,
        name: item.name,
        unit: item.unit,
        stock: next,
        minStock: item.minStock,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cafes/${cafe.id}/inventory/${item.id}`);
    }
  };

  const handleDelete = async (item: InventoryItem) => {
    try {
      await deleteDoc(doc(db, 'cafes', cafe.id, 'inventory', item.id));
      onNotify(`Deleted ${item.name}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cafes/${cafe.id}/inventory/${item.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#241610]">Inventory</h1>
          <p className="text-sm text-[#6E584B] mt-1">
            Track kitchen ingredients, packaging, and low-stock alerts.
          </p>
        </div>
        {inventory.length === 0 && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleLoadStarter()}
            className="px-4 min-h-[42px] rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] whitespace-nowrap"
          >
            Load Starter Stock
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-3 sm:p-4 shadow-sm">
          <p className="text-[11px] sm:text-xs text-[#6E584B] truncate">Total items</p>
          <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#241610] tabular-nums">{counts.total}</p>
        </div>
        <div className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-3 sm:p-4 shadow-sm">
          <p className="text-[11px] sm:text-xs text-[#6E584B] truncate">Low stock</p>
          <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-amber-700 tabular-nums">{counts.low}</p>
        </div>
        <div className="min-w-0 bg-white border border-[#E8DDD0] rounded-2xl p-3 sm:p-4 shadow-sm">
          <p className="text-[11px] sm:text-xs text-[#6E584B] truncate">Out of stock</p>
          <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-red-700 tabular-nums">{counts.out}</p>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleAdd(e)}
        className="bg-white border border-[#E8DDD0] rounded-2xl p-5 grid sm:grid-cols-12 gap-3 items-end shadow-sm"
      >
        <div className="sm:col-span-4">
          <label htmlFor="inv-name" className="block text-xs font-medium text-[#6E584B]">Ingredient / Supply</label>
          <input
            id="inv-name"
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Oat Milk"
            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#E8DDD0] px-3 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="inv-unit" className="block text-xs font-medium text-[#6E584B]">Unit</label>
          <input
            id="inv-unit"
            type="text"
            maxLength={24}
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="kg / L / pcs"
            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#E8DDD0] px-3 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="inv-stock" className="block text-xs font-medium text-[#6E584B]">Stock</label>
          <input
            id="inv-stock"
            type="number"
            min="0"
            step="0.5"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#E8DDD0] px-3 font-mono text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="inv-min" className="block text-xs font-medium text-[#6E584B]">Alert at</label>
          <input
            id="inv-min"
            type="number"
            min="0"
            step="0.5"
            value={minStock}
            onChange={(e) => setMinStock(e.target.value)}
            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#E8DDD0] px-3 font-mono text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3D2418]"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E8DDD0] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-[#EFE6DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[#241610]">Current stock</h2>
          <div className="relative w-full sm:w-52">
            <Search className="w-4 h-4 text-[#8C7567] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter items..."
              className="w-full min-h-[36px] pl-9 pr-3 rounded-xl border border-[#E8DDD0] text-xs"
            />
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="px-5 py-10 text-sm text-[#6E584B] text-center">
            No stock items yet. Add one above or load the starter stock list.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EFE6DA] text-left text-xs font-medium text-[#6E584B] bg-[#FCF9F5]">
                  <th className="px-5 py-3">Item</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Quantity</th>
                  <th className="px-5 py-3 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE2]">
                {visible.map((item) => {
                  const status =
                    item.stock <= 0 ? 'out' : item.stock <= item.minStock ? 'low' : 'ok';
                  return (
                    <tr key={item.id}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-[#241610]">{item.name}</p>
                        <p className="text-xs text-[#6E584B]">Alert below {item.minStock} {item.unit}</p>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                            status === 'ok'
                              ? 'bg-emerald-50 text-emerald-800'
                              : status === 'low'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {status === 'ok' ? 'In Stock' : status === 'low' ? 'Low Stock' : 'Out of Stock'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name}`}
                            onClick={() => void adjustStock(item, -1)}
                            className="w-8 h-8 rounded-lg border border-[#E8DDD0] flex items-center justify-center hover:bg-[#FAF5EE]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[68px] text-center font-mono text-sm font-bold text-[#241610] tabular-nums">
                            {item.stock} {item.unit}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.name}`}
                            onClick={() => void adjustStock(item, 1)}
                            className="w-8 h-8 rounded-lg border border-[#E8DDD0] flex items-center justify-center hover:bg-[#FAF5EE]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void adjustStock(item, 5)}
                            className="px-2 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-semibold"
                          >
                            +5
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => void handleDelete(item)}
                          className="p-2 rounded-lg text-[#9A8476] hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
