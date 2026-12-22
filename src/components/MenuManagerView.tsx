import React, { useRef, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Cafe,
  compressMenuImage,
  formatINR,
  getMenuPhoto,
  isSafeImageUrl,
  MenuItem,
} from '../types';

interface Props {
  cafe: Cafe;
  menu: MenuItem[];
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

const CATEGORIES = ['Coffee', 'Pizza', 'Burger', 'Shakes & Cold Drinks', 'Snacks', 'Bakery', 'Desserts'];

const STARTER_ITEMS = [
  { name: 'Flat White', category: 'Coffee', price: 149, isVeg: true, description: 'Double espresso with steamed milk.' },
  { name: 'Cappuccino', category: 'Coffee', price: 159, isVeg: true, description: 'Espresso with milk foam.' },
  { name: 'Cold Coffee', category: 'Shakes & Cold Drinks', price: 179, isVeg: true, description: 'Chilled blended coffee with chocolate.' },
  { name: 'Margherita Pizza', category: 'Pizza', price: 299, isVeg: true, description: 'Tomato sauce, mozzarella, fresh basil.' },
  { name: 'Farmhouse Pizza', category: 'Pizza', price: 349, isVeg: true, description: 'Capsicum, onion, sweet corn, cheese.' },
  { name: 'Classic Veg Burger', category: 'Burger', price: 199, isVeg: true, description: 'Crispy patty, cheese, house sauce.' },
  { name: 'Peri Peri Fries', category: 'Snacks', price: 129, isVeg: true, description: 'Salted fries with peri peri spice.' },
  { name: 'Choco Lava Cake', category: 'Desserts', price: 159, isVeg: true, description: 'Warm chocolate cake with soft center.' },
];

export const MenuManagerView: React.FC<Props> = ({ cafe, menu, onNotify }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [isVeg, setIsVeg] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingStarter, setLoadingStarter] = useState(false);
  const [error, setError] = useState('');
  const addFileRef = useRef<HTMLInputElement | null>(null);

  // Edit modal state
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState(CATEGORIES[0]);
  const [editPrice, setEditPrice] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editIsVeg, setEditIsVeg] = useState(true);
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editUploading, setEditUploading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const editFileRef = useRef<HTMLInputElement | null>(null);

  const handleFilePick = async (
    file: File | undefined,
    target: 'add' | 'edit'
  ) => {
    if (!file) return;
    if (target === 'add') {
      setUploadingImg(true);
      setError('');
    } else {
      setEditUploading(true);
      setEditError('');
    }
    try {
      const compressed = await compressMenuImage(file);
      if (target === 'add') {
        setImageUrl(compressed);
      } else {
        setEditImageUrl(compressed);
      }
      onNotify('Image ready to save', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process image.';
      if (target === 'add') setError(msg);
      else setEditError(msg);
    } finally {
      if (target === 'add') {
        setUploadingImg(false);
        if (addFileRef.current) addFileRef.current.value = '';
      } else {
        setEditUploading(false);
        if (editFileRef.current) editFileRef.current.value = '';
      }
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = Number(price);
    if (!name.trim() || Number.isNaN(numPrice) || numPrice < 1 || numPrice > 50000) {
      setError('Enter a valid item name and price (₹1 to ₹50,000).');
      return;
    }
    const cleanImg = imageUrl.trim();
    if (cleanImg && !isSafeImageUrl(cleanImg)) {
      setError('Upload a JPG/PNG/WebP image or paste an https:// image link.');
      return;
    }

    setSaving(true);
    setError('');
    const id = `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    try {
      await setDoc(doc(db, 'cafes', cafe.id, 'menu', id), {
        ownerId: cafe.ownerId,
        name: name.trim().slice(0, 80),
        category: category.slice(0, 40),
        description: description.trim().slice(0, 180),
        price: numPrice,
        isVeg,
        available: true,
        imageUrl: cleanImg,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setName('');
      setPrice('');
      setDescription('');
      setImageUrl('');
      onNotify(`Added ${name.trim()}`, 'success');
    } catch (err) {
      setError('Could not save item. If using an image, try a smaller file.');
      handleFirestoreError(err, OperationType.CREATE, `cafes/${cafe.id}/menu/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (item: MenuItem) => {
    setEditing(item);
    setEditName(item.name);
    setEditCategory(CATEGORIES.includes(item.category) ? item.category : CATEGORIES[0]);
    setEditPrice(String(item.price));
    setEditDesc(item.description || '');
    setEditIsVeg(item.isVeg);
    setEditImageUrl(item.imageUrl || '');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const numPrice = Number(editPrice);
    if (!editName.trim() || Number.isNaN(numPrice) || numPrice < 1 || numPrice > 50000) {
      setEditError('Enter a valid item name and price (₹1 to ₹50,000).');
      return;
    }
    const cleanImg = editImageUrl.trim();
    if (cleanImg && !isSafeImageUrl(cleanImg)) {
      setEditError('Upload a JPG/PNG/WebP image or paste an https:// image link.');
      return;
    }

    setEditSaving(true);
    setEditError('');
    try {
      await updateDoc(doc(db, 'cafes', cafe.id, 'menu', editing.id), {
        name: editName.trim().slice(0, 80),
        category: editCategory.slice(0, 40),
        description: editDesc.trim().slice(0, 180),
        price: numPrice,
        isVeg: editIsVeg,
        imageUrl: cleanImg,
        updatedAt: serverTimestamp(),
      });
      onNotify(`Updated ${editName.trim()}`, 'success');
      setEditing(null);
    } catch (err) {
      setEditError('Could not update item. Try a smaller image or check connection.');
      handleFirestoreError(err, OperationType.UPDATE, `cafes/${cafe.id}/menu/${editing.id}`);
    } finally {
      setEditSaving(false);
    }
  };

  const handleLoadStarter = async () => {
    setLoadingStarter(true);
    try {
      const batch = writeBatch(db);
      STARTER_ITEMS.forEach((item, idx) => {
        const ref = doc(db, 'cafes', cafe.id, 'menu', `starter-${idx + 1}`);
        batch.set(ref, {
          ownerId: cafe.ownerId,
          ...item,
          available: true,
          imageUrl: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      onNotify('Loaded 8 starter items', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/menu`);
    } finally {
      setLoadingStarter(false);
    }
  };

  const toggleAvailable = async (item: MenuItem) => {
    try {
      await updateDoc(doc(db, 'cafes', cafe.id, 'menu', item.id), {
        available: !item.available,
        updatedAt: serverTimestamp(),
      });
      onNotify(`${item.name} marked ${!item.available ? 'In Stock' : 'Sold Out'}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cafes/${cafe.id}/menu/${item.id}`);
    }
  };

  const handleDelete = async (item: MenuItem) => {
    try {
      await deleteDoc(doc(db, 'cafes', cafe.id, 'menu', item.id));
      onNotify(`Removed ${item.name}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cafes/${cafe.id}/menu/${item.id}`);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#241610]">Menu</h1>
          <p className="text-sm text-[#6E584B] mt-0.5">
            Add items with photos, edit prices, or toggle stock status.
          </p>
        </div>
        {menu.length === 0 && (
          <button
            type="button"
            disabled={loadingStarter}
            onClick={() => void handleLoadStarter()}
            className="px-4 min-h-[40px] rounded-lg bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loadingStarter ? 'Loading...' : 'Load 8 starter items'}
          </button>
        )}
      </div>

      {/* Add Item Form */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="bg-white border border-[#E4D9CB] rounded-xl p-4 sm:p-5 space-y-3"
      >
        <div className="grid sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4 min-w-0">
            <label htmlFor="m-name" className="block text-xs font-medium text-[#6E584B]">Item name</label>
            <input
              id="m-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Oreo Shake"
              className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-3 min-w-0">
            <label htmlFor="m-cat" className="block text-xs font-medium text-[#6E584B]">Category</label>
            <select
              id="m-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] bg-white px-3 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 min-w-0">
            <label htmlFor="m-price" className="block text-xs font-medium text-[#6E584B]">Price (₹)</label>
            <input
              id="m-price"
              type="number"
              required
              min="1"
              max="50000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="199"
              className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 font-mono text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsVeg((v) => !v)}
              className={`px-3 min-h-[40px] rounded-lg border text-xs font-semibold whitespace-nowrap ${
                isVeg ? 'border-emerald-600 text-emerald-800 bg-emerald-50' : 'border-red-400 text-red-700 bg-red-50'
              }`}
            >
              {isVeg ? 'Veg' : 'Non-veg'}
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImg}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3D2418] disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Saving' : 'Add'}</span>
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-12 gap-3 items-center pt-1">
          <div className="sm:col-span-6 min-w-0">
            <input
              type="text"
              maxLength={180}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              className="w-full min-h-[38px] rounded-lg border border-[#DCD0C0] px-3 text-xs"
            />
          </div>

          <div className="sm:col-span-6 flex items-center gap-2 min-w-0">
            <input
              ref={addFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFilePick(e.target.files?.[0], 'add')}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingImg}
              onClick={() => addFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-[#DCD0C0] bg-[#FAF5EE] text-xs font-semibold text-[#2B1810] hover:bg-[#F1E8DB] whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{uploadingImg ? 'Processing...' : 'Upload Photo'}</span>
            </button>
            <input
              type="url"
              maxLength={2000}
              value={imageUrl.startsWith('data:') ? '' : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder={imageUrl.startsWith('data:') ? 'Uploaded photo ready' : 'or paste https:// URL'}
              className="flex-1 min-w-0 min-h-[38px] rounded-lg border border-[#DCD0C0] px-2.5 text-xs"
            />
            {imageUrl && (
              <div className="relative shrink-0">
                <img
                  src={imageUrl}
                  alt="Preview"
                  className="w-9 h-9 rounded-lg object-cover border border-[#DCD0C0]"
                />
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => setImageUrl('')}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#2B1810] text-white flex items-center justify-center"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
            {error}
          </p>
        )}
      </form>

      {/* Menu Table */}
      <div className="bg-white border border-[#E4D9CB] rounded-xl overflow-hidden">
        {menu.length === 0 ? (
          <p className="px-5 py-10 text-sm text-[#6E584B] text-center">
            No items yet. Add one above or load the 8 starter items.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EFE6DA] text-left text-xs font-medium text-[#6E584B] bg-[#FCF9F5]">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE2]">
                {menu.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FCF9F5]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3 min-w-[180px] max-w-[300px]">
                        <img
                          src={getMenuPhoto(item)}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover border border-[#E4D9CB] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#241610] truncate">
                            {item.name}
                            <span
                              className={`ml-2 inline-block w-2 h-2 rounded-full align-middle ${
                                item.isVeg ? 'bg-emerald-600' : 'bg-red-600'
                              }`}
                            />
                          </p>
                          {item.description && (
                            <p className="text-xs text-[#6E584B] truncate">{item.description}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6E584B] whitespace-nowrap">{item.category}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#241610] tabular-nums whitespace-nowrap">
                      {formatINR(item.price)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void toggleAvailable(item)}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-md transition-colors ${
                          item.available
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-[#F3ECE2] text-[#8C7567]'
                        }`}
                      >
                        {item.available ? 'In stock' : 'Sold out'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => openEdit(item)}
                          className="p-2 rounded-lg text-[#6E584B] hover:text-[#241610] hover:bg-[#F3ECE2]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => void handleDelete(item)}
                          className="p-2 rounded-lg text-[#9A8476] hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Item Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-xl border border-[#E4D9CB] shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#EFE6DA] flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-[#241610] truncate">
                Edit item
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-[#6E584B] hover:bg-[#FAF5EE]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveEdit(e)} className="p-5 space-y-3.5 overflow-y-auto pb-safe">
              <div className="flex items-center gap-3">
                <img
                  src={isSafeImageUrl(editImageUrl) ? editImageUrl : getMenuPhoto({ name: editName, category: editCategory })}
                  alt={editName}
                  className="w-16 h-16 rounded-lg object-cover border border-[#DCD0C0] shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <input
                    ref={editFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFilePick(e.target.files?.[0], 'edit')}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={editUploading}
                      onClick={() => editFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border border-[#DCD0C0] bg-[#FAF5EE] text-xs font-semibold text-[#2B1810]"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{editUploading ? 'Processing...' : 'Change photo'}</span>
                    </button>
                    {editImageUrl && (
                      <button
                        type="button"
                        onClick={() => setEditImageUrl('')}
                        className="text-xs text-red-700 font-medium hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    maxLength={2000}
                    value={editImageUrl.startsWith('data:') ? '' : editImageUrl}
                    onChange={(e) => setEditImageUrl(e.target.value)}
                    placeholder={editImageUrl.startsWith('data:') ? 'Custom photo attached' : 'Or paste https:// image URL'}
                    className="w-full min-h-[34px] rounded-lg border border-[#DCD0C0] px-2.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E584B]">Item name</label>
                <input
                  required
                  maxLength={80}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E584B]">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] bg-white px-2.5 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E584B]">Price (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="50000"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E584B]">Description</label>
                <input
                  maxLength={180}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() => setEditIsVeg((v) => !v)}
                className={`px-3 min-h-[36px] rounded-lg border text-xs font-semibold ${
                  editIsVeg ? 'border-emerald-600 text-emerald-800 bg-emerald-50' : 'border-red-400 text-red-700 bg-red-50'
                }`}
              >
                {editIsVeg ? 'Veg item' : 'Non-veg item'}
              </button>

              {editError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {editError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="flex-1 min-h-[42px] rounded-lg border border-[#DCD0C0] text-sm font-medium text-[#5A473C]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving || editUploading}
                  className="flex-[2] min-h-[42px] rounded-lg bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3D2418] disabled:opacity-60"
                >
                  {editSaving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
