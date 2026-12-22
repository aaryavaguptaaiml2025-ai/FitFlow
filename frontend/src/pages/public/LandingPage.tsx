import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  QrCode,
  ShieldCheck,
  CalendarClock,
  Users,
  BarChart3,
  Lock,
  Check,
  ChevronDown,
  Menu,
  X,
  IndianRupee,
  CheckCircle2,
} from 'lucide-react';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { useAuth } from '../../context/AuthContext';

const FEATURES = [
  {
    icon: QrCode,
    title: 'Walk-in QR Registration',
    description:
      'Generate a unique gym QR poster. New members scan, pick a plan, and register from their phone in under 60 seconds.',
  },
  {
    icon: IndianRupee,
    title: 'Direct UPI QR Payments',
    description:
      'Use your existing gym UPI QR and UPI ID. Collect 100% of fees directly in your bank account with zero gateway charges.',
  },
  {
    icon: ShieldCheck,
    title: 'Manual UTR Verification',
    description:
      'Members submit their UTR reference and optional screenshot. You verify in your bank app and approve with one click.',
  },
  {
    icon: CalendarClock,
    title: 'Automated Expiry & Renewals',
    description:
      'Automatic 3-day expiring-soon alerts, scheduled status updates, and early renewals that never shorten remaining days.',
  },
  {
    icon: BarChart3,
    title: 'Real-Time Revenue Reports',
    description:
      'Track monthly collections, pending dues, active headcount, and export clean CSV reports for your accountant.',
  },
  {
    icon: Lock,
    title: 'Strict Gym Data Isolation',
    description:
      'Multi-tenant PostgreSQL Row Level Security ensures every gym’s members, plans, and payment proofs stay completely isolated.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Onboard with a Private Code',
    description:
      'Request an invite code from FitFlow Admin, create your gym workspace, and get activated for your front desk.',
  },
  {
    step: '02',
    title: 'Set Up Plans & Your UPI QR',
    description:
      'Add Monthly, Quarterly, Half-Yearly, Yearly, or Custom plans, upload your existing UPI QR, and print your join poster.',
  },
  {
    step: '03',
    title: 'Verify & Grow Effortlessly',
    description:
      'Members register via QR and submit UTRs. Approve payments manually in seconds while FitFlow tracks every expiry.',
  },
];

const PRICING_TIERS = [
  {
    name: 'Single Gym',
    price: '₹499',
    period: '/month',
    description: '₹6499 for first month setup',
    featured: false,
    items: [
      'Unlimited members & plans',
      'Unique QR registration poster',
      'Direct UPI QR + UTR verification',
      '3-day expiry tracking & CSV exports',
    ],
  },
  {
    name: 'Pro Studio',
    price: '₹999',
    period: '/month',
    description: '₹6999 for first month setup',
    featured: true,
    items: [
      'Everything in Single Gym',
      'Private payment screenshot vault',
      'Early renewal day-preservation engine',
      'Priority onboarding & data migration',
    ],
  },
  {
    name: 'Multi-Branch',
    price: 'Custom',
    period: '',
    description: 'Dedicated tenant isolation across multiple gym branches under one group.',
    featured: false,
    items: [
      'Separate isolated workspace per branch',
      'Dedicated branch QR onboarding links',
      'Custom member ID prefixes',
      'Direct founder support',
    ],
  },
];

const FAQS = [
  {
    q: 'Why does gym owner registration require a private access code?',
    a: 'FitFlow is an invite-only commercial SaaS. Distributing private single-use access codes keeps onboarding curated, verified, and free from spam accounts.',
  },
  {
    q: 'Do you charge any transaction fees on membership payments?',
    a: 'Zero. Members pay directly to your existing UPI QR code or UPI ID. Money goes straight into your bank account without payment gateway deductions.',
  },
  {
    q: 'Are UPI payments approved automatically when a member enters a UTR?',
    a: 'Never. FitFlow marks submissions as Pending Verification so you can confirm the actual credit in your bank or UPI app before activating the membership.',
  },
  {
    q: 'What happens when a member renews before their current plan expires?',
    a: 'Early renewals automatically start the day after the member’s active plan ends, so existing paid days are never cut short.',
  },
  {
    q: 'Do my gym members need an access code to join?',
    a: 'No. Once your gym is activated, members simply scan your gym’s QR code or open your /join/your-gym link and register directly.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<'overview' | 'verify' | 'qr'>('overview');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const dashboardHref = user?.role === 'super_admin' ? '/super-admin' : '/dashboard';

  return (
    <div className="min-h-screen bg-[#F4F7F2] text-[#17251D]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E5EBE3] bg-[#F4F7F2]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center">
            <FitFlowLogo variant="wordmark" size="md" />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#68756B] md:flex">
            <a href="#features" className="transition hover:text-[#17251D]">
              Features
            </a>
            <a href="#how-it-works" className="transition hover:text-[#17251D]">
              How it works
            </a>
            <a href="#pricing" className="transition hover:text-[#17251D]">
              Pricing
            </a>
            <a href="#faq" className="transition hover:text-[#17251D]">
              FAQ
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            {user ? (
              <Link to={dashboardHref} className="btn-primary">
                Open Dashboard
                <ArrowRight className="h-4 w-4 text-[#A6D957]" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-secondary">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary">
                  Request Access
                  <ArrowRight className="h-4 w-4 text-[#A6D957]" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-xl border border-[#E5EBE3] bg-white p-2 text-[#17251D] md:hidden"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-[#E5EBE3] bg-white px-4 py-4 md:hidden"
            >
              <div className="flex flex-col gap-3 text-sm font-medium text-[#17251D]">
                <a href="#features" onClick={() => setMobileMenuOpen(false)}>
                  Features
                </a>
                <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
                  How it works
                </a>
                <a href="#pricing" onClick={() => setMobileMenuOpen(false)}>
                  Pricing
                </a>
                <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                  FAQ
                </a>
                <div className="mt-2 flex flex-col gap-2 border-t border-[#E5EBE3] pt-3">
                  {user ? (
                    <Link to={dashboardHref} className="btn-primary w-full">
                      Open Dashboard
                    </Link>
                  ) : (
                    <>
                      <Link to="/login" className="btn-secondary w-full">
                        Sign in
                      </Link>
                      <Link to="/register" className="btn-primary w-full">
                        Request Access
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-tone-green-bg via-canvas to-canvas px-4 pb-14 pt-14 sm:px-6 sm:pt-20">
        <div
          className="pointer-events-none absolute left-1/2 top-0 -z-0 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-accent/25 via-tone-blue-chip/35 to-tone-violet-chip/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-tone-green-border bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm">
              <span className="h-2 w-2 rounded-full bg-brand-600" />
              Private Invite-Only Gym Management SaaS
            </span>

            <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-primary sm:text-5xl lg:text-6xl">
              Run your gym.
              <span className="block text-primary">
                Not the{' '}
                <span className="relative inline-block">
                  <span className="relative z-10">paperwork.</span>
                  <span
                    className="absolute bottom-1 left-0 right-0 -z-0 h-3 rounded-full bg-gradient-to-r from-accent via-brand-500/75 to-tone-blue-border sm:bottom-1.5 sm:h-4"
                    aria-hidden="true"
                  />
                </span>
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#68756B] sm:text-lg">
              Smarter memberships, simpler payments and complete control of your gym — all in one
              place.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to="/register" className="btn-primary w-full px-6 py-3 text-sm sm:w-auto">
                Request Access
                <ArrowRight className="h-4 w-4 text-[#A6D957]" />
              </Link>
              <a href="#features" className="btn-secondary w-full px-6 py-3 text-sm sm:w-auto">
                Explore Features
              </a>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#68756B]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#16A34A]" /> Zero payment gateway fees
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#16A34A]" /> Works with your existing UPI QR
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#16A34A]" /> Mobile-first member onboarding
              </span>
            </div>
          </motion.div>
        </div>

        {/* Interactive Product Dashboard Preview */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="mx-auto mt-14 max-w-5xl"
        >
          <div className="overflow-hidden rounded-3xl border border-[#E5EBE3] bg-white shadow-elevated">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EBE3] bg-[#F4F7F2]/60 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E5EBE3]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E5EBE3]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#A6D957]" />
                <span className="ml-2 text-xs font-semibold text-[#68756B]">
                  fitflow workspace preview
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-[#E5EBE3] bg-white p-1">
                {[
                  { id: 'overview', label: 'Owner Overview' },
                  { id: 'verify', label: 'UTR Verification' },
                  { id: 'qr', label: 'Member QR Flow' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPreviewTab(t.id as typeof previewTab)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      previewTab === t.id
                        ? 'bg-[#17251D] text-white'
                        : 'text-[#68756B] hover:text-[#17251D]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 sm:p-8">
              <AnimatePresence mode="wait">
                {previewTab === 'overview' && (
                  <motion.div
                    key="overview"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-5"
                  >
                    <div className="grid gap-3 sm:grid-cols-4">
                      {[
                        {
                          label: 'Active Members',
                          value: '184',
                          note: '94% retention',
                          cls: 'border-tone-green-border bg-gradient-to-br from-white to-tone-green-bg',
                        },
                        {
                          label: 'Monthly Collected',
                          value: '₹2,42,500',
                          note: 'Direct to bank',
                          cls: 'border-tone-violet-border bg-gradient-to-br from-white to-tone-violet-bg',
                        },
                        {
                          label: 'Expiring in 3 Days',
                          value: '7',
                          note: 'Highlighted automatically',
                          cls: 'border-tone-amber-border bg-gradient-to-br from-white to-tone-amber-bg',
                        },
                        {
                          label: 'Pending Review',
                          value: '3',
                          note: 'Awaiting UTR check',
                          cls: 'border-tone-blue-border bg-gradient-to-br from-white to-tone-blue-bg',
                        },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className={`rounded-2xl border p-4 ${kpi.cls}`}
                        >
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                            {kpi.label}
                          </p>
                          <p className="mt-1.5 font-display text-2xl font-bold text-primary">
                            {kpi.value}
                          </p>
                          <p className="mt-1 text-xs text-muted">{kpi.note}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-4 md:grid-cols-5">
                      <div className="rounded-2xl border border-[#E5EBE3] p-4 md:col-span-3">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#68756B]">
                            6-Month Collection Trend
                          </p>
                          <span className="rounded-full bg-[#A6D957]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#17251D]">
                            Live DB Sync
                          </span>
                        </div>
                        <div className="mt-5 flex h-32 items-end gap-3 px-2">
                          {[48, 62, 55, 76, 84, 96].map((h, i) => (
                            <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                              <div
                                className="w-full rounded-t-lg transition-all"
                                style={{
                                  height: `${h}%`,
                                  backgroundColor: [
                                    '#3B82F6',
                                    '#0EA5E9',
                                    '#10B981',
                                    '#7C3AED',
                                    '#89C734',
                                    '#16A34A',
                                  ][i],
                                }}
                              />
                              <span className="text-[10px] font-medium text-[#68756B]">
                                {['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[#E5EBE3] p-4 md:col-span-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#68756B]">
                          Expiring Soon
                        </p>
                        <div className="mt-3 space-y-2.5">
                          {[
                            { name: 'Rohan Deshmukh', plan: 'Quarterly', due: 'Tomorrow' },
                            { name: 'Sneha Nair', plan: 'Monthly', due: 'In 2 days' },
                            { name: 'Vikram Singh', plan: 'Half-Yearly', due: 'In 3 days' },
                          ].map((m) => (
                            <div
                              key={m.name}
                              className="flex items-center justify-between rounded-xl bg-[#F4F7F2] px-3 py-2"
                            >
                              <div>
                                <p className="text-xs font-semibold text-[#17251D]">{m.name}</p>
                                <p className="text-[11px] text-[#68756B]">{m.plan}</p>
                              </div>
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-[#D97706]">
                                {m.due}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {previewTab === 'verify' && (
                  <motion.div
                    key="verify"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EBE3] bg-[#F4F7F2]/50 p-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#17251D]">Ananya Kulkarni</span>
                          <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs text-[#68756B] border border-[#E5EBE3]">
                            IRON-0142
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#68756B]">
                          Quarterly Plan · <strong className="text-[#17251D]">₹3,200</strong> · UTR:{' '}
                          <span className="font-mono font-semibold text-[#17251D]">432198765412</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-xl border border-[#E5EBE3] bg-white px-3 py-1.5 text-xs font-semibold text-[#17251D]">
                          View Proof
                        </span>
                        <span className="rounded-xl bg-[#A6D957] px-3 py-1.5 text-xs font-bold text-[#17251D]">
                          Approve & Activate
                        </span>
                      </div>
                    </div>
                    <p className="text-center text-xs text-[#68756B]">
                      Duplicate UTRs and double-approvals are blocked automatically at the PostgreSQL
                      transaction level.
                    </p>
                  </motion.div>
                )}

                {previewTab === 'qr' && (
                  <motion.div
                    key="qr"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="grid items-center gap-6 sm:grid-cols-2"
                  >
                    <div className="rounded-2xl border border-[#E5EBE3] bg-[#F4F7F2]/60 p-5 text-center">
                      <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl border border-[#E5EBE3] bg-white">
                        <QrCode className="h-16 w-16 text-[#17251D]" />
                      </div>
                      <p className="mt-3 text-sm font-bold text-[#17251D]">Scan at Reception</p>
                      <p className="mt-1 text-xs text-[#68756B]">
                        Opens <span className="font-mono">/join/your-gym</span> on any phone
                      </p>
                    </div>
                    <div className="space-y-2.5 text-sm">
                      {[
                        'Member picks plan & start date',
                        'Server locks exact plan fee',
                        'Displays your gym UPI QR code',
                        'Member submits UTR & screenshot',
                        'Owner verifies & membership activates',
                      ].map((step) => (
                        <div key={step} className="flex items-center gap-2.5">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                          <span className="text-[#17251D]">{step}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Features Section */}
      <section id="features" className="border-t border-[#E5EBE3] bg-white px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-[#68756B]">
              Built for real gym floors
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-[#17251D] sm:text-4xl">
              Everything you need. Nothing you don&apos;t.
            </h2>
            <p className="mt-3 text-base text-[#68756B]">
              Designed to replace messy paper registers and manual spreadsheets without forcing
              expensive payment gateways.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, idx) => {
              const Icon = f.icon;
              const chipStyles = [
                'bg-tone-green-chip text-tone-green-text ring-1 ring-tone-green-border',
                'bg-tone-violet-chip text-tone-violet-text ring-1 ring-tone-violet-border',
                'bg-tone-blue-chip text-tone-blue-text ring-1 ring-tone-blue-border',
                'bg-tone-amber-chip text-tone-amber-text ring-1 ring-tone-amber-border',
                'bg-tone-green-chip text-tone-green-text ring-1 ring-tone-green-border',
                'bg-tone-red-chip text-tone-red-text ring-1 ring-tone-red-border',
              ][idx % 6];
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-[#E5EBE3] bg-[#F4F7F2]/40 p-6 transition hover:border-[#CFD9CC] hover:bg-white hover:shadow-card"
                >
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${chipStyles}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-[#17251D]">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#68756B]">{f.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How FitFlow Works */}
      <section id="how-it-works" className="border-t border-[#E5EBE3] bg-[#F4F7F2] px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-widest text-[#68756B]">
              Simple workflow
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-[#17251D] sm:text-4xl">
              Live in your gym in three steps
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.step} className="card p-6">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#A6D957] font-display text-sm font-extrabold text-[#17251D]">
                  {s.step}
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-[#17251D]">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#68756B]">{s.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-[#E5EBE3] bg-white px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-widest text-[#68756B]">
              Transparent pricing
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-[#17251D] sm:text-4xl">
              Simple plans for gyms of every size
            </h2>
            <p className="mt-3 text-sm text-[#68756B]">
              All plans include private invite-code onboarding and zero per-transaction fees.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`flex flex-col justify-between rounded-2xl border p-7 ${
                  tier.featured
                    ? 'border-[#17251D] bg-[#17251D] text-white shadow-elevated'
                    : 'border-[#E5EBE3] bg-[#F4F7F2]/40 text-[#17251D]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3
                      className={`font-display text-lg font-bold ${
                        tier.featured ? 'text-white' : 'text-[#17251D]'
                      }`}
                    >
                      {tier.name}
                    </h3>
                    {tier.featured && (
                      <span className="rounded-full bg-[#A6D957] px-2.5 py-0.5 text-[11px] font-bold text-[#17251D]">
                        Most Popular
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display text-4xl font-extrabold">{tier.price}</span>
                    {tier.period && (
                      <span
                        className={`text-sm ${
                          tier.featured ? 'text-white/70' : 'text-[#68756B]'
                        }`}
                      >
                        {tier.period}
                      </span>
                    )}
                  </div>

                  <p
                    className={`mt-3 text-sm ${
                      tier.featured ? 'text-white/80' : 'text-[#68756B]'
                    }`}
                  >
                    {tier.description}
                  </p>

                  <ul className="mt-6 space-y-2.5 text-sm">
                    {tier.items.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            tier.featured ? 'text-[#A6D957]' : 'text-[#16A34A]'
                          }`}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/register"
                  className={`mt-8 w-full ${tier.featured ? 'btn-accent' : 'btn-primary'}`}
                >
                  Request Access
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-[#E5EBE3] bg-[#F4F7F2] px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-widest text-[#68756B]">FAQ</span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-[#17251D]">
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-10 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-sm font-bold text-[#17251D]">{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#68756B] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <p className="border-t border-[#E5EBE3] px-5 py-4 text-sm leading-relaxed text-[#68756B]">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5EBE3] bg-white px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <FitFlowLogo variant="wordmark" size="md" />
            <p className="mt-2 text-sm text-[#68756B]">
              Smarter memberships. Simpler payments. Better management.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-sm font-medium text-[#68756B]">
            <a href="#features" className="hover:text-[#17251D]">
              Features
            </a>
            <a href="#pricing" className="hover:text-[#17251D]">
              Pricing
            </a>
            <Link to="/login" className="hover:text-[#17251D]">
              Owner Login
            </Link>
            <Link to="/register" className="font-semibold text-[#17251D] hover:underline">
              Private Registration
            </Link>
          </div>
        </div>
        <div className="mx-auto mt-8 flex max-w-6xl items-center justify-between border-t border-[#E5EBE3] pt-6 text-xs text-[#68756B]">
          <span>© {new Date().getFullYear()} fitflow. All rights reserved.</span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" /> Built for gyms across India
          </span>
        </div>
      </footer>
    </div>
  );
}
