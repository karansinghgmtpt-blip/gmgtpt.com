import React, { useEffect, useMemo, useRef } from 'react';

export interface TruckIntroOverlayProps {
  /** Gold-highlighted prefix before the company name */
  companyAccent?: string;
  /** Remaining white company name */
  companyRest?: string;
  /** Short subtitle displayed below the gold divider */
  tagline?: string;
  /** Total playback duration in milliseconds before auto-fading out */
  durationMs?: number;
  /** True while the 0.6s exit fade-out is running */
  exiting: boolean;
  /** Triggered when intro finishes naturally or user clicks Skip Intro / presses Escape */
  onFinish: () => void;
}

interface StarSpec {
  left: string;
  top: string;
  size: number;
  peak: number;
  duration: number;
  delay: number;
  isGold: boolean;
}

function generateStars(count: number): StarSpec[] {
  const stars: StarSpec[] = [];
  let seed = 20261219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i += 1) {
    stars.push({
      left: `${(rand() * 100).toFixed(2)}%`,
      top: `${(rand() * 100).toFixed(2)}%`,
      size: Number((rand() * 1.9 + 1.0).toFixed(2)),
      peak: Number((rand() * 0.55 + 0.35).toFixed(2)),
      duration: Number((rand() * 3.4 + 2.4).toFixed(2)),
      delay: Number((rand() * 3.0).toFixed(2)),
      isGold: i % 3 !== 0,
    });
  }
  return stars;
}

/**
 * Full-screen dark-navy cargo truck intro overlay with twinkling gold/white starfield,
 * stroke-dash illuminated container truck SVG, left-to-right gold-to-blue road line,
 * slight forward drive, brand reveal, and safe-area-aware bottom-right Skip Intro button.
 */
export function TruckIntroOverlay({
  companyAccent = 'GMG',
  companyRest = 'Transport',
  tagline = 'Container & Freight Logistics · UAE',
  durationMs = 4800,
  exiting,
  onFinish,
}: TruckIntroOverlayProps) {
  const stars = useMemo(() => generateStars(64), []);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      finishRef.current();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs]);

  return (
    <div
      className={`gmg-truck-intro ${exiting ? 'is-exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${companyAccent} ${companyRest} Intro Animation`}
    >
      {/* Twinkling gold & white starfield */}
      <div className="gmg-ti-stars" aria-hidden="true">
        {stars.map((s, idx) => (
          <span
            key={idx}
            className={`gmg-ti-star ${s.isGold ? 'is-gold' : 'is-white'}`}
            style={
              {
                left: s.left,
                top: s.top,
                width: `${s.size}px`,
                height: `${s.size}px`,
                '--star-peak': String(s.peak),
                animationDuration: `${s.duration}s`,
                animationDelay: `${s.delay}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Soft center ambient glow */}
      <div className="gmg-ti-halo" aria-hidden="true" />

      {/* Center stage: truck outline + gold-to-blue road + brand name */}
      <div className="gmg-ti-stage">
        <div className="gmg-ti-truck-wrap">
          <svg
            className="gmg-ti-truck-svg"
            viewBox="0 0 640 190"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="GMG Transport Container Truck Line Art"
          >
            <defs>
              <linearGradient id="gmgTiHeadlightBeam" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#f3d48b" stopOpacity="0.7" />
                <stop offset="45%" stopColor="#d6a83e" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Subtle headlight cone */}
            <polygon
              className="gmg-ti-headlight"
              points="566,126 638,108 638,162 566,144"
              fill="url(#gmgTiHeadlightBeam)"
            />

            {/* 40ft Container Trailer Outline */}
            <rect
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.12s' } as React.CSSProperties}
              x="48"
              y="44"
              width="362"
              height="94"
              rx="2"
              strokeWidth="1.6"
            />

            {/* Container vertical panel lines */}
            {[108, 168, 228, 288, 348].map((x, idx) => (
              <line
                key={x}
                className="gmg-ti-draw"
                pathLength={100}
                style={{ '--d': `${(0.35 + idx * 0.08).toFixed(2)}s` } as React.CSSProperties}
                x1={x}
                y1="50"
                x2={x}
                y2="132"
                strokeWidth="1"
              />
            ))}

            {/* Gold accent trim stripe on container */}
            <line
              className="gmg-ti-draw-gold"
              pathLength={100}
              style={{ '--d': '1.05s' } as React.CSSProperties}
              x1="56"
              y1="126"
              x2="402"
              y2="126"
              strokeWidth="1.3"
            />

            {/* Trailer chassis & rear bumper */}
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.48s' } as React.CSSProperties}
              x1="42"
              y1="146"
              x2="442"
              y2="146"
              strokeWidth="1.6"
            />
            <path
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.58s' } as React.CSSProperties}
              d="M44 138 L44 152 L58 152"
              strokeWidth="1.3"
            />

            {/* Side guard rails */}
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.72s' } as React.CSSProperties}
              x1="210"
              y1="154"
              x2="320"
              y2="154"
              strokeWidth="1"
            />
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.76s' } as React.CSSProperties}
              x1="218"
              y1="146"
              x2="218"
              y2="154"
              strokeWidth="1"
            />
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.78s' } as React.CSSProperties}
              x1="312"
              y1="146"
              x2="312"
              y2="154"
              strokeWidth="1"
            />

            {/* Coupling & Tractor Cab */}
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.68s' } as React.CSSProperties}
              x1="410"
              y1="138"
              x2="432"
              y2="138"
              strokeWidth="1.3"
            />
            <path
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.62s' } as React.CSSProperties}
              d="M428 146 L428 66 C428 61 432 58 437 58 L508 58 C514 58 518 61 522 66 L548 100 L566 108 C570 110 572 114 572 118 L572 146 L428 146"
              strokeWidth="1.6"
            />

            {/* Roof spoiler gold line */}
            <path
              className="gmg-ti-draw-gold"
              pathLength={100}
              style={{ '--d': '1.2s' } as React.CSSProperties}
              d="M432 56 L510 56 L526 70"
              strokeWidth="1.3"
            />

            {/* Windshield, door seam, handle */}
            <path
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.85s' } as React.CSSProperties}
              d="M486 68 L516 68 L538 99 L486 99 Z"
              strokeWidth="1.2"
            />
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.92s' } as React.CSSProperties}
              x1="478"
              y1="68"
              x2="478"
              y2="138"
              strokeWidth="1"
            />
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '0.96s' } as React.CSSProperties}
              x1="444"
              y1="108"
              x2="462"
              y2="108"
              strokeWidth="1.1"
            />

            {/* Front grille & gold headlight lens */}
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '1.02s' } as React.CSSProperties}
              x1="552"
              y1="118"
              x2="570"
              y2="118"
              strokeWidth="1"
            />
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '1.06s' } as React.CSSProperties}
              x1="552"
              y1="126"
              x2="570"
              y2="126"
              strokeWidth="1"
            />
            <line
              className="gmg-ti-draw"
              pathLength={100}
              style={{ '--d': '1.1s' } as React.CSSProperties}
              x1="552"
              y1="134"
              x2="570"
              y2="134"
              strokeWidth="1"
            />
            <rect
              className="gmg-ti-draw-gold"
              pathLength={100}
              style={{ '--d': '1.35s' } as React.CSSProperties}
              x="562"
              y="130"
              width="8"
              height="6"
              rx="1"
              strokeWidth="1.2"
            />

            {/* 4 rotating line-art wheels */}
            {[
              { cx: 114, d: 0.78 },
              { cx: 164, d: 0.84 },
              { cx: 448, d: 0.92 },
              { cx: 528, d: 0.98 },
            ].map((w) => (
              <g key={w.cx} className="gmg-ti-wheel-spin">
                <circle
                  className="gmg-ti-draw"
                  pathLength={100}
                  style={{ '--d': `${w.d.toFixed(2)}s` } as React.CSSProperties}
                  cx={w.cx}
                  cy="156"
                  r="19"
                  strokeWidth="1.6"
                />
                <circle
                  className="gmg-ti-draw"
                  pathLength={100}
                  style={{ '--d': `${(w.d + 0.1).toFixed(2)}s` } as React.CSSProperties}
                  cx={w.cx}
                  cy="156"
                  r="8"
                  strokeWidth="1.1"
                />
                <line
                  className="gmg-ti-draw"
                  pathLength={100}
                  style={{ '--d': `${(w.d + 0.18).toFixed(2)}s` } as React.CSSProperties}
                  x1={w.cx}
                  y1="148"
                  x2={w.cx}
                  y2="164"
                  strokeWidth="0.9"
                />
                <line
                  className="gmg-ti-draw"
                  pathLength={100}
                  style={{ '--d': `${(w.d + 0.18).toFixed(2)}s` } as React.CSSProperties}
                  x1={w.cx - 8}
                  y1="156"
                  x2={w.cx + 8}
                  y2="156"
                  strokeWidth="0.9"
                />
              </g>
            ))}
          </svg>
        </div>

        {/* Thin gold-to-blue horizontal road line */}
        <div className="gmg-ti-road-wrap" aria-hidden="true">
          <div className="gmg-ti-road-line" />
        </div>

        {/* Brand name & tagline reveal */}
        <div className="gmg-ti-brand">
          <p className="gmg-ti-brand-title">
            <span className="gmg-ti-accent">{companyAccent}</span> {companyRest}
          </p>
          <div className="gmg-ti-brand-rule" aria-hidden="true" />
          <p className="gmg-ti-brand-tagline">{tagline}</p>
        </div>
      </div>

      {/* Bottom-right Skip Intro pill button (safe-area aware) */}
      <button
        type="button"
        onClick={onFinish}
        className="gmg-ti-skip-btn"
        aria-label="Skip intro animation"
      >
        <span>Skip Intro</span>
        <span className="gmg-ti-skip-arrow" aria-hidden="true">
          →
        </span>
      </button>
    </div>
  );
}
