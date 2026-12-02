import React, { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { EFFECTS_CONFIG } from '../config/effectsConfig';

gsap.registerPlugin(ScrollTrigger);

let preloaderPlayed = false;

export interface HoverPreviewPayload {
  src: string | null;
  label?: string;
}

export function emitHoverPreview(payload: HoverPreviewPayload) {
  if (!EFFECTS_CONFIG.hoverLinkImagePreview) return;
  window.dispatchEvent(new CustomEvent<HoverPreviewPayload>('gmg:hover-preview', { detail: payload }));
}

type SafeViewTransition = {
  finished?: Promise<void>;
  ready?: Promise<void>;
  updateCallbackDone?: Promise<void>;
  skipTransition?: () => void;
};

let activeViewTransition: SafeViewTransition | null = null;

export function safeStartViewTransition(updateCb: () => void) {
  if (
    typeof document === 'undefined' ||
    !EFFECTS_CONFIG.viewTransitionsApi ||
    prefersReducedMotion()
  ) {
    updateCb();
    return;
  }

  const docAny = document as Document & {
    startViewTransition?: (cb: () => void) => SafeViewTransition;
  };

  if (typeof docAny.startViewTransition !== 'function') {
    updateCb();
    return;
  }

  if (activeViewTransition) {
    try {
      activeViewTransition.skipTransition?.();
    } catch {
      // ignore skip errors
    }
    activeViewTransition = null;
    updateCb();
    return;
  }

  try {
    const vt = docAny.startViewTransition(() => {
      updateCb();
    });
    activeViewTransition = vt;
    vt.updateCallbackDone?.catch(() => {});
    vt.ready?.catch(() => {});
    vt.finished
      ?.catch(() => {})
      .finally(() => {
        if (activeViewTransition === vt) {
          activeViewTransition = null;
        }
      });
  } catch {
    activeViewTransition = null;
    updateCb();
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isFinePointerDesktop(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    window.innerWidth >= 1024
  );
}

export function MotionShell({
  enabled,
  currentPath,
}: {
  enabled: boolean;
  currentPath: string;
}) {
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return EFFECTS_CONFIG.preloaderCurtain && !preloaderPlayed && !prefersReducedMotion();
  });
  const [progressNum, setProgressNum] = useState<number>(0);
  const [preloaderExiting, setPreloaderExiting] = useState<boolean>(false);

  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const cursorDotRef = useRef<HTMLDivElement | null>(null);
  const cursorRingRef = useRef<HTMLDivElement | null>(null);
  const hoverPreviewRef = useRef<HTMLDivElement | null>(null);
  const [previewData, setPreviewData] = useState<HoverPreviewPayload>({ src: null });

  // Branded curtain preloader with percentage counter (plays once per load)
  useEffect(() => {
    if (!showPreloader) {
      preloaderPlayed = true;
      return;
    }

    preloaderPlayed = true;
    let dismissed = false;
    let fadeTimer: number | undefined;
    const finishPreloader = () => {
      if (dismissed) return;
      dismissed = true;
      setProgressNum(100);
      setPreloaderExiting(true);
      fadeTimer = window.setTimeout(() => setShowPreloader(false), 500);
    };

    const obj = { val: 0 };
    const tween = gsap.to(obj, {
      val: 100,
      duration: 0.72,
      ease: 'power3.out',
      onUpdate: () => setProgressNum(Math.round(obj.val)),
      onComplete: finishPreloader,
    });

    const failsafeTimer = window.setTimeout(finishPreloader, 1100);

    return () => {
      tween.kill();
      window.clearTimeout(failsafeTimer);
      if (fadeTimer !== undefined) window.clearTimeout(fadeTimer);
    };
  }, [showPreloader]);

  // Lenis smooth scroll + top scroll progress bar
  useEffect(() => {
    if (!enabled) return;

    const reduced = prefersReducedMotion();
    const updateProgress = () => {
      if (!progressBarRef.current) return;
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / scrollable));
      progressBarRef.current.style.transform = `scaleX(${ratio})`;
    };

    if (reduced || !EFFECTS_CONFIG.lenisSmoothScroll) {
      window.addEventListener('scroll', updateProgress, { passive: true });
      updateProgress();
      return () => window.removeEventListener('scroll', updateProgress);
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on('scroll', () => {
      ScrollTrigger.update();
      updateProgress();
    });

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    updateProgress();

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [enabled]);

  // Refresh ScrollTrigger on route change
  useEffect(() => {
    if (!enabled) return;
    const id = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 120);
    return () => window.clearTimeout(id);
  }, [enabled, currentPath]);

  // Desktop custom cursor + floating hover preview listener
  useEffect(() => {
    if (
      !enabled ||
      !EFFECTS_CONFIG.customCursor ||
      prefersReducedMotion() ||
      !isFinePointerDesktop()
    ) {
      document.body.classList.remove('gmg-has-cursor', 'gmg-cursor-active');
      return;
    }

    document.body.classList.add('gmg-has-cursor');
    let mouseX = -120;
    let mouseY = -120;
    let ringX = -120;
    let ringY = -120;
    let rafId = 0;

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (cursorDotRef.current) {
        cursorDotRef.current.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      }
      if (hoverPreviewRef.current) {
        const offsetX = Math.min(window.innerWidth - 260, mouseX + 22);
        const offsetY = Math.max(16, Math.min(window.innerHeight - 170, mouseY - 75));
        hoverPreviewRef.current.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(1)`;
      }

      const target = e.target as HTMLElement | null;
      const interactive = target?.closest(
        'a, button, input, textarea, select, [data-cursor="grow"]',
      );
      if (interactive) {
        document.body.classList.add('gmg-cursor-active');
      } else {
        document.body.classList.remove('gmg-cursor-active');
      }
    };

    const onPreview = (e: Event) => {
      const custom = e as CustomEvent<HoverPreviewPayload>;
      setPreviewData(custom.detail || { src: null });
    };

    const animateRing = () => {
      ringX += (mouseX - ringX) * 0.18;
      ringY += (mouseY - ringY) * 0.18;
      if (cursorRingRef.current) {
        cursorRingRef.current.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      }
      rafId = window.requestAnimationFrame(animateRing);
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('gmg:hover-preview', onPreview);
    rafId = window.requestAnimationFrame(animateRing);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('gmg:hover-preview', onPreview);
      window.cancelAnimationFrame(rafId);
      document.body.classList.remove('gmg-has-cursor', 'gmg-cursor-active');
    };
  }, [enabled]);

  return (
    <>
      {enabled && EFFECTS_CONFIG.scrollProgressBar && (
        <div ref={progressBarRef} className="gmg-scroll-progress" aria-hidden="true" />
      )}
      {enabled && <div className="gmg-grain-overlay" aria-hidden="true" />}

      {enabled && EFFECTS_CONFIG.customCursor && (
        <>
          <div ref={cursorDotRef} className="gmg-cursor-dot" aria-hidden="true" />
          <div ref={cursorRingRef} className="gmg-cursor-ring" aria-hidden="true" />
          <div
            ref={hoverPreviewRef}
            className={`gmg-hover-preview hidden lg:block bg-[#0B192C] ${
              previewData.src ? 'is-visible' : ''
            }`}
            aria-hidden="true"
          >
            {previewData.src && (
              <div className="relative w-full h-full">
                <img
                  src={previewData.src}
                  alt={previewData.label || ''}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07111E]/95 via-[#07111E]/60 to-transparent px-3 py-2">
                  <span className="text-[11px] font-medium text-[#F3D48B] block truncate">
                    {previewData.label}
                  </span>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {showPreloader && (
        <div
          className={`gmg-preloader-curtain fixed inset-0 z-[150] bg-[#07111E] text-white flex flex-col items-center justify-center px-6 ${
            preloaderExiting ? 'is-opening pointer-events-none' : 'opacity-100'
          }`}
          aria-live="polite"
        >
          <div className="w-full max-w-sm space-y-5">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="font-display font-bold text-xl tracking-tight text-white">
                  GMG TRANSPORT LLC
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  United Arab Emirates · Container & Freight Logistics
                </p>
              </div>
              <span className="font-mono text-2xl font-semibold text-[#D6A83E] tabular-nums">
                {progressNum}%
              </span>
            </div>
            <div className="h-[2px] w-full bg-white/10 overflow-hidden rounded-full">
              <div
                className="h-full bg-gradient-to-r from-[#D6A83E] via-[#F3D48B] to-[#38BDF8] origin-left transition-transform duration-100"
                style={{ transform: `scaleX(${progressNum / 100})` }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
