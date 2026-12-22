import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Check, Smartphone, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  APP_NAME,
  APP_VERSION,
  AppRelease,
  Cafe,
  formatDateShort,
  formatINR,
  getDaysRemaining,
  getPlanById,
  isSubscriptionActive,
  isValidHttpsApkUrl,
  PaidPlanId,
  PaymentRequest,
  PLATFORM_UPI_ID,
} from '../types';

interface Props {
  adminUser: User;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

export const AdminConsoleView: React.FC<Props> = ({ adminUser, onNotify }) => {
  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localToast, setLocalToast] = useState('');

  // APK release management state
  const [apkUrl, setApkUrl] = useState('');
  const [apkVersion, setApkVersion] = useState(APP_VERSION);
  const [apkSize, setApkSize] = useState('');
  const [apkNotes, setApkNotes] = useState('');
  const [apkUpdatedAt, setApkUpdatedAt] = useState<Timestamp | undefined>(undefined);
  const [apkLoading, setApkLoading] = useState(true);
  const [apkSaving, setApkSaving] = useState(false);
  const [apkError, setApkError] = useState('');

  useEffect(() => {
    const unsubReqs = onSnapshot(
      query(collection(db, 'paymentRequests'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => setRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PaymentRequest))),
      (error) => handleFirestoreError(error, OperationType.LIST, 'paymentRequests')
    );

    const unsubCafes = onSnapshot(
      query(collection(db, 'cafes'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => setCafes(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Cafe))),
      (error) => handleFirestoreError(error, OperationType.LIST, 'cafes')
    );

    return () => {
      unsubReqs();
      unsubCafes();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadRelease = async () => {
      try {
        const snap = await getDoc(doc(db, 'meta', 'app_release'));
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as AppRelease;
          setApkUrl(data.apkUrl || '');
          setApkVersion(data.version || APP_VERSION);
          setApkSize(data.fileSize || '');
          setApkNotes(data.releaseNotes || '');
          setApkUpdatedAt(data.updatedAt);
        }
      } catch (err) {
        if (active) handleFirestoreError(err, OperationType.GET, 'meta/app_release');
      } finally {
        if (active) setApkLoading(false);
      }
    };
    void loadRelease();
    return () => {
      active = false;
    };
  }, []);

  const flash = (msg: string, tone: 'success' | 'info' | 'warning' = 'success') => {
    if (onNotify) {
      onNotify(msg, tone);
    } else {
      setLocalToast(msg);
      window.setTimeout(() => setLocalToast(''), 3000);
    }
  };

  const handleApprove = async (req: PaymentRequest) => {
    setBusyId(req.id);
    try {
      const cafe = cafes.find((c) => c.id === req.cafeId);
      const baseMs =
        cafe && isSubscriptionActive(cafe) ? cafe.subscriptionExpiresAt.toMillis() : Date.now();
      const nextExpiry = Timestamp.fromMillis(baseMs + 365 * 24 * 60 * 60 * 1000);

      const batch = writeBatch(db);
      batch.update(doc(db, 'paymentRequests', req.id), {
        status: 'approved',
        reviewNote: 'Verified UPI receipt',
        reviewedBy: adminUser.uid,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'cafes', req.cafeId), {
        subscriptionStatus: 'active',
        subscriptionPlan: req.plan,
        subscriptionExpiresAt: nextExpiry,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      flash(`Approved ${req.cafeName} for 365 days.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `paymentRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (req: PaymentRequest) => {
    setBusyId(req.id);
    try {
      await updateDoc(doc(db, 'paymentRequests', req.id), {
        status: 'rejected',
        reviewNote: 'UTR not matched in UPI history',
        reviewedBy: adminUser.uid,
        updatedAt: serverTimestamp(),
      });
      flash(`Rejected payment request from ${req.cafeName}.`, 'warning');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `paymentRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleManualExtend = async (cafe: Cafe, plan: PaidPlanId = 'standard_2000') => {
    setBusyId(cafe.id);
    try {
      const baseMs = isSubscriptionActive(cafe) ? cafe.subscriptionExpiresAt.toMillis() : Date.now();
      await updateDoc(doc(db, 'cafes', cafe.id), {
        subscriptionStatus: 'active',
        subscriptionPlan: plan,
        subscriptionExpiresAt: Timestamp.fromMillis(baseMs + 365 * 24 * 60 * 60 * 1000),
        updatedAt: serverTimestamp(),
      });
      flash(`Added +1 year access to ${cafe.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cafes/${cafe.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleExpireCafe = async (cafe: Cafe) => {
    setBusyId(cafe.id);
    try {
      await updateDoc(doc(db, 'cafes', cafe.id), {
        subscriptionStatus: 'expired',
        subscriptionExpiresAt: Timestamp.fromMillis(Date.now() - 1000),
        updatedAt: serverTimestamp(),
      });
      flash(`Marked ${cafe.name} as expired.`, 'warning');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cafes/${cafe.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = apkUrl.trim();
    if (trimmedUrl && !isValidHttpsApkUrl(trimmedUrl)) {
      setApkError('Enter a valid https:// download link (max 500 chars), or leave blank to unpublish.');
      return;
    }
    setApkError('');
    setApkSaving(true);
    try {
      const payload = {
        apkUrl: trimmedUrl.slice(0, 500),
        version: apkVersion.trim().slice(0, 32),
        fileSize: apkSize.trim().slice(0, 24),
        releaseNotes: apkNotes.trim().slice(0, 240),
        updatedBy: adminUser.uid,
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'meta', 'app_release'), payload);
      setApkUrl(payload.apkUrl);
      setApkVersion(payload.version);
      setApkSize(payload.fileSize);
      setApkNotes(payload.releaseNotes);
      setApkUpdatedAt(Timestamp.now());
      flash(
        payload.apkUrl
          ? `APK release${payload.version ? ` ${payload.version}` : ''} saved.`
          : 'APK download link unpublished.'
      );
    } catch (err) {
      setApkError('Could not save APK release. Please check your connection and try again.');
      handleFirestoreError(err, OperationType.WRITE, 'meta/app_release');
    } finally {
      setApkSaving(false);
    }
  };

  const handleClearApkUrl = async () => {
    setApkError('');
    setApkSaving(true);
    try {
      await setDoc(doc(db, 'meta', 'app_release'), {
        apkUrl: '',
        version: apkVersion.trim().slice(0, 32),
        fileSize: apkSize.trim().slice(0, 24),
        releaseNotes: apkNotes.trim().slice(0, 240),
        updatedBy: adminUser.uid,
        updatedAt: serverTimestamp(),
      });
      setApkUrl('');
      setApkUpdatedAt(Timestamp.now());
      flash('APK download link cleared.', 'warning');
    } catch (err) {
      setApkError('Could not clear APK link.');
      handleFirestoreError(err, OperationType.WRITE, 'meta/app_release');
    } finally {
      setApkSaving(false);
    }
  };

  const metrics = useMemo(() => {
    const approvedTotal = requests
      .filter((r) => r.status === 'approved')
      .reduce((sum, r) => sum + r.amount, 0);
    const pendingCount = requests.filter((r) => r.status === 'pending').length;
    const activeCafes = cafes.filter((c) => isSubscriptionActive(c)).length;
    return { approvedTotal, pendingCount, activeCafes, totalCafes: cafes.length };
  }, [requests, cafes]);

  const visibleRequests =
    filter === 'pending' ? requests.filter((r) => r.status === 'pending') : requests;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2B1810]">Owner Admin</h1>
          <p className="text-sm text-[#6B574A] mt-1">
            Verify yearly {APP_NAME} UPI payments received on{' '}
            <span className="font-mono font-semibold text-[#2B1810]">{PLATFORM_UPI_ID}</span> and
            manage cafe subscriptions.
          </p>
        </div>
        {localToast && (
          <p className="text-sm font-semibold text-[#1F5C41]" role="status">
            {localToast}
          </p>
        )}
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E8DED1] rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-medium text-[#7A6658]">Collected revenue</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#2B1810] tabular-nums">
            {formatINR(metrics.approvedTotal)}
          </p>
        </div>
        <div className="bg-white border border-[#E8DED1] rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-medium text-[#7A6658]">Pending approvals</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {metrics.pendingCount}
          </p>
        </div>
        <div className="bg-white border border-[#E8DED1] rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-medium text-[#7A6658]">Active cafes</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#1F5C41] tabular-nums">
            {metrics.activeCafes}
          </p>
        </div>
        <div className="bg-white border border-[#E8DED1] rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-medium text-[#7A6658]">Total registered</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#2B1810] tabular-nums">
            {metrics.totalCafes}
          </p>
        </div>
      </div>

      {/* UPI Payment Verification Queue */}
      <div className="bg-white border border-[#E8DED1] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[#E8DED1] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[#2B1810]">
            UPI payment submissions
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#FAF5EE] border border-[#E8DED1] rounded-xl">
            <button
              type="button"
              onClick={() => setFilter('pending')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                filter === 'pending'
                  ? 'bg-[#2B1810] text-white shadow-sm'
                  : 'text-[#6B574A] hover:text-[#2B1810]'
              }`}
            >
              Pending ({metrics.pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                filter === 'all'
                  ? 'bg-[#2B1810] text-white shadow-sm'
                  : 'text-[#6B574A] hover:text-[#2B1810]'
              }`}
            >
              All ({requests.length})
            </button>
          </div>
        </div>

        {visibleRequests.length === 0 ? (
          <p className="px-5 py-10 text-sm text-[#7A6658] text-center">
            {filter === 'pending'
              ? 'No pending UPI payments waiting for verification.'
              : 'No payment submissions yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E8DED1] bg-[#FAF5EE]/60 text-left text-xs font-semibold text-[#7A6658]">
                  <th className="px-5 py-3">Cafe</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">UTR Reference</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1E9DF]">
                {visibleRequests.map((req) => (
                  <tr key={req.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#2B1810]">{req.cafeName}</p>
                      <p className="text-xs text-[#7A6658]">{req.ownerEmail || req.payerNote}</p>
                    </td>
                    <td className="px-5 py-3 text-[#5A473C] whitespace-nowrap">
                      {getPlanById(req.plan)?.name || req.plan}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-mono text-xs font-semibold text-[#2B1810]">{req.utr}</p>
                      {req.payerNote && <p className="text-xs text-[#7A6658]">{req.payerNote}</p>}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-[#2B1810] tabular-nums whitespace-nowrap">
                      {formatINR(req.amount)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-xs font-semibold">
                      <span
                        className={`px-2.5 py-0.5 rounded-full ${
                          req.status === 'approved'
                            ? 'bg-[#EAF3EE] text-[#1F5C41]'
                            : req.status === 'rejected'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'Approved'
                          : req.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {req.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleApprove(req)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl bg-[#1F5C41] text-white text-xs font-semibold hover:bg-[#164530] disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve 1 Yr</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleReject(req)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl border border-[#DDD0C1] text-[#5A473C] text-xs font-semibold hover:bg-[#FAF5EE] disabled:opacity-60"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#9C8A7C]">
                          {formatDateShort(req.updatedAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Android APK Release Card */}
      <div className="bg-white border border-[#E8DED1] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1E9DF]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#2B1810]">
                Android APK Release
              </h2>
              <p className="text-xs text-[#7A6658] tabular-nums break-words">
                {apkLoading
                  ? 'Loading release details...'
                  : isValidHttpsApkUrl(apkUrl)
                  ? `Published${apkVersion ? ` · ${apkVersion}` : ''}${apkSize ? ` · ${apkSize}` : ''}${apkUpdatedAt ? ` · Updated ${formatDateShort(apkUpdatedAt)}` : ''}`
                  : 'Not published yet · Cafe owners see the setup guide without a download button'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveRelease(e)} className="space-y-3.5">
          <div>
            <label htmlFor="apk-url" className="block text-xs font-medium text-[#6B574A]">
              APK download URL (HTTPS)
            </label>
            <input
              id="apk-url"
              type="text"
              maxLength={500}
              value={apkUrl}
              onChange={(e) => {
                setApkUrl(e.target.value);
                if (apkError) setApkError('');
              }}
              placeholder="https://github.com/.../cafe-qr.apk or cloud download link"
              className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 font-mono text-xs text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="apk-version" className="block text-xs font-medium text-[#6B574A]">
                Version label
              </label>
              <input
                id="apk-version"
                type="text"
                maxLength={32}
                value={apkVersion}
                onChange={(e) => setApkVersion(e.target.value)}
                placeholder="e.g. v2.4.1"
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 font-mono text-xs text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
              />
            </div>
            <div>
              <label htmlFor="apk-size" className="block text-xs font-medium text-[#6B574A]">
                File size note (optional)
              </label>
              <input
                id="apk-size"
                type="text"
                maxLength={24}
                value={apkSize}
                onChange={(e) => setApkSize(e.target.value)}
                placeholder="e.g. 4.8 MB"
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 font-mono text-xs text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="apk-notes" className="block text-xs font-medium text-[#6B574A]">
              Release notes (optional)
            </label>
            <input
              id="apk-notes"
              type="text"
              maxLength={240}
              value={apkNotes}
              onChange={(e) => setApkNotes(e.target.value)}
              placeholder="e.g. Faster Bluetooth printing and menu photo uploads"
              className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
            />
          </div>

          {apkError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2" role="alert">
              {apkError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={apkSaving || apkLoading}
              className="px-4 min-h-[42px] rounded-xl bg-[#2B1810] text-white text-xs font-semibold hover:bg-[#3A2217] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {apkSaving ? 'Saving...' : 'Save Release'}
            </button>
            {apkUrl.trim() && (
              <button
                type="button"
                disabled={apkSaving || apkLoading}
                onClick={() => void handleClearApkUrl()}
                className="px-4 min-h-[42px] rounded-xl border border-[#DDD0C1] bg-white text-[#5A473C] text-xs font-semibold hover:bg-[#FAF5EE] transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                Clear Link
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Cafes Directory */}
      <div className="bg-white border border-[#E8DED1] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[#E8DED1]">
          <h2 className="font-display text-base font-bold text-[#2B1810]">Registered cafes</h2>
        </div>
        {cafes.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#7A6658] text-center">No cafes registered yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E8DED1] bg-[#FAF5EE]/60 text-left text-xs font-semibold text-[#7A6658]">
                  <th className="px-5 py-3">Cafe Name</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Access</th>
                  <th className="px-5 py-3">Valid Until</th>
                  <th className="px-5 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1E9DF]">
                {cafes.map((cafe) => {
                  const active = isSubscriptionActive(cafe);
                  const days = getDaysRemaining(cafe);
                  return (
                    <tr key={cafe.id}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-[#2B1810]">{cafe.name}</p>
                        <p className="font-mono text-xs text-[#7A6658]">{cafe.id}</p>
                      </td>
                      <td className="px-5 py-3 text-[#5A473C] whitespace-nowrap">
                        {getPlanById(cafe.subscriptionPlan)?.name || 'Unpaid'}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-xs font-semibold tabular-nums">
                        {active ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EAF3EE] text-[#1F5C41]">
                            Active · {days}d left
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-red-50 text-red-700">
                            Expired / Unpaid
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-[#6B574A] tabular-nums whitespace-nowrap">
                        {formatDateShort(cafe.subscriptionExpiresAt)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === cafe.id}
                            onClick={() => void handleManualExtend(cafe, 'standard_2000')}
                            className="px-3 py-1.5 min-h-[36px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE] text-[#2B1810] text-xs font-semibold hover:bg-[#EFE5D8] disabled:opacity-60"
                          >
                            +1 Year
                          </button>
                          {active && (
                            <button
                              type="button"
                              disabled={busyId === cafe.id}
                              onClick={() => void handleExpireCafe(cafe)}
                              className="px-3 py-1.5 min-h-[36px] rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-60"
                            >
                              Expire
                            </button>
                          )}
                        </div>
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
