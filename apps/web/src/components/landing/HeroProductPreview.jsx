import { useState } from 'react';
import { JopLogo } from '../JopLogo.jsx';

const SAMPLE_BARS = [38, 52, 46, 68, 61, 84, 72, 95, 79, 91];

const SAMPLE_TRANSACTIONS = [
  {
    id: 'JOP-8841',
    route: 'Open Payments → Treasury',
    amount: '1,450.00 ETB',
    status: 'Verified',
  },
  {
    id: 'JOP-8840',
    route: 'Telebirr (Chapa) → Store',
    amount: '680.00 ETB',
    status: 'Verified',
  },
  {
    id: 'JOP-8839',
    route: 'CBE Sandbox → Main Till',
    amount: '320.00 ETB',
    status: 'Pending',
  },
];

const CHECKOUT_OPTIONS = [
  {
    id: 'chapa-telebirr',
    title: 'Telebirr via Gateway',
    destination: 'Chapa Settlement (Demo)',
    badge: 'Gateway',
  },
  {
    id: 'open-payments',
    title: 'Open Payments Wallet',
    destination: 'Interledger ILP Wallet',
    badge: 'Standard',
  },
  {
    id: 'cbe-sandbox',
    title: 'CBE Transfer',
    destination: 'Sandbox Dev Mode',
    badge: 'Sandbox',
  },
];

export const HeroProductPreview = () => {
  const [selectedOption, setSelectedOption] = useState('chapa-telebirr');

  return (
    <div className="relative mx-auto w-full max-w-[600px] pb-14 lg:pb-16">
      {/* Soft ambient gradient glow visible on mobile/tablet behind the showcase */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] opacity-75 blur-2xl lg:hidden"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(135,57,216,0.35), transparent 55%), radial-gradient(circle at 85% 30%, rgba(255,101,94,0.32), transparent 55%), radial-gradient(circle at 50% 85%, rgba(112,217,245,0.4), transparent 60%)',
        }}
      />

      {/* Background Merchant Dashboard Card */}
      <div className="rounded-2xl border border-white/70 bg-white/95 p-4 shadow-[0_30px_70px_-15px_rgba(16,27,75,0.22)] backdrop-blur-md sm:p-5 lg:ml-10">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <JopLogo compact />
            <div>
              <p className="text-xs font-bold text-[#101B4B]">
                Jimma Coffee Roasters
              </p>
              <p className="text-[10px] text-slate-400">
                Merchant Workspace · ETB
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#101B4B]/6 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#2457D6] uppercase">
            Demo Preview · Sample Data
          </span>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-3.5 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-2.5">
            <p className="text-[10px] font-medium text-slate-500">
              Total Collections
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-[#101B4B] sm:text-base">
              48,920 ETB
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-2.5">
            <p className="text-[10px] font-medium text-slate-500">
              Successful
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-emerald-600 sm:text-base">
              124 paid
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-2.5">
            <p className="text-[10px] font-medium text-slate-500">
              Pending
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-amber-600 sm:text-base">
              3 open
            </p>
          </div>
        </div>

        {/* Chart + Receiving Accounts */}
        <div className="mt-3.5 grid gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-slate-100 bg-white p-3 sm:col-span-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold text-[#101B4B]">
                Payment Activity
              </p>
              <span className="text-[10px] font-medium text-slate-400">
                Last 10 days
              </span>
            </div>
            <div className="mt-3 flex h-20 items-end gap-1.5" aria-hidden="true">
              {SAMPLE_BARS.map((height, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-t-md transition-all"
                  style={{
                    height: `${height}%`,
                    background:
                      idx >= 7
                        ? 'linear-gradient(180deg, #2457D6 0%, #8739D8 100%)'
                        : '#E2E8F0',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3 sm:col-span-2">
            <p className="text-[11px] font-semibold text-[#101B4B]">
              Receiving Accounts
            </p>
            <div className="mt-2 space-y-1.5 text-[10px]">
              <div className="flex items-center justify-between rounded-lg bg-white px-2 py-1.5 shadow-2xs">
                <span className="font-medium text-slate-700">Open Payments</span>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white px-2 py-1.5 shadow-2xs">
                <span className="font-medium text-slate-700">Chapa Adapter</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#2457D6]" />
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white px-2 py-1.5 shadow-2xs">
                <span className="font-medium text-slate-700">CBE / Telebirr</span>
                <span className="rounded bg-slate-100 px-1 text-[9px] text-slate-500">
                  Sandbox
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="mt-3.5 rounded-xl border border-slate-100 bg-white p-3">
          <p className="text-[11px] font-semibold text-[#101B4B]">
            Recent Transactions
          </p>
          <div className="mt-2 divide-y divide-slate-100 text-[11px]">
            {SAMPLE_TRANSACTIONS.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between py-1.5"
              >
                <div>
                  <span className="font-mono font-semibold text-[#101B4B]">
                    {tx.id}
                  </span>
                  <span className="ml-2 text-slate-500">{tx.route}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#101B4B]">
                    {tx.amount}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                      tx.status === 'Verified'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {tx.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Floating Overlapping Checkout Card */}
      <div className="jop-animate-float relative z-10 mx-auto mt-[-28px] w-[92%] max-w-[305px] rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_28px_60px_-12px_rgba(16,27,75,0.28)] sm:mt-[-135px] sm:mr-auto sm:ml-0 lg:-ml-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <JopLogo compact />
            <div>
              <p className="text-[11px] font-bold text-[#101B4B]">
                Jimma Open Pay
              </p>
              <p className="text-[10px] text-slate-400">
                Jimma Specialty Beans
              </p>
            </div>
          </div>
          <span className="rounded-md bg-[#70D9F5]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#2457D6]">
            Demo
          </span>
        </div>

        <div className="mt-3 rounded-xl bg-[#F8FAFC] px-3 py-2">
          <p className="text-[10px] font-medium text-slate-500">Amount Due</p>
          <p className="text-lg font-extrabold tracking-tight text-[#101B4B]">
            1,250.00 <span className="text-xs font-semibold text-slate-500">ETB</span>
          </p>
        </div>

        <p className="mt-3 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
          Choose Payment Method
        </p>

        <div className="mt-1.5 space-y-1.5">
          {CHECKOUT_OPTIONS.map((opt) => {
            const active = selectedOption === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedOption(opt.id)}
                className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-[#2457D6] bg-[#2457D6]/5'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                      active ? 'border-[#2457D6]' : 'border-slate-300'
                    }`}
                  >
                    {active && (
                      <span className="h-2 w-2 rounded-full bg-[#2457D6]" />
                    )}
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold text-[#101B4B]">
                      {opt.title}
                    </p>
                    <p className="text-[9px] text-slate-500">
                      {opt.destination}
                    </p>
                  </div>
                </div>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600">
                  {opt.badge}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3">
          <div className="flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#2457D6] to-[#8739D8] px-3 py-2 text-xs font-semibold text-white shadow-sm">
            Continue to Pay · 1,250.00 ETB
          </div>
          <p className="mt-1.5 text-center text-[9px] text-slate-400">
            Interactive checkout preview · No real charge
          </p>
        </div>
      </div>
    </div>
  );
};
