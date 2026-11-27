import { useState } from 'react';
import { Menu, ShieldCheck, X } from 'lucide-react';
import type { AppRoute, AuthUser } from '../types/civic';
import { PWAInstallButton } from './common/PWAStatusAndInstall';

interface NavbarProps {
  user: AuthUser | null;
  onNavigate: (route: AppRoute) => void;
}

const NAV_LINKS = [
  { label: 'Services', href: '#services' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Track', href: '#track' },
  { label: 'About', href: '#about' },
  { label: 'Contact', href: '#contact' },
];

export function Navbar({ user, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryActionRoute: AppRoute = user
    ? user.role === 'ADMIN'
      ? '/admin/dashboard'
      : user.role === 'OFFICER'
        ? '/officer/dashboard'
        : '/citizen/dashboard'
    : '/login';

  const primaryActionLabel = user ? 'My Dashboard' : 'Sign In';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600 rounded"
        >
          <ShieldCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <span>CivicShield</span>
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-4 decoration-teal-600 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600 rounded"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Install button, single primary action button + mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={() => onNavigate(primaryActionRoute)}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#0B1E3B] px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            {primaryActionLabel}
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-3">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="py-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate(primaryActionRoute);
              }}
              className="mt-2 w-full rounded-lg bg-[#0B1E3B] px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {primaryActionLabel}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
