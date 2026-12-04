import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Truck, X } from 'lucide-react';

const PROMO_SEEN_KEY = 'gmg_book_truck_promo_seen';

function isPromoExcludedRoute(path: string): boolean {
  return (
    path === '/book' ||
    path === '/login' ||
    path === '/reset-password' ||
    path === '/otp-demo' ||
    path.startsWith('/admin') ||
    path.startsWith('/driver') ||
    path.startsWith('/customer') ||
    path === '/dashboard'
  );
}

function hasSeenPromo(): boolean {
  try {
    return window.sessionStorage.getItem(PROMO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markPromoSeen(): void {
  try {
    window.sessionStorage.setItem(PROMO_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

export function BookTruckPromoModal({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const bookButtonRef = useRef<HTMLAnchorElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const closeModal = useCallback(() => {
    markPromoSeen();
    setIsOpen(false);
  }, []);

  // Show once per session, 2 seconds after landing (or 2s after Home intro reveal completes)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isPromoExcludedRoute(currentPath) || hasSeenPromo()) {
      return;
    }

    let timerId: number | undefined;
    const startDelay = () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        if (!hasSeenPromo()) {
          markPromoSeen();
          setIsOpen(true);
        }
      }, 2000);
    };

    const introWin = window as Window & { __gmgIntroPlaying?: boolean };
    if (introWin.__gmgIntroPlaying) {
      const onIntroDone = () => {
        startDelay();
      };
      window.addEventListener('gmg:intro-complete', onIntroDone, { once: true });
      return () => {
        window.removeEventListener('gmg:intro-complete', onIntroDone);
        if (timerId !== undefined) window.clearTimeout(timerId);
      };
    }

    startDelay();

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [currentPath]);

  // Body scroll lock, initial focus, Escape dismissal & keyboard focus trap
  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      bookButtonRef.current?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, closeModal]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      data-lenis-prevent
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeModal();
        }
      }}
      className="gmg-promo-backdrop fixed inset-0 z-[72] bg-[#07111E]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gmg-promo-modal-title"
        aria-describedby="gmg-promo-modal-desc"
        tabIndex={-1}
        className="gmg-promo-card relative w-full max-w-md rounded-2xl bg-white text-[#10243A] shadow-[0_24px_64px_rgba(7,17,30,0.45)] border border-slate-200 overflow-hidden focus:outline-none"
      >
        {/* Top Brand Navy Banner with Truck Icon & Close X Button */}
        <div className="relative bg-gradient-to-br from-[#07111E] via-[#10243A] to-[#17324F] px-6 pt-8 pb-7 text-center">
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close pop-up"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/15 transition-colors focus-visible:outline-2 focus-visible:outline-[#D6A83E] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#D6A83E] text-[#07111E] flex items-center justify-center shadow-lg shadow-[#07111E]/40">
            <Truck className="w-7 h-7" aria-hidden="true" />
          </div>
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-widest text-[#F3D48B]">
            GMG TRANSPORT LLC · UAE DISPATCH
          </p>
        </div>

        {/* Body Content */}
        <div className="px-6 py-6 sm:px-8 sm:py-7 text-center space-y-4">
          <h2
            id="gmg-promo-modal-title"
            className="font-display font-bold text-2xl sm:text-[26px] leading-tight text-[#10243A] text-balance"
          >
            Need a Truck? Book Yours Today!
          </h2>

          <p
            id="gmg-promo-modal-desc"
            className="text-sm sm:text-[15px] text-slate-600 leading-relaxed"
          >
            Fast, reliable, and affordable truck booking. Reserve in under 2 minutes.
          </p>

          <div className="pt-2 space-y-3">
            <a
              ref={bookButtonRef}
              href="/book"
              onClick={(e) => {
                e.preventDefault();
                closeModal();
                onNavigate('/book');
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D6A83E] hover:bg-[#c8982f] text-[#07111E] font-bold text-base py-3.5 px-6 shadow-md shadow-[#D6A83E]/25 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10243A] cursor-pointer"
            >
              Book a Truck
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>

            <div>
              <button
                type="button"
                onClick={closeModal}
                className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-[#10243A] underline underline-offset-4 transition-colors focus-visible:outline-2 focus-visible:outline-[#10243A] rounded cursor-pointer"
              >
                Maybe later
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
