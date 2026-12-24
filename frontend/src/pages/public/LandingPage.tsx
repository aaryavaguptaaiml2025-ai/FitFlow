import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  AnimatePresence,
  useTransform,
  useMotionValue,
  useSpring,
  useReducedMotion,
} from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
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

gsap.registerPlugin(ScrollTrigger, useGSAP);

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

const PREVIEW_BARS = [
  { month: 'Jul', height: 48, className: 'bg-[#17251D]/20' },
  { month: 'Aug', height: 62, className: 'bg-[#17251D]/28' },
  { month: 'Sep', height: 55, className: 'bg-[#17251D]/24' },
  { month: 'Oct', height: 76, className: 'bg-[#17251D]/38' },
  { month: 'Nov', height: 84, className: 'bg-gradient-to-t from-[#16A34A]/70 to-[#A6D957]/85' },
  {
    month: 'Dec',
    height: 96,
    className:
      'bg-gradient-to-t from-[#16A34A] to-[#A6D957] shadow-[0_0_20px_rgba(166,217,87,0.45)]',
  },
];

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  dark?: boolean;
  maxTilt?: number;
}

function TiltCard({
  children,
  className = '',
  dark = false,
  maxTilt = 5,
}: TiltCardProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);
  const [hovered, setHovered] = useState(false);

  const springConfig = { stiffness: 260, damping: 24, mass: 0.5 };
  const rotateX = useSpring(useTransform(mouseY, [0, 1], [maxTilt, -maxTilt]), springConfig);
  const rotateY = useSpring(useTransform(mouseX, [0, 1], [-maxTilt, maxTilt]), springConfig);

  const glareBackground = useTransform([mouseX, mouseY], ([x, y]: number[]) => {
    const px = `${(x * 100).toFixed(1)}%`;
    const py = `${(y * 100).toFixed(1)}%`;
    return dark
      ? `radial-gradient(280px circle at ${px} ${py}, rgba(166,217,87,0.16), transparent 68%)`
      : `radial-gradient(280px circle at ${px} ${py}, rgba(166,217,87,0.14), rgba(255,255,255,0.45) 35%, transparent 70%)`;
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <motion.div
      ref={ref}
      style={
        reduced
          ? undefined
          : {
              perspective: 900,
              transformStyle: 'preserve-3d',
              rotateX,
              rotateY,
            }
      }
      onMouseEnter={() => setHovered(true)}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative overflow-hidden ${className}`}
    >
      {!reduced && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
          style={{
            background: glareBackground,
            opacity: hovered ? 1 : 0,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}

export function LandingPage() {
  const { user } = useAuth();
  const reduced = useReducedMotion();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<'overview' | 'verify' | 'qr'>('overview');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const pageRef = useRef<HTMLDivElement>(null);
  const dashboardHref = user?.role === 'super_admin' ? '/super-admin' : '/dashboard';

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Top lime scroll progress rail (respects reduced motion cleanly)
      gsap.fromTo(
        '.gsap-progress-rail',
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: pageRef.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.25,
          },
        }
      );

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // 1. Crisp hero copy entrance
        gsap.from('.gsap-hero-item', {
          y: 22,
          opacity: 0,
          duration: 0.72,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });

        gsap.fromTo(
          '.gsap-paperwork-line',
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 0.65,
            delay: 0.35,
            ease: 'power3.out',
          }
        );

        // 2. Ambient hero parallax glow orbs
        gsap.to('.gsap-hero-orb-1', {
          y: 120,
          scale: 1.16,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero-section',
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });

        gsap.to('.gsap-hero-orb-2', {
          y: -80,
          x: -24,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero-section',
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });

        // 3. Desktop pinned & scrubbed 3D choreography
        mm.add('(min-width: 1024px)', () => {
          // Pinned Hero Workspace Preview: straightens from 3D tilt & scales up while badges peel apart
          const heroTl = gsap.timeline({
            scrollTrigger: {
              trigger: '#hero-preview-stage',
              start: 'center center',
              end: '+=55%',
              pin: true,
              scrub: 0.85,
              anticipatePin: 1,
            },
          });

          heroTl
            .fromTo(
              '.gsap-hero-preview',
              { rotateX: 15, scale: 0.92, y: 20 },
              { rotateX: 0, scale: 1.01, y: 0, ease: 'power2.out' },
              0
            )
            .fromTo(
              '.gsap-badge-left',
              { x: -34, y: 40, opacity: 0.7 },
              { x: 0, y: -12, opacity: 1, ease: 'power2.out' },
              0
            )
            .fromTo(
              '.gsap-badge-right',
              { x: 34, y: -28, opacity: 0.7 },
              { x: 0, y: 14, opacity: 1, ease: 'power2.out' },
              0
            );

          // Scrubbed 3x2 Features grid cascade
          gsap.fromTo(
            '.gsap-feature-card',
            { y: 44, rotateX: 9, opacity: 0, scale: 0.96 },
            {
              y: 0,
              rotateX: 0,
              opacity: 1,
              scale: 1,
              stagger: 0.08,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: '#features-grid',
                start: 'top 86%',
                end: 'center 52%',
                scrub: 0.75,
              },
            }
          );

          // Pinned Dark "How It Works" 01 → 02 → 03 timeline storytelling sequence
          const stepsTl = gsap.timeline({
            scrollTrigger: {
              trigger: '#how-it-works-pin',
              start: 'center center',
              end: '+=120%',
              pin: true,
              scrub: 0.85,
              anticipatePin: 1,
            },
          });

          // Initial subtle dimmed resting state before scroll lights them up
          gsap.set('.gsap-step-card', { opacity: 0.38, y: 24, scale: 0.96 });
          gsap.set('.gsap-step-badge', { scale: 0.88, boxShadow: '0 0 0 rgba(166,217,87,0)' });
          gsap.set('.gsap-timeline-fill', { scaleX: 0 });

          stepsTl
            // Step 01 lights up
            .to(
              '.gsap-step-card-0',
              { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'power2.out' },
              0
            )
            .to(
              '.gsap-step-badge-0',
              { scale: 1.06, boxShadow: '0 0 28px rgba(166,217,87,0.55)', duration: 0.4 },
              0
            )
            // Timeline draws from 01 → 02
            .to('.gsap-timeline-fill', { scaleX: 0.5, duration: 0.7, ease: 'none' }, 0.35)
            // Step 02 lights up
            .to(
              '.gsap-step-card-1',
              { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'power2.out' },
              0.75
            )
            .to(
              '.gsap-step-badge-1',
              { scale: 1.06, boxShadow: '0 0 28px rgba(166,217,87,0.55)', duration: 0.4 },
              0.75
            )
            // Timeline draws from 02 → 03
            .to('.gsap-timeline-fill', { scaleX: 1, duration: 0.7, ease: 'none' }, 1.1)
            // Step 03 lights up
            .to(
              '.gsap-step-card-2',
              { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'power2.out' },
              1.5
            )
            .to(
              '.gsap-step-badge-2',
              { scale: 1.06, boxShadow: '0 0 28px rgba(166,217,87,0.55)', duration: 0.4 },
              1.5
            )
            // Brief settle beat before unpinning
            .to({}, { duration: 0.35 });
        });

        // 4. Mobile & tablet (< 1024px) smooth non-pinned reveals
        mm.add('(max-width: 1023px)', () => {
          gsap.fromTo(
            '.gsap-hero-preview',
            { rotateX: 8, scale: 0.96, y: 18 },
            {
              rotateX: 0,
              scale: 1,
              y: 0,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: '#hero-preview-stage',
                start: 'top 90%',
                end: 'center 58%',
                scrub: 0.6,
              },
            }
          );

          gsap.from('.gsap-feature-card', {
            y: 26,
            opacity: 0,
            duration: 0.55,
            stagger: 0.07,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: '#features-grid',
              start: 'top 85%',
              once: true,
            },
          });

          gsap.from('.gsap-step-card', {
            y: 24,
            opacity: 0,
            duration: 0.55,
            stagger: 0.12,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: '#how-it-works-pin',
              start: 'top 82%',
              once: true,
            },
          });
        });

        // 5. Pricing & FAQ gentle scroll reveals across viewports
        gsap.from('.gsap-pricing-card', {
          y: 30,
          opacity: 0,
          duration: 0.6,
          stagger: 0.1,
          ease: 'power2.out',
          clearProps: 'opacity',
          scrollTrigger: {
            trigger: '#pricing-grid',
            start: 'top 84%',
            once: true,
          },
        });

        gsap.from('.gsap-faq-item', {
          y: 18,
          opacity: 0,
          duration: 0.45,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'opacity',
          scrollTrigger: {
            trigger: '#faq-list',
            start: 'top 86%',
            once: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: pageRef }
  );

  return (
    <div ref={pageRef} className="min-h-screen overflow-x-clip bg-[#F4F7F2] text-[#17251D]">
      {/* Sticky Top Navbar + GSAP Lime Scroll Progress Rail */}
      <header className="sticky top-0 z-30 border-b border-[#E5EBE3]/90 bg-[#F4F7F2]/85 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="gsap-progress-rail h-[2.5px] w-full origin-left bg-gradient-to-r from-[#16A34A] via-[#A6D957] to-[#A6D957]"
        />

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
      <section
        id="hero-section"
        className="relative overflow-x-clip bg-gradient-to-b from-[#EDF5E6] via-[#F4F7F2] to-[#F4F7F2] px-4 pb-24 pt-14 sm:px-6 sm:pt-20"
      >
        {/* GSAP Parallax ambient brand glow orbs */}
        <div
          aria-hidden="true"
          className="gsap-hero-orb-1 pointer-events-none absolute left-1/2 top-[-60px] -z-0 h-[360px] w-[46rem] -translate-x-1/2 rounded-full bg-[#A6D957]/25 blur-[96px]"
        />
        <div
          aria-hidden="true"
          className="gsap-hero-orb-2 pointer-events-none absolute right-[-6%] top-[28%] -z-0 h-72 w-72 rounded-full bg-[#17251D]/[0.07] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-0 opacity-[0.28]"
          style={{
            backgroundImage: 'radial-gradient(#17251D 0.65px, transparent 0.65px)',
            backgroundSize: '28px 28px',
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.45), transparent 72%)',
            WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.45), transparent 72%)',
          }}
        />

        <div className="relative z-10 mx-auto max-w-4xl text-center">
          <div className="gsap-hero-item">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5EBE3] bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#17251D] shadow-sm backdrop-blur-md">
              <span className="relative flex h-2 w-2">
                {!reduced && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#A6D957] opacity-80" />
                )}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#16A34A]" />
              </span>
              Private Invite-Only Gym Management SaaS
            </span>
          </div>

          <h1 className="gsap-hero-item mt-6 font-display text-4xl font-extrabold tracking-tight text-[#17251D] sm:text-5xl lg:text-6xl">
            Run your gym.
            <span className="block text-[#17251D]">
              Not the{' '}
              <span className="relative inline-block">
                <span className="relative z-10">paperwork.</span>
                <span
                  className="gsap-paperwork-line absolute bottom-1 left-0 right-0 -z-0 h-3 origin-left rounded-full bg-[#A6D957]/85 sm:bottom-1.5 sm:h-4"
                  aria-hidden="true"
                />
              </span>
            </span>
          </h1>

          <p className="gsap-hero-item mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#68756B] sm:text-lg">
            Smarter memberships, simpler payments and complete control of your gym — all in one
            place.
          </p>

          <div className="gsap-hero-item mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/register"
              className="btn-primary w-full rounded-full px-7 py-3 text-sm shadow-[0_10px_28px_-8px_rgba(23,37,29,0.45)] sm:w-auto"
            >
              Request Access
              <ArrowRight className="h-4 w-4 text-[#A6D957]" />
            </Link>
            <a
              href="#features"
              className="btn-secondary w-full rounded-full border-[#E5EBE3] bg-white/80 px-7 py-3 text-sm backdrop-blur-md sm:w-auto"
            >
              Explore Features
            </a>
          </div>

          <div className="gsap-hero-item mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#68756B]">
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
        </div>

        {/* Pinned & Scrubbed GSAP 3D Interactive Product Preview */}
        <div
          id="hero-preview-stage"
          className="relative z-10 mx-auto mt-14 max-w-5xl"
          style={{ perspective: 1300 }}
        >
          {/* Floating Parallax Accent Badges (desktop only) */}
          <div
            aria-hidden="true"
            className="gsap-badge-left pointer-events-none absolute -left-5 top-14 z-20 hidden items-center gap-2 rounded-2xl border border-[#E5EBE3] bg-white/95 px-3.5 py-2 text-xs font-bold text-[#17251D] shadow-[0_14px_30px_-10px_rgba(23,37,29,0.18)] backdrop-blur-md lg:flex"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#A6D957]/30 text-[#16A34A]">
              <Check className="h-3.5 w-3.5" />
            </span>
            Zero Gateway Fees
          </div>

          <div
            aria-hidden="true"
            className="gsap-badge-right pointer-events-none absolute -right-4 bottom-12 z-20 hidden items-center gap-2 rounded-2xl border border-[#17251D]/15 bg-[#17251D]/95 px-3.5 py-2 text-xs font-bold text-white shadow-[0_16px_34px_-10px_rgba(23,37,29,0.42)] backdrop-blur-md lg:flex"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#A6D957] text-[#17251D]">
              <QrCode className="h-3.5 w-3.5" />
            </span>
            QR Verified
          </div>

          {/* Soft glow directly under preview */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 -bottom-6 -z-0 h-24 rounded-full bg-[#A6D957]/30 blur-3xl"
          />

          <div
            style={{ transformOrigin: 'center top', transformStyle: 'preserve-3d' }}
            className="gsap-hero-preview relative overflow-hidden rounded-3xl border border-white/90 bg-white/92 shadow-[0_24px_60px_-20px_rgba(23,37,29,0.22),0_4px_16px_-4px_rgba(23,37,29,0.06)] ring-1 ring-[#E5EBE3] backdrop-blur-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EBE3] bg-[#F4F7F2]/75 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E5EBE3]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E5EBE3]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#A6D957]" />
                <span className="ml-2 text-xs font-semibold text-[#68756B]">
                  fitflow workspace preview
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-[#E5EBE3] bg-white/90 p-1">
                {[
                  { id: 'overview', label: 'Owner Overview' },
                  { id: 'verify', label: 'UTR Verification' },
                  { id: 'qr', label: 'Member QR Flow' },
                ].map((t) => {
                  const active = previewTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPreviewTab(t.id as typeof previewTab)}
                      className={`relative rounded-lg px-3 py-1 text-xs font-semibold transition ${
                        active ? 'text-white' : 'text-[#68756B] hover:text-[#17251D]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="preview-tab-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-0 rounded-lg bg-[#17251D]"
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5 sm:p-8">
              <AnimatePresence mode="wait">
                {previewTab === 'overview' && (
                  <motion.div
                    key="overview"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-5"
                  >
                    <div className="grid gap-3 sm:grid-cols-4">
                      {[
                        {
                          label: 'Monthly Collected',
                          value: '₹2,42,500',
                          note: 'Direct to bank',
                          dark: true,
                        },
                        {
                          label: 'Active Members',
                          value: '184',
                          note: '94% retention',
                          dark: false,
                        },
                        {
                          label: 'Expiring in 3 Days',
                          value: '7',
                          note: 'Highlighted automatically',
                          dark: false,
                        },
                        {
                          label: 'Pending Review',
                          value: '3',
                          note: 'Awaiting UTR check',
                          dark: false,
                        },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className={`rounded-2xl border p-4 transition-transform duration-200 hover:-translate-y-0.5 ${
                            kpi.dark
                              ? 'border-[#17251D] bg-[#17251D] text-white shadow-[0_12px_26px_-10px_rgba(23,37,29,0.5)]'
                              : 'border-[#E5EBE3] bg-gradient-to-br from-white to-[#F4F7F2]/80 text-[#17251D]'
                          }`}
                        >
                          <p
                            className={`text-[11px] font-semibold uppercase tracking-wider ${
                              kpi.dark ? 'text-[#A6D957]' : 'text-[#68756B]'
                            }`}
                          >
                            {kpi.label}
                          </p>
                          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums">
                            {kpi.value}
                          </p>
                          <p
                            className={`mt-1 text-xs ${
                              kpi.dark ? 'text-white/70' : 'text-[#68756B]'
                            }`}
                          >
                            {kpi.note}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-4 md:grid-cols-5">
                      <div className="rounded-2xl border border-[#E5EBE3] bg-[#F4F7F2]/35 p-4 md:col-span-3">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#68756B]">
                            6-Month Collection Trend
                          </p>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A6D957]/28 px-2.5 py-0.5 text-[11px] font-semibold text-[#17251D]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                            Live DB Sync
                          </span>
                        </div>
                        <div className="mt-5 flex h-32 items-end gap-3 px-2">
                          {PREVIEW_BARS.map((bar, i) => (
                            <div key={bar.month} className="flex flex-1 flex-col items-center gap-1.5">
                              <motion.div
                                initial={reduced ? false : { scaleY: 0 }}
                                animate={{ scaleY: 1 }}
                                transition={{
                                  duration: 0.5,
                                  delay: i * 0.05,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                                style={{ height: `${bar.height}%`, transformOrigin: 'bottom' }}
                                className={`w-full rounded-t-xl ${bar.className}`}
                              />
                              <span
                                className={`text-[10px] font-semibold ${
                                  i === PREVIEW_BARS.length - 1
                                    ? 'text-[#17251D]'
                                    : 'text-[#68756B]'
                                }`}
                              >
                                {bar.month}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[#E5EBE3] bg-white p-4 md:col-span-2">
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
                              className="flex items-center justify-between rounded-xl border border-[#E5EBE3]/70 bg-[#F4F7F2]/75 px-3 py-2 transition hover:translate-x-0.5 hover:bg-[#F4F7F2]"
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
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EBE3] bg-[#F4F7F2]/60 p-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#17251D]">Ananya Kulkarni</span>
                          <span className="rounded-md border border-[#E5EBE3] bg-white px-2 py-0.5 font-mono text-xs text-[#68756B]">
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
                        <span className="rounded-xl bg-[#A6D957] px-3 py-1.5 text-xs font-bold text-[#17251D] shadow-sm">
                          Approve &amp; Activate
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
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="grid items-center gap-6 sm:grid-cols-2"
                  >
                    <div className="rounded-2xl border border-[#E5EBE3] bg-[#F4F7F2]/60 p-5 text-center">
                      <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl border border-[#E5EBE3] bg-white shadow-sm">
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
        </div>
      </section>

      {/* Features Section — Clean 3x2 Equal Grid with Scrubbed GSAP Reveals + 3D Cursor Tilt */}
      <section
        id="features"
        className="relative overflow-x-clip border-t border-[#E5EBE3] bg-white px-4 py-24 sm:px-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-20 h-72 w-72 rounded-full bg-[#A6D957]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-[#17251D]/[0.05] blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5EBE3] bg-[#F4F7F2] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#17251D]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#A6D957]" />
              Built for real gym floors
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold text-[#17251D] sm:text-4xl">
              Everything you need. Nothing you don&apos;t.
            </h2>
            <p className="mt-3 text-base text-[#68756B]">
              Designed to replace messy paper registers and manual spreadsheets without forcing
              expensive payment gateways.
            </p>
          </div>

          <div
            id="features-grid"
            style={{ perspective: 1100 }}
            className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="gsap-feature-card h-full">
                  <TiltCard
                    maxTilt={5}
                    className="group h-full rounded-2xl border border-[#E5EBE3] bg-white/85 p-6 shadow-[0_2px_6px_rgba(23,37,29,0.03),0_12px_28px_-14px_rgba(23,37,29,0.10)] backdrop-blur-md transition-colors hover:border-[#A6D957]/60"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] text-[#17251D] shadow-sm transition duration-200 group-hover:border-[#A6D957] group-hover:bg-[#17251D] group-hover:text-[#A6D957]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-[#17251D]">{f.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#68756B]">{f.description}</p>
                  </TiltCard>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How FitFlow Works — Pinned Dark #17251D Showcase with Scrubbed 01 → 02 → 03 Lime Timeline */}
      <section
        id="how-it-works"
        className="border-t border-[#E5EBE3] bg-[#F4F7F2] px-4 py-20 sm:px-6"
      >
        <div
          id="how-it-works-pin"
          className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] border border-[#17251D] bg-[#17251D] px-6 py-16 text-white shadow-[0_28px_70px_-24px_rgba(23,37,29,0.55)] sm:px-10 sm:py-20"
        >
          {/* Ambient radial lime glows inside dark showcase */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[38rem] -translate-x-1/2 rounded-full bg-[#A6D957]/15 blur-[90px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-[-40px] h-60 w-60 rounded-full bg-[#A6D957]/10 blur-3xl"
          />

          <div className="relative z-10 text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#A6D957]/30 bg-[#A6D957]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-[#A6D957]">
              Simple workflow
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">
              Live in your gym in three steps
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-sm text-white/65">
              Go from paper registers to automated QR onboarding and verified UPI fee tracking in
              minutes.
            </p>
          </div>

          {/* Horizontal GSAP Scrubbed Timeline (desktop) */}
          <div className="relative z-10 mt-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[12%] right-[12%] top-[22px] hidden h-[2px] rounded-full bg-white/15 md:block"
            >
              <div className="gsap-timeline-fill h-full w-full origin-left rounded-full bg-gradient-to-r from-[#16A34A] via-[#A6D957] to-[#A6D957] shadow-[0_0_16px_rgba(166,217,87,0.75)]" />
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {STEPS.map((s, idx) => (
                <div key={s.step} className={`gsap-step-card gsap-step-card-${idx} h-full`}>
                  <TiltCard
                    dark
                    maxTilt={4}
                    className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-md transition-colors hover:border-[#A6D957]/45"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`gsap-step-badge gsap-step-badge-${idx} inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#A6D957] font-display text-sm font-extrabold text-[#17251D]`}
                      >
                        {s.step}
                      </span>
                      <span className="h-[1px] flex-1 bg-white/10 md:hidden" aria-hidden="true" />
                    </div>
                    <h3 className="mt-5 font-display text-lg font-bold text-white">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/70">{s.description}</p>
                  </TiltCard>
                </div>
              ))}
            </div>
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

          <div id="pricing-grid" className="mt-12 grid gap-6 lg:grid-cols-3">
            {PRICING_TIERS.map((tier) => (
              <div key={tier.name} className="gsap-pricing-card h-full">
                <TiltCard
                  dark={tier.featured}
                  maxTilt={4}
                  className={`flex h-full flex-col rounded-2xl border p-7 ${
                    tier.featured
                      ? 'border-[#17251D] bg-[#17251D] text-white shadow-[0_24px_54px_-18px_rgba(23,37,29,0.55)] ring-1 ring-[#A6D957]/30'
                      : 'border-[#E5EBE3] bg-[#F4F7F2]/55 text-[#17251D] shadow-[0_10px_28px_-16px_rgba(23,37,29,0.12)]'
                  }`}
                >
                  <div className="flex h-full flex-col justify-between">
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
                </TiltCard>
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

          <div id="faq-list" className="mt-10 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={`gsap-faq-item card overflow-hidden transition-colors ${
                    isOpen ? 'border-[#A6D957]/60 shadow-[0_10px_26px_-14px_rgba(23,37,29,0.14)]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-sm font-bold text-[#17251D]">{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#68756B] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#17251D]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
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
