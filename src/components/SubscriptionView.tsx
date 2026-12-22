import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import QRCode from 'qrcode';
import { Check, Clock, Copy, ExternalLink, Smartphone, XCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  APP_NAME,
  buildUpiUri,
  Cafe,
  formatDateShort,
  formatINR,
  getDaysRemaining,
  getPlanById,
  isSubscriptionActive,
  PaidPlanId,
  PaymentRequest,
  PLATFORM_UPI_ID,
  PLATFORM_UPI_NAME,
  YEARLY_PLANS,
} from '../types';

interface Props {
  user: User;
  cafe: Cafe;
  isGateMode?: boolean;
}

export const SubscriptionView: React.FC<Props> = ({ user, cafe, isGateMode = false }) => {
  const [selectedPlan, setSelectedPlan] = useState<PaidPlanId>(
    cafe.subscriptionPlan !== 'none' ? cafe.subscriptionPlan : 'growth_2500'
  );
  const [utr, setUtr] = useState('');
  const [payerNote, setPayerNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const active = isSubscriptionActive(cafe);
  const daysLeft = getDaysRemaining(cafe);
  const currentPlan = getPlanById(cafe.subscriptionPlan);
  const planObj = YEARLY_PLANS.find((p) => p.id === selectedPlan) || YEARLY_PLANS[1];

  const upiUri = buildUpiUri({
    pa: PLATFORM_UPI_ID,
    pn: PLATFORM_UPI_NAME,
    am: planObj.price,
    tn: `${APP_NAME} ${planObj.name} ${cafe.id.slice(0, 16)}`,
  });

  useEffect(() => {
    if (!qrCanvasRef.current) return;
    void QRCode.toCanvas(qrCanvasRef.current, upiUri, {
      width: 210,
      margin: 2,
      color: { dark: '#2B1810', light: '#FFFFFF' },
    });
  }, [upiUri]);

  useEffect(() => {
    const path = 'paymentRequests';
    const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as PaymentRequest));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setRequests(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [user.uid]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(PLATFORM_UPI_ID);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUtr = utr.trim().replace(/\s+/g, '');
    if (!/^[a-zA-Z0-9]{6,24}$/.test(cleanUtr)) {
      setSubmitError(
        'Enter a valid 6–24 character UPI UTR / transaction reference (letters and numbers only).'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    setSubmitMessage('');
    try {
      await addDoc(collection(db, 'paymentRequests'), {
        cafeId: cafe.id,
        cafeName: cafe.name.slice(0, 80),
        ownerId: user.uid,
        ownerEmail: (user.email || '').slice(0, 160),
        plan: planObj.id,
        amount: planObj.price,
        upiRecipient: PLATFORM_UPI_ID,
        utr: cleanUtr,
        payerNote: payerNote.trim().slice(0, 160),
        status: 'pending',
        reviewNote: '',
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setUtr('');
      setPayerNote('');
      setSubmitMessage(
        'Payment reference submitted. Your 1-year access unlocks automatically once verified.'
      );
    } catch (err) {
      setSubmitError('Could not submit UTR right now. Please try again.');
      handleFirestoreError(err, OperationType.CREATE, 'paymentRequests');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingRequest = requests.find((r) => r.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="bg-white border border-[#E8DED1] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#7A6658]">
            {cafe.name} · Annual Plan Status
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#2B1810]">
            {active
              ? `${currentPlan?.name || 'Yearly'} Plan Active`
              : cafe.subscriptionStatus === 'expired'
              ? 'Yearly Plan Expired — Renewal Required'
              : `Activate Your 1-Year ${APP_NAME} Access`}
          </h1>
          <p className="mt-1 text-sm text-[#6B574A] tabular-nums">
            {active
              ? `${daysLeft} days remaining · Valid until ${formatDateShort(cafe.subscriptionExpiresAt)}`
              : isGateMode
              ? 'Pay your yearly fee via UPI below to unlock counter POS, website orders, KOT/bill printing, and sales reports.'
              : 'Renew early via UPI to add another 365 days on top of your current plan.'}
          </p>
        </div>
        {active && (
          <div className="bg-[#FAF5EE] border border-[#E8DED1] rounded-2xl px-5 py-3 text-left sm:text-right shrink-0">
            <p className="font-mono text-3xl font-bold text-[#1F5C41] tabular-nums">{daysLeft}d</p>
            <p className="text-xs text-[#7A6658]">until renewal</p>
          </div>
        )}
      </div>

      {/* Pending notice */}
      {pendingRequest && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-semibold">
              Verification pending for {formatINR(pendingRequest.amount)} (
              {getPlanById(pendingRequest.plan)?.name})
            </p>
            <p className="mt-0.5 text-amber-800">
              UTR: <span className="font-mono">{pendingRequest.utr}</span> · Submitted to{' '}
              {PLATFORM_UPI_ID}. This screen unlocks automatically as soon as your payment is
              confirmed.
            </p>
          </div>
        </div>
      )}

      {/* Plan selection + UPI payment */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#2B1810]">
            1. Select yearly plan (₹2,000 – ₹3,000)
          </h2>
          <div className="space-y-3">
            {YEARLY_PLANS.map((plan) => {
              const selected = plan.id === selectedPlan;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlan(plan.id)}
                  className={`w-full text-left rounded-2xl p-5 bg-white shadow-sm transition-all ${
                    selected
                      ? 'border-2 border-[#2B1810] ring-2 ring-[#2B1810]/10'
                      : 'border border-[#E8DED1] hover:border-[#CDBCAE]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-bold text-[#2B1810]">
                          {plan.name}
                        </span>
                        {plan.recommended && (
                          <span
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                            style={{ backgroundColor: 'var(--accent)' }}
                          >
                            Popular
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#7A6658]">{plan.audience}</p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-display text-xl font-bold text-[#2B1810]">
                        {formatINR(plan.price)}
                      </p>
                      <p className="text-xs text-[#7A6658]">for 1 year</p>
                    </div>
                  </div>
                  <ul className="mt-3 grid sm:grid-cols-2 gap-1.5 text-xs text-[#5A473C]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-1.5">
                        <Check
                          className="w-3.5 h-3.5 shrink-0 mt-0.5"
                          style={{ color: 'var(--accent)' }}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E8DED1] rounded-2xl p-6 shadow-sm space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#2B1810]">
              2. Pay {formatINR(planObj.price)} via UPI
            </h2>
            <p className="mt-1 text-xs text-[#7A6658]">
              Scan with GPay, PhonePe, Paytm, BHIM, or FamPay — or tap Pay on mobile.
            </p>
          </div>

          <div className="flex flex-col items-center py-4 bg-[#FAF5EE] rounded-2xl border border-[#E8DED1]">
            <canvas
              ref={qrCanvasRef}
              className="rounded-xl bg-white p-1 shadow-sm"
              aria-label={`UPI QR code for ${formatINR(planObj.price)}`}
            />
            <p className="mt-3 font-mono text-sm font-bold text-[#2B1810]">{PLATFORM_UPI_ID}</p>
            <p className="text-xs text-[#7A6658] mt-0.5">
              Amount pre-filled:{' '}
              <span className="font-mono font-semibold text-[#2B1810]">
                {formatINR(planObj.price)}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={upiUri}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl text-white text-sm font-semibold hover:opacity-95 transition-opacity"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Smartphone className="w-4 h-4" />
              <span>Pay via UPI</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
            <button
              type="button"
              onClick={() => void handleCopyUpi()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-[#DDD0C1] bg-white text-[#2B1810] text-sm font-semibold hover:bg-[#FAF5EE] transition-colors"
            >
              <Copy className="w-4 h-4" />
              <span>{copied ? 'Copied' : 'Copy UPI ID'}</span>
            </button>
          </div>

          <form
            onSubmit={(e) => void handleSubmitUtr(e)}
            className="pt-4 border-t border-[#E8DED1] space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1810]">3. Enter payment UTR / reference</h3>
            <div>
              <label htmlFor="upi-utr" className="block text-xs font-semibold text-[#5A473C]">
                12-digit UTR / Transaction ID
              </label>
              <input
                id="upi-utr"
                type="text"
                required
                maxLength={24}
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="e.g. 435612987654"
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 font-mono text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
              />
            </div>
            <div>
              <label htmlFor="payer-note" className="block text-xs font-semibold text-[#5A473C]">
                Payer name / phone (optional)
              </label>
              <input
                id="payer-note"
                type="text"
                maxLength={160}
                value={payerNote}
                onChange={(e) => setPayerNote(e.target.value)}
                placeholder="Name shown in your UPI app"
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DDD0C1] bg-[#FAF5EE]/40 px-3 text-sm text-[#2B1810] focus:outline-none focus:ring-2 focus:ring-[#2B1810]/20"
              />
            </div>

            {submitError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2" role="alert">
                {submitError}
              </p>
            )}
            {submitMessage && (
              <p className="text-xs text-[#1F5C41] bg-[#EAF3EE] border border-[#C6E2D2] rounded-xl px-3 py-2 font-medium" role="status">
                {submitMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3A2217] transition-colors disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Payment for Activation'}
            </button>
          </form>
        </div>
      </div>

      {/* Payment History Table */}
      <div className="bg-white border border-[#E8DED1] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[#E8DED1]">
          <h2 className="font-display text-base font-bold text-[#2B1810]">Payment history</h2>
        </div>
        {requests.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#7A6658] text-center">
            No yearly payment submissions yet. After paying via UPI, submit your UTR above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E8DED1] bg-[#FAF5EE]/60 text-left text-xs font-semibold text-[#7A6658]">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">UTR</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1E9DF]">
                {requests.map((req) => (
                  <tr key={req.id}>
                    <td className="px-5 py-3 text-[#6B574A] whitespace-nowrap tabular-nums">
                      {formatDateShort(req.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-[#2B1810] font-semibold whitespace-nowrap">
                      {getPlanById(req.plan)?.name || req.plan}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-[#5A473C] whitespace-nowrap">
                      {req.utr}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-[#2B1810] tabular-nums whitespace-nowrap">
                      {formatINR(req.amount)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      {req.status === 'approved' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EAF3EE] text-xs font-semibold text-[#1F5C41]">
                          <Check className="w-3.5 h-3.5" />
                          Approved
                        </span>
                      )}
                      {req.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-xs font-semibold text-amber-800">
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      )}
                      {req.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-xs font-semibold text-red-700">
                          <XCircle className="w-3.5 h-3.5" />
                          Rejected{req.reviewNote ? ` · ${req.reviewNote}` : ''}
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
    </div>
  );
};
