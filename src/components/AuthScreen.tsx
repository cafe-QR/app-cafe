import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, Check, Coffee } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { APP_NAME, formatINR, HERO_IMAGE_URL, PLATFORM_UPI_ID, YEARLY_PLANS } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return '';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This web address is not enabled for Google sign-in yet. Open the app from its main link or contact the owner.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google. Check your internet connection and retry.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method.';
  }
  return 'Could not sign in right now. Please try again.';
}

export const AuthScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = formatAuthError(err);
      if (msg) setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF5EE] text-[#241610] flex flex-col overflow-x-clip">
      <header className="w-full border-b border-[#E4D9CB] bg-[#FAF5EE] sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#2B1810] flex items-center justify-center">
              <Coffee className="w-4 h-4 text-[#E08E45]" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-[#2B1810] whitespace-nowrap">
              {APP_NAME}
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B574A]">
            <a href="#printing" className="hover:text-[#2B1810] whitespace-nowrap">
              Bill &amp; KOT
            </a>
            <a href="#pricing" className="hover:text-[#2B1810] whitespace-nowrap">
              Yearly Plans
            </a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={loading}
              className="px-4 py-2 min-h-[38px] rounded-lg bg-[#2B1810] text-white text-xs sm:text-sm font-semibold hover:bg-[#3A2217] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 min-w-0">
              <p className="text-xs font-semibold text-[#7A6658]">
                Counter Billing · KOT · Online Orders
              </p>
              <h1 className="mt-2.5 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#2B1810] leading-[1.1]">
                Billing &amp; kitchen tickets for your cafe counter.
              </h1>
              <p className="mt-4 text-sm sm:text-base text-[#5E4B3E] leading-relaxed max-w-lg">
                Take walk-in orders, receive QR website orders live, print 58mm or 80mm KOT and GST bills, and check daily sales from one screen.
              </p>

              <div className="mt-6 flex flex-col sm:flex-row gap-2.5 sm:items-center">
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-lg text-white text-sm font-semibold hover:opacity-95 transition-opacity whitespace-nowrap disabled:opacity-60"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <span>{loading ? 'Connecting Google...' : 'Sign in with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#pricing"
                  className="inline-flex items-center justify-center px-5 py-3 min-h-[46px] rounded-lg border border-[#D8CABB] bg-white text-[#2B1810] text-sm font-semibold hover:bg-[#F5ECE2] transition-colors whitespace-nowrap"
                >
                  Yearly pricing
                </a>
              </div>

              {error && (
                <p
                  className="mt-3 text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <p className="mt-5 text-xs text-[#7A6658] break-words">
                ₹2,000 – ₹3,000 / year · UPI: <span className="font-mono font-semibold text-[#2B1810]">{PLATFORM_UPI_ID}</span>
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-[240px] sm:h-[340px] rounded-2xl overflow-hidden bg-[#EADFD5] border border-[#E4D9CB]">
                <img
                  src={HERO_IMAGE_URL}
                  alt="Cafe counter with coffee machine and billing tablet"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-8 border-t border-[#E4D9CB]">
            <div className="bg-white rounded-xl border border-[#E4D9CB] p-4">
              <p className="font-display text-lg font-bold text-[#2B1810]">58 / 80mm</p>
              <p className="mt-1 text-xs text-[#6B574A]">Thermal KOT and GST bill formats.</p>
            </div>
            <div className="bg-white rounded-xl border border-[#E4D9CB] p-4">
              <p className="font-display text-lg font-bold text-[#2B1810]">Live Orders</p>
              <p className="mt-1 text-xs text-[#6B574A]">QR orders appear with sound alert.</p>
            </div>
            <div className="bg-white rounded-xl border border-[#E4D9CB] p-4">
              <p className="font-display text-lg font-bold text-[#2B1810]">Tables &amp; Stock</p>
              <p className="mt-1 text-xs text-[#6B574A]">Floor status, hold bill, inventory.</p>
            </div>
            <div className="bg-white rounded-xl border border-[#E4D9CB] p-4">
              <p className="font-display text-lg font-bold text-[#2B1810]">Sales CSV</p>
              <p className="mt-1 text-xs text-[#6B574A]">Daily totals, tax splits, export.</p>
            </div>
          </div>
        </section>

        {/* Thermal Receipt Sample */}
        <section id="printing" className="bg-white border-y border-[#E4D9CB]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl font-bold text-[#2B1810] tracking-tight">
                Print kitchen tickets and GST bills cleanly.
              </h2>
              <p className="mt-2.5 text-sm text-[#6B574A] leading-relaxed">
                Works with standard USB and Bluetooth thermal printers on desktop, tablet, or phone. Add your GSTIN and cafe UPI ID once to print payment QR codes on every bill.
              </p>
            </div>
            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
              <div className="bg-[#FAF5EE] border border-[#E4D9CB] rounded-xl p-4 font-mono text-xs text-[#2B1810] space-y-2">
                <p className="text-center font-bold">KOT · #1042</p>
                <p className="text-center text-[#7A6658]">Dine-In · Table 04</p>
                <div className="border-t border-dashed border-[#CDBCAE] pt-2 space-y-1">
                  <div className="flex justify-between gap-2"><span>2 × Flat White</span><span>Hot</span></div>
                  <div className="flex justify-between gap-2"><span>1 × Margherita</span><span>Regular</span></div>
                  <div className="flex justify-between gap-2"><span>1 × Cold Coffee</span><span>Less ice</span></div>
                </div>
              </div>
              <div className="bg-[#FAF5EE] border border-[#E4D9CB] rounded-xl p-4 font-mono text-xs text-[#2B1810] space-y-2">
                <p className="text-center font-bold">TAX INVOICE · 80mm</p>
                <p className="text-center text-[#7A6658]">Bill #1042 · UPI Paid</p>
                <div className="border-t border-dashed border-[#CDBCAE] pt-2 space-y-1 tabular-nums">
                  <div className="flex justify-between gap-2"><span>Subtotal</span><span>₹776.00</span></div>
                  <div className="flex justify-between gap-2 text-[#7A6658]"><span>GST (5%)</span><span>₹38.80</span></div>
                  <div className="flex justify-between gap-2 font-bold"><span>TOTAL</span><span>₹814.80</span></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-bold text-[#2B1810] tracking-tight">
              Yearly plans
            </h2>
            <p className="mt-1.5 text-sm text-[#6B574A]">
              Pay once a year via UPI to <span className="font-mono font-semibold text-[#2B1810]">{PLATFORM_UPI_ID}</span> and submit your UTR to activate 365 days.
            </p>
          </div>

          <div className="mt-6 grid md:grid-cols-3 gap-4">
            {YEARLY_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-xl p-5 bg-white flex flex-col ${
                  plan.recommended ? 'border-2 border-[#2B1810]' : 'border border-[#E4D9CB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#2B1810]">{plan.name}</h3>
                  {plan.recommended && (
                    <span className="text-[11px] font-semibold text-[#8F420F] bg-[#FBEFE5] px-2 py-0.5 rounded-md">
                      Popular
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#7A6658]">{plan.audience}</p>
                <div className="mt-3 flex items-baseline gap-1 tabular-nums">
                  <span className="font-display text-2xl font-bold text-[#2B1810]">
                    {formatINR(plan.price)}
                  </span>
                  <span className="text-xs text-[#7A6658]">/ year</span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-[#4A382E] flex-1">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C8641F]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={loading}
                  className={`mt-5 w-full min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
                    plan.recommended
                      ? 'bg-[#2B1810] text-white hover:bg-[#3A2217]'
                      : 'border border-[#D8CABB] bg-[#FAF5EE] text-[#2B1810] hover:bg-[#EFE5D8]'
                  }`}
                >
                  Continue with Google
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E4D9CB] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#7A6658]">
          <span>{APP_NAME}</span>
          <span>UPI: {PLATFORM_UPI_ID}</span>
        </div>
      </footer>
    </div>
  );
};
