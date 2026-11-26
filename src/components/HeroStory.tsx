import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { EFFECTS_CONFIG } from '../config/effectsConfig';
import { SafeImage } from './SafeImage';
import { isFinePointerDesktop, prefersReducedMotion } from './MotionShell';

gsap.registerPlugin(ScrollTrigger);

export interface JourneyFrame {
  step: string;
  src: string;
  title: string;
  location: string;
}

export const CONTAINER_JOURNEY_FRAMES: JourneyFrame[] = [
  {
    step: '01',
    src: '/src/assets/images/journey_port_crane_offload_1795681316112.jpg',
    title: 'Vessel Discharge & Gantry Lift',
    location: 'Jebel Ali Deepwater Quay · Berth Terminal',
  },
  {
    step: '02',
    src: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
    title: 'Port Terminal Gate Clearance',
    location: 'DP World Terminal Gate · Customs Inspection',
  },
  {
    step: '03',
    src: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
    title: 'Skeletal Chassis Coupling',
    location: 'GMG Container Yard · 20ft & 40ft Twist-Lock',
  },
  {
    step: '04',
    src: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg',
    title: 'Outbound Port Departure',
    location: 'Jebel Ali Free Zone Corridor · Dubai',
  },
  {
    step: '05',
    src: '/src/assets/images/journey_emirates_highway_sunrise_1795681316450.jpg',
    title: 'Cross-Emirate Highway Linehaul',
    location: 'E11 Corridor · Dubai to Abu Dhabi',
  },
  {
    step: '06',
    src: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
    title: 'Industrial Hub Distribution',
    location: 'KIZAD & Mussafah Heavy Transport Zone',
  },
  {
    step: '07',
    src: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg',
    title: 'Warehouse Loading Bay Arrival',
    location: 'Dubai Industrial City · Dock Scheduling',
  },
  {
    step: '08',
    src: '/src/assets/images/journey_night_pod_warehouse_1795681316697.jpg',
    title: 'Final Offloading & Photo POD',
    location: 'Receiving Bay 24 · Verified Dispatch Log',
  },
];

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cw: number,
  ch: number,
  alpha: number,
  zoomScale: number,
) {
  if (!img.complete || img.naturalWidth === 0 || alpha <= 0) return;
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = cw / ch;

  let drawW = cw;
  let drawH = ch;
  if (canvasRatio > imgRatio) {
    drawW = cw;
    drawH = cw / imgRatio;
  } else {
    drawH = ch;
    drawW = ch * imgRatio;
  }

  drawW *= zoomScale;
  drawH *= zoomScale;
  const dx = (cw - drawW) * 0.5;
  const dy = (ch - drawH) * 0.5;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

export function HeroStory({
  children,
}: {
  children: React.ReactNode;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<HTMLImageElement[]>([]);
  const progressRef = useRef<number>(0);

  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [scrubPct, setScrubPct] = useState<number>(0);
  const [desktopPinActive, setDesktopPinActive] = useState<boolean>(false);

  useEffect(() => {
    const canScrub =
      EFFECTS_CONFIG.heroStoryScrub &&
      !prefersReducedMotion() &&
      isFinePointerDesktop();
    setDesktopPinActive(canScrub);

    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canScrub || !canvas || !section) return;

    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    // Preload all 8 sequence frames
    const loadedImgs: HTMLImageElement[] = CONTAINER_JOURNEY_FRAMES.map((frame) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = frame.src;
      return img;
    });
    imagesRef.current = loadedImgs;

    const renderFrame = (progress: number) => {
      const total = CONTAINER_JOURNEY_FRAMES.length;
      const cw = canvas.width;
      const ch = canvas.height;
      if (cw === 0 || ch === 0) return;

      const scaled = Math.max(0, Math.min(total - 1, progress * (total - 1)));
      const idxA = Math.floor(scaled);
      const idxB = Math.min(total - 1, idxA + 1);
      const blend = scaled - idxA;

      ctx2d.clearRect(0, 0, cw, ch);
      const imgA = loadedImgs[idxA];
      const imgB = loadedImgs[idxB];

      if (imgA) {
        drawCoverImage(ctx2d, imgA, cw, ch, 1, 1.03 - blend * 0.02);
      }
      if (imgB && idxB !== idxA && blend > 0.01) {
        drawCoverImage(ctx2d, imgB, cw, ch, blend, 1.05 - blend * 0.03);
      }
    };

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = section.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      renderFrame(progressRef.current);
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(section);

    // Ensure first frame draws cleanly as soon as it finishes decoding
    loadedImgs[0]?.addEventListener('load', () => renderFrame(progressRef.current), {
      once: true,
    });

    const gsapCtx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section,
        start: 'top top+=64',
        end: '+=1600',
        pin: true,
        scrub: 0.45,
        anticipatePin: 1,
        onUpdate: (self) => {
          progressRef.current = self.progress;
          renderFrame(self.progress);
          const nextIdx = Math.min(
            CONTAINER_JOURNEY_FRAMES.length - 1,
            Math.round(self.progress * (CONTAINER_JOURNEY_FRAMES.length - 1)),
          );
          setActiveIdx(nextIdx);
          setScrubPct(Math.round(self.progress * 100));
        },
      });
    }, sectionRef);

    return () => {
      ro.disconnect();
      gsapCtx.revert();
    };
  }, []);

  const currentFrame = CONTAINER_JOURNEY_FRAMES[activeIdx] || CONTAINER_JOURNEY_FRAMES[0];

  return (
    <section
      ref={sectionRef}
      className="relative bg-[#07111E] text-white overflow-hidden min-h-[640px] lg:min-h-[calc(100vh-64px)] flex flex-col justify-center"
    >
      {/* Animated Mesh Gradient Blobs */}
      <div
        className="gmg-mesh-blob w-[460px] h-[460px] -top-28 -left-24 bg-[#D6A83E]/20 z-[1]"
        aria-hidden="true"
      />
      <div
        className="gmg-mesh-blob w-[520px] h-[520px] -bottom-32 right-0 bg-[#38BDF8]/15 z-[1]"
        style={{ animationDelay: '-8s' }}
        aria-hidden="true"
      />

      {/* Pinned Scrubbed Sequence Canvas (Desktop) + Responsive Static/Video Fallback (Mobile / Reduced Motion) */}
      <div className="absolute inset-0 z-0">
        {desktopPinActive ? (
          <canvas
            ref={canvasRef}
            className="w-full h-full block opacity-55"
            aria-hidden="true"
          />
        ) : EFFECTS_CONFIG.heroBackgroundVideo && !prefersReducedMotion() ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            poster={CONTAINER_JOURNEY_FRAMES[0].src}
            className="w-full h-full object-cover object-center opacity-45"
          >
            <source src="/assets/videos/hero-fleet.mp4" type="video/mp4" />
          </video>
        ) : (
          <SafeImage
            src={CONTAINER_JOURNEY_FRAMES[0].src}
            alt="GMG TRANSPORT LLC container operations across the UAE"
            className="w-full h-full object-cover object-center opacity-45"
          />
        )}

        {/* Measured Contrast Scrim for WCAG AA Foreground Readability */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#07111E]/95 via-[#07111E]/80 to-[#07111E]/45" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07111E] via-transparent to-[#07111E]/40" />
      </div>

      {/* Foreground Hero Content (Headline, CTAs, Three.js Canvas, Glass Fleet Card) */}
      {children}

      {/* Container Journey Scrubbing Chapter Readout */}
      <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-white/10">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono font-semibold text-[#F3D48B] tabular-nums">
              {currentFrame.step} / 0{CONTAINER_JOURNEY_FRAMES.length}
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="font-medium text-white">{currentFrame.title}</span>
            <span className="hidden md:inline text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline text-slate-400">{currentFrame.location}</span>
          </div>

          {/* Interactive Journey Frame Indicators (Visual scrub progress & click-to-preview) */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label="Container journey stages">
              {CONTAINER_JOURNEY_FRAMES.map((frame, idx) => (
                <button
                  key={frame.step}
                  type="button"
                  title={`${frame.step}. ${frame.title}`}
                  aria-label={`Stage ${frame.step}: ${frame.title}`}
                  onClick={() => {
                    setActiveIdx(idx);
                    progressRef.current = idx / (CONTAINER_JOURNEY_FRAMES.length - 1);
                    setScrubPct(Math.round(progressRef.current * 100));
                    const canvas = canvasRef.current;
                    const ctx = canvas?.getContext('2d');
                    const img = imagesRef.current[idx];
                    if (canvas && ctx && img) {
                      ctx.clearRect(0, 0, canvas.width, canvas.height);
                      drawCoverImage(ctx, img, canvas.width, canvas.height, 1, 1.02);
                    }
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === activeIdx
                      ? 'w-7 bg-[#D6A83E]'
                      : idx < activeIdx
                      ? 'w-3 bg-[#38BDF8]/70'
                      : 'w-3 bg-white/20 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>
            {desktopPinActive && (
              <span className="font-mono text-[11px] text-slate-400 ml-2 tabular-nums">
                {scrubPct}%
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
