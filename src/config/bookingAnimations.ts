/**
 * Centralized Animation Config & Variants for GMG UAE Booking Experience
 * ============================================================================
 * Tweak durations, spring physics, stagger delays, and mobile/RTL offsets here.
 * All UI motion stays within 200-600ms (route & truck travel up to 1200ms)
 * and animates compositor-only properties (`transform`, `opacity`) where possible.
 */

export const BOOKING_TIMING = {
  /** Quick focus/chip feedback (200-260ms) */
  fast: 0.24,
  /** Standard dropdowns, reveals, and card transitions (340-440ms) */
  medium: 0.4,
  /** Section entrance and confirmation card entrance (520-580ms) */
  entrance: 0.54,
  /** SVG route path draw between pickup & drop-off (up to 1200ms) */
  routeDraw: 0.95,
  /** Mini truck travel along route line (up to 1200ms) */
  truckTravel: 1.15,
  /** Stagger interval between heading, subtext, and booking card (80-120ms) */
  sectionStagger: 0.095,
  /** Tighter stagger for dropdown items, time slots, and summary rows */
  itemStagger: 0.045,
} as const;

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const SPRING_CONTROL = {
  type: 'spring' as const,
  stiffness: 200,
  damping: 20,
};

export const SPRING_POP = {
  type: 'spring' as const,
  stiffness: 250,
  damping: 19,
};

/** Returns +1 for LTR or -1 for RTL to mirror horizontal motion directions. */
export function rtlDir(isRtl: boolean): 1 | -1 {
  return isRtl ? -1 : 1;
}

/**
 * 1. Section entrance variants (fade + vertical slide 24-40px desktop, 14px mobile).
 */
export function makeSectionEntranceVariants(reduced: boolean, isCompact: boolean) {
  const offset = reduced ? 0 : isCompact ? 14 : 32;
  return {
    hidden: { opacity: reduced ? 1 : 0, y: offset },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduced ? 0 : BOOKING_TIMING.entrance,
        ease: EASE_OUT,
      },
    },
  };
}

/** Stagger wrapper for heading, subtext, and main booking card (80-120ms). */
export function makeSectionStaggerVariants(reduced: boolean) {
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduced ? 0 : BOOKING_TIMING.sectionStagger,
      },
    },
  };
}

/** Heading truck icon driving in from the leading edge. */
export function makeHeadingTruckVariants(reduced: boolean, isRtl: boolean, isCompact: boolean) {
  const lead = reduced ? 0 : (isCompact ? 18 : 40) * -rtlDir(isRtl);
  return {
    hidden: { opacity: reduced ? 1 : 0, x: lead },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: reduced ? 0 : BOOKING_TIMING.entrance,
        ease: EASE_OUT,
      },
    },
  };
}

/**
 * 2 & 3. Dropdown / Calendar popover scale + fade from anchor.
 */
export function makePopoverVariants(reduced: boolean) {
  return {
    hidden: reduced
      ? { opacity: 0 }
      : { opacity: 0, scale: 0.95, y: -6 },
    visible: {
      opacity: 1,
      scale: 1,
      y: 0,
      transition: {
        duration: reduced ? 0.1 : BOOKING_TIMING.fast,
        ease: EASE_OUT,
      },
    },
    exit: reduced
      ? { opacity: 0 }
      : {
          opacity: 0,
          scale: 0.96,
          y: -4,
          transition: { duration: 0.16, ease: EASE_OUT },
        },
  };
}

/**
 * 4. Truck card & staggered item variants.
 */
export function makeStaggerListVariants(reduced: boolean, staggerSec: number = BOOKING_TIMING.itemStagger) {
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduced ? 0 : staggerSec,
      },
    },
  };
}

export function makeCardItemVariants(reduced: boolean, isCompact: boolean) {
  const offset = reduced ? 0 : isCompact ? 12 : 24;
  return {
    hidden: { opacity: reduced ? 1 : 0, y: offset },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduced ? 0 : BOOKING_TIMING.medium,
        ease: EASE_OUT,
      },
    },
  };
}

/**
 * 5. Spring pop chip variants.
 */
export function makeSpringPopVariants(reduced: boolean) {
  return {
    hidden: reduced ? { opacity: 1 } : { opacity: 0, scale: 0.85 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: reduced ? { duration: 0 } : SPRING_POP,
    },
  };
}
