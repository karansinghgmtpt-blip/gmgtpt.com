import React, { useState } from 'react';
import { FLEET_HOTSPOTS, type TruckHotspotId } from '../../config/fleetConfig';

export interface FleetTruck2DFallbackProps {
  selectedSize?: '20ft' | '40ft';
  onChangeSize?: (size: '20ft' | '40ft') => void;
  exploded?: boolean;
  onToggleExploded?: (next: boolean) => void;
  isRtl?: boolean;
  loading3DHint?: boolean;
}

/**
 * Lightweight 2D SVG Fallback for FleetTruck3D (zero Three.js / R3F imports).
 * Keeps 20ft/40ft toggling, door inspection, explode view, and component hotspots
 * fully functional while 3D assets load or when WebGL is disabled.
 */
export function FleetTruck2DFallback({
  selectedSize = '40ft',
  onChangeSize,
  exploded = false,
  onToggleExploded,
  isRtl = false,
  loading3DHint = false,
}: FleetTruck2DFallbackProps) {
  const [internalSize, setInternalSize] = useState<'20ft' | '40ft'>(selectedSize);
  const [internalExploded, setInternalExploded] = useState(exploded);
  const [activeHotspot, setActiveHotspot] = useState<TruckHotspotId>('cab');
  const [doorsOpen, setDoorsOpen] = useState(false);

  const effectiveSize = onChangeSize ? selectedSize : internalSize;
  const effectiveExploded = onToggleExploded ? exploded : internalExploded;
  const is40 = effectiveSize === '40ft';
  const spot = FLEET_HOTSPOTS.find((h) => h.id === activeHotspot) || FLEET_HOTSPOTS[0];

  const handleSizeClick = (sz: '20ft' | '40ft') => {
    setInternalSize(sz);
    onChangeSize?.(sz);
  };

  const handleExplodeClick = () => {
    const next = !effectiveExploded;
    setInternalExploded(next);
    onToggleExploded?.(next);
  };

  return (
    <div className="w-full rounded-xl border border-white/15 bg-[#07111E] text-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
            {loading3DHint
              ? isRtl
                ? 'جاري تجهيز النموذج ثلاثي الأبعاد · عرض 2D تفاعلي'
                : 'Loading 3D Truck Assets · Interactive 2D View'
              : isRtl
              ? 'نموذج الأسطول التفاعلي (2D)'
              : 'Interactive Fleet Model (2D View)'}
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {isRtl ? spot.titleAr : spot.titleEn}: {isRtl ? spot.specAr : spot.specEn}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['20ft', '40ft'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => handleSizeClick(sz)}
              className={`min-h-[38px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                effectiveSize === sz ? 'bg-[#D6A83E] text-[#07111E]' : 'bg-[#10243A] text-white'
              }`}
            >
              {sz.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            onClick={handleExplodeClick}
            className="min-h-[38px] px-3 py-1 rounded-md text-xs font-semibold bg-[#10243A] border border-white/15 cursor-pointer"
          >
            {effectiveExploded ? (isRtl ? 'تجميع' : 'Assemble') : isRtl ? 'تفكيك' : 'Explode'}
          </button>
          <button
            type="button"
            onClick={() => setDoorsOpen((d) => !d)}
            className="min-h-[38px] px-3 py-1 rounded-md text-xs font-semibold bg-[#10243A] border border-white/15 cursor-pointer"
          >
            {doorsOpen ? (isRtl ? 'إغلاق الأبواب' : 'Close Doors') : isRtl ? 'فتح الأبواب' : 'Open Doors'}
          </button>
        </div>
      </div>

      <svg
        viewBox="0 0 640 220"
        className={`w-full h-48 ${isRtl ? '-scale-x-100' : ''}`}
        role="img"
        aria-label={isRtl ? 'نموذج شاحنة حاويات 20 و40 قدم' : '20ft and 40ft container truck diagram'}
      >
        <line x1="20" y1="184" x2="620" y2="184" stroke="#1E3A5F" strokeWidth="3" />
        <g transform={`translate(${effectiveExploded ? -22 : 0}, 0)`}>
          <path d="M 48 158 L 48 92 Q 48 74 68 70 L 122 70 L 122 158 Z" fill="#E2E8F0" />
          <rect x="56" y="82" width="44" height="28" rx="4" fill="#10243A" />
          <rect x="44" y="136" width="12" height="10" rx="2" fill="#FDE047" />
          <circle cx="80" cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
          <circle cx="136" cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
        </g>

        <g transform={`translate(0, ${effectiveExploded ? 10 : 0})`}>
          <rect x="130" y="148" width={is40 ? 410 : 252} height="11" rx="2" fill="#334155" />
          <circle cx={is40 ? 462 : 322} cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
          <circle cx={is40 ? 498 : 358} cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
        </g>

        <g transform={`translate(0, ${effectiveExploded ? -26 : 0})`}>
          <rect
            x="138"
            y="62"
            width={is40 ? 396 : 236}
            height="84"
            rx="4"
            fill="#14304E"
            stroke="#D6A83E"
            strokeWidth="2.5"
          />
          <text x="160" y="110" fill="#F3D48B" fontSize="16" fontWeight="700">
            GMG {effectiveSize.toUpperCase()} {doorsOpen ? '· DOORS OPEN' : ''}
          </text>
        </g>
      </svg>

      <div className="flex flex-wrap gap-2">
        {FLEET_HOTSPOTS.map((hs) => (
          <button
            key={hs.id}
            type="button"
            onClick={() => setActiveHotspot(hs.id)}
            className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
              activeHotspot === hs.id
                ? 'bg-[#D6A83E] text-[#07111E]'
                : 'bg-[#10243A] text-slate-200 border border-white/15'
            }`}
          >
            {isRtl ? hs.titleAr : hs.titleEn}
          </button>
        ))}
      </div>
    </div>
  );
}
