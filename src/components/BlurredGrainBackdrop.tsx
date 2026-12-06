import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './MotionShell';

interface BlurredGrainBackdropProps {
  tone?: 'dark' | 'light';
  intensity?: 'hero' | 'section' | 'subtle';
  className?: string;
}

/**
 * Combines diffused Gaussian color orbs with a crisp 1:1 native-resolution
 * tiled photographic film grain canvas (no upscaled noise pixels, no inline styles).
 */
export function BlurredGrainBackdrop({
  tone = 'dark',
  intensity = 'section',
  className = '',
}: BlurredGrainBackdropProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const grainCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = grainCanvasRef.current;
    if (!host || !canvas) return;

    const tileSize = 160;
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = tileSize;
    tileCanvas.height = tileSize;
    const tileCtx = tileCanvas.getContext('2d');
    if (!tileCtx) return;

    const imgData = tileCtx.createImageData(tileSize, tileSize);
    const data = imgData.data;

    let seed = tone === 'dark' ? 48271 : 91373;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const alphaMax =
      tone === 'dark'
        ? intensity === 'hero'
          ? 44
          : 36
        : intensity === 'subtle'
          ? 22
          : 28;

    for (let i = 0; i < data.length; i += 4) {
      const n = (nextRand() + nextRand()) * 0.5;
      const lum = Math.round(n * 255);
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
      data[i + 3] = Math.round((0.35 + Math.abs(n - 0.5) * 1.3) * alphaMax);
    }
    tileCtx.putImageData(imgData, 0, 0);

    const paintGrain = () => {
      const width = Math.max(host.clientWidth, 1);
      const height = Math.max(host.clientHeight, 1);
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const pattern = ctx.createPattern(tileCanvas, 'repeat');
      if (!pattern) return;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    };

    paintGrain();
    const ro = new ResizeObserver(paintGrain);
    ro.observe(host);
    return () => ro.disconnect();
  }, [tone, intensity]);

  const animateMotion = !prefersReducedMotion();

  if (tone === 'light') {
    return (
      <div
        ref={hostRef}
        aria-hidden="true"
        className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${className}`}
      >
        <div
          className={`absolute -top-28 -left-20 w-[440px] h-[440px] rounded-full bg-[#D6A83E]/16 blur-[100px] ${
            animateMotion ? 'gmg-blurred-grain-orb' : ''
          }`}
        />
        <div
          className={`absolute -bottom-32 right-[-6%] w-[500px] h-[500px] rounded-full bg-[#38BDF8]/12 blur-[110px] ${
            animateMotion ? 'gmg-blurred-grain-orb-alt' : ''
          }`}
        />
        <div
          className={`absolute top-1/3 left-1/2 -translate-x-1/2 w-[380px] h-[260px] rounded-full bg-[#10243A]/[0.05] blur-[95px] ${
            animateMotion ? 'gmg-blurred-grain-orb' : ''
          }`}
        />
        <canvas
          ref={grainCanvasRef}
          className="absolute inset-0 w-full h-full opacity-80 mix-blend-multiply"
        />
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div
        className={`absolute -top-28 right-[-4%] w-[560px] h-[560px] rounded-full ${
          intensity === 'hero' ? 'bg-[#D6A83E]/24' : 'bg-[#D6A83E]/18'
        } blur-[115px] ${animateMotion ? 'gmg-blurred-grain-orb' : ''}`}
      />
      <div
        className={`absolute -bottom-36 left-[-8%] w-[520px] h-[520px] rounded-full ${
          intensity === 'hero' ? 'bg-[#38BDF8]/18' : 'bg-[#38BDF8]/14'
        } blur-[120px] ${animateMotion ? 'gmg-blurred-grain-orb-alt' : ''}`}
      />
      <div
        className={`absolute top-1/4 left-[28%] w-[440px] h-[340px] rounded-full bg-[#1D4E89]/32 blur-[105px] ${
          animateMotion ? 'gmg-blurred-grain-orb' : ''
        }`}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07111E]/25 via-transparent to-[#07111E]/45" />
      <canvas
        ref={grainCanvasRef}
        className="absolute inset-0 w-full h-full opacity-90 mix-blend-overlay"
      />
    </div>
  );
}
