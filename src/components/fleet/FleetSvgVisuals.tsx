import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { Check, MapPin, Navigation } from 'lucide-react';
import {
  FLEET_EASE_OUT,
  FLEET_SPRING,
  FLEET_TIMING,
} from '../../config/fleetConfig';

/* ---------------------------------------------------------------------------
   1. Hero Count-Up Stat Item (counts once when scrolled into view)
   --------------------------------------------------------------------------- */
export function FleetCountUpStat({
  endValue,
  suffix = '',
  label,
  staticText,
}: {
  endValue?: number;
  suffix?: string;
  label: string;
  staticText?: string;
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

    const durationMs = 950;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(endValue * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [endValue, inView, reduced, staticText]);

  return (
    <div ref={ref} className="px-4 py-3">
      <div className="font-mono font-bold text-xl sm:text-2xl text-[#D6A83E] tabular-nums">
        {staticText ? staticText : `${val}${suffix}`}
      </div>
      <div className="text-xs text-slate-300 mt-0.5">{label}</div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   1b. Hero Looping Prime Mover + Container Along Road Line
   --------------------------------------------------------------------------- */
export function HeroRoadTruckLoop({ isRtl = false }: { isRtl?: boolean }) {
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
            : { duration: 15, repeat: Infinity, ease: 'linear' }
        }
        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 ${
          isRtl ? '-scale-x-100' : ''
        }`}
      >
        <svg width="116" height="28" viewBox="0 0 116 28" fill="none">
          <rect x="6" y="20" width="76" height="3" rx="1" fill="#475569" />
          <rect x="4" y="5" width="72" height="15" rx="1.5" fill="#193555" stroke="#D6A83E" strokeWidth="1.2" />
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
   4. Container Coupling & Crane Lowering Sequence (Plays once when Section 1 enters view)
   --------------------------------------------------------------------------- */
export function ContainerCouplingAttachSvg({ isRtl = false }: { isRtl?: boolean }) {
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
          {isRtl ? 'تجهيز المقطورة وتحميل الحاوية' : 'Fifth-Wheel Coupling & Port Crane Mount'}
        </p>
        <p className="font-display font-bold text-base text-[#10243A]">
          {isRtl
            ? 'يقترن رأس الشاحنة بالشاسيه وتُثبّت الحاوية بأقفال الأمان القياسية في دقائق'
            : 'Heavy tractor coupling and ISO twist-lock container loading sequence'}
        </p>
      </div>

      <svg
        viewBox="0 0 340 100"
        className={`w-full max-w-[340px] h-24 shrink-0 ${isRtl ? '-scale-x-100' : ''}`}
        role="img"
        aria-label={
          isRtl
            ? 'رسم متحرك لاقتران الشاحنة بالمقطورة ووضع الحاوية'
            : 'Prime mover coupling to container chassis while crane lowers ISO container'
        }
      >
        <line x1="12" y1="88" x2="328" y2="88" stroke="#CBD5E1" strokeWidth="2" />

        {/* Waiting Skeletal Chassis */}
        <g>
          <rect x="64" y="72" width="136" height="5" rx="1" fill="#334155" />
          <line x1="72" y1="77" x2="72" y2="84" stroke="#64748B" strokeWidth="2" />
          <circle cx="88" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
          <circle cx="102" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
        </g>

        {/* Prime Mover reversing smoothly to couple onto fifth wheel */}
        <motion.g
          initial={reduced ? { x: 0 } : { x: 64 }}
          animate={inView || reduced ? { x: 0 } : { x: 64 }}
          transition={{ duration: reduced ? 0 : 0.72, ease: FLEET_EASE_OUT }}
        >
          <path d="M 190 77 L 190 50 L 218 50 L 230 61 L 230 77 Z" fill="#10243A" />
          <rect x="206" y="54" width="16" height="10" rx="1" fill="#BAE6FD" />
          <rect x="180" y="69" width="14" height="5" rx="1" fill="#D6A83E" />
          <circle cx="198" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
          <circle cx="222" cy="82" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
        </motion.g>

        {/* Gantry Crane lowering Container onto locked chassis */}
        <line x1="50" y1="12" x2="220" y2="12" stroke="#10243A" strokeWidth="3" />
        <motion.g
          initial={reduced ? { y: 24 } : { y: 0 }}
          animate={inView || reduced ? { y: 24 } : { y: 0 }}
          transition={{ duration: reduced ? 0 : 0.65, delay: reduced ? 0 : 0.68, ease: FLEET_EASE_OUT }}
        >
          <line x1="90" y1="12" x2="90" y2="26" stroke="#D6A83E" strokeWidth="1.5" />
          <line x1="176" y1="12" x2="176" y2="26" stroke="#D6A83E" strokeWidth="1.5" />
          <rect x="82" y="25" width="102" height="4" rx="1" fill="#D6A83E" />
          <rect x="74" y="29" width="118" height="20" rx="2" fill="#193555" stroke="#D6A83E" strokeWidth="1.5" />
        </motion.g>
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   3D Perspective Card Tilt + Cursor Glare
   --------------------------------------------------------------------------- */
export function FleetTiltCard({
  children,
  className = '',
  highlighted = false,
}: {
  children: React.ReactNode;
  className?: string;
  highlighted?: boolean;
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
      rx: (0.5 - py) * 14,
      ry: (px - 0.5) * 14,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  return (
    <div style={{ perspective: 900 }} className="h-full">
      <div
        ref={ref}
        onMouseMove={onMove}
        onMouseEnter={() => canTilt && setTilt((t) => ({ ...t, active: true }))}
        onMouseLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false })}
        style={{
          transform: canTilt
            ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.active ? 1.02 : 1})`
            : undefined,
          transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease-out',
        }}
        className={`relative h-full overflow-hidden rounded-xl border transition-shadow ${
          highlighted
            ? 'border-[#D6A83E] shadow-[0_14px_32px_-12px_rgba(214,168,62,0.4)]'
            : 'border-slate-200 hover:shadow-lg'
        } ${className}`}
      >
        {canTilt && tilt.active && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(214,168,62,0.13), transparent 55%)`,
            }}
          />
        )}
        {children}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   5. Interactive 20ft / 40ft Size Stretch, Payload Bar & Number Tween
   --------------------------------------------------------------------------- */
export function FleetSizeCompareVisualizer({
  size,
  onToggleSize,
  isRtl = false,
}: {
  size: '20ft' | '40ft';
  onToggleSize: (next: '20ft' | '40ft') => void;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const is40 = size === '40ft';

  const targetPayloadKg = is40 ? 30000 : 28200;
  const targetLengthCm = is40 ? 1203 : 590;
  const [payloadKg, setPayloadKg] = useState(targetPayloadKg);
  const [lengthCm, setLengthCm] = useState(targetLengthCm);

  useEffect(() => {
    if (reduced) {
      setPayloadKg(targetPayloadKg);
      setLengthCm(targetLengthCm);
      return;
    }
    const startP = payloadKg;
    const startL = lengthCm;
    const diffP = targetPayloadKg - startP;
    const diffL = targetLengthCm - startL;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / 360);
      const e = 1 - Math.pow(1 - p, 3);
      setPayloadKg(Math.round(startP + diffP * e));
      setLengthCm(Math.round(startL + diffL * e));
      if (p < 1) rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [size, reduced]);

  return (
    <div className="rounded-xl border border-slate-200 bg-[#F2F5F8] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-slate-200">
          {(['20ft', '40ft'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onToggleSize(sz)}
              className={`min-h-[40px] px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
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
                ? 'حاوية 40 قدم / HC'
                : '40ft Container'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="text-slate-500 block">{isRtl ? 'الطول الداخلي' : 'Internal Length'}</span>
            <span className="font-mono font-bold text-base text-[#10243A] tabular-nums">
              {(lengthCm / 100).toFixed(2)} m
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{isRtl ? 'الحمولة القصوى' : 'Max Payload'}</span>
            <span className="font-mono font-bold text-base text-[#10243A] tabular-nums">
              {payloadKg.toLocaleString()} kg
            </span>
          </div>
        </div>
      </div>

      {/* Smooth Container Length Stretch + Payload Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-8">
          <svg viewBox="0 0 380 76" className={`w-full h-18 ${isRtl ? '-scale-x-100' : ''}`} aria-hidden="true">
            <line x1="10" y1="68" x2="370" y2="68" stroke="#CBD5E1" strokeWidth="1.5" />
            <motion.rect
              y="52"
              height="5"
              rx="1"
              fill="#334155"
              animate={{ x: is40 ? 28 : 138, width: is40 ? 260 : 150 }}
              transition={{ duration: reduced ? 0 : FLEET_TIMING.ui, ease: FLEET_EASE_OUT }}
            />
            <motion.rect
              y="18"
              height="33"
              rx="2.5"
              fill="#10243A"
              stroke="#D6A83E"
              strokeWidth="2"
              animate={{ x: is40 ? 32 : 142, width: is40 ? 250 : 140 }}
              transition={{ duration: reduced ? 0 : FLEET_TIMING.ui, ease: FLEET_EASE_OUT }}
            />
            <path d="M 294 57 L 294 28 L 320 28 L 332 40 L 332 57 Z" fill="#10243A" />
            <rect x="306" y="32" width="16" height="10" rx="1" fill="#BAE6FD" />
            <circle cx="48" cy="61" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.8" />
            <circle cx="64" cy="61" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.8" />
            <circle cx="318" cy="61" r="6" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.8" />
          </svg>
        </div>

        <div className="md:col-span-4 space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-[#10243A]">
            <span>{isRtl ? 'السعة الحجمية' : 'Volume Utilization'}</span>
            <span className="font-mono tabular-nums">{is40 ? '67.7–76.4 m³' : '33.2 m³'}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <motion.div
              animate={{ scaleX: is40 ? 0.96 : 0.56 }}
              transition={{ duration: reduced ? 0 : 0.42, ease: FLEET_EASE_OUT }}
              style={{ transformOrigin: `${isRtl ? 'right' : 'left'} center` }}
              className="h-full rounded-full bg-[#D6A83E]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   7. Safety Item Card (SVG stroke draw + spring checkmark pop)
   --------------------------------------------------------------------------- */
export function FleetSafetyCardItem({
  title,
  detail,
  index,
}: {
  title: string;
  detail: string;
  index: number;
}) {
  const reduced = Boolean(useReducedMotion());
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });

  return (
    <motion.div
      ref={ref}
      initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
      animate={inView || reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
      transition={{ duration: reduced ? 0 : 0.4, delay: reduced ? 0 : index * 0.07, ease: FLEET_EASE_OUT }}
      className="rounded-xl border border-slate-200 bg-white p-5 flex items-start gap-4"
    >
      <div className="relative w-10 h-10 rounded-lg bg-[#F2F5F8] border border-slate-200 flex items-center justify-center shrink-0">
        {/* Drawn Shield SVG Stroke */}
        <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#10243A]" fill="none" aria-hidden="true">
          <motion.path
            d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
            animate={inView || reduced ? { pathLength: 1 } : { pathLength: 0 }}
            transition={{ duration: reduced ? 0 : 0.6, delay: reduced ? 0 : index * 0.07, ease: FLEET_EASE_OUT }}
          />
        </svg>

        {/* Spring Pop Checkmark Badge (2 keyframes: 0.4 -> 1) */}
        <motion.span
          initial={reduced ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
          animate={inView || reduced ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
          transition={reduced ? { duration: 0 } : { ...FLEET_SPRING, delay: 0.25 + index * 0.06 }}
          className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center"
        >
          <Check className="w-2.5 h-2.5 stroke-[3]" />
        </motion.span>
      </div>

      <div className="space-y-1">
        <h3 className="font-display font-semibold text-sm sm:text-base text-[#10243A] leading-snug">
          {title}
        </h3>
        <p className="text-xs text-slate-600 leading-relaxed">{detail}</p>
      </div>
    </motion.div>
  );
}

/* ---------------------------------------------------------------------------
   8. Live GPS Tracking Mini-Map with Moving Dot + Telemetry Status Card
   --------------------------------------------------------------------------- */
export function FleetTrackingMiniMap({ isRtl = false }: { isRtl?: boolean }) {
  const reduced = Boolean(useReducedMotion());
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });

  return (
    <div
      ref={ref}
      className="rounded-xl border border-white/15 bg-[#07111E] p-5 text-white grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
    >
      <div className="lg:col-span-7 relative h-44 rounded-lg bg-[#0B192B] border border-white/10 overflow-hidden p-4">
        <svg viewBox="0 0 420 140" className="w-full h-full" aria-hidden="true">
          <path
            d="M 28 102 Q 110 38 205 64 T 386 48"
            fill="none"
            stroke="#1E3A5F"
            strokeWidth="3"
            strokeDasharray="6 5"
          />
          <motion.path
            d="M 28 102 Q 110 38 205 64 T 386 48"
            fill="none"
            stroke="#D6A83E"
            strokeWidth="2.5"
            initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
            animate={inView || reduced ? { pathLength: 1 } : { pathLength: 0 }}
            transition={{ duration: reduced ? 0 : 1.1, ease: FLEET_EASE_OUT }}
          />
          <circle cx="28" cy="102" r="5" fill="#D6A83E" />
          <text x="28" y="124" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontWeight="600">
            {isRtl ? 'جبل علي' : 'Jebel Ali'}
          </text>
          <circle cx="386" cy="48" r="5" fill="#38BDF8" />
          <text x="380" y="34" textAnchor="end" fill="#CBD5E1" fontSize="10" fontWeight="600">
            {isRtl ? 'صحار / مسقط' : 'Sohar / Muscat'}
          </text>
        </svg>

        {/* Moving GPS Beacon along corridor */}
        <motion.div
          initial={reduced ? { left: '62%', top: '44%' } : { left: '10%', top: '70%' }}
          animate={
            reduced
              ? { left: '62%', top: '44%' }
              : {
                  left: ['12%', '48%', '84%', '12%'],
                  top: ['68%', '46%', '36%', '68%'],
                }
          }
          transition={
            reduced ? { duration: 0 } : { duration: 8, repeat: Infinity, ease: 'easeInOut' }
          }
          className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#D6A83E]/30 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#D6A83E] border border-white" />
        </motion.div>
      </div>

      {/* Sliding Live Status Telemetry Card */}
      <motion.div
        initial={reduced ? { opacity: 1, x: 0 } : { opacity: 0, x: isRtl ? -22 : 22 }}
        animate={inView || reduced ? { opacity: 1, x: 0 } : { opacity: 0, x: isRtl ? -22 : 22 }}
        transition={{ duration: reduced ? 0 : 0.5, ease: FLEET_EASE_OUT }}
        className="lg:col-span-5 rounded-lg border border-white/15 bg-[#10243A] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#D6A83E]">
            <Navigation className="w-3.5 h-3.5" />
            {isRtl ? 'تحديث مسار مباشر' : 'Live Telemetry Feed'}
          </span>
          <span className="font-mono text-slate-300 tabular-nums">40FT ISO</span>
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{isRtl ? 'نقطة الانطلاق' : 'Origin Gate'}</span>
            <span className="font-semibold text-white">Jebel Ali Terminal 2</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{isRtl ? 'الوجهة' : 'Destination'}</span>
            <span className="font-semibold text-white">Sohar / Muscat Port Yard (Drop-Off Only)</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{isRtl ? 'الحالة' : 'Dispatch Status'}</span>
            <span className="font-semibold text-emerald-400 inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {isRtl ? 'في المسار · e-POD مفعل' : 'In Transit · e-POD Ready'}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   10. Animated CTA Button
   --------------------------------------------------------------------------- */
export function FleetCtaButton({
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
      : { duration: 0.2, ease: FLEET_EASE_OUT };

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
