import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Truck,
  Users,
  Weight,
} from 'lucide-react';
import {
  BOOKING_TIMING,
  EASE_OUT,
  SPRING_CONTROL,
  SPRING_POP,
  makeCardItemVariants,
  makePopoverVariants,
  makeStaggerListVariants,
  rtlDir,
} from '../config/bookingAnimations';

export interface TruckOptionSpec {
  id: string;
  truckType: string;
  containerSize: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  capacityTons: number;
  loadRatio: number; // 0.15 - 1.0 visual load bar ratio
  dimensions: string;
  baseRateAed: number;
  perKmAed: number;
}

export const UAE_TRUCK_OPTIONS: TruckOptionSpec[] = [
  {
    id: '20ft-container',
    truckType: '20ft Container Truck',
    containerSize: '20ft',
    titleEn: '20ft Container Truck',
    titleAr: 'شاحنة حاوية 20 قدم',
    subtitleEn: 'Skeletal Port Chassis',
    subtitleAr: 'شاسيه موانئ هيكلي',
    capacityTons: 22,
    loadRatio: 0.68,
    dimensions: '6.1m × 2.4m',
    baseRateAed: 520,
    perKmAed: 4.5,
  },
  {
    id: '40ft-container',
    truckType: '40ft Container Truck',
    containerSize: '40ft',
    titleEn: '40ft Container Truck',
    titleAr: 'شاحنة حاوية 40 قدم',
    subtitleEn: 'High-Cube & Port Linehaul',
    subtitleAr: 'نقل حاويات عالية السعة',
    capacityTons: 30,
    loadRatio: 0.88,
    dimensions: '12.2m × 2.4m',
    baseRateAed: 680,
    perKmAed: 5.5,
  },
  {
    id: 'flatbed-trailer',
    truckType: 'Flatbed Trailer',
    containerSize: 'N/A (Flatbed)',
    titleEn: 'Flatbed Trailer',
    titleAr: 'تريلا مسطحة',
    subtitleEn: 'Open Steel & Machinery',
    subtitleAr: 'نقل معدات وحديد مفتوح',
    capacityTons: 35,
    loadRatio: 1.0,
    dimensions: '13.6m × 2.5m',
    baseRateAed: 780,
    perKmAed: 6.2,
  },
  {
    id: 'empty-chassis',
    truckType: 'Empty Container Chassis',
    containerSize: '40ft',
    titleEn: 'Empty Container Chassis',
    titleAr: 'شاسيه حاويات فارغة',
    subtitleEn: 'Yard & Terminal Shifting',
    subtitleAr: 'نقل بين الساحات والموانئ',
    capacityTons: 12,
    loadRatio: 0.42,
    dimensions: '12.2m Extendable',
    baseRateAed: 410,
    perKmAed: 3.8,
  },
  {
    id: '7-ton-reefer',
    truckType: '7-Ton Refrigerated / Box',
    containerSize: 'N/A (Flatbed)',
    titleEn: '7-Ton Reefer / Box',
    titleAr: 'شاحنة مبردة 7 طن',
    subtitleEn: 'Chilled & Food Distribution',
    subtitleAr: 'توزيع أغذية وتبريد',
    capacityTons: 7,
    loadRatio: 0.34,
    dimensions: '5.8m × 2.2m',
    baseRateAed: 440,
    perKmAed: 3.6,
  },
  {
    id: '3-ton-pickup',
    truckType: '3-Ton Pickup Truck',
    containerSize: 'N/A (Flatbed)',
    titleEn: '3-Ton Pickup Truck',
    titleAr: 'بيك أب 3 طن',
    subtitleEn: 'Express City & Villa Move',
    subtitleAr: 'نقل سريع داخل المدن',
    capacityTons: 3,
    loadRatio: 0.22,
    dimensions: '4.2m × 2.0m',
    baseRateAed: 260,
    perKmAed: 2.8,
  },
];

export const CARGO_TYPES = [
  { id: 'containers', labelEn: 'Containers / Pallets', labelAr: 'حاويات / طبليات' },
  { id: 'construction', labelEn: 'Construction Material', labelAr: 'مواد بناء' },
  { id: 'food', labelEn: 'Food / Cold Chain', labelAr: 'أغذية ومبردات' },
  { id: 'machinery', labelEn: 'Machinery & Equipment', labelAr: 'آلات ومعدات' },
  { id: 'furniture', labelEn: 'Furniture & Office Move', labelAr: 'أثاث ونقل مكاتب' },
] as const;

export const TIME_SLOTS = [
  '07:00 AM',
  '09:30 AM',
  '12:00 PM',
  '02:30 PM',
  '05:00 PM',
  '08:00 PM',
];

/* ---------------------------------------------------------------------------
   Animated AED Price Counter (tweened smoothly on any option change)
   --------------------------------------------------------------------------- */
export function AnimatedAedCounter({
  value,
  isRtl = false,
}: {
  value: number;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    if (reduced) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startVal = currentRef.current;
    const diff = value - startVal;
    if (Math.abs(diff) < 1) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const durationMs = 360;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + diff * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, reduced]);

  return (
    <span className="font-mono font-bold tabular-nums tracking-tight">
      {isRtl ? `${displayValue.toLocaleString()} د.إ` : `AED ${displayValue.toLocaleString()}`}
    </span>
  );
}

/* ---------------------------------------------------------------------------
   Animated Route SVG Line with Travelling Truck (2. Location Route Connector)
   --------------------------------------------------------------------------- */
export function AnimatedRouteLine({
  pickup,
  delivery,
  distanceKm,
  durationMin,
  isRtl = false,
}: {
  pickup: string;
  delivery: string;
  distanceKm: number | null;
  durationMin: number | null;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const active = Boolean(pickup.trim() && delivery.trim());

  if (!active) return null;

  return (
    <motion.div
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
      transition={{ duration: BOOKING_TIMING.medium, ease: EASE_OUT }}
      className="rounded-lg border border-slate-200 bg-[#F2F5F8] px-4 py-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#10243A]">
        <span className="truncate max-w-[42%] inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#10243A] shrink-0" />
          <span className="truncate">{pickup}</span>
        </span>
        <span className="truncate max-w-[42%] inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
          <span className="truncate">{delivery}</span>
        </span>
      </div>

      {/* SVG Route Track (draws stroke-dashoffset + truck glides along path) */}
      <div className="relative h-7 flex items-center">
        <svg
          viewBox="0 0 400 24"
          className="w-full h-6 overflow-visible"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {/* Base muted guide line */}
          <line
            x1="8"
            y1="12"
            x2="392"
            y2="12"
            stroke="#CBD5E1"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          {/* Animated dashed route line */}
          <motion.line
            x1={isRtl ? 392 : 8}
            y1="12"
            x2={isRtl ? 8 : 392}
            y2="12"
            stroke="#D6A83E"
            strokeWidth="2.5"
            strokeDasharray="7 5"
            initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{
              duration: reduced ? 0 : BOOKING_TIMING.routeDraw,
              ease: EASE_OUT,
            }}
          />
          <circle cx="8" cy="12" r="4" fill="#10243A" />
          <circle cx="392" cy="12" r="4" fill="#D6A83E" />
        </svg>

        {/* Small truck icon gliding horizontally across route (mirrored in RTL) */}
        <motion.div
          key={`${pickup}-${delivery}-${isRtl ? 'rtl' : 'ltr'}`}
          initial={
            reduced
              ? { left: isRtl ? '18%' : '76%', opacity: 1 }
              : { left: isRtl ? '88%' : '4%', opacity: 0.4 }
          }
          animate={{ left: isRtl ? '14%' : '82%', opacity: 1 }}
          transition={{
            duration: reduced ? 0 : BOOKING_TIMING.truckTravel,
            ease: EASE_OUT,
          }}
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-[#10243A] text-[#D6A83E] border border-[#D6A83E]/60 shadow-sm flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <Truck className={`w-3.5 h-3.5 ${isRtl ? '-scale-x-100' : ''}`} />
        </motion.div>
      </div>

      {/* Distance & Duration Chips fading in once computed */}
      {distanceKm !== null && durationMin !== null && (
        <motion.div
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: BOOKING_TIMING.fast, ease: EASE_OUT }}
          className="flex flex-wrap items-center gap-2 pt-0.5"
        >
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-mono font-semibold text-[#10243A] tabular-nums">
            {distanceKm} km
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-mono font-semibold text-slate-700 tabular-nums">
            ~{durationMin} mins
          </span>
          <span className="text-[11px] text-slate-500">
            {isRtl ? 'مسار الإمارات التقديري' : 'UAE Corridor Estimate'}
          </span>
        </motion.div>
      )}
    </motion.div>
  );
}

/* ---------------------------------------------------------------------------
   3. Animated Date & Time Picker (Calendar + Time Slots Popover)
   --------------------------------------------------------------------------- */
export function BookingDateTimePicker({
  date,
  timeSlot,
  onChangeDate,
  onChangeTimeSlot,
  isRtl = false,
  label,
}: {
  date: string;
  timeSlot: string;
  onChangeDate: (isoDate: string) => void;
  onChangeTimeSlot: (slot: string) => void;
  isRtl?: boolean;
  label: string;
}) {
  const reduced = Boolean(useReducedMotion());
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const today = useMemo(() => new Date(), []);
  const [viewMonth, setViewMonth] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }));

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewMonth.year, viewMonth.month, 1).getDay();
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mStr = String(viewMonth.month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ day: d, iso: `${viewMonth.year}-${mStr}-${dStr}` });
    }
    return cells;
  }, [viewMonth]);

  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;

  const monthTitle = new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString(
    isRtl ? 'ar-AE' : 'en-AE',
    { month: 'long', year: 'numeric' }
  );

  const popoverVariants = makePopoverVariants(reduced);
  const slotListVariants = makeStaggerListVariants(reduced, 0.04);
  const slotItemVariants = {
    hidden: reduced ? { opacity: 1 } : { opacity: 0, y: 6 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: reduced ? 0 : BOOKING_TIMING.fast, ease: EASE_OUT },
    },
  };

  return (
    <div ref={wrapRef} className="relative">
      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`w-full min-h-[44px] px-3 py-2.5 text-sm border rounded-md bg-white flex items-center justify-between gap-2 transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D6A83E] ${
          open ? 'border-[#D6A83E] shadow-[0_0_0_3px_rgba(214,168,62,0.16)]' : 'border-slate-300'
        }`}
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Calendar className="w-4 h-4 text-[#D6A83E] shrink-0" />
          <span className={date ? 'text-[#10243A] font-medium tabular-nums' : 'text-slate-400'}>
            {date ? `${date} · ${timeSlot}` : isRtl ? 'اختر التاريخ والوقت' : 'Select loading date & time'}
          </span>
        </span>
        <Clock className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {/* Hidden required validator anchor so HTML5 form validation works seamlessly */}
      <input
        type="text"
        tabIndex={-1}
        required
        value={date}
        onChange={() => {}}
        aria-hidden="true"
        className="sr-only"
      />

      <AnimatePresence>
        {open && (
          <motion.div
            variants={popoverVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            style={{ transformOrigin: isRtl ? 'top right' : 'top left' }}
            className={`absolute z-40 mt-2 w-full sm:w-[340px] rounded-xl bg-white border border-slate-200 shadow-xl p-4 space-y-4 ${
              isRtl ? 'right-0' : 'left-0'
            }`}
          >
            {/* Month Controls */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setViewMonth((prev) =>
                    prev.month === 0
                      ? { year: prev.year - 1, month: 11 }
                      : { year: prev.year, month: prev.month - 1 }
                  )
                }
                className="w-9 h-9 rounded-md hover:bg-[#F2F5F8] flex items-center justify-center text-[#10243A] cursor-pointer"
              >
                {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
              <span className="text-xs font-bold uppercase tracking-wider text-[#10243A]">
                {monthTitle}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setViewMonth((prev) =>
                    prev.month === 11
                      ? { year: prev.year + 1, month: 0 }
                      : { year: prev.year, month: prev.month + 1 }
                  )
                }
                className="w-9 h-9 rounded-md hover:bg-[#F2F5F8] flex items-center justify-center text-[#10243A] cursor-pointer"
              >
                {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
              {calendarCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} />;
                const isPast = cell.iso < todayIso;
                const isSelected = cell.iso === date;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isPast}
                    onClick={() => onChangeDate(cell.iso)}
                    className={`relative h-9 rounded-md text-xs font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                      isSelected ? 'text-[#07111E]' : 'text-[#10243A] hover:bg-[#F2F5F8]'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="gmg-selected-date"
                        transition={reduced ? { duration: 0 } : SPRING_POP}
                        className="absolute inset-0 rounded-md bg-[#D6A83E]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{cell.day}</span>
                  </button>
                );
              })}
            </div>

            {/* Time Slots Staggered Chips */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {isRtl ? 'موعد التحميل' : 'Dispatch Window'}
              </p>
              <motion.div
                variants={slotListVariants}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-3 gap-1.5"
              >
                {TIME_SLOTS.map((slot) => {
                  const active = timeSlot === slot;
                  return (
                    <motion.button
                      key={slot}
                      type="button"
                      variants={slotItemVariants}
                      onClick={() => {
                        onChangeTimeSlot(slot);
                        if (date) setOpen(false);
                      }}
                      className={`min-h-[38px] px-2 py-1.5 rounded-md text-[11px] font-semibold tabular-nums border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#10243A] text-white border-[#10243A]'
                          : 'bg-[#F2F5F8] text-slate-700 border-slate-200 hover:border-[#D6A83E]'
                      }`}
                    >
                      {slot}
                    </motion.button>
                  );
                })}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   4. Animated Truck Selection Cards
   --------------------------------------------------------------------------- */
export function BookingTruckCards({
  selectedTruckType,
  onSelectTruck,
  isRtl = false,
  isCompact = false,
}: {
  selectedTruckType: string;
  onSelectTruck: (truck: TruckOptionSpec) => void;
  isRtl?: boolean;
  isCompact?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const containerVariants = makeStaggerListVariants(reduced, 0.05);
  const itemVariants = makeCardItemVariants(reduced, isCompact);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-[#10243A]">
          {isRtl ? 'اختر نوع الشاحنة *' : 'Select Fleet & Truck Type *'}
        </label>
        <span className="text-[11px] text-slate-500">
          {isRtl ? 'اضغط للاختيار' : 'Tap card to select'}
        </span>
      </div>

      <motion.div
        variants={containerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.15 }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
      >
        {UAE_TRUCK_OPTIONS.map((truck) => {
          const isSelected = selectedTruckType === truck.truckType;
          return (
            <motion.button
              key={truck.id}
              type="button"
              variants={itemVariants}
              whileHover={reduced || isCompact ? undefined : { y: -3, scale: 1.02 }}
              whileTap={reduced ? undefined : { scale: 0.985 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              onClick={() => onSelectTruck(truck)}
              aria-pressed={isSelected}
              className={`group relative text-left p-3.5 min-h-[116px] rounded-lg border transition-shadow cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-[#D6A83E] ${
                isSelected
                  ? 'bg-[#F2F5F8] border-[#D6A83E] shadow-[0_8px_22px_-8px_rgba(214,168,62,0.45)]'
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-md'
              }`}
            >
              {/* Animated selection outline & check pop */}
              <div className="flex items-start justify-between gap-2">
                <motion.div
                  className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 transition-transform duration-200 ${
                    isSelected
                      ? 'bg-[#10243A] text-[#D6A83E]'
                      : 'bg-[#F2F5F8] text-[#10243A]'
                  } ${
                    !reduced && !isCompact
                      ? isRtl
                        ? 'group-hover:-translate-x-1'
                        : 'group-hover:translate-x-1'
                      : ''
                  }`}
                >
                  <Truck className={`w-4 h-4 ${isRtl ? '-scale-x-100' : ''}`} />
                </motion.div>

                <AnimatePresence>
                  {isSelected && (
                    <motion.span
                      initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.4 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.5 }}
                      transition={SPRING_POP}
                      className="w-5 h-5 rounded-full bg-[#D6A83E] text-[#07111E] flex items-center justify-center shrink-0"
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <div className="mt-2.5">
                <p className="text-xs font-bold text-[#10243A] leading-snug">
                  {isRtl ? truck.titleAr : truck.titleEn}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isRtl ? truck.subtitleAr : truck.subtitleEn}
                </p>
              </div>

              {/* Load capacity bar using GPU-accelerated scaleX */}
              <div className="mt-2.5 space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ scaleX: isSelected ? truck.loadRatio : truck.loadRatio * 0.65 }}
                    transition={{ duration: reduced ? 0 : 0.45, ease: EASE_OUT }}
                    style={{ transformOrigin: isRtl ? 'right center' : 'left center' }}
                    className={`h-full rounded-full ${
                      isSelected ? 'bg-[#D6A83E]' : 'bg-[#10243A]/45'
                    }`}
                  />
                </div>

                {/* Capacity & dimension chips fading in after selection */}
                <AnimatePresence initial={false}>
                  {isSelected ? (
                    <motion.div
                      key="selected-specs"
                      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.22, ease: EASE_OUT }}
                      className="flex flex-wrap items-center gap-1.5 pt-0.5"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono font-semibold text-[#10243A] tabular-nums">
                        {truck.capacityTons}T
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600 tabular-nums">
                        {truck.dimensions}
                      </span>
                    </motion.div>
                  ) : (
                    <p className="text-[10px] font-mono text-slate-400 tabular-nums">
                      Max {truck.capacityTons}T · AED {truck.baseRateAed}+
                    </p>
                  )}
                </AnimatePresence>
              </div>
            </motion.button>
          );
        })}
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   5. Cargo Details Controls (Weight Slider, Helpers Counter, Cargo Chips)
   --------------------------------------------------------------------------- */
export function BookingCargoControls({
  weightTons,
  helpers,
  cargoType,
  maxTons,
  onChangeWeight,
  onChangeHelpers,
  onChangeCargoType,
  isRtl = false,
}: {
  weightTons: number;
  helpers: number;
  cargoType: string;
  maxTons: number;
  onChangeWeight: (next: number) => void;
  onChangeHelpers: (next: number) => void;
  onChangeCargoType: (next: string) => void;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const [helperDir, setHelperDir] = useState<1 | -1>(1);

  const stepHelpers = (delta: 1 | -1) => {
    const next = Math.max(0, Math.min(8, helpers + delta));
    if (next !== helpers) {
      setHelperDir(delta);
      onChangeHelpers(next);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-[#F2F5F8] p-4 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
        {/* Weight Slider with animated badge */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="gmg-cargo-weight"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10243A]"
            >
              <Weight className="w-3.5 h-3.5 text-[#D6A83E]" />
              {isRtl ? 'وزن الشحنة التقديري' : 'Estimated Cargo Weight'}
            </label>
            <motion.span
              key={weightTons}
              initial={reduced ? undefined : { scale: 0.9 }}
              animate={{ scale: 1 }}
              transition={SPRING_CONTROL}
              className="px-2.5 py-0.5 rounded-md bg-[#10243A] text-[#F3D48B] font-mono text-xs font-bold tabular-nums"
            >
              {weightTons} {isRtl ? 'طن' : 'Tons'}
            </motion.span>
          </div>
          <input
            id="gmg-cargo-weight"
            type="range"
            min={1}
            max={Math.max(10, maxTons)}
            step={1}
            value={Math.min(weightTons, Math.max(10, maxTons))}
            onChange={(e) => onChangeWeight(Number(e.target.value))}
            className="w-full h-2 accent-[#D6A83E] bg-slate-300 rounded-lg cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1 tabular-nums">
            <span>1T</span>
            <span>{Math.round(Math.max(10, maxTons) / 2)}T</span>
            <span>{Math.max(10, maxTons)}T Max</span>
          </div>
        </div>

        {/* Helpers Stepper Counter with vertical digit slide */}
        <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D6A83E]" />
            <div>
              <p className="text-xs font-semibold text-[#10243A]">
                {isRtl ? 'عمال التحميل' : 'Loaders / Helpers'}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {isRtl ? '+90 د.إ لكل عامل' : '+AED 90 per helper'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepHelpers(-1)}
              aria-label="Decrease helpers"
              className="w-11 h-11 rounded-md border border-slate-300 bg-[#F2F5F8] hover:bg-slate-200 text-[#10243A] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>

            <div className="w-8 h-8 overflow-hidden relative flex items-center justify-center">
              <AnimatePresence mode="popLayout" initial={false} custom={helperDir}>
                <motion.span
                  key={helpers}
                  custom={helperDir}
                  initial={reduced ? { opacity: 1 } : { y: helperDir * 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reduced ? { opacity: 0 } : { y: helperDir * -14, opacity: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="font-mono font-bold text-base text-[#10243A] tabular-nums"
                >
                  {helpers}
                </motion.span>
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => stepHelpers(1)}
              aria-label="Increase helpers"
              className="w-11 h-11 rounded-md border border-slate-300 bg-[#F2F5F8] hover:bg-slate-200 text-[#10243A] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Cargo Type Chips with spring pop on selection */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-[#10243A]">
          {isRtl ? 'نوع البضاعة' : 'Cargo Category'}
        </span>
        <div className="flex flex-wrap gap-2">
          {CARGO_TYPES.map((ct) => {
            const active = cargoType === ct.id;
            return (
              <motion.button
                key={ct.id}
                type="button"
                whileTap={reduced ? undefined : { scale: 0.94 }}
                animate={{ scale: active && !reduced ? 1.03 : 1 }}
                transition={SPRING_POP}
                onClick={() => onChangeCargoType(ct.id)}
                aria-pressed={active}
                className={`min-h-[44px] px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#10243A] text-white border-[#10243A] shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#D6A83E]'
                }`}
              >
                {isRtl ? ct.labelAr : ct.labelEn}
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   7. Animated Book Now Button (Hover shine sweep, press, spinner->check, truck glide)
   --------------------------------------------------------------------------- */
export function AnimatedBookingButton({
  submitting,
  justSubmitted,
  label,
  submittingLabel,
  isRtl = false,
}: {
  submitting: boolean;
  justSubmitted: boolean;
  label: string;
  submittingLabel: string;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());

  return (
    <motion.button
      type="submit"
      disabled={submitting}
      whileHover={reduced || submitting ? undefined : { scale: 1.03, y: -1 }}
      whileTap={reduced || submitting ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      className="group relative overflow-hidden min-h-[48px] inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] hover:shadow-[0_12px_28px_-10px_rgba(16,36,58,0.65)] disabled:opacity-70 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D6A83E]"
    >
      {/* Subtle diagonal shine sweep on hover */}
      {!reduced && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-full w-1/2 bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-[-20deg] transition-transform duration-700 group-hover:translate-x-[340%]"
        />
      )}

      {/* Truck icon driving across button on submit */}
      <motion.span
        animate={
          submitting && !reduced
            ? { x: rtlDir(isRtl) * 18, opacity: 0.9 }
            : { x: 0, opacity: 1 }
        }
        transition={{ duration: 0.55, ease: EASE_OUT }}
        className="inline-flex items-center"
      >
        {justSubmitted ? (
          <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
        ) : submitting ? (
          <Loader2 className="w-4 h-4 text-[#D6A83E] animate-spin" />
        ) : (
          <Truck className={`w-4 h-4 text-[#D6A83E] ${isRtl ? '-scale-x-100' : ''}`} />
        )}
      </motion.span>

      <span className="relative z-10">
        {submitting ? submittingLabel : label}
      </span>
    </motion.button>
  );
}

/* ---------------------------------------------------------------------------
   8. Confirmation State Card (SVG Checkmark, Light Confetti, Mini Route, Summary, WhatsApp CTA)
   --------------------------------------------------------------------------- */
const CONFETTI_BURST = [
  { x: -64, y: -34, r: -18, color: '#D6A83E' },
  { x: -32, y: -48, r: 22, color: '#10B981' },
  { x: 0, y: -54, r: 10, color: '#F3D48B' },
  { x: 36, y: -46, r: -25, color: '#38BDF8' },
  { x: 66, y: -30, r: 16, color: '#D6A83E' },
  { x: -48, y: 12, r: 28, color: '#10B981' },
  { x: 52, y: 14, r: -22, color: '#F3D48B' },
];

export function BookingSuccessCard({
  bookingRef,
  pickupLocation,
  deliveryLocation,
  loadingDate,
  timeSlot,
  truckType,
  cargoLabel,
  weightTons,
  helpers,
  estimatedAed,
  whatsappHref,
  onReset,
  isRtl = false,
}: {
  bookingRef: string;
  pickupLocation: string;
  deliveryLocation: string;
  loadingDate: string;
  timeSlot: string;
  truckType: string;
  cargoLabel: string;
  weightTons: number;
  helpers: number;
  estimatedAed: number;
  whatsappHref: string;
  onReset: () => void;
  isRtl?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const listVariants = makeStaggerListVariants(reduced, 0.065);
  const rowVariants = {
    hidden: reduced ? { opacity: 1 } : { opacity: 0, y: 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: reduced ? 0 : BOOKING_TIMING.fast, ease: EASE_OUT },
    },
  };

  const summaryRows = [
    { label: isRtl ? 'المسار' : 'Route', value: `${pickupLocation} → ${deliveryLocation}` },
    { label: isRtl ? 'تاريخ ووقت التحميل' : 'Schedule', value: `${loadingDate} · ${timeSlot}` },
    { label: isRtl ? 'نوع الشاحنة' : 'Fleet Unit', value: truckType },
    {
      label: isRtl ? 'تفاصيل البضاعة' : 'Cargo Specs',
      value: `${cargoLabel} · ${weightTons}T · ${helpers} ${isRtl ? 'عمال' : 'Helpers'}`,
    },
    {
      label: isRtl ? 'السعر التقديري' : 'Estimated Rate',
      value: isRtl ? `${estimatedAed.toLocaleString()} د.إ` : `AED ${estimatedAed.toLocaleString()}`,
    },
  ];

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.97, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: reduced ? 0 : BOOKING_TIMING.entrance, ease: EASE_OUT }}
      className="relative p-6 sm:p-8 border border-emerald-200 bg-emerald-50 rounded-lg space-y-6 overflow-hidden"
    >
      {/* Header with Animated SVG Checkmark + Light Confetti */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="relative w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
          {!reduced &&
            CONFETTI_BURST.map((dot, idx) => (
              <motion.span
                key={idx}
                aria-hidden="true"
                initial={{ opacity: 1, x: 0, y: 0, scale: 0.4, rotate: 0 }}
                animate={{ opacity: 0, x: dot.x, y: dot.y, scale: 1, rotate: dot.r }}
                transition={{ duration: 0.85, ease: EASE_OUT, delay: 0.12 }}
                style={{ backgroundColor: dot.color }}
                className="pointer-events-none absolute w-2 h-2 rounded-sm"
              />
            ))}

          <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" aria-hidden="true">
            <motion.path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: reduced ? 0 : 0.48, ease: EASE_OUT, delay: 0.1 }}
            />
          </svg>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            {isRtl ? 'تم استلام الطلب بنجاح' : 'Booking Request Logged'}
          </p>
          <h2 className="font-display font-bold text-2xl text-emerald-950">
            {isRtl ? 'تم إرسال طلب الحجز' : 'Booking Request Submitted'}
          </h2>
          <p className="text-sm text-emerald-900">
            {isRtl ? 'الرقم المرجعي:' : 'Reference:'}{' '}
            <span className="font-mono font-bold bg-white px-2.5 py-0.5 rounded border border-emerald-300 text-[#10243A]">
              {bookingRef}
            </span>
          </p>
        </div>
      </div>

      {/* Mini Route Truck Travel Animation */}
      <AnimatedRouteLine
        pickup={pickupLocation}
        delivery={deliveryLocation}
        distanceKm={null}
        durationMin={null}
        isRtl={isRtl}
      />

      {/* Staggered Summary Rows */}
      <motion.div
        variants={listVariants}
        initial="hidden"
        animate="visible"
        className="bg-white border border-emerald-200 rounded-lg divide-y divide-slate-100"
      >
        {summaryRows.map((row) => (
          <motion.div
            key={row.label}
            variants={rowVariants}
            className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
          >
            <span className="font-semibold text-slate-500">{row.label}</span>
            <span className="font-semibold text-[#10243A] tabular-nums">{row.value}</span>
          </motion.div>
        ))}
      </motion.div>

      <p className="text-xs text-emerald-800 leading-relaxed">
        <strong>{isRtl ? 'الحالة: قيد المراجعة.' : 'Status: Pending Review.'}</strong>{' '}
        {isRtl
          ? 'تم إرسال طلب النقل إلى فريق العمليات في GMG TRANSPORT LLC لتأكيد توفر الشاحنة.'
          : 'Submitting this form logs your transport request and notifies GMG TRANSPORT LLC dispatch. Truck allocation is confirmed after fleet verification.'}
      </p>

      {/* Actions: Confirm on WhatsApp with gentle pulse + Submit Another */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <motion.a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={
            reduced
              ? { opacity: 1 }
              : {
                  opacity: 1,
                  y: 0,
                  scale: [1, 1.025, 1],
                }
          }
          transition={{
            opacity: { duration: 0.35, ease: EASE_OUT },
            y: { duration: 0.35, ease: EASE_OUT },
            scale: { repeat: 2, duration: 1.5, ease: 'easeInOut', delay: 0.5 },
          }}
          className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-md shadow-sm transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          {isRtl ? 'تأكيد عبر واتساب' : 'Confirm on WhatsApp'}
        </motion.a>

        <button
          type="button"
          onClick={onReset}
          className="min-h-[44px] px-4 py-2.5 bg-[#10243A] hover:bg-[#193555] text-white text-xs font-semibold rounded-md cursor-pointer transition-colors"
        >
          {isRtl ? 'إرسال طلب آخر' : 'Submit Another Booking Request'}
        </button>
      </div>
    </motion.div>
  );
}

/* ---------------------------------------------------------------------------
   9. Optional Subtle Ambient Highway & UAE Corridor Backdrop
   --------------------------------------------------------------------------- */
export function BookingAmbientBackdrop() {
  const reduced = Boolean(useReducedMotion());
  if (reduced) return null;

  return (
    <div
      aria-hidden="true"
      className="hidden md:block pointer-events-none absolute inset-0 overflow-hidden opacity-25"
    >
      {/* Subtle moving highway dashed lane */}
      <div className="absolute bottom-3 inset-x-0 flex items-center gap-6 overflow-hidden">
        <motion.div
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
          className="flex items-center gap-6 whitespace-nowrap shrink-0"
        >
          {Array.from({ length: 24 }).map((_, i) => (
            <span key={i} className="w-10 h-0.5 rounded-full bg-[#D6A83E]/55 inline-block" />
          ))}
        </motion.div>
      </div>
    </div>
  );
}
