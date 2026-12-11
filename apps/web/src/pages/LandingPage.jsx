import { useEffect, useState } from 'react';
import { JopLogo } from '../components/JopLogo.jsx';
import { HeroProductPreview } from '../components/landing/HeroProductPreview.jsx';
import { ProductShowcaseSections } from '../components/landing/ProductShowcaseSections.jsx';
import { extractPublicCode } from '../components/landing/paymentCode.js';

const TRUST_CAPABILITIES = [
  {
    title: 'Multiple Receiving Accounts',
    subtitle: 'Organize personal and workspace destinations',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
      />
    ),
  },
  {
    title: 'QR Code Payments',
    subtitle: 'Dynamic invoices and static multi-payer pots',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 3h2m4-3h-2v6h2v-2m-6 2h2"
      />
    ),
  },
  {
    title: 'Shareable Payment Links',
    subtitle: 'Guest checkout with no customer signup',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
      />
    ),
  },
  {
    title: 'Centralized Payment Tracking',
    subtitle: 'Immutable ledger, receipts, and CSV audit',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 17v-6m4 6V7m4 10v-3M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z"
      />
    ),
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Connect Receiving Accounts',
    description:
      'Connect supported receiving accounts with encrypted credentials at rest and choose which payment destinations merchants make available.',
    accent: 'from-[#2457D6] to-[#70D9F5]',
  },
  {
    step: '02',
    title: 'Create and Share',
    description:
      'Create dynamic checkout requests or static QR pots, limit allowed destinations when needed, and share public links with customers.',
    accent: 'from-[#8739D8] to-[#D83DAD]',
  },
  {
    step: '03',
    title: 'Track and Reconcile',
    description:
      'Follow payment attempts, verify authoritative completions, issue scoped digital receipts, and reconcile against CSV or provider checks.',
    accent: 'from-[#D83DAD] to-[#FF655E]',
  },
];

const FEATURE_ITEMS = [
  {
    title: 'Multiple Receiving Accounts',
    description:
      'Connect and isolate personal ETB accounts or workspace merchant accounts with encrypted adapter credentials.',
    span: 'lg:col-span-2',
    badge: 'Core Infrastructure',
  },
  {
    title: 'QR Code Generation',
    description:
      'Automatically render scannable QR codes for every dynamic invoice and static collection request.',
    span: 'lg:col-span-1',
  },
  {
    title: 'Payment Links',
    description:
      'Instant `/pay/:code` links that let customers pick an available route and pay without creating an account.',
    span: 'lg:col-span-1',
  },
  {
    title: 'Payment Request Management',
    description:
      'Support dynamic one-time invoices as well as static Care Funds and Iqub pots with collection progress and cancellation controls.',
    span: 'lg:col-span-2',
  },
  {
    title: 'Transaction Tracking',
    description:
      'Immutable verified ledger records keeping sender method, receiver destination, and route type distinct.',
    span: 'lg:col-span-1',
  },
  {
    title: 'Digital Receipts',
    description:
      'Downloadable or shareable receipt references scoped safely to guest checkout tokens and merchant teams.',
    span: 'lg:col-span-1',
  },
  {
    title: 'Payment Reconciliation',
    description:
      'Compare ledger transactions against provider checks or uploaded CSV statements without mutating records.',
    span: 'lg:col-span-2',
  },
  {
    title: 'Workspace Management',
    description:
      'Multi-member RBAC workspaces with Owner, Admin, Finance, Cashier, and Viewer permissions plus audit logs.',
    span: 'lg:col-span-2',
  },
];

const PAYMENT_CHANNELS = [
  {
    name: 'Open Payments / Interledger',
    status: 'Standard HTTP Client',
    statusTone: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    details:
      'Implements wallet discovery, GNAP grants, quotes, and RFC 9421 Ed25519 HTTP message signing. Requires valid Interledger wallet addresses and keys.',
  },
  {
    name: 'Chapa Gateway Adapter',
    status: 'Configurable API Client',
    statusTone: 'bg-[#2457D6]/10 text-[#2457D6] ring-[#2457D6]/20',
    details:
      'Implements Chapa v1 initialize/verify HTTP requests and HMAC-SHA256 webhook signature checks. Requires your own Chapa secret key; no bundled credentials or partnership.',
  },
  {
    name: 'CBE, Telebirr & Mock Adapters',
    status: 'Sandbox / Simulated Only',
    statusTone: 'bg-amber-50 text-amber-800 ring-amber-200',
    details:
      'Simulated development channels gated behind ALLOW_MOCK_PROVIDER for instruction flows and webhook testing. Not live banking or telecom connections.',
  },
];

export const LandingPage = ({ navigate }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lookupInput, setLookupInput] = useState('');
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLookupSubmit = (e) => {
    e.preventDefault();
    const result = extractPublicCode(lookupInput);
    if (result.error) {
      setLookupError(result.error);
      return;
    }
    setLookupError('');
    navigate(`/pay/${encodeURIComponent(result.publicCode)}`);
  };

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#101B4B]">
      {/* Sticky Minimal Navigation */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-all duration-200 ${
          scrolled
            ? 'border-b border-slate-200/80 bg-white/95 shadow-xs backdrop-blur-md'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between px-5 sm:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="focus:outline-none"
          >
            <JopLogo variant={scrolled ? 'dark' : 'light'} />
          </a>

          <nav
            aria-label="Primary navigation"
            className={`hidden items-center gap-7 text-sm font-semibold md:flex ${
              scrolled ? 'text-[#101B4B]/85' : 'text-white/95'
            }`}
          >
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className={`transition ${
                scrolled ? 'hover:text-[#2457D6]' : 'hover:text-white/75'
              }`}
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className={`transition ${
                scrolled ? 'hover:text-[#2457D6]' : 'hover:text-white/75'
              }`}
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('channels')}
              className={`inline-flex items-center gap-1 transition ${
                scrolled ? 'hover:text-[#2457D6]' : 'hover:text-white/75'
              }`}
            >
              <span>Payment Channels</span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
                className="opacity-75"
              >
                <path
                  d="M3 4.5L6 7.5L9 4.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className={`transition ${
                scrolled ? 'hover:text-[#2457D6]' : 'hover:text-white/75'
              }`}
            >
              About
            </button>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                scrolled
                  ? 'text-[#101B4B] hover:bg-slate-100'
                  : 'text-white hover:bg-white/15'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold shadow-sm transition ${
                scrolled
                  ? 'bg-[#2457D6] text-white hover:bg-[#101B4B]'
                  : 'bg-white text-[#101B4B] hover:bg-white/90'
              }`}
            >
              <span>Create Account</span>
              <span aria-hidden="true">›</span>
            </button>
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className={`rounded-xl p-2 md:hidden ${
              scrolled ? 'text-[#101B4B]' : 'text-white'
            }`}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              {mobileMenuOpen ? (
                <path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-b border-slate-200 bg-white px-5 py-4 shadow-lg md:hidden">
            <div className="flex flex-col gap-3 text-sm font-semibold text-[#101B4B]">
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="text-left hover:text-[#2457D6]"
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('how-it-works')}
                className="text-left hover:text-[#2457D6]"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('channels')}
                className="text-left hover:text-[#2457D6]"
              >
                Payment Channels
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('about')}
                className="text-left hover:text-[#2457D6]"
              >
                About
              </button>
              <div className="mt-2 flex gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="flex-1 rounded-full border border-slate-300 px-4 py-2 text-center font-semibold text-[#101B4B]"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="flex-1 rounded-full bg-[#2457D6] px-4 py-2 text-center font-semibold text-white"
                >
                  Create Account
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section with Stripe-Inspired Diagonal Gradient & Overlapping Showcase */}
      <section id="top" className="jop-hero-canvas pt-28 pb-16 sm:pt-32 lg:pt-36 lg:pb-20">
        <div className="jop-hero-gradient" aria-hidden="true" />

        <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Hero Column */}
            <div className="jop-animate-enter pt-4 lg:col-span-6 lg:pt-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#101B4B]/10 bg-white/95 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#2457D6] uppercase shadow-xs backdrop-blur-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-[#8739D8]" />
                ONE PLATFORM · MULTIPLE PAYMENT OPTIONS
              </div>

              <h1 className="mt-6 text-[44px] leading-[1.03] font-extrabold tracking-[-0.035em] text-[#101B4B] sm:text-[62px] xl:text-[78px]">
                Payment{' '}
                <span className="jop-headline-emphasis">infrastructure</span>{' '}
                for your business.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Bring your receiving accounts together, create payment links and
                QR codes, and manage your collections from one simple platform.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#101B4B] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_-8px_rgba(16,27,75,0.45)] transition hover:bg-[#2457D6]"
                >
                  <span>Get Started</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('how-it-works')}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-[#101B4B] transition hover:border-[#2457D6]/40 hover:bg-[#F8FAFC]"
                >
                  <span>Explore the Platform</span>
                </button>
              </div>

              {/* Compact Guest Payment Request Lookup */}
              <form
                onSubmit={handleLookupSubmit}
                noValidate
                className="mt-9 max-w-lg rounded-2xl border border-slate-200/90 bg-[#F8FAFC]/95 p-4 shadow-xs"
              >
                <label
                  htmlFor="landing-payment-lookup"
                  className="block text-xs font-bold tracking-wide text-[#101B4B]"
                >
                  Already have a payment request?
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="landing-payment-lookup"
                    type="text"
                    value={lookupInput}
                    onChange={(e) => {
                      setLookupInput(e.target.value);
                      if (lookupError) setLookupError('');
                    }}
                    placeholder="Enter code (e.g. jop_ab12cd) or /pay/..."
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#101B4B] placeholder:text-slate-400 focus:border-[#2457D6] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-[#2457D6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#101B4B]"
                  >
                    Open Payment
                  </button>
                </div>
                {lookupError && (
                  <p
                    role="alert"
                    className="mt-2 text-xs font-medium text-[#FF655E]"
                  >
                    {lookupError}
                  </p>
                )}
              </form>
            </div>

            {/* Right Hero Column — Layered Product Showcase */}
            <div className="jop-animate-enter lg:col-span-6">
              <HeroProductPreview />
            </div>
          </div>
        </div>
      </section>

      {/* Trust / Value Strip */}
      <section className="border-y border-slate-100 bg-white py-10">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          {TRUST_CAPABILITIES.map((item) => (
            <div key={item.title} className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2457D6]/8 text-[#2457D6]">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  {item.icon}
                </svg>
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#101B4B]">
                  {item.title}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                  {item.subtitle}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.14em] text-[#2457D6] uppercase">
              How It Works
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#101B4B] sm:text-4xl">
              From payment request to payment confirmation.
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="relative rounded-3xl border border-slate-200/80 bg-[#F8FAFC] p-7 transition hover:-translate-y-0.5 hover:border-slate-300"
              >
                <div
                  className={`inline-flex h-10 items-center rounded-full bg-gradient-to-r ${item.accent} px-3.5 text-xs font-extrabold tracking-wider text-white`}
                >
                  {item.step}
                </div>
                <h3 className="mt-5 text-lg font-bold text-[#101B4B]">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Alternating Product Showcases */}
      <ProductShowcaseSections onGetStarted={() => navigate('/register')} />

      {/* Features Editorial Grid */}
      <section id="features" className="bg-[#F8FAFC] py-20 lg:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.14em] text-[#8739D8] uppercase">
                Platform Capabilities
              </p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#101B4B] sm:text-4xl">
                Everything needed to collect, verify, and audit.
              </h2>
            </div>
          </div>

          <div className="mt-12 grid gap-5 lg:grid-cols-4">
            {FEATURE_ITEMS.map((feature) => (
              <div
                key={feature.title}
                className={`${feature.span} group rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs transition hover:border-[#2457D6]/35 hover:shadow-md`}
              >
                {feature.badge && (
                  <span className="mb-3 inline-flex rounded-full bg-[#2457D6]/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#2457D6] uppercase">
                    {feature.badge}
                  </span>
                )}
                <h3 className="text-base font-bold text-[#101B4B] group-hover:text-[#2457D6]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Honest Payment Channels Section */}
      <section id="channels" className="bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.14em] text-[#2457D6] uppercase">
              Payment Channels
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#101B4B] sm:text-4xl">
              Transparent adapter architecture by channel.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Jimma Open Pay separates adapter protocols from checkout workflows
              and explicitly labels simulated development channels so test payments
              are never confused with live settlement.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {PAYMENT_CHANNELS.map((channel) => (
              <div
                key={channel.name}
                className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-[#F8FAFC] p-6"
              >
                <div>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${channel.statusTone}`}
                  >
                    {channel.status}
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-[#101B4B]">
                    {channel.name}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {channel.details}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-6 text-xs text-slate-500">
            Note: Direct live institutional integrations with Ethiopian commercial
            banks or telecom mobile money APIs (such as live Awash, CBE, or
            Telebirr production rails) are not bundled or claimed without
            merchant-supplied gateway credentials.
          </p>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="border-t border-slate-100 bg-[#F8FAFC] py-20">
        <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
          <p className="text-xs font-bold tracking-[0.14em] text-[#2457D6] uppercase">
            About Jimma Open Pay
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#101B4B] sm:text-4xl">
            Making payment collection simpler.
          </h2>
          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
            Merchants, community organizers, and individuals frequently manage
            receiving accounts, customer payment links, receipts, and bank
            reconciliation across disconnected tools. Jimma Open Pay brings
            receiving options, QR and link requests, verified transaction records,
            and reconciliation workflows together in one structured platform.
          </p>
        </div>
      </section>

      {/* Final Colorful Gradient CTA */}
      <section className="px-5 py-16 sm:px-8">
        <div className="jop-cta-gradient mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-7 py-14 text-center text-white shadow-[0_28px_70px_-20px_rgba(16,27,75,0.4)] sm:px-14 sm:py-16">
          <h2 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">
            Bring your payment collection together.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base text-white/85">
            Start managing your receiving accounts and payment requests from one
            place.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#101B4B] shadow-md transition hover:bg-white/90"
            >
              Get Started →
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="rounded-full border border-white/35 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              Sign In
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-12">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-2">
            <JopLogo variant="dark" />
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-500">
              Unified payment request, guest checkout, transaction ledger, and
              reconciliation platform for ETB and Open Payments workflows.
            </p>
          </div>

          <div>
            <p className="text-xs font-bold tracking-wider text-[#101B4B] uppercase">
              Product
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('features')}
                  className="hover:text-[#2457D6]"
                >
                  Features
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('how-it-works')}
                  className="hover:text-[#2457D6]"
                >
                  How It Works
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('channels')}
                  className="hover:text-[#2457D6]"
                >
                  Payment Channels
                </button>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold tracking-wider text-[#101B4B] uppercase">
              Account
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="hover:text-[#2457D6]"
                >
                  Sign In
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="hover:text-[#2457D6]"
                >
                  Create Account
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('about')}
                  className="hover:text-[#2457D6]"
                >
                  About
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-6xl border-t border-slate-100 px-5 pt-6 text-xs text-slate-400 sm:px-8">
          © {new Date().getFullYear()} Jimma Open Pay (JOP).
        </div>
      </footer>
    </div>
  );
};
