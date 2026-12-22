import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Coffee } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ADMIN_EMAIL, APP_NAME, slugifyCafeId } from '../types';

interface Props {
  user: User;
  onCreated: (cafeId: string) => void;
  onSignOut: () => void;
}

export const OnboardingView: React.FC<Props> = ({ user, onCreated, onSignOut }) => {
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('Fresh coffee, bakery, and kitchen favorites.');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [gstRate, setGstRate] = useState('5');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = user.email === ADMIN_EMAIL && user.emailVerified;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      setError('Enter your cafe name (2 to 80 characters).');
      return;
    }
    const rate = Number(gstRate);
    if (Number.isNaN(rate) || rate < 0 || rate > 28) {
      setError('GST rate must be between 0% and 28%.');
      return;
    }

    setSubmitting(true);
    setError('');
    const cafeId = slugifyCafeId(cleanName);
    try {
      const batch = writeBatch(db);
      const cafeRef = doc(db, 'cafes', cafeId);
      const privateRef = doc(db, 'cafes', cafeId, 'private', 'config');

      batch.set(cafeRef, {
        ownerId: user.uid,
        name: cleanName,
        tagline: tagline.trim().slice(0, 140),
        address: address.trim().slice(0, 200),
        phone: phone.trim().slice(0, 24),
        gstRate: rate,
        acceptingOrders: true,
        subscriptionStatus: isAdmin ? 'active' : 'unpaid',
        subscriptionPlan: isAdmin ? 'pro_3000' : 'none',
        subscriptionExpiresAt: isAdmin
          ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
          : serverTimestamp(),
        nextOrderNumber: 1001,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(privateRef, {
        ownerId: user.uid,
        ownerEmail: (user.email || '').slice(0, 160),
        gstNumber: '',
        cafeUpiId: '',
        printerWidth: '80mm',
        billFooterNote: 'Thank you for visiting! Please order again.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      onCreated(cafeId);
    } catch (err) {
      setError('Could not create your cafe workspace. Please try again.');
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafeId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF5EE] flex flex-col">
      <header className="w-full border-b border-[#E8DED1] bg-white">
        <div className="max-w-3xl mx-auto px-5 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#2B1810] flex items-center justify-center">
              <Coffee className="w-4 h-4 text-[#E08E45]" />
            </div>
            <span className="font-display text-lg font-bold text-[#2B1810]">{APP_NAME}</span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="text-sm font-medium text-[#6B574A] hover:text-[#2B1810] min-h-[40px] px-2"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-lg bg-white border border-[#E8DED1] rounded-3xl p-6 sm:p-8 shadow-sm">
          <h1 className="font-display text-2xl font-bold text-[#2B1810]">Set up your cafe</h1>
          <p className="mt-1.5 text-sm text-[#6B574A]">
            These details appear on your {APP_NAME} counter bills, KOT tickets, and connected website profile.
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label htmlFor="cafe-name" className="block text-sm font-semibold text-[#2B1810]">
                Cafe Name
              </label>
              <input
                id="cafe-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Yuvi's Cafe"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3.5 text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
              />
            </div>

            <div>
              <label htmlFor="cafe-tagline" className="block text-sm font-semibold text-[#2B1810]">
                Short Tagline
              </label>
              <input
                id="cafe-tagline"
                type="text"
                maxLength={140}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3.5 text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
              />
            </div>

            <div>
              <label htmlFor="cafe-address" className="block text-sm font-semibold text-[#2B1810]">
                Address (for bills)
              </label>
              <input
                id="cafe-address"
                type="text"
                maxLength={200}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop 4, Main Market Road, Indore"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3.5 text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="cafe-phone" className="block text-sm font-semibold text-[#2B1810]">
                  Contact Phone
                </label>
                <input
                  id="cafe-phone"
                  type="tel"
                  maxLength={24}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3.5 text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
                />
              </div>
              <div>
                <label htmlFor="cafe-gst" className="block text-sm font-semibold text-[#2B1810]">
                  GST Rate (%)
                </label>
                <select
                  id="cafe-gst"
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DDD0C1] bg-white px-3 text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
                >
                  <option value="0">0% (No GST)</option>
                  <option value="5">5% (Standard Cafe)</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                </select>
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3A2217] transition-colors disabled:opacity-60"
            >
              {submitting ? 'Creating workspace...' : 'Create Cafe Workspace'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};
