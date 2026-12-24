import React, { useState } from 'react';
import { Menu, QrCode, ExternalLink, Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { useAuth } from '../../context/AuthContext';
import { FitFlowLogo } from '../brand/FitFlowLogo';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { gym, pendingVerificationCount } = useAuth();

  return (
    <div className="flex min-h-dvh bg-[#F4F7F2]">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print pt-safe sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b border-[#E5EBE3] bg-white/90 px-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-[#E5EBE3] p-2 text-[#17251D] hover:bg-[#F4F7F2] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2.5 lg:hidden">
              <FitFlowLogo variant="compact" size="sm" />
              <span className="truncate text-sm font-bold text-[#17251D]">
                {gym?.name || 'fitflow'}
              </span>
            </div>
            {gym?.name && (
              <div className="hidden items-center gap-2 lg:flex">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#A6D957]" />
                <span className="text-sm font-semibold text-[#17251D]">{gym.name}</span>
                <span className="text-xs text-[#68756B]">/join/{gym.slug}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {pendingVerificationCount > 0 && (
              <Link
                to="/pending-verification"
                className="hidden items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#D97706] ring-1 ring-amber-200 transition hover:bg-amber-100 sm:inline-flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                {pendingVerificationCount} pending review
              </Link>
            )}

            {gym?.slug && (
              <a
                href={`/join/${gym.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3 py-1.5 text-xs font-semibold text-[#17251D] transition hover:border-[#17251D]/30 hover:bg-white"
              >
                <QrCode className="h-3.5 w-3.5 text-[#17251D]" />
                <span className="hidden sm:inline">Member QR Form</span>
                <ExternalLink className="h-3 w-3 text-[#68756B]" />
              </a>
            )}

            <Link
              to="/settings"
              className="hidden items-center gap-1.5 rounded-xl border border-[#E5EBE3] bg-white px-3 py-1.5 text-xs font-semibold text-[#17251D] transition hover:bg-[#F4F7F2] sm:inline-flex"
            >
              <Printer className="h-3.5 w-3.5 text-[#68756B]" />
              QR Poster
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
