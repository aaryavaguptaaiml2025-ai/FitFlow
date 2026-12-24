import { NavLink } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  CreditCard,
  ShieldCheck,
  QrCode,
  BarChart3,
  Settings,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SMART_ACCESS_ENABLED } from '../../lib/features';
import { FitFlowLogo } from '../brand/FitFlowLogo';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const { gym, settings, user, pendingVerificationCount, signOut } = useAuth();

  const navItems = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/members', label: 'Members', icon: Users },
    { to: '/plans', label: 'Membership Plans', icon: ClipboardList },
    { to: '/payments', label: 'Payments', icon: CreditCard },
    {
      to: '/pending-verification',
      label: 'Pending Verification',
      icon: ShieldCheck,
      badge: pendingVerificationCount,
    },
    ...(SMART_ACCESS_ENABLED
      ? [{ to: '/access-control', label: 'QR Access', icon: QrCode }]
      : []),
    { to: '/reports', label: 'Reports', icon: BarChart3 },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const content = (
    <div className="flex h-full flex-col border-r border-[#E5EBE3] bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-[#E5EBE3] px-5 py-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {settings?.logo_url ? (
            <img
              src={settings.logo_url}
              alt={`${gym?.name || 'Gym'} logo`}
              className="h-9 w-9 shrink-0 rounded-xl border border-[#E5EBE3] bg-white object-cover"
            />
          ) : null}
          <div className="min-w-0">
            {settings?.logo_url ? (
              <p className="truncate font-display text-sm font-extrabold text-[#17251D]">
                {gym?.name || 'Owner Workspace'}
              </p>
            ) : (
              <>
                <FitFlowLogo variant="wordmark" size="md" />
                <p className="mt-1 truncate text-xs font-medium text-[#68756B]">
                  {gym?.name || 'Owner Workspace'}
                </p>
              </>
            )}
            {settings?.logo_url && (
              <p className="truncate text-[11px] font-medium text-[#68756B]">fitflow workspace</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#68756B] hover:bg-[#F4F7F2] hover:text-[#17251D] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onClose}
            className={({ isActive }) =>
              `group flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-gradient-to-r from-primary to-brand-700 text-white shadow-sm ring-1 ring-accent/40'
                  : 'text-muted hover:bg-brand-50 hover:text-primary'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className="flex items-center gap-2.5 truncate">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                      isActive
                        ? 'bg-accent text-primary'
                        : 'bg-brand-50 text-muted group-hover:bg-tone-green-chip group-hover:text-tone-green-text'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{label}</span>
                </span>
                {typeof badge === 'number' && badge > 0 && (
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                      isActive
                        ? 'bg-accent text-primary'
                        : 'bg-tone-amber-chip text-tone-amber-text ring-1 ring-tone-amber-border'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="shrink-0 border-t border-[#E5EBE3] p-3">
        <div className="mb-2 rounded-xl bg-[#F4F7F2] px-3 py-2.5">
          <p className="truncate text-xs font-semibold text-[#17251D]">{user?.fullName}</p>
          <p className="truncate text-[11px] text-[#68756B]">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[#68756B] transition hover:bg-red-50 hover:text-[#DC2626]"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">{content}</aside>

      <AnimatePresence>
        {open && (
          <div className="no-print fixed inset-0 z-40 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-[#17251D]/40 backdrop-blur-[1px]"
              onClick={onClose}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-72 max-w-[85vw]"
            >
              {content}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
