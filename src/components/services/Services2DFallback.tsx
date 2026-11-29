import React, { useState } from 'react';
import {
  SERVICES_MAP_PINS,
  type ServiceMapPin,
  type ServiceSceneMode,
} from '../../config/servicesConfig';

export interface Services2DFallbackProps {
  sceneMode: ServiceSceneMode;
  onChangeSceneMode: (mode: ServiceSceneMode) => void;
  containerSize: '20ft' | '40ft';
  onChangeContainerSize: (size: '20ft' | '40ft') => void;
  isRtl?: boolean;
  loading3DHint?: boolean;
}

/**
 * Lightweight 2D SVG Fallback for Services3DShowcase (zero Three.js / R3F imports).
 * Remains interactive while 3D assets load or when WebGL is disabled.
 */
export function Services2DFallback({
  sceneMode,
  onChangeSceneMode,
  containerSize,
  onChangeContainerSize,
  isRtl = false,
  loading3DHint = false,
}: Services2DFallbackProps) {
  const [doorsOpen, setDoorsOpen] = useState(false);
  const is40 = containerSize === '40ft';

  const modeLabels: Record<ServiceSceneMode, { en: string; ar: string }> = {
    port: { en: 'Port Crane Loading', ar: 'التحميل في الميناء' },
    highway: { en: 'Inter-Emirate Highway', ar: 'الطريق السريع بين الإمارات' },
    border: { en: 'UAE–Oman Border Gate', ar: 'المنفذ الحدودي لعُمان' },
    warehouse: { en: 'Warehouse Drop-Off', ar: 'التسليم في المستودع' },
  };

  return (
    <div className="w-full rounded-xl border border-white/15 bg-[#07111E] text-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
            {loading3DHint
              ? isRtl
                ? 'جاري تجهيز المشهد ثلاثي الأبعاد · عرض 2D تفاعلي'
                : 'Loading 3D Operations Scene · Interactive 2D View'
              : isRtl
              ? 'استعراض العمليات اللوجستية (2D)'
              : 'Container Operations View (2D)'}
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {isRtl ? modeLabels[sceneMode].ar : modeLabels[sceneMode].en}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['20ft', '40ft'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onChangeContainerSize(sz)}
              className={`min-h-[38px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                containerSize === sz
                  ? 'bg-[#D6A83E] text-[#07111E]'
                  : 'bg-[#10243A] text-white'
              }`}
            >
              {sz.toUpperCase()}
            </button>
          ))}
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
        viewBox="0 0 640 200"
        className={`w-full h-44 ${isRtl ? '-scale-x-100' : ''}`}
        role="img"
        aria-label={isRtl ? 'رسم تفاعلي لشاحنة حاويات' : 'Container trucking operations illustration'}
      >
        <line x1="20" y1="168" x2="620" y2="168" stroke="#1E3A5F" strokeWidth="3" />
        {sceneMode === 'port' && (
          <path d="M 140 168 L 140 26 L 460 26" fill="none" stroke="#D6A83E" strokeWidth="4" />
        )}
        {sceneMode === 'border' && (
          <g>
            <rect x="64" y="42" width="16" height="126" fill="#334155" />
            <line x1="80" y1="74" x2="178" y2="38" stroke="#D6A83E" strokeWidth="5" />
          </g>
        )}
        {sceneMode === 'warehouse' && (
          <rect x="495" y="48" width="95" height="120" fill="#10243A" stroke="#D6A83E" strokeWidth="2" />
        )}

        <path d="M 88 148 L 88 86 Q 88 70 108 66 L 156 66 L 156 148 Z" fill="#E2E8F0" />
        <rect x="96" y="76" width="38" height="24" rx="3" fill="#10243A" />
        <rect x="162" y="138" width={is40 ? 310 : 190} height="10" rx="2" fill="#334155" />
        <rect
          x="166"
          y="58"
          width={is40 ? 302 : 182}
          height="78"
          rx="3"
          fill="#14304E"
          stroke="#D6A83E"
          strokeWidth="2.5"
        />
        <text x="184" y="102" fill="#F3D48B" fontSize="14" fontWeight="700">
          GMG {containerSize.toUpperCase()} {doorsOpen ? '· DOORS OPEN' : ''}
        </text>
        <circle cx="114" cy="156" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
        <circle cx="150" cy="156" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
        <circle cx={is40 ? 430 : 318} cy="156" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
      </svg>

      <div className="flex flex-wrap gap-1.5">
        {(['port', 'highway', 'border', 'warehouse'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChangeSceneMode(m)}
            className={`min-h-[36px] px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
              sceneMode === m ? 'bg-[#D6A83E] text-[#07111E]' : 'bg-[#10243A] text-slate-200'
            }`}
          >
            {isRtl ? modeLabels[m].ar : modeLabels[m].en}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface ServicesMap2DFallbackProps {
  selectedPinId: string | null;
  onSelectPin: (pin: ServiceMapPin | null) => void;
  isRtl?: boolean;
  loading3DHint?: boolean;
}

/**
 * Lightweight 2D SVG Fallback for Services3DMapStrip (zero Three.js / R3F imports).
 */
export function ServicesMap2DFallback({
  selectedPinId,
  onSelectPin,
  isRtl = false,
  loading3DHint = false,
}: ServicesMap2DFallbackProps) {
  return (
    <div className="rounded-xl border border-white/15 bg-[#07111E] text-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
          {loading3DHint
            ? isRtl
              ? 'جاري تجهيز الخريطة ثلاثية الأبعاد · عرض 2D'
              : 'Loading 3D Map Strip · Interactive 2D View'
            : isRtl
            ? 'خريطة الموانئ والمسارات التفاعلية (2D)'
            : 'UAE & Northern Oman Port Corridor Map (2D)'}
        </p>
        {selectedPinId && (
          <button
            type="button"
            onClick={() => onSelectPin(null)}
            className="text-xs text-[#F3D48B] underline cursor-pointer"
          >
            {isRtl ? 'إظهار الكل' : 'Clear Filter'}
          </button>
        )}
      </div>

      <svg viewBox="0 0 600 170" className="w-full h-36" aria-hidden="true">
        <path
          d="M 70 110 Q 170 65 230 80 T 340 48 T 450 85 T 535 120"
          fill="none"
          stroke="#D6A83E"
          strokeWidth="2.5"
          strokeDasharray="6 4"
        />
        {SERVICES_MAP_PINS.map((pin, idx) => {
          const cx = 70 + idx * 92;
          const cy = idx % 2 === 0 ? 105 : 64;
          const active = selectedPinId === pin.id;
          return (
            <g
              key={pin.id}
              onClick={() => onSelectPin(active ? null : pin)}
              className="cursor-pointer"
            >
              <circle
                cx={cx}
                cy={cy}
                r={active ? 8 : 5.5}
                fill={active ? '#D6A83E' : '#10243A'}
                stroke="#D6A83E"
                strokeWidth="2"
              />
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap gap-2">
        {SERVICES_MAP_PINS.map((pin) => {
          const active = selectedPinId === pin.id;
          return (
            <button
              key={pin.id}
              type="button"
              onClick={() => onSelectPin(active ? null : pin)}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                active
                  ? 'bg-[#D6A83E] text-[#07111E]'
                  : 'bg-[#10243A] text-slate-200 border border-white/15'
              }`}
            >
              {isRtl ? pin.labelAr : pin.labelEn}
            </button>
          );
        })}
      </div>
    </div>
  );
}
