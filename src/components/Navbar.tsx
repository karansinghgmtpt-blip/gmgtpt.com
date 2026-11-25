import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();

  const portalPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'driver'
      ? '/driver'
      : user
      ? '/dashboard'
      : '/login';

  const portalLabel = user ? 'Dashboard' : 'Login';

  const go = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const navLinkClass = (path: string) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      currentPath === path
        ? 'text-[#10243A] border-[#D6A83E]'
        : 'text-slate-600 border-transparent hover:text-[#10243A] hover:border-slate-300'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark only */}
        <button
          type="button"
          onClick={() => go('/')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D6A83E]"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center bg-[#10243A] text-[#D6A83E] font-display font-bold text-sm rounded">
            G
          </span>
          <span className="font-display font-bold text-lg tracking-tight text-[#10243A] whitespace-nowrap">
            GMG TRANSPORT LLC
          </span>
        </button>

        {/* Zone 2: 5 single-line nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          <button type="button" onClick={() => go('/services')} className={navLinkClass('/services')}>
            Services
          </button>
          <button type="button" onClick={() => go('/fleet')} className={navLinkClass('/fleet')}>
            Fleet
          </button>
          <button type="button" onClick={() => go('/coverage')} className={navLinkClass('/coverage')}>
            Coverage
          </button>
          <button type="button" onClick={() => go('/book')} className={navLinkClass('/book')}>
            Book Truck
          </button>
          <button type="button" onClick={() => go(portalPath)} className={navLinkClass(portalPath)}>
            {portalLabel}
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA + mobile drawer toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go('/quote')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold bg-[#10243A] text-white rounded-md hover:bg-[#193555] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Request Quote
          </button>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-slate-200 text-[#10243A]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
          {[
            { label: 'Home', path: '/' },
            { label: 'About Us', path: '/about' },
            { label: 'Our Services', path: '/services' },
            { label: 'Our Fleet', path: '/fleet' },
            { label: 'Service Areas', path: '/coverage' },
            { label: 'Request a Quote', path: '/quote' },
            { label: 'Book a Truck', path: '/book' },
            { label: 'Track My Booking', path: '/track' },
            { label: 'Contact Us', path: '/contact' },
            { label: user ? 'Dashboard' : 'Login', path: portalPath },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => go(item.path)}
              className={`block w-full text-left px-3 py-2.5 rounded-md text-sm font-medium ${
                currentPath === item.path
                  ? 'bg-[#F2F5F8] text-[#10243A] font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
