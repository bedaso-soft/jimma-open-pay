const MERCHANT_LEDGER_ROWS = [
  {
    ref: 'TX-4910',
    method: 'Telebirr → Chapa',
    amount: '2,400.00 ETB',
    status: 'Verified',
  },
  {
    ref: 'TX-4909',
    method: 'Open Payments → ILP',
    amount: '1,850.00 ETB',
    status: 'Verified',
  },
  {
    ref: 'TX-4908',
    method: 'CBE Sandbox → Account',
    amount: '750.00 ETB',
    status: 'Simulated',
  },
];

export const ProductShowcaseSections = ({ onGetStarted }) => (
  <section className="bg-white py-20 lg:py-24">
    <div className="mx-auto max-w-6xl space-y-24 px-5 sm:px-8">
      {/* Block 1: Merchant Experience */}
      <div className="grid items-center gap-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <span className="inline-flex items-center rounded-full bg-[#2457D6]/10 px-3 py-1 text-xs font-semibold text-[#2457D6]">
            Merchant Experience
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#101B4B] sm:text-4xl">
            Your payment activity. One clear view.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Track real-time collections across personal and shared team workspaces,
            inspect receiving account balances, and reconcile ledger totals against
            provider statements without mixing test payments with live records.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-slate-700">
            <li className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#2457D6]" />
              Separate verified real totals from simulated sandbox transactions
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#8739D8]" />
              Role-based access across Owner, Admin, Finance, and Cashier seats
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#FF655E]" />
              CSV statement import with item-by-item discrepancy resolution
            </li>
          </ul>
          <button
            type="button"
            onClick={onGetStarted}
            className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-[#2457D6] hover:text-[#101B4B]"
          >
            Open Merchant Workspace <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-3xl border border-slate-200/80 bg-[#F8FAFC] p-5 shadow-[0_24px_60px_-20px_rgba(16,27,75,0.14)] sm:p-7">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Collections Overview
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold text-[#101B4B]">
                    142,850.00 ETB
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
                  Sample Dashboard View
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[#F8FAFC] p-3">
                  <p className="text-[11px] text-slate-500">Active Links</p>
                  <p className="mt-1 text-base font-bold text-[#101B4B]">18</p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3">
                  <p className="text-[11px] text-slate-500">Receiving Rails</p>
                  <p className="mt-1 text-base font-bold text-[#2457D6]">3 connected</p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3">
                  <p className="text-[11px] text-slate-500">Audit Status</p>
                  <p className="mt-1 text-base font-bold text-emerald-600">Matched</p>
                </div>
              </div>

              <div className="mt-5 space-y-2">
                {MERCHANT_LEDGER_ROWS.map((row) => (
                  <div
                    key={row.ref}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-[#101B4B]">
                        {row.ref}
                      </span>
                      <span className="text-slate-600">{row.method}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-[#101B4B]">
                        {row.amount}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          row.status === 'Verified'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-violet-50 text-violet-700'
                        }`}
                      >
                        {row.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Block 2: Customer Experience */}
      <div className="grid items-center gap-12 lg:grid-cols-12">
        <div className="order-2 lg:order-1 lg:col-span-6">
          <div className="relative mx-auto max-w-[360px] rounded-[2.25rem] border border-slate-200 bg-[#F8FAFC] p-4 shadow-[0_28px_65px_-18px_rgba(16,27,75,0.2)]">
            <div className="rounded-[1.6rem] border border-slate-200/80 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-[#2457D6] uppercase">
                  Abebe Roastery · Sample
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Active Request
                </span>
              </div>

              <h3 className="mt-2 text-base font-bold text-[#101B4B]">
                Monthly Coffee Subscription
              </h3>

              <div className="mt-3 rounded-2xl bg-[#101B4B] p-4 text-white">
                <p className="text-[11px] text-slate-300">Requested Amount</p>
                <p className="mt-0.5 text-2xl font-extrabold">850.00 ETB</p>
              </div>

              <div className="mt-4 space-y-2">
                <div className="rounded-xl border border-[#2457D6] bg-[#2457D6]/5 p-2.5 text-xs">
                  <p className="font-semibold text-[#101B4B]">
                    Open Payments Wallet (Interledger)
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Delivers to: Abebe Treasury · Standard Client
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-2.5 text-xs">
                  <p className="font-semibold text-[#101B4B]">
                    Telebirr / CBE (via Chapa Gateway)
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Hosted gateway checkout route
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] text-emerald-900">
                <p className="font-semibold">Clear Status & Digital Receipt</p>
                <p className="mt-0.5 text-emerald-700">
                  Generates a scoped receipt reference immediately once verified.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="order-1 lg:order-2 lg:col-span-6">
          <span className="inline-flex items-center rounded-full bg-[#8739D8]/10 px-3 py-1 text-xs font-semibold text-[#8739D8]">
            Customer Experience
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#101B4B] sm:text-4xl">
            A simpler way for customers to pay.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Customers scan your QR code or open a link in seconds—no account signup
            required. They see only the payment methods your request supports, follow
            clear instructions, and receive an immutable receipt once verified.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4">
              <p className="text-sm font-bold text-[#101B4B]">
                No Payer Login Required
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Scoped session tokens protect guest checkout attempts and receipts.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4">
              <p className="text-sm font-bold text-[#101B4B]">
                Dynamic & Static Modes
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Fixed invoice amounts or open-amount static QR pots for Iqub & Care Funds.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
);
