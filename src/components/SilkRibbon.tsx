import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './MotionShell';

interface SilkRibbonProps {
  variant?: 'hero' | 'divider';
  className?: string;
}

interface RibbonLayer {
  baseYRatio: number;
  amplitude: number;
  secondaryAmplitude: number;
  frequency: number;
  speed: number;
  phaseOffset: number;
  ribbonWidth: number;
  strandCount: number;
  tiltSlope: number;
  primaryRgb: string;
  highlightRgb: string;
  rimRgb: string;
  baseAlpha: number;
}

const HERO_LAYERS: RibbonLayer[] = [
  {
    baseYRatio: 0.58,
    amplitude: 42,
    secondaryAmplitude: 18,
    frequency: 1.55,
    speed: 0.42,
    phaseOffset: 0.2,
    ribbonWidth: 56,
    strandCount: 16,
    tiltSlope: -0.14,
    primaryRgb: '214, 168, 62', // Champagne gold
    highlightRgb: '248, 226, 162', // Luminous warm gold highlight
    rimRgb: '255, 255, 255',
    baseAlpha: 0.28,
  },
  {
    baseYRatio: 0.44,
    amplitude: 34,
    secondaryAmplitude: 22,
    frequency: 1.95,
    speed: -0.34,
    phaseOffset: 1.85,
    ribbonWidth: 44,
    strandCount: 14,
    tiltSlope: -0.09,
    primaryRgb: '56, 189, 248', // Sky horizon accent
    highlightRgb: '186, 230, 253',
    rimRgb: '243, 212, 139',
    baseAlpha: 0.16,
  },
  {
    baseYRatio: 0.68,
    amplitude: 28,
    secondaryAmplitude: 14,
    frequency: 1.25,
    speed: 0.28,
    phaseOffset: 3.4,
    ribbonWidth: 34,
    strandCount: 12,
    tiltSlope: -0.18,
    primaryRgb: '243, 212, 139', // Soft champagne sheen
    highlightRgb: '255, 250, 235',
    rimRgb: '214, 168, 62',
    baseAlpha: 0.22,
  },
];

const DIVIDER_LAYERS: RibbonLayer[] = [
  {
    baseYRatio: 0.52,
    amplitude: 16,
    secondaryAmplitude: 7,
    frequency: 2.1,
    speed: 0.48,
    phaseOffset: 0.4,
    ribbonWidth: 26,
    strandCount: 14,
    tiltSlope: 0.0,
    primaryRgb: '214, 168, 62',
    highlightRgb: '248, 226, 162',
    rimRgb: '255, 255, 255',
    baseAlpha: 0.42,
  },
  {
    baseYRatio: 0.5,
    amplitude: 13,
    secondaryAmplitude: 6,
    frequency: 2.55,
    speed: -0.36,
    phaseOffset: 2.3,
    ribbonWidth: 18,
    strandCount: 10,
    tiltSlope: 0.0,
    primaryRgb: '56, 189, 248',
    highlightRgb: '224, 242, 254',
    rimRgb: '243, 212, 139',
    baseAlpha: 0.22,
  },
];

export function SilkRibbon({ variant = 'hero', className = '' }: SilkRibbonProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const layers = variant === 'divider' ? DIVIDER_LAYERS : HERO_LAYERS;
    const reducedMotion = prefersReducedMotion();

    let width = host.clientWidth || 1200;
    let height = host.clientHeight || (variant === 'divider' ? 80 : 280);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      width = Math.max(host.clientWidth, 1);
      height = Math.max(host.clientHeight, 1);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resizeCanvas();

    let pointerX = 0.65;
    let pointerY = 0.5;
    let targetPointerX = 0.65;
    let targetPointerY = 0.5;
    let pointerActive = 0;
    let targetPointerActive = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const inBounds =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top - 40 &&
        e.clientY <= rect.bottom + 40;
      if (!inBounds) {
        targetPointerActive = 0;
        return;
      }
      targetPointerX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      targetPointerY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      targetPointerActive = 1;
    };

    if (!reducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    const drawRibbonFrame = (timeSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      pointerX += (targetPointerX - pointerX) * 0.06;
      pointerY += (targetPointerY - pointerY) * 0.06;
      pointerActive += (targetPointerActive - pointerActive) * 0.05;

      const stepPx = width > 900 ? 10 : 8;
      const pointsCount = Math.ceil(width / stepPx) + 2;

      for (let l = 0; l < layers.length; l += 1) {
        const layer = layers[l];
        const phase = timeSec * layer.speed + layer.phaseOffset;

        for (let s = 0; s < layer.strandCount; s += 1) {
          const normS = layer.strandCount > 1 ? s / (layer.strandCount - 1) : 0.5; // 0..1 across ribbon width
          const centeredS = normS - 0.5; // -0.5..0.5
          const coreWeight = Math.exp(-Math.pow(centeredS * 2.35, 2)); // 1 at silk center spine, fades to edges
          const isSpecularRim = s === 0 || s === layer.strandCount - 1;
          const isBrightSpine = Math.abs(centeredS) < 0.14;

          ctx.beginPath();

          for (let i = 0; i < pointsCount; i += 1) {
            const x = Math.min(width + 8, i * stepPx - 4);
            const u = x / width; // 0..1

            // Ribbon twist envelope modulates ribbon apparent thickness along the curve
            const twist = Math.sin(u * Math.PI * layer.frequency + phase * 0.85 + l * 0.9);
            const localThickness = layer.ribbonWidth * (0.48 + 0.52 * Math.abs(twist));

            // Smooth silk carrier curve
            const primaryWave =
              Math.sin(u * Math.PI * 2 * layer.frequency + phase) * layer.amplitude;
            const secondaryWave =
              Math.cos(u * Math.PI * 3.1 * layer.frequency - phase * 0.72) *
              layer.secondaryAmplitude;

            // Gentle diagonal flow on hero variant
            const slopeOffset = (u - 0.5) * width * layer.tiltSlope;

            // Subtle pointer harmonic deflection
            const dx = u - pointerX;
            const pointerGauss = Math.exp(-(dx * dx) / 0.032) * pointerActive;
            const pointerPull = (pointerY - 0.5) * (variant === 'divider' ? 22 : 34) * pointerGauss;

            // Ribbon cross-strand fold offset creates silky 3D pleated ribbon illusion
            const strandFold =
              centeredS *
              localThickness *
              Math.cos(u * Math.PI * 1.4 + phase * 0.55 + centeredS * 1.15);

            const y =
              height * layer.baseYRatio +
              slopeOffset +
              primaryWave +
              secondaryWave +
              strandFold +
              pointerPull;

            if (i === 0) {
              ctx.moveTo(x, y);
            } else {
              ctx.lineTo(x, y);
            }
          }

          // Fade cleanly near horizontal edges for seamless framing
          const gradient = ctx.createLinearGradient(0, 0, width, 0);
          const edgeAlpha = variant === 'hero' ? 0.04 : 0.15;
          const midAlpha =
            layer.baseAlpha * (isSpecularRim ? 1.15 : 0.38 + 0.82 * coreWeight);

          const color = isSpecularRim
            ? layer.rimRgb
            : isBrightSpine
              ? layer.highlightRgb
              : layer.primaryRgb;

          gradient.addColorStop(0, `rgba(${color}, ${edgeAlpha.toFixed(3)})`);
          gradient.addColorStop(
            variant === 'hero' ? 0.38 : 0.2,
            `rgba(${color}, ${(midAlpha * 0.85).toFixed(3)})`
          );
          gradient.addColorStop(0.68, `rgba(${color}, ${Math.min(0.85, midAlpha * 1.18).toFixed(3)})`);
          gradient.addColorStop(1, `rgba(${color}, ${(edgeAlpha * 1.2).toFixed(3)})`);

          ctx.strokeStyle = gradient;
          ctx.lineWidth = isSpecularRim ? 1.35 : isBrightSpine ? 2.1 : 1.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
      }
    };

    if (reducedMotion) {
      drawRibbonFrame(1.4);
      const roStatic = new ResizeObserver(() => {
        resizeCanvas();
        drawRibbonFrame(1.4);
      });
      roStatic.observe(host);
      return () => {
        roStatic.disconnect();
      };
    }

    let rafId = 0;
    let isVisible = true;
    let startTs = performance.now();

    const loop = (now: number) => {
      if (isVisible && !document.hidden) {
        drawRibbonFrame((now - startTs) / 1000);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(host);

    const ro = new ResizeObserver(() => {
      resizeCanvas();
    });
    ro.observe(host);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        startTs = performance.now() - 1400;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      io.disconnect();
      ro.disconnect();
    };
  }, [variant]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
