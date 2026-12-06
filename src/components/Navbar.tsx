import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { triggerButtonRipple } from './ImmersiveVisuals';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const { user } = useAuth();

  const linksTrackRef = useRef<HTMLDivElement | null>(null);
  const activePillRef = useRef<HTMLSpanElement | null>(null);
  const hoverPillRef = useRef<HTMLSpanElement | null>(null);
  const linkRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);

  const portalPath =
    user?.isOwner
      ? '/admin/dashboard'
      : user?.role === 'driver'
      ? '/driver/dashboard'
      : user
      ? '/customer/dashboard'
      : '/login';

  const portalLabel = user ? 'Dashboard' : 'Login';

  const desktopItems = [
    { label: 'About Us', path: '/about' },
    { label: 'Services', path: '/services' },
    { label: 'Fleet', path: '/fleet' },
    { label: 'Clients', path: '/clients' },
    { label: 'Coverage', path: '/coverage' },
    { label: 'Book Truck', path: '/book' },
    { label: portalLabel, path: portalPath },
  ];

  const mobileItems = [
    { label: 'Home', path: '/' },
    { label: 'About Us', path: '/about' },
    { label: 'Our Services', path: '/services' },
    { label: 'Our Fleet', path: '/fleet' },
    { label: 'Our Clients', path: '/clients' },
    { label: 'Service Areas', path: '/coverage' },
    { label: 'Company Flyer (A4)', path: '/flyer' },
    { label: 'Request a Quote', path: '/quote' },
    { label: 'Book a Truck', path: '/book' },
    { label: 'Track My Booking', path: '/track' },
    { label: 'Contact Us', path: '/contact' },
    { label: 'Dispatch Gmail', path: '/gmail' },
    { label: 'Google Forms', path: '/forms' },
    { label: 'Google Docs', path: '/docs' },
    { label: portalLabel, path: portalPath },
  ];

  const go = useCallback(
    (path: string) => {
      setMobileOpen(false);
      onNavigate(path);
    },
    [onNavigate]
  );

  const positionPill = useCallback((pill: HTMLSpanElement | null, target: HTMLButtonElement | null) => {
    if (!pill) return;
    if (!target || target.offsetWidth === 0) {
      pill.style.opacity = '0';
      return;
    }
    pill.style.width = `${target.offsetWidth}px`;
    pill.style.height = `${target.offsetHeight}px`;
    pill.style.transform = `translate3d(${target.offsetLeft}px, ${target.offsetTop}px, 0)`;
    pill.style.opacity = '';
  }, []);

  const syncActivePill = useCallback(
    (immediate = false) => {
      const pill = activePillRef.current;
      if (!pill) return;
      const activeTarget = linkRefs.current[currentPath] || null;
      if (!activeTarget || activeTarget.offsetWidth === 0) {
        pill.classList.remove('is-ready');
        return;
      }

      if (immediate) {
        const prev = pill.style.transition;
        pill.style.transition = 'none';
        positionPill(pill, activeTarget);
        void pill.offsetHeight;
        pill.style.transition = prev;
      } else {
        positionPill(pill, activeTarget);
      }
      pill.classList.add('is-ready');
    },
    [currentPath, positionPill]
  );

  // Sync active sliding pill on route change
  useEffect(() => {
    const id = window.requestAnimationFrame(() => syncActivePill(false));
    return () => window.cancelAnimationFrame(id);
  }, [currentPath, portalLabel, syncActivePill]);

  // Sync hover pill when cursor moves between links
  useEffect(() => {
    const hoverEl = hoveredPath ? linkRefs.current[hoveredPath] : null;
    if (hoverEl) {
      positionPill(hoverPillRef.current, hoverEl);
    }
  }, [hoveredPath, positionPill]);

  // Recalculate highlight pill on resize, font load, and link arrow expansion
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 880) {
        setMobileOpen(false);
      }
      syncActivePill(true);
      if (hoveredPath) {
        positionPill(hoverPillRef.current, linkRefs.current[hoveredPath]);
      }
    };

    window.addEventListener('resize', onResize);

    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        syncActivePill(true);
      });
    }

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && linksTrackRef.current) {
      observer = new ResizeObserver(() => {
        syncActivePill(false);
        if (hoveredPath) {
          positionPill(hoverPillRef.current, linkRefs.current[hoveredPath]);
        }
      });
      desktopItems.forEach((item) => {
        const el = linkRefs.current[item.path];
        if (el) observer?.observe(el);
      });
    }

    syncActivePill(true);

    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [hoveredPath, positionPill, syncActivePill]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        menuToggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 w-full px-4 sm:px-6 pt-3 pb-1 pointer-events-none">
      <div className="gmg-nav-drop max-w-[1000px] mx-auto pointer-events-auto">
        <nav
          className="gmg-nav-pill rounded-full px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2 text-white"
          aria-label="Primary navigation"
        >
          {/* Left: Brand wordmark */}
          <button
            type="button"
            onClick={() => go('/')}
            className="flex items-center gap-2.5 pl-1.5 pr-2 py-1 rounded-full text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D6A83E] cursor-pointer"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#D6A83E] text-[#07111E] font-display font-bold text-sm shadow-sm">
              G
            </span>
            <span className="font-display font-bold text-sm lg:text-[15px] tracking-tight text-white whitespace-nowrap">
              GMG TRANSPORT LLC
            </span>
          </button>

          {/* Center: Sliding Highlight Pill + Links */}
          <div
            ref={linksTrackRef}
            onMouseLeave={() => setHoveredPath(null)}
            onBlur={(e) => {
              if (!linksTrackRef.current?.contains(e.relatedTarget as Node | null)) {
                setHoveredPath(null);
              }
            }}
            className="relative hidden min-[880px]:flex items-center gap-0.5"
          >
            <span
              ref={hoverPillRef}
              className={`gmg-nav-hover-pill ${hoveredPath ? 'is-visible' : ''}`}
              aria-hidden="true"
            />
            <span ref={activePillRef} className="gmg-nav-highlight" aria-hidden="true" />

            {desktopItems.map((item) => {
              const isActive = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  ref={(el) => {
                    linkRefs.current[item.path] = el;
                  }}
                  type="button"
                  onClick={() => go(item.path)}
                  onMouseEnter={() => setHoveredPath(item.path)}
                  onFocus={() => setHoveredPath(item.path)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`gmg-nav-link relative z-[2] inline-flex items-center justify-center px-3 py-2 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#D6A83E] cursor-pointer ${
                    isActive ? 'text-[#F3D48B] font-semibold' : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="gmg-nav-arrow" aria-hidden="true">
                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                      <path
                        d="M2.5 6H9.5M9.5 6L6.5 3M9.5 6L6.5 9"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right: Desktop CTA Pill + Round Mobile Hamburger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                triggerButtonRipple(e);
                go('/quote');
              }}
              className="gmg-ripple-btn hidden min-[880px]:inline-flex items-center justify-center px-4 py-2 text-xs font-bold bg-[#D6A83E] text-[#07111E] rounded-full hover:bg-[#e5ba54] hover:-translate-y-0.5 hover:scale-[1.03] active:translate-y-px active:scale-[0.97] shadow-md shadow-[#07111E]/30 transition-all duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
            >
              Request Quote
            </button>

            <button
              ref={menuToggleRef}
              type="button"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              aria-controls="gmg-mobile-nav"
              onClick={() => setMobileOpen((v) => !v)}
              className="min-[880px]:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/15 transition-colors focus-visible:outline-2 focus-visible:outline-[#D6A83E] cursor-pointer"
            >
              <span className="relative w-4 h-3" aria-hidden="true">
                <span
                  className="absolute left-0 w-4 h-0.5 rounded-full bg-current transition-all duration-300"
                  style={{
                    top: mobileOpen ? '5px' : '0px',
                    transform: mobileOpen ? 'rotate(45deg)' : 'none',
                  }}
                />
                <span
                  className="absolute left-0 top-[5px] w-4 h-0.5 rounded-full bg-current transition-all duration-200"
                  style={{
                    opacity: mobileOpen ? 0 : 1,
                    transform: mobileOpen ? 'scaleX(0)' : 'scaleX(1)',
                  }}
                />
                <span
                  className="absolute left-0 w-4 h-0.5 rounded-full bg-current transition-all duration-300"
                  style={{
                    top: mobileOpen ? '5px' : '10px',
                    transform: mobileOpen ? 'rotate(-45deg)' : 'none',
                  }}
                />
              </span>
            </button>
          </div>
        </nav>

        {/* Expandable Staggered Mobile Drawer */}
        <div
          id="gmg-mobile-nav"
          aria-hidden={!mobileOpen}
          className={`min-[880px]:hidden gmg-nav-mobile-grid ${mobileOpen ? 'is-open' : ''}`}
        >
          <div className="overflow-hidden">
            <div className="rounded-3xl bg-[#07111E]/95 backdrop-blur-md border border-white/15 shadow-[0_20px_50px_rgba(4,9,17,0.75)] p-3 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {mobileItems.map((item, idx) => {
                  const isActive = currentPath === item.path;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      tabIndex={mobileOpen ? 0 : -1}
                      onClick={() => go(item.path)}
                      style={{ '--gmg-stagger': idx } as React.CSSProperties}
                      aria-current={isActive ? 'page' : undefined}
                      className={`gmg-nav-mobile-item flex items-center justify-between w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium focus-visible:outline-2 focus-visible:outline-[#D6A83E] cursor-pointer ${
                        isActive
                          ? 'bg-[#D6A83E]/20 text-[#F3D48B] font-semibold border border-[#D6A83E]/30'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span>{item.label}</span>
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#D6A83E]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
