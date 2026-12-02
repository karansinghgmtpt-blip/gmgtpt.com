import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { triggerButtonRipple } from './ImmersiveVisuals';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();

  const portalPath =
    user?.role === 'admin'
      ? '/admin/dashboard'
      : user?.role === 'driver'
      ? '/driver/dashboard'
      : user
      ? '/customer/dashboard'
      : '/login';

  const portalLabel = user ? 'Dashboard' : 'Login';

  const go = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const navLinkClass = (path: string) =>
    `gmg-var-weight text-[13px] lg:text-sm transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
      currentPath === path
        ? 'text-[#F3D48B] border-[#D6A83E]'
        : 'text-slate-300 border-transparent hover:text-white hover:border-white/30'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#07111E]/90 backdrop-blur-md border-b border-white/10 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand wordmark only */}
        <button
          type="button"
          onClick={() => go('/')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D6A83E] cursor-pointer"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center bg-[#D6A83E] text-[#07111E] font-display font-bold text-sm rounded">
            G
          </span>
          <span className="font-display font-bold text-base lg:text-lg tracking-tight text-white whitespace-nowrap">
            GMG TRANSPORT LLC
          </span>
        </button>

        {/* Zone 2: Single-line nav links */}
        <nav className="hidden md:flex items-center gap-4 lg:gap-6" aria-label="Primary navigation">
          <button type="button" onClick={() => go('/about')} className={navLinkClass('/about')}>
            About Us
          </button>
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

        {/* Zone 3: 1 primary CTA + morphing mobile toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              triggerButtonRipple(e);
              go('/quote');
            }}
            className="gmg-ripple-btn hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold bg-[#D6A83E] text-[#07111E] rounded-md hover:bg-[#e5ba54] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Request Quote
          </button>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-white/15 text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line
                x1="4"
                y1="7"
                x2="20"
                y2="7"
                className="transition-transform duration-300 origin-center"
                style={{
                  transform: mobileOpen ? 'translateY(5px) rotate(45deg)' : 'none',
                }}
              />
              <line
                x1="4"
                y1="12"
                x2="20"
                y2="12"
                className="transition-opacity duration-200"
                style={{ opacity: mobileOpen ? 0 : 1 }}
              />
              <line
                x1="4"
                y1="17"
                x2="20"
                y2="17"
                className="transition-transform duration-300 origin-center"
                style={{
                  transform: mobileOpen ? 'translateY(-5px) rotate(-45deg)' : 'none',
                }}
              />
            </svg>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#0B192C] px-4 py-4 space-y-1">
          {[
            { label: 'Home', path: '/' },
            { label: 'About Us', path: '/about' },
            { label: 'Our Services', path: '/services' },
            { label: 'Our Fleet', path: '/fleet' },
            { label: 'Service Areas', path: '/coverage' },
            { label: 'Company Flyer (A4)', path: '/flyer' },
            { label: 'Request a Quote', path: '/quote' },
            { label: 'Book a Truck', path: '/book' },
            { label: 'Track My Booking', path: '/track' },
            { label: 'Contact Us', path: '/contact' },
            { label: 'Dispatch Gmail', path: '/gmail' },
            { label: 'Google Forms', path: '/forms' },
            { label: 'Google Docs', path: '/docs' },
            { label: user ? 'Dashboard' : 'Login', path: portalPath },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => go(item.path)}
              className={`block w-full text-left px-3 py-2.5 rounded-md text-sm font-medium ${
                currentPath === item.path
                  ? 'bg-white/10 text-[#F3D48B] font-semibold'
                  : 'text-slate-200 hover:bg-white/5'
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
