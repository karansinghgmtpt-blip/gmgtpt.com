import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  SERVICES_EASE_OUT,
  SERVICES_SPRING,
  SERVICES_TIMING,
  type ServiceIconType,
} from '../../config/servicesConfig';

/* ---------------------------------------------------------------------------
   1. Hero Count-Up Stat Item (triggers once when visible)
   --------------------------------------------------------------------------- */
export function ServiceCountUpStat({
  endValue,
  suffix = '',
  staticText,
  label,
}: {
  endValue?: number;
  suffix?: string;
  staticText?: string;
  label: string;
}) {
  const reduced = Boolean(useReducedMotion());
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const [val, setVal] = useState(reduced ? endValue ?? 0 : 0);

  useEffect(() => {
    if (staticText || endValue === undefined) return;
    if (reduced) {
      setVal(endValue);
      return;
    }
    if (!inView) return;

    const durationMs = 1000;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      const e = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(endValue * e));
      if (p < 1) rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [endValue, inView, reduced, staticText]);

  return (
    <div ref={ref} className="px-4 py-3">
      <div className="font-mono font-bold text-xl sm:text-2xl text-[#D6A83E] tabular-nums">
        {staticText ? staticText : `${val.toLocaleString()}${suffix}`}
      </div>
      <div className="text-xs text-slate-300 mt-0.5">{label}</div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   1b. Hero Looping Container Truck Along Road Line
   --------------------------------------------------------------------------- */
export function HeroServicesRoadTruckLoop({ isRtl = false }: { isRtl?: boolean }) {
  const reduced = Boolean(useReducedMotion());

  return (
    <div
      aria-hidden="true"
      className="relative w-full h-10 bg-[#07111E] border-t border-white/10 overflow-hidden flex items-center"
    >
      <div className="w-full border-t border-dashed border-[#D6A83E]/35" />
      <motion.div
        initial={reduced ? { left: '50%' } : { left: isRtl ? '106%' : '-14%' }}
        animate={reduced ? { left: '50%' } : { left: isRtl ? '-14%' : '106%' }}
        transition={
          reduced
            ? { duration: 0 }
            : { duration: 14.5, repeat: Infinity, ease: 'linear' }
        }
        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 ${
          isRtl ? '-scale-x-100' : ''
        }`}
      >
        <svg width="116" height="28" viewBox="0 0 116 28" fill="none">
          <rect x="6" y="20" width="76" height="3" rx="1" fill="#475569" />
          <rect
            x="4"
            y="5"
            width="72"
            height="15"
            rx="1.5"
            fill="#193555"
            stroke="#D6A83E"
            strokeWidth="1.2"
          />
          <path d="M80 20V8H98L106 14V20H80Z" fill="#E2E8F0" />
          <path d="M91 10H97L103 14H91V10Z" fill="#10243A" />
          <circle cx="16" cy="23.5" r="3.2" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.2" />
          <circle cx="26" cy="23.5" r="3.2" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.2" />
          <circle cx="70" cy="23.5" r="3.2" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.2" />
          <circle cx="97" cy="23.5" r="3.2" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.2" />
        </svg>
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   3. Hover-Animated Service Icons (Crane lifts, Truck moves, Border gate opens, Stamp pops)
   --------------------------------------------------------------------------- */
export function AnimatedServiceIcon({
  type,
  active,
  isRtl = false,
}: {
  type: ServiceIconType;
  active: boolean;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const animateHover = active && !reduced;

  return (
    <div
      className={`w-11 h-11 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0 border border-[#D6A83E]/30 transition-colors ${
        active ? 'bg-[#193555] border-[#D6A83E]' : ''
      }`}
    >
      {type === 'crane' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <path d="M4 20V5H19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <motion.g
            animate={animateHover ? { y: -2.2 } : { y: 0 }}
            transition={{ duration: 0.28, ease: SERVICES_EASE_OUT }}
          >
            <line x1="14" y1="5" x2="14" y2="11" stroke="currentColor" strokeWidth="1.6" />
            <rect x="10" y="11" width="9" height="6" rx="1" stroke="#FFFFFF" strokeWidth="1.5" />
          </motion.g>
        </svg>
      )}

      {type === 'ship' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <motion.rect
            x="4"
            y="6"
            width="16"
            height="8"
            rx="1"
            stroke="currentColor"
            strokeWidth="1.7"
            animate={animateHover ? { x: isRtl ? -2 : 2 } : { x: 0 }}
            transition={{ duration: 0.28, ease: SERVICES_EASE_OUT }}
          />
          <path d="M3 18L6 15H18L21 18H3Z" stroke="#FFFFFF" strokeWidth="1.6" />
        </svg>
      )}

      {type === 'border' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <rect x="3" y="10" width="4" height="10" rx="1" stroke="#FFFFFF" strokeWidth="1.6" />
          <motion.line
            x1="6"
            y1="12"
            x2="20"
            y2="12"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            style={{ transformOrigin: '6px 12px' }}
            animate={animateHover ? { rotate: -34 } : { rotate: 0 }}
            transition={{ duration: 0.32, ease: SERVICES_EASE_OUT }}
          />
        </svg>
      )}

      {(type === 'truck' || type === 'return') && (
        <svg
          viewBox="0 0 24 24"
          className={`w-5 h-5 ${isRtl ? '-scale-x-100' : ''}`}
          fill="none"
          aria-hidden="true"
        >
          <motion.g
            animate={
              animateHover
                ? { x: type === 'return' ? -2.2 : 2.4 }
                : { x: 0 }
            }
            transition={{ duration: 0.28, ease: SERVICES_EASE_OUT }}
          >
            <rect x="2" y="7" width="12" height="9" rx="1" stroke="currentColor" strokeWidth="1.7" />
            <path d="M14 10H19L21 13V16H14V10Z" stroke="#FFFFFF" strokeWidth="1.6" />
            <circle cx="6.5" cy="18" r="1.8" fill="currentColor" />
            <circle cx="17.5" cy="18" r="1.8" fill="currentColor" />
          </motion.g>
        </svg>
      )}

      {type === 'factory' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <path d="M3 20V10L9 13V10L15 13V6H21V20H3Z" stroke="#FFFFFF" strokeWidth="1.6" />
          <motion.rect
            x="9"
            y="15"
            width="6"
            height="5"
            fill="currentColor"
            animate={animateHover ? { scaleY: 0.35 } : { scaleY: 1 }}
            style={{ transformOrigin: '12px 15px' }}
            transition={{ duration: 0.28, ease: SERVICES_EASE_OUT }}
          />
        </svg>
      )}

      {(type === 'contract' || type === 'permit') && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <rect x="5" y="3" width="14" height="18" rx="1.5" stroke="#FFFFFF" strokeWidth="1.6" />
          <line x1="8" y1="8" x2="16" y2="8" stroke="#94A3B8" strokeWidth="1.4" />
          <line x1="8" y1="11.5" x2="14" y2="11.5" stroke="#94A3B8" strokeWidth="1.4" />
          <motion.circle
            cx="14.5"
            cy="16"
            r="3"
            stroke="currentColor"
            strokeWidth="1.8"
            animate={animateHover ? { scale: 1.2 } : { scale: 1 }}
            style={{ transformOrigin: '14.5px 16px' }}
            transition={SERVICES_SPRING}
          />
        </svg>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   3D Perspective Card Tilt + Hover Lift + Glare
   --------------------------------------------------------------------------- */
export function ServiceTiltCard({
  children,
  className = '',
  selected = false,
  onHoverChange,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  selected?: boolean;
  onHoverChange?: (hovering: boolean) => void;
  onClick?: () => void;
}) {
  const reduced = Boolean(useReducedMotion());
  const ref = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const canTilt =
    !reduced &&
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canTilt || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 16, // <= 8-9 deg
      ry: (px - 0.5) * 16,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  return (
    <div style={{ perspective: 900 }} className="h-full">
      <div
        ref={ref}
        onClick={onClick}
        onMouseMove={onMove}
        onMouseEnter={() => {
          onHoverChange?.(true);
          if (canTilt) setTilt((t) => ({ ...t, active: true }));
        }}
        onMouseLeave={() => {
          onHoverChange?.(false);
          setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
        }}
        style={{
          transform: canTilt
            ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.active ? 1.02 : 1})`
            : undefined,
          transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease-out',
        }}
        className={`relative h-full overflow-hidden rounded-xl border transition-shadow ${
          selected
            ? 'border-[#D6A83E] shadow-[0_14px_30px_-10px_rgba(214,168,62,0.42)]'
            : 'border-slate-200 hover:shadow-lg'
        } ${className}`}
      >
        {canTilt && tilt.active && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(214,168,62,0.14), transparent 56%)`,
            }}
          />
        )}
        {children}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   4. Port Pickup Crane Lowering Container Animation (Plays once on view)
   --------------------------------------------------------------------------- */
export function PortPickupSequenceSvg({ isRtl = false }: { isRtl?: boolean }) {
  const reduced = Boolean(useReducedMotion());
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });

  return (
    <div
      ref={ref}
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4"
    >
      <div className="space-y-1 max-w-md">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
          {isRtl ? 'استلام الحاويات من الميناء' : 'Port Terminal Pickup Sequence'}
        </p>
        <p className="font-display font-bold text-base text-[#10243A]">
          {isRtl
            ? 'تحويل مباشر من رافعة الميناء إلى مقطورة 20 أو 40 قدم مع قفل فوري'
            : 'Direct vessel-to-chassis lift onto 20ft & 40ft trailers across UAE terminals'}
        </p>
      </div>

      <svg
        viewBox="0 0 340 100"
        className={`w-full max-w-[340px] h-24 shrink-0 ${isRtl ? '-scale-x-100' : ''}`}
        role="img"
        aria-label={
          isRtl
            ? 'رسم متحرك لرافعة الميناء وهي تنزل الحاوية فوق الشاحنة'
            : 'Port crane lowering an ISO container onto a skeletal container trailer'
        }
      >
        <line x1="12" y1="88" x2="328" y2="88" stroke="#CBD5E1" strokeWidth="2" />
        {/* Crane Boom */}
        <line x1="40" y1="12" x2="225" y2="12" stroke="#10243A" strokeWidth="3.5" />
        <line x1="48" y1="12" x2="48" y2="88" stroke="#10243A" strokeWidth="3.5" />

        {/* Waiting Skeletal Chassis + Prime Mover */}
        <rect x="74" y="72" width="136" height="5" rx="1" fill="#334155" />
        <path d="M 210 77 L 210 50 L 236 50 L 248 61 L 248 77 Z" fill="#10243A" />
        <rect x="224" y="54" width="16" height="10" rx="1" fill="#BAE6FD" />
        <circle cx="94" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
        <circle cx="108" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
        <circle cx="218" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
        <circle cx="242" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />

        {/* Descending Spreader & Container */}
        <motion.g
          initial={reduced ? { y: 23 } : { y: 0 }}
          animate={inView || reduced ? { y: 23 } : { y: 0 }}
          transition={{ duration: reduced ? 0 : 1.15, ease: SERVICES_EASE_OUT }}
        >
          <line x1="98" y1="12" x2="98" y2="25" stroke="#D6A83E" strokeWidth="1.5" />
          <line x1="184" y1="12" x2="184" y2="25" stroke="#D6A83E" strokeWidth="1.5" />
          <rect x="90" y="24" width="102" height="4" rx="1" fill="#D6A83E" />
          <rect
            x="82"
            y="28"
            width="118"
            height="21"
            rx="2"
            fill="#193555"
            stroke="#D6A83E"
            strokeWidth="1.5"
          />
        </motion.g>
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   5 & 6. Cross-Border UAE -> Oman Route Animation + Empty Container Return Arc
   --------------------------------------------------------------------------- */
export function LogisticsCorridorAnimations({ isRtl = false }: { isRtl?: boolean }) {
  const reduced = Boolean(useReducedMotion());
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });

  const cities = [
    { x: 38, y: 88, en: 'Jebel Ali', ar: 'جبل علي', delay: 0.1 },
    { x: 162, y: 72, en: 'UAE–Oman Gate', ar: 'المنفذ الحدودي', delay: 0.4 },
    { x: 248, y: 48, en: 'Sohar', ar: 'صحار', delay: 0.7 },
    { x: 332, y: 66, en: 'Muscat', ar: 'مسقط', delay: 0.95 },
    { x: 388, y: 102, en: 'Salalah', ar: 'صلالة', delay: 1.15 },
  ];

  return (
    <div ref={ref} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 5. Cross-Border UAE -> Oman Animated Route + Lifting Gate */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-[#07111E] text-white p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'المسار الحدودي الإمارات ⇄ موانئ عُمان' : 'Cross-Border UAE → Oman Port Yard Drop-Off'}
            </p>
            <h3 className="font-display font-bold text-base">
              {isRtl
                ? 'إنزال الحاويات داخل ساحات موانئ صحار ومسقط وصلالة والعودة للإمارات'
                : 'Port-Yard Container Grounding Only at Sohar, Muscat & Salalah Ports'}
            </h3>
          </div>
        </div>

        <div className="relative h-36 rounded-lg bg-[#0B192B] border border-white/10 overflow-hidden">
          <svg viewBox="0 0 420 130" className="w-full h-full" aria-hidden="true">
            <path
              d="M 38 88 Q 100 58 162 72 T 248 48 T 388 102"
              fill="none"
              stroke="#1E3A5F"
              strokeWidth="3"
              strokeDasharray="6 5"
            />
            <motion.path
              d="M 38 88 Q 100 58 162 72 T 248 48 T 388 102"
              fill="none"
              stroke="#D6A83E"
              strokeWidth="2.6"
              initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
              animate={inView || reduced ? { pathLength: 1 } : { pathLength: 0 }}
              transition={{ duration: reduced ? 0 : 1.3, ease: SERVICES_EASE_OUT }}
            />

            {/* Lifting Border Gate Boom at midpoint */}
            <rect x="159" y="54" width="4" height="20" fill="#FFFFFF" />
            <motion.line
              x1="161"
              y1="56"
              x2="188"
              y2="56"
              stroke="#D6A83E"
              strokeWidth="2.5"
              strokeLinecap="round"
              style={{ transformOrigin: '161px 56px' }}
              initial={reduced ? { rotate: -38 } : { rotate: 0 }}
              animate={inView || reduced ? { rotate: -38 } : { rotate: 0 }}
              transition={{ duration: reduced ? 0 : 0.45, delay: 0.55, ease: SERVICES_EASE_OUT }}
            />

            {/* Spring-Bounce City Pins (2-keyframe spring) */}
            {cities.map((c) => (
              <motion.g
                key={c.en}
                initial={reduced ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
                animate={inView || reduced ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
                transition={reduced ? { duration: 0 } : { ...SERVICES_SPRING, delay: c.delay }}
                style={{ transformOrigin: `${c.x}px ${c.y}px` }}
              >
                <circle cx={c.x} cy={c.y} r="4.5" fill="#D6A83E" stroke="#07111E" strokeWidth="1.5" />
                <text
                  x={c.x}
                  y={c.y + 15}
                  textAnchor="middle"
                  fill="#CBD5E1"
                  fontSize="9.5"
                  fontWeight="600"
                >
                  {isRtl ? c.ar : c.en}
                </text>
              </motion.g>
            ))}
          </svg>

          {/* Moving Truck Marker Along Route */}
          {!reduced && (
            <motion.div
              aria-hidden="true"
              animate={{
                left: ['9%', '38%', '59%', '88%', '9%'],
                top: ['64%', '54%', '36%', '74%', '64%'],
              }}
              transition={{ duration: 9.5, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[#D6A83E] text-[#07111E] text-[9px] font-bold shadow"
            >
              40FT
            </motion.div>
          )}
        </div>
      </div>

      {/* 6. Empty Container Return Arc Loop */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
            {isRtl ? 'إرجاع الحاويات الفارغة' : 'Empty Container Return Loop'}
          </p>
          <h3 className="font-display font-bold text-base text-[#10243A]">
            {isRtl
              ? 'إرجاع منسق إلى ساحات الخطوط الملاحية والموانئ'
              : 'Scheduled Depot & Port Gate-In Returns'}
          </h3>
        </div>

        <div className="relative h-36 rounded-lg bg-[#F2F5F8] border border-slate-200 overflow-hidden">
          <svg viewBox="0 0 320 130" className="w-full h-full" aria-hidden="true">
            <path
              d="M 48 92 C 95 22, 225 22, 272 92"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="2.2"
              strokeDasharray="5 4"
            />
            <path
              d="M 272 92 C 225 118, 95 118, 48 92"
              fill="none"
              stroke="#D6A83E"
              strokeWidth="2.4"
            />
            <rect x="28" y="82" width="40" height="22" rx="3" fill="#10243A" />
            <text x="48" y="96" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="700">
              {isRtl ? 'المستودع' : 'YARD'}
            </text>
            <rect x="252" y="82" width="42" height="22" rx="3" fill="#193555" />
            <text x="273" y="96" textAnchor="middle" fill="#D6A83E" fontSize="8.5" fontWeight="700">
              {isRtl ? 'الميناء' : 'DEPOT'}
            </text>
          </svg>

          <motion.div
            aria-hidden="true"
            animate={
              reduced
                ? { left: '50%', top: '34%' }
                : {
                    left: ['18%', '50%', '84%', '50%', '18%'],
                    top: ['70%', '26%', '70%', '84%', '70%'],
                  }
            }
            transition={reduced ? { duration: 0 } : { duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-[#10243A] text-[#D6A83E] text-[9px] font-bold border border-[#D6A83E]"
          >
            {isRtl ? 'فارغ' : 'EMPTY'}
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   7. Container Size Selector (20ft / 40ft Stretch + Payload Bar + Cross-Fade)
   --------------------------------------------------------------------------- */
export function ServiceContainerSizeSelector({
  size,
  onChangeSize,
  onGoToFleet,
  isRtl = false,
}: {
  size: '20ft' | '40ft';
  onChangeSize: (next: '20ft' | '40ft') => void;
  onGoToFleet: () => void;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const is40 = size === '40ft';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F2F5F8] border border-slate-200">
          {(['20ft', '40ft'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onChangeSize(sz)}
              className={`min-h-[44px] px-4 py-2 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                size === sz
                  ? 'bg-[#10243A] text-[#D6A83E]'
                  : 'text-slate-600 hover:text-[#10243A]'
              }`}
            >
              {sz === '20ft'
                ? isRtl
                  ? 'حاوية 20 قدم'
                  : '20ft Container'
                : isRtl
                ? 'حاوية 40 قدم / High Cube'
                : '40ft & High Cube'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onGoToFleet}
          className="min-h-[44px] px-4 py-2 rounded-md border border-slate-300 text-xs font-semibold text-[#10243A] hover:bg-[#F2F5F8] transition-colors cursor-pointer"
        >
          {isRtl ? 'استعراض مواصفات الأسطول' : 'View Fleet Specifications →'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Animated Container Length Stretch SVG */}
        <div className="lg:col-span-6">
          <svg
            viewBox="0 0 380 86"
            className={`w-full h-22 ${isRtl ? '-scale-x-100' : ''}`}
            aria-hidden="true"
          >
            <line x1="10" y1="74" x2="370" y2="74" stroke="#CBD5E1" strokeWidth="1.5" />
            <motion.rect
              y="56"
              height="6"
              rx="1"
              fill="#334155"
              animate={{ x: is40 ? 28 : 138, width: is40 ? 258 : 148 }}
              transition={{ duration: reduced ? 0 : SERVICES_TIMING.ui, ease: SERVICES_EASE_OUT }}
            />
            <motion.rect
              y="20"
              height="35"
              rx="2.5"
              fill="#10243A"
              stroke="#D6A83E"
              strokeWidth="2"
              animate={{ x: is40 ? 32 : 142, width: is40 ? 248 : 138 }}
              transition={{ duration: reduced ? 0 : SERVICES_TIMING.ui, ease: SERVICES_EASE_OUT }}
            />
            <path d="M 294 62 L 294 31 L 320 31 L 332 43 L 332 62 Z" fill="#10243A" />
            <rect x="306" y="35" width="16" height="10" rx="1" fill="#BAE6FD" />
            <circle cx="48" cy="67" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.8" />
            <circle cx="64" cy="67" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.8" />
            <circle cx="318" cy="67" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.8" />
          </svg>
        </div>

        {/* Cross-fading Payload & Cargo Copy */}
        <div className="lg:col-span-6 space-y-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={size}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduced ? 0 : 0.22, ease: SERVICES_EASE_OUT }}
              className="space-y-2"
            >
              <h3 className="font-display font-bold text-xl text-[#10243A]">
                {is40
                  ? isRtl
                    ? 'حاوية 40 قدم و40 قدم High Cube'
                    : '40ft & 40ft High Cube Containers'
                  : isRtl
                  ? 'حاوية 20 قدم الثقيلة'
                  : '20ft Heavy Container Service'}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {is40
                  ? isRtl
                    ? 'الأنسب للبضائع الحجمية والكبيرة: السلع التجارية، الكراتين، المعدات الخفيفة وشحنات High Cube.'
                    : 'Best for bulk and volume cargo, boxed distribution goods, and 40ft High Cube shipments.'
                  : isRtl
                  ? 'الأنسب للبضائع الكثيفة والثقيلة: الحديد، السيراميك، الآلات الصناعية وطبليات FMCG.'
                  : 'Best for dense and heavy cargo: steel, tiles, heavy machinery, and dense FMCG pallets.'}
              </p>
              <p className="font-mono text-xs font-bold text-[#10243A] tabular-nums">
                {is40
                  ? isRtl
                    ? 'الحمولة القصوى: 30.0 طن · 12.03 م'
                    : 'Max Payload: 30.0 Tons (30,000 kg) · 12.03 m'
                  : isRtl
                  ? 'الحمولة القصوى: 28.2 طن · 5.90 م'
                  : 'Max Payload: 28.2 Tons (28,200 kg) · 5.90 m'}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Animated Payload Fill Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>{isRtl ? 'السعة الحجمية والحمولة' : 'Volume & Payload Scale'}</span>
              <span className="font-mono text-[#10243A] tabular-nums">
                {is40 ? '67.7–76.4 m³' : '33.2 m³'}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#F2F5F8] border border-slate-200 overflow-hidden">
              <motion.div
                animate={{ scaleX: is40 ? 0.96 : 0.62 }}
                transition={{ duration: reduced ? 0 : 0.42, ease: SERVICES_EASE_OUT }}
                style={{ transformOrigin: `${isRtl ? 'right' : 'left'} center` }}
                className="h-full rounded-full bg-[#D6A83E]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   11. CTA Button with Scale (1.03), Shine Sweep & WhatsApp Pulse
   --------------------------------------------------------------------------- */
export function ServiceCtaButton({
  children,
  onClick,
  href,
  variant = 'gold',
  pulse = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  variant?: 'gold' | 'navy' | 'whatsapp';
  pulse?: boolean;
  className?: string;
}) {
  const reduced = Boolean(useReducedMotion());

  const palette =
    variant === 'gold'
      ? 'bg-[#D6A83E] text-[#07111E] hover:bg-[#e1b752]'
      : variant === 'whatsapp'
      ? 'bg-emerald-700 text-white hover:bg-emerald-600'
      : 'bg-[#10243A] text-white hover:bg-[#193555]';

  const baseClasses = `group relative overflow-hidden min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A83E] whitespace-nowrap shrink-0 ${palette} ${className}`;

  const pulseAnimate = pulse && !reduced ? { scale: [1, 1.025, 1] } : undefined;
  const pulseTransition =
    pulse && !reduced
      ? { scale: { repeat: Infinity, repeatDelay: 2.8, duration: 1.1, ease: 'easeInOut' as const } }
      : { duration: 0.2, ease: SERVICES_EASE_OUT };

  const shine = !reduced && (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 -left-full w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg] transition-transform duration-700 group-hover:translate-x-[340%]"
    />
  );

  if (href) {
    return (
      <motion.a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        whileHover={reduced ? undefined : { scale: 1.03 }}
        whileTap={reduced ? undefined : { scale: 0.97 }}
        animate={pulseAnimate}
        transition={pulseTransition}
        className={baseClasses}
      >
        {shine}
        <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      </motion.a>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={reduced ? undefined : { scale: 1.03 }}
      whileTap={reduced ? undefined : { scale: 0.97 }}
      animate={pulseAnimate}
      transition={pulseTransition}
      className={baseClasses}
    >
      {shine}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </motion.button>
  );
}
