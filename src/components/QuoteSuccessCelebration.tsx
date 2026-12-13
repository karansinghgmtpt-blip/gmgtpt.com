import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MessageCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { useSite } from '../context/SiteContext';

interface ConfettiPiece {
  id: number;
  x: number;
  y: number;
  rotate: number;
  delay: number;
  duration: number;
  width: number;
  height: number;
  rounded: boolean;
  color: string;
}

const CONFETTI_COLORS = ['#D6A83E', '#F3D48B', '#10B981', '#10243A', '#38BDF8'];

const QUOTE_CONFETTI_PIECES: ConfettiPiece[] = Array.from({ length: 22 }, (_, i) => {
  const angle = -Math.PI + (i / 21) * Math.PI; // upward fan arc
  const spread = 85 + (i % 4) * 42;
  const x = Math.round(Math.cos(angle) * spread * 1.45);
  const y = Math.round(Math.sin(angle) * spread * 0.72 + (i % 3) * 28);
  return {
    id: i,
    x,
    y,
    rotate: (i % 2 === 0 ? 1 : -1) * (140 + (i % 5) * 45),
    delay: 0.06 + (i % 6) * 0.035,
    duration: 0.95 + (i % 4) * 0.14,
    width: i % 3 === 0 ? 7 : 10,
    height: i % 3 === 0 ? 7 : 5,
    rounded: i % 3 === 0,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  };
});

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export interface QuoteSuccessToastProps {
  visible: boolean;
  containerSpec: string;
  pickup: string;
  delivery: string;
  onDismiss: () => void;
}

/**
 * Floating top-corner notification toast triggered when a quotation is submitted.
 */
export function QuoteSuccessToast({
  visible,
  containerSpec,
  pickup,
  delivery,
  onDismiss,
}: QuoteSuccessToastProps) {
  const reduced = Boolean(useReducedMotion());

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(onDismiss, 7000);
    return () => window.clearTimeout(timer);
  }, [visible, onDismiss]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: -22, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.96 }}
          transition={{ duration: reduced ? 0 : 0.36, ease: EASE_OUT_EXPO }}
          className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-emerald-200 bg-[#10243A] text-white shadow-2xl p-4 flex items-start gap-3"
        >
          <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs font-bold text-[#D6A83E] uppercase tracking-wider">
              Quote Request Sent
            </p>
            <p className="text-xs text-white font-medium truncate">
              {containerSpec}
            </p>
            <p className="text-[11px] text-slate-300 truncate">
              {pickup} → {delivery}
            </p>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white p-1 rounded cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export interface QuoteSuccessCardProps {
  name: string;
  email: string;
  serviceType: string;
  containerSize: string;
  containerDimensions: string;
  containerCount?: number;
  preferredDate?: string;
  pickupLocation: string;
  deliveryLocation: string;
  destinationLabel?: string;
  estimatedDistanceKm: number | null;
  autoReplySent?: boolean;
  onReset: () => void;
}

/**
 * Celebratory Framer Motion confirmation card with confetti burst, SVG checkmark
 * draw-on animation, and staggered quotation summary details.
 */
export function QuoteSuccessCard({
  name,
  email,
  serviceType,
  containerSize,
  containerDimensions,
  containerCount,
  preferredDate,
  pickupLocation,
  deliveryLocation,
  destinationLabel = 'Destination Port / Drop-Off',
  estimatedDistanceKm,
  autoReplySent,
  onReset,
}: QuoteSuccessCardProps) {
  const { getWhatsAppUrl } = useSite();
  const reduced = Boolean(useReducedMotion());

  const countLabel =
    typeof containerCount === 'number' && containerCount > 0
      ? `${containerCount} container${containerCount > 1 ? 's' : ''}`
      : undefined;

  const whatsappUrl = getWhatsAppUrl(
    `Hello GMG TRANSPORT LLC, I just submitted an enquiry (${countLabel ? `${countLabel}, ` : ''}${containerSize}, ${containerDimensions}) from ${pickupLocation} to ${deliveryLocation}${preferredDate ? ` for ${preferredDate}` : ''}. Name: ${name}.`
  );

  const summaryRows = [
    { label: 'Service Required', value: serviceType },
    { label: 'Container & Dimensions', value: `${containerSize} · ${containerDimensions}` },
    ...(countLabel ? [{ label: 'Number of Containers', value: countLabel }] : []),
    ...(preferredDate ? [{ label: 'Preferred Date', value: preferredDate }] : []),
    { label: 'Pickup Location', value: pickupLocation },
    { label: destinationLabel, value: deliveryLocation },
    ...(estimatedDistanceKm !== null
      ? [{ label: 'Estimated Corridor Distance', value: `${estimatedDistanceKm} km` }]
      : []),
    { label: 'Confirmation Email', value: email },
  ];

  const listVariants = {
    hidden: {},
    visible: {
      transition: reduced ? undefined : { staggerChildren: 0.065, delayChildren: 0.16 },
    },
  };

  const itemVariants = {
    hidden: reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: reduced ? 0 : 0.3, ease: EASE_OUT_EXPO },
    },
  };

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
      transition={{ duration: reduced ? 0 : 0.44, ease: EASE_OUT_EXPO }}
      className="relative p-6 sm:p-8 border border-emerald-200 bg-emerald-50 rounded-xl space-y-6 overflow-hidden shadow-sm"
    >
      {/* Header Badge + Radial Pulse + Confetti Shower */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="relative w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
          {/* Expanding celebration ring */}
          {!reduced && (
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.7, opacity: 0.7 }}
              animate={{ scale: 1.65, opacity: 0 }}
              transition={{ duration: 0.85, ease: EASE_OUT_EXPO, delay: 0.05 }}
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#D6A83E]"
            />
          )}

          {/* Framer Motion Confetti Burst */}
          {!reduced &&
            QUOTE_CONFETTI_PIECES.map((piece) => (
              <motion.span
                key={piece.id}
                aria-hidden="true"
                initial={{ opacity: 1, x: 0, y: 0, scale: 0.4, rotate: 0 }}
                animate={{
                  opacity: 0,
                  x: piece.x,
                  y: piece.y,
                  scale: 1,
                  rotate: piece.rotate,
                }}
                transition={{
                  duration: piece.duration,
                  delay: piece.delay,
                  ease: EASE_OUT_EXPO,
                }}
                style={{
                  backgroundColor: piece.color,
                  width: piece.width,
                  height: piece.height,
                  borderRadius: piece.rounded ? '9999px' : '2px',
                }}
                className="pointer-events-none absolute"
              />
            ))}

          {/* Draw-on Animated Checkmark */}
          <svg viewBox="0 0 24 24" className="w-7 h-7 relative z-10" fill="none" aria-hidden="true">
            <motion.path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: reduced ? 0 : 0.46, ease: EASE_OUT_EXPO, delay: 0.1 }}
            />
          </svg>
        </div>

        <div className="space-y-1">
          <motion.p
            initial={reduced ? { opacity: 1 } : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reduced ? 0 : 0.3, delay: 0.12, ease: EASE_OUT_EXPO }}
            className="text-xs font-semibold uppercase tracking-wider text-emerald-700"
          >
            Quotation Request Logged
          </motion.p>
          <motion.h2
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.34, delay: 0.16, ease: EASE_OUT_EXPO }}
            className="font-display font-bold text-2xl text-emerald-950"
          >
            Thank You, {name}!
          </motion.h2>
          <p className="text-sm text-emerald-900">
            {autoReplySent
              ? `An automatic confirmation email ("We have received your enquiry – GMG Transport") has been sent to ${email}, and a copy has been forwarded to our Dubai dispatch desk.`
              : `Our Dubai dispatch desk has received your enquiry and logged ${email} for follow-up.`}{' '}
            Our team responds <strong>within 24 hours (working days)</strong>.
          </p>
        </div>
      </div>

      {/* Staggered Verified Route & Dimensions Summary */}
      <motion.div
        variants={listVariants}
        initial="hidden"
        animate="visible"
        className="bg-white border border-emerald-200 rounded-lg divide-y divide-slate-100"
      >
        {summaryRows.map((row) => (
          <motion.div
            key={row.label}
            variants={itemVariants}
            className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
          >
            <span className="font-semibold text-slate-500">{row.label}</span>
            <span className="font-semibold text-[#10243A] text-start sm:text-end tabular-nums">
              {row.value}
            </span>
          </motion.div>
        ))}
      </motion.div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 leading-relaxed">
        <strong>Oman Ports Service Scope:</strong> For Oman destination ports (including Muscat
        Port, Salalah Port, Sohar Port, and Duqm Port), our trucks deliver and ground the container
        inside the port yard and return to the UAE only—we do not provide in-port or terminal
        handling.
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <motion.a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={reduced ? undefined : { y: -2 }}
          whileTap={reduced ? undefined : { scale: 0.98 }}
          transition={{ duration: reduced ? 0 : 0.25, ease: EASE_OUT_EXPO }}
          className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-md shadow-xs transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Follow Up on WhatsApp</span>
        </motion.a>

        <button
          type="button"
          onClick={onReset}
          className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2.5 bg-[#10243A] hover:bg-[#193555] text-white text-xs font-semibold rounded-md cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Submit Another Quote Request</span>
        </button>
      </div>
    </motion.div>
  );
}
