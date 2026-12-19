import React, { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { EFFECTS_CONFIG } from '../config/effectsConfig';
import {
  GlassShatterOverlay,
  PourScrollStream,
  triggerGlobalGlassShatter,
} from './ImmersiveVisuals';
import { TruckIntroOverlay } from './TruckIntroOverlay';
import { LetterAssemblyLoader } from './LetterAssemblyLoader';
import { FluidCursorTrail } from './FluidCursorTrail';

gsap.registerPlugin(ScrollTrigger);

const INTRO_SESSION_KEY = 'gmg_intro_seen_v1';
let preloaderPlayed = false;

interface IntroWindow extends Window {
  __gmgIntroPlaying?: boolean;
}

function hasSeenSessionIntro(): boolean {
  try {
    return window.sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSessionIntroSeen(): void {
  try {
    window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors in private browsing / sandboxed iframes
  }
}

function shouldForceIntroFromUrl(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('intro') === '1';
  } catch {
    return false;
  }
}

export function replayTruckIntro(): void {
  try {
    window.sessionStorage.removeItem(INTRO_SESSION_KEY);
  } catch {
    // Ignore storage errors in private browsing / sandboxed iframes
  }
  window.dispatchEvent(new Event('gmg:replay-intro'));
}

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
    const forceReplay = shouldForceIntroFromUrl();
    if (forceReplay && !prefersReducedMotion()) {
      (window as IntroWindow).__gmgIntroPlaying = true;
      return true;
    }
    if (currentPath === '/') {
      const shouldShowHome =
        EFFECTS_CONFIG.preloaderCurtain &&
        !preloaderPlayed &&
        !prefersReducedMotion() &&
        !hasSeenSessionIntro();
      if (shouldShowHome) {
        (window as IntroWindow).__gmgIntroPlaying = true;
      }
      return shouldShowHome;
    }
    return EFFECTS_CONFIG.preloaderCurtain && !preloaderPlayed && !prefersReducedMotion();
  });
  const [isHomeIntro, setIsHomeIntro] = useState<boolean>(
    () => currentPath === '/' || (typeof window !== 'undefined' && shouldForceIntroFromUrl())
  );
  const [replaySeed, setReplaySeed] = useState<number>(0);
  const [progressNum, setProgressNum] = useState<number>(0);
  const [preloaderExiting, setPreloaderExiting] = useState<boolean>(false);
  const finishPreloaderRef = useRef<(() => void) | null>(null);

  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const cursorDotRef = useRef<HTMLDivElement | null>(null);
  const cursorRingRef = useRef<HTMLDivElement | null>(null);
  const hoverPreviewRef = useRef<HTMLDivElement | null>(null);
  const followLabelRef = useRef<HTMLDivElement | null>(null);
  const [previewData, setPreviewData] = useState<HoverPreviewPayload>({ src: null });
  const [followText, setFollowText] = useState<string>('');
  const previewActiveRef = useRef<boolean>(false);

  // Listen for manual replay triggers from Footer, /logo-reveal, or custom code
  useEffect(() => {
    const onReplay = () => {
      if (prefersReducedMotion()) return;
      (window as IntroWindow).__gmgIntroPlaying = true;
      setIsHomeIntro(true);
      setPreloaderExiting(false);
      setReplaySeed((n) => n + 1);
      setShowPreloader(true);
    };
    window.addEventListener('gmg:replay-intro', onReplay);
    return () => window.removeEventListener('gmg:replay-intro', onReplay);
  }, []);

  // Branded curtain preloader: full 5s cinematic logo reveal on Home Page opening, quick progress curtain on deep links
  useEffect(() => {
    if (!showPreloader) {
      preloaderPlayed = true;
      (window as IntroWindow).__gmgIntroPlaying = false;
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
      (window as IntroWindow).__gmgIntroPlaying = false;
      window.dispatchEvent(new Event('gmg:intro-complete'));

      if (isHomeIntro) {
        markSessionIntroSeen();
        fadeTimer = window.setTimeout(() => setShowPreloader(false), 600);
        return;
      }

      if (EFFECTS_CONFIG.glassShatter && !prefersReducedMotion()) {
        triggerGlobalGlassShatter(window.innerWidth * 0.5, window.innerHeight * 0.48, {
          intensity: 'dramatic',
          palette: 'crystal',
        });
      }
      fadeTimer = window.setTimeout(() => setShowPreloader(false), 520);
    };

    finishPreloaderRef.current = finishPreloader;

    if (isHomeIntro) {
      (window as IntroWindow).__gmgIntroPlaying = true;
      const prevHtmlOverflow = document.documentElement.style.overflow;
      const prevBodyOverflow = document.body.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          finishPreloader();
        }
      };
      window.addEventListener('keydown', onKeyDown);

      // Failsafe just beyond 4.8s intro animation in case tab timer is throttled
      const failsafeTimer = window.setTimeout(finishPreloader, 5600);

      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.clearTimeout(failsafeTimer);
        if (fadeTimer !== undefined) window.clearTimeout(fadeTimer);
        document.documentElement.style.overflow = prevHtmlOverflow;
        document.body.style.overflow = prevBodyOverflow;
        (window as IntroWindow).__gmgIntroPlaying = false;
      };
    }

    const obj = { val: 0 };
    const tween = gsap.to(obj, {
      val: 100,
      duration: 1.15,
      ease: 'power3.out',
      onUpdate: () => setProgressNum(Math.round(obj.val)),
      onComplete: finishPreloader,
    });

    const failsafeTimer = window.setTimeout(finishPreloader, 1500);

    return () => {
      tween.kill();
      window.clearTimeout(failsafeTimer);
      if (fadeTimer !== undefined) window.clearTimeout(fadeTimer);
    };
  }, [isHomeIntro, replaySeed, showPreloader]);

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

  // Refresh ScrollTrigger & clear stale floating labels on route change
  useEffect(() => {
    setFollowText('');
    setPreviewData({ src: null });
    previewActiveRef.current = false;
    if (!enabled) return;
    const id = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 120);
    return () => window.clearTimeout(id);
  }, [enabled, currentPath]);

  // Desktop custom cursor + floating hover preview + cursor-following text listener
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
    let followX = -120;
    let followY = -120;
    let lastFollowLabel = '';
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

      if (EFFECTS_CONFIG.followText) {
        const followHost = target?.closest<HTMLElement>('[data-follow-text]');
        const nextLabel = followHost?.dataset.followText?.trim() || '';
        if (nextLabel !== lastFollowLabel) {
          lastFollowLabel = nextLabel;
          setFollowText(nextLabel);
        }
      }
    };

    const onMouseLeaveWindow = () => {
      lastFollowLabel = '';
      setFollowText('');
    };

    const onPreview = (e: Event) => {
      const custom = e as CustomEvent<HoverPreviewPayload>;
      const detail = custom.detail || { src: null };
      previewActiveRef.current = Boolean(detail.src);
      setPreviewData(detail);
    };

    const animateRing = () => {
      ringX += (mouseX - ringX) * 0.18;
      ringY += (mouseY - ringY) * 0.18;
      if (cursorRingRef.current) {
        cursorRingRef.current.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      }

      if (followLabelRef.current) {
        const targetFX = Math.min(window.innerWidth - 196, Math.max(12, mouseX + 20));
        const targetFY = Math.min(window.innerHeight - 44, Math.max(12, mouseY - 28));
        followX += (targetFX - followX) * 0.16;
        followY += (targetFY - followY) * 0.16;
        const scale = lastFollowLabel && !previewActiveRef.current ? 1 : 0.9;
        followLabelRef.current.style.transform = `translate3d(${followX.toFixed(1)}px, ${followY.toFixed(1)}px, 0) scale(${scale})`;
      }

      rafId = window.requestAnimationFrame(animateRing);
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeaveWindow);
    window.addEventListener('gmg:hover-preview', onPreview);
    rafId = window.requestAnimationFrame(animateRing);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeaveWindow);
      window.removeEventListener('gmg:hover-preview', onPreview);
      window.cancelAnimationFrame(rafId);
      document.body.classList.remove('gmg-has-cursor', 'gmg-cursor-active');
    };
  }, [enabled]);

  return (
    <>
      <GlassShatterOverlay />
      {enabled && EFFECTS_CONFIG.cursorFluidTrail && <FluidCursorTrail enabled={enabled} />}
      {enabled && <PourScrollStream />}
      {enabled && EFFECTS_CONFIG.scrollProgressBar && (
        <div ref={progressBarRef} className="gmg-scroll-progress" aria-hidden="true" />
      )}
      {enabled && <div className="gmg-grain-overlay" aria-hidden="true" />}

      {enabled && EFFECTS_CONFIG.customCursor && (
        <>
          <div ref={cursorDotRef} className="gmg-cursor-dot" aria-hidden="true" />
          <div ref={cursorRingRef} className="gmg-cursor-ring" aria-hidden="true" />
          {EFFECTS_CONFIG.followText && (
            <div
              ref={followLabelRef}
              className={`gmg-follow-label hidden lg:inline-flex items-center gap-1.5 rounded-md bg-[#07111E]/92 backdrop-blur-md border border-[#D6A83E]/55 px-2.5 py-1 shadow-[0_12px_28px_rgba(7,17,30,0.45)] ${
                followText && !previewData.src ? 'is-visible' : ''
              }`}
              aria-hidden="true"
            >
              <span className="font-mono text-[11px] font-semibold tracking-wider uppercase text-[#F3D48B] whitespace-nowrap">
                {followText}
              </span>
              <span className="text-[#38BDF8] text-xs leading-none">→</span>
            </div>
          )}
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

      {showPreloader && isHomeIntro && (
        <TruckIntroOverlay
          key={replaySeed}
          exiting={preloaderExiting}
          durationMs={4800}
          onFinish={() => finishPreloaderRef.current?.()}
        />
      )}

      {showPreloader && !isHomeIntro && (
        <div
          className={`gmg-preloader-curtain fixed inset-0 z-[150] bg-[#07111E] text-white flex flex-col items-center justify-center px-6 ${
            preloaderExiting ? 'is-opening pointer-events-none' : 'opacity-100'
          }`}
          aria-live="polite"
          aria-label="GMG Transport LLC Loading"
        >
          <div className="w-full max-w-sm space-y-5 text-center">
              <div className="mx-auto w-14 h-14 flex items-center justify-center">
                <svg viewBox="0 0 80 80" className="w-14 h-14" aria-hidden="true">
                  <polygon
                    points="40,4 72,22 72,54 40,76 8,54 8,22"
                    fill="#10243A"
                    stroke="#D6A83E"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M22 28 L40 20 L58 28"
                    fill="none"
                    stroke="#D6A83E"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <text
                    x="40"
                    y="45"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontFamily="Outfit, sans-serif"
                    fontWeight="800"
                    fontSize="18"
                  >
                    GMG
                  </text>
                </svg>
              </div>
              <div className="flex justify-center py-2">
                <LetterAssemblyLoader size="lg" theme="dark" text="GMG TRANSPORT" />
              </div>
              <div className="space-y-1">
                <p className="font-light text-xs tracking-wider text-slate-300">
                  Book a Truck, Anytime.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-[2px] flex-1 bg-white/10 overflow-hidden rounded-full">
                  <div
                    className="h-full bg-gradient-to-r from-[#D6A83E] via-[#F3D48B] to-[#38BDF8] origin-left transition-transform duration-100"
                    style={{ transform: `scaleX(${progressNum / 100})` }}
                  />
                </div>
                <span className="font-mono text-xs font-semibold text-[#D6A83E] tabular-nums w-9 text-right">
                  {progressNum}%
                </span>
              </div>
          </div>
        </div>
      )}
    </>
  );
}
