import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GMG_THEME_TOKENS } from '../config/effectsConfig';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface LogoRevealCinemaProps {
  companyName?: string;
  tagline?: string;
  primaryColor?: string;
  secondaryColor?: string;
  autoPlay?: boolean;
  loop?: boolean;
  compactMode?: boolean;
  onComplete?: () => void;
}

const DURATION_SEC = 5.0;
const VIRTUAL_W = 1920;
const VIRTUAL_H = 1080;

interface DustMote {
  x: number;
  y: number;
  r: number;
  speedX: number;
  speedY: number;
  phase: number;
  alpha: number;
  gold: boolean;
}

interface ConvergeParticle {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  delay: number;
  arcOffset: number;
  size: number;
  color: string;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildTruckSilhouetteSegments(): Array<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}> {
  const segs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [
    // 40ft Container Trailer Box
    { x1: 560, y1: 356, x2: 1030, y2: 356 },
    { x1: 1030, y1: 356, x2: 1030, y2: 498 },
    { x1: 1030, y1: 498, x2: 560, y2: 498 },
    { x1: 560, y1: 498, x2: 560, y2: 356 },
    // Container vertical structural ribs
    { x1: 650, y1: 364, x2: 650, y2: 490 },
    { x1: 745, y1: 364, x2: 745, y2: 490 },
    { x1: 840, y1: 364, x2: 840, y2: 490 },
    { x1: 935, y1: 364, x2: 935, y2: 490 },
    // Lower flatbed / skeletal chassis beam
    { x1: 552, y1: 508, x2: 1295, y2: 508 },
    // Prime Mover Tractor Cab
    { x1: 1048, y1: 502, x2: 1048, y2: 374 },
    { x1: 1048, y1: 374, x2: 1208, y2: 374 },
    { x1: 1208, y1: 374, x2: 1272, y2: 434 },
    { x1: 1272, y1: 434, x2: 1304, y2: 446 },
    { x1: 1304, y1: 446, x2: 1304, y2: 502 },
    // Windshield detail
    { x1: 1185, y1: 386, x2: 1252, y2: 436 },
    { x1: 1185, y1: 386, x2: 1185, y2: 436 },
    { x1: 1185, y1: 436, x2: 1252, y2: 436 },
    // Cab grille slats
    { x1: 1278, y1: 458, x2: 1300, y2: 458 },
    { x1: 1278, y1: 472, x2: 1300, y2: 472 },
    { x1: 1278, y1: 486, x2: 1300, y2: 486 },
  ];

  // Add octagon wheel segments for crisp silhouette sampling
  const wheels = [
    { cx: 642, cy: 528, r: 30 },
    { cx: 730, cy: 528, r: 30 },
    { cx: 1106, cy: 528, r: 32 },
    { cx: 1246, cy: 528, r: 32 },
  ];
  for (const w of wheels) {
    const steps = 12;
    for (let i = 0; i < steps; i += 1) {
      const a1 = (Math.PI * 2 * i) / steps;
      const a2 = (Math.PI * 2 * (i + 1)) / steps;
      segs.push({
        x1: w.cx + Math.cos(a1) * w.r,
        y1: w.cy + Math.sin(a1) * w.r,
        x2: w.cx + Math.cos(a2) * w.r,
        y2: w.cy + Math.sin(a2) * w.r,
      });
    }
  }

  return segs;
}

function getShieldPolygonPoints(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  return [
    { x: cx, y: cy - radius },
    { x: cx + radius * 0.88, y: cy - radius * 0.48 },
    { x: cx + radius * 0.88, y: cy + radius * 0.36 },
    { x: cx, y: cy + radius * 0.96 },
    { x: cx - radius * 0.88, y: cy + radius * 0.36 },
    { x: cx - radius * 0.88, y: cy - radius * 0.48 },
  ];
}

function traceShieldPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  const pts = getShieldPolygonPoints(cx, cy, radius);
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function createSceneParticles(secondaryColor: string): {
  dust: DustMote[];
  converge: ConvergeParticle[];
} {
  const rand = seededRand(20261204);
  const dust: DustMote[] = Array.from({ length: 68 }, () => ({
    x: rand() * VIRTUAL_W,
    y: rand() * VIRTUAL_H,
    r: 1.1 + rand() * 2.4,
    speedX: 16 + rand() * 34,
    speedY: -10 + rand() * 20,
    phase: rand() * Math.PI * 2,
    alpha: 0.14 + rand() * 0.36,
    gold: rand() > 0.38,
  }));

  const truckSegs = buildTruckSilhouetteSegments();
  const logoCx = VIRTUAL_W * 0.5;
  const logoCy = 398;
  const outerShield = getShieldPolygonPoints(logoCx, logoCy, 142);
  const innerShield = getShieldPolygonPoints(logoCx, logoCy, 118);

  const targetPts: Array<{ x: number; y: number }> = [];
  const samplePoly = (poly: Array<{ x: number; y: number }>, perEdge: number) => {
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      for (let s = 0; s < perEdge; s += 1) {
        const f = s / perEdge;
        targetPts.push({
          x: a.x + (b.x - a.x) * f,
          y: a.y + (b.y - a.y) * f,
        });
      }
    }
  };
  samplePoly(outerShield, 26);
  samplePoly(innerShield, 18);
  // Also add central crest chevron points
  for (let i = 0; i < 40; i += 1) {
    const f = i / 39;
    targetPts.push({
      x: logoCx - 66 + f * 132,
      y: logoCy + (f < 0.5 ? -36 + f * 30 : -6 - (f - 0.5) * 30),
    });
  }

  const palette = [secondaryColor, '#F3D48B', '#FFFFFF', '#38BDF8'];
  const count = 304;
  const converge: ConvergeParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const seg = truckSegs[Math.floor(rand() * truckSegs.length)];
    const u = rand();
    const sx = seg.x1 + (seg.x2 - seg.x1) * u;
    const sy = seg.y1 + (seg.y2 - seg.y1) * u;
    const tgt = targetPts[i % targetPts.length];

    // Particles on the left detach slightly earlier as the headlight sweeps left-to-right
    const normalizedX = clamp01((sx - 540) / 780);
    const delay = normalizedX * 0.28 + rand() * 0.08;

    converge.push({
      sx,
      sy,
      tx: tgt.x,
      ty: tgt.y,
      delay,
      arcOffset: (rand() - 0.5) * 140,
      size: 2.0 + rand() * 2.8,
      color: palette[Math.floor(rand() * palette.length)],
    });
  }

  return { dust, converge };
}

function drawRevealFrame(
  ctx: CanvasRenderingContext2D,
  pixelWidth: number,
  pixelHeight: number,
  t: number,
  dust: DustMote[],
  converge: ConvergeParticle[],
  options: {
    companyName: string;
    tagline: string;
    primaryColor: string;
    secondaryColor: string;
  }
) {
  ctx.save();
  ctx.clearRect(0, 0, pixelWidth, pixelHeight);
  ctx.scale(pixelWidth / VIRTUAL_W, pixelHeight / VIRTUAL_H);

  // Subtle camera push-in when the logo locks (3.05s -> 4.00s), then rock-steady 4.00s -> 5.00s
  const pushPhase = clamp01((t - 3.05) / 0.95);
  const camScale = 1 + easeOutCubic(pushPhase) * 0.042;
  ctx.translate(VIRTUAL_W * 0.5, VIRTUAL_H * 0.5);
  ctx.scale(camScale, camScale);
  ctx.translate(-VIRTUAL_W * 0.5, -VIRTUAL_H * 0.5);

  // 1. Clean Deep Navy / Obsidian Background Gradient
  const bgGrad = ctx.createRadialGradient(
    VIRTUAL_W * 0.5,
    VIRTUAL_H * 0.44,
    80,
    VIRTUAL_W * 0.5,
    VIRTUAL_H * 0.5,
    VIRTUAL_W * 0.72
  );
  bgGrad.addColorStop(0, '#0D2038');
  bgGrad.addColorStop(0.55, '#07111E');
  bgGrad.addColorStop(1, '#040911');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(-120, -120, VIRTUAL_W + 240, VIRTUAL_H + 240);

  // 2. Subtle Road-Light Horizon Streak (0.00s -> 2.15s fade out cleanly)
  const streakFade = t < 1.55 ? 1 : 1 - clamp01((t - 1.55) / 0.65);
  if (streakFade > 0.01) {
    ctx.save();
    ctx.globalAlpha = streakFade;
    const roadY = 562;
    const lineGrad = ctx.createLinearGradient(120, roadY, VIRTUAL_W - 120, roadY);
    lineGrad.addColorStop(0, 'rgba(214, 168, 62, 0)');
    lineGrad.addColorStop(0.28, 'rgba(214, 168, 62, 0.22)');
    lineGrad.addColorStop(0.52, 'rgba(243, 212, 139, 0.55)');
    lineGrad.addColorStop(0.75, 'rgba(56, 189, 248, 0.22)');
    lineGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(120, roadY);
    ctx.lineTo(VIRTUAL_W - 120, roadY);
    ctx.stroke();

    // Soft passing road glow streak
    const streakMove = ((t * 0.65) % 1.4) - 0.2;
    const sx = streakMove * VIRTUAL_W;
    const streakSpot = ctx.createLinearGradient(sx - 240, roadY, sx + 240, roadY);
    streakSpot.addColorStop(0, 'rgba(243, 212, 139, 0)');
    streakSpot.addColorStop(0.5, 'rgba(243, 212, 139, 0.72)');
    streakSpot.addColorStop(1, 'rgba(243, 212, 139, 0)');
    ctx.strokeStyle = streakSpot;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - 240, roadY);
    ctx.lineTo(sx + 240, roadY);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Soft Drifting Dust Particles (fades slightly lower during final 1s still hold)
  const dustHoldAlpha = t >= 4.0 ? 0.35 : 1;
  ctx.save();
  for (const d of dust) {
    const px = ((d.x + d.speedX * t) % (VIRTUAL_W + 40)) - 20;
    const py =
      ((d.y + d.speedY * t + Math.sin(t * 1.4 + d.phase) * 14 + VIRTUAL_H) %
        VIRTUAL_H);
    ctx.beginPath();
    ctx.arc(px, py, d.r, 0, Math.PI * 2);
    ctx.fillStyle = d.gold
      ? `rgba(243, 212, 139, ${(d.alpha * dustHoldAlpha).toFixed(3)})`
      : `rgba(226, 232, 240, ${(d.alpha * 0.8 * dustHoldAlpha).toFixed(3)})`;
    ctx.fill();
  }
  ctx.restore();

  // 4. Sweeping Headlight Beam (0.20s -> 1.85s) & Revealed Truck Silhouette
  const beamProgress = clamp01((t - 0.2) / 1.6);
  const beamX = -320 + easeInOutCubic(beamProgress) * (VIRTUAL_W + 640);
  const beamAlpha =
    t < 0.2 ? 0 : t < 1.8 ? Math.sin(beamProgress * Math.PI) : 0;

  // Faint illuminated truck outline revealed strictly as the headlight sweeps across
  const truckDissolve = clamp01((t - 1.55) / 0.55);
  if (t >= 0.28 && truckDissolve < 0.99) {
    const segs = buildTruckSilhouetteSegments();
    const outlineFade = (1 - easeOutCubic(truckDissolve)) * (t < 0.55 ? clamp01((t - 0.28) / 0.27) : 1);

    ctx.save();
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const s of segs) {
      const mx = (s.x1 + s.x2) * 0.5;
      const distFromBeam = Math.abs(mx - beamX);
      const beamLift = Math.max(0.18, 1 - distFromBeam / 540);
      const segAlpha = outlineFade * beamLift * 0.92;
      if (segAlpha <= 0.02) continue;

      ctx.strokeStyle = `rgba(243, 212, 139, ${segAlpha.toFixed(3)})`;
      ctx.shadowColor = 'rgba(214, 168, 62, 0.55)';
      ctx.shadowBlur = 12 * beamLift;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Sweeping Headlight Volumetric Cone
  if (beamAlpha > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const beamGrad = ctx.createLinearGradient(beamX - 360, 0, beamX + 260, 0);
    beamGrad.addColorStop(0, 'rgba(243, 212, 139, 0)');
    beamGrad.addColorStop(0.45, `rgba(243, 212, 139, ${(beamAlpha * 0.26).toFixed(3)})`);
    beamGrad.addColorStop(0.62, `rgba(255, 255, 255, ${(beamAlpha * 0.42).toFixed(3)})`);
    beamGrad.addColorStop(0.78, `rgba(56, 189, 248, ${(beamAlpha * 0.16).toFixed(3)})`);
    beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(beamX - 420, 120);
    ctx.lineTo(beamX + 320, 260);
    ctx.lineTo(beamX + 240, 680);
    ctx.lineTo(beamX - 460, 740);
    ctx.closePath();
    ctx.fill();

    // Subtle crisp vertical flare line at beam apex
    const coreGrad = ctx.createRadialGradient(beamX + 35, 455, 6, beamX + 35, 455, 240);
    coreGrad.addColorStop(0, `rgba(255, 255, 255, ${(beamAlpha * 0.55).toFixed(3)})`);
    coreGrad.addColorStop(0.35, `rgba(243, 212, 139, ${(beamAlpha * 0.22).toFixed(3)})`);
    coreGrad.addColorStop(1, 'rgba(243, 212, 139, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(beamX + 35, 455, 240, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Dissolving Particles Rushing Center to Assemble Shield Logo (1.55s -> 3.12s)
  if (t >= 1.55 && t <= 3.22) {
    const baseWindow = t - 1.55;
    const fadeOutTail = t > 2.95 ? 1 - clamp01((t - 2.95) / 0.25) : 1;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const p of converge) {
      const localP = clamp01((baseWindow - p.delay) / 1.18);
      if (localP <= 0) continue;

      const eased = easeInOutCubic(localP);
      // Curved motion path with subtle mid-flight spiral swirl
      const arc = Math.sin(eased * Math.PI) * p.arcOffset;
      const px = p.sx + (p.tx - p.sx) * eased + arc * 0.28;
      const py = p.sy + (p.ty - p.sy) * eased - Math.abs(arc) * 0.22;

      const prevP = clamp01(localP - 0.06);
      const prevE = easeInOutCubic(prevP);
      const prevArc = Math.sin(prevE * Math.PI) * p.arcOffset;
      const tailX = p.sx + (p.tx - p.sx) * prevE + prevArc * 0.28;
      const tailY = p.sy + (p.ty - p.sy) * prevE - Math.abs(prevArc) * 0.22;

      const alpha = Math.min(1, localP * 2.4) * fadeOutTail;

      ctx.strokeStyle = p.color;
      ctx.globalAlpha = alpha * 0.45;
      ctx.lineWidth = p.size * 0.75;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha * 0.92;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. Logo Lock-In, Impact Pulse & Specular Shine Sweep (2.85s -> 5.00s)
  const logoCx = VIRTUAL_W * 0.5;
  const logoCy = 398;
  const logoAppear = clamp01((t - 2.84) / 0.26);

  if (logoAppear > 0.01) {
    // Impact pulse ring right at 3.05s
    const impactPhase = clamp01((t - 3.05) / 0.72);
    if (t >= 3.05 && impactPhase < 1) {
      const pulseEase = easeOutCubic(impactPhase);
      const ringRadius = 110 + pulseEase * 270;
      const ringAlpha = (1 - impactPhase) * 0.75;

      ctx.save();
      const bloomGrad = ctx.createRadialGradient(
        logoCx,
        logoCy,
        20,
        logoCx,
        logoCy,
        280 + pulseEase * 110
      );
      bloomGrad.addColorStop(0, `rgba(243, 212, 139, ${((1 - impactPhase) * 0.26).toFixed(3)})`);
      bloomGrad.addColorStop(0.5, `rgba(56, 189, 248, ${((1 - impactPhase) * 0.1).toFixed(3)})`);
      bloomGrad.addColorStop(1, 'rgba(7, 17, 30, 0)');
      ctx.fillStyle = bloomGrad;
      ctx.beginPath();
      ctx.arc(logoCx, logoCy, 390, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(214, 168, 62, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = 3 * (1 - impactPhase * 0.6);
      ctx.beginPath();
      ctx.arc(logoCx, logoCy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle impact micro-bounce right on lock (3.05s -> 3.30s)
    const bouncePhase = clamp01((t - 3.05) / 0.24);
    const bounceScale =
      t >= 3.05 && bouncePhase < 1
        ? 1 + Math.sin(bouncePhase * Math.PI) * 0.032
        : 1;

    ctx.save();
    ctx.globalAlpha = easeOutCubic(logoAppear);
    ctx.translate(logoCx, logoCy);
    ctx.scale(bounceScale, bounceScale);
    ctx.translate(-logoCx, -logoCy);

    // Subtle backing ambient aura behind locked logo
    const aura = ctx.createRadialGradient(logoCx, logoCy, 25, logoCx, logoCy, 260);
    aura.addColorStop(0, 'rgba(214, 168, 62, 0.14)');
    aura.addColorStop(1, 'rgba(7, 17, 30, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, 260, 0, Math.PI * 2);
    ctx.fill();

    // Outer Gold-Bevel Shield Crest
    traceShieldPath(ctx, logoCx, logoCy, 142);
    const shieldCoreGrad = ctx.createLinearGradient(
      logoCx - 120,
      logoCy - 140,
      logoCx + 120,
      logoCy + 140
    );
    shieldCoreGrad.addColorStop(0, '#132B47');
    shieldCoreGrad.addColorStop(0.55, options.primaryColor);
    shieldCoreGrad.addColorStop(1, '#081526');
    ctx.fillStyle = shieldCoreGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 32;
    ctx.fill();
    ctx.shadowBlur = 0;

    const borderGrad = ctx.createLinearGradient(
      logoCx - 130,
      logoCy - 140,
      logoCx + 130,
      logoCy + 140
    );
    borderGrad.addColorStop(0, '#F3D48B');
    borderGrad.addColorStop(0.5, options.secondaryColor);
    borderGrad.addColorStop(1, '#B68626');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Inner Hairline Shield Frame
    traceShieldPath(ctx, logoCx, logoCy, 118);
    ctx.strokeStyle = 'rgba(243, 212, 139, 0.38)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Architectural Freight Chevron Roof Bar Inside Crest
    ctx.strokeStyle = options.secondaryColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(logoCx - 56, logoCy - 46);
    ctx.lineTo(logoCx, logoCy - 68);
    ctx.lineTo(logoCx + 56, logoCy - 46);
    ctx.stroke();

    // Crisp Vector GMG Monogram Centerpiece
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 66px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GMG', logoCx, logoCy + 4);

    // Bottom Gold Accent Underline inside Crest
    ctx.strokeStyle = options.secondaryColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(logoCx - 42, logoCy + 52);
    ctx.lineTo(logoCx + 42, logoCy + 52);
    ctx.stroke();

    // Diagonal Specular Shine Sweep across Shield (3.06s -> 3.64s)
    const shinePhase = clamp01((t - 3.06) / 0.56);
    if (shinePhase > 0 && shinePhase < 1) {
      ctx.save();
      traceShieldPath(ctx, logoCx, logoCy, 142);
      ctx.clip();

      const shineX = logoCx - 240 + easeInOutCubic(shinePhase) * 480;
      const shineGrad = ctx.createLinearGradient(
        shineX - 55,
        logoCy - 160,
        shineX + 55,
        logoCy + 160
      );
      shineGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      shineGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.42)');
      shineGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = shineGrad;
      ctx.fillRect(logoCx - 180, logoCy - 180, 360, 360);
      ctx.restore();
    }

    ctx.restore();
  }

  // 7. Company Name & Tagline Fade-In (3.24s -> 3.95s, locked cleanly through 5.00s)
  const titlePhase = clamp01((t - 3.24) / 0.44);
  if (titlePhase > 0.01) {
    const titleEase = easeOutCubic(titlePhase);
    ctx.save();
    ctx.globalAlpha = titleEase;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 68px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const yOffset = (1 - titleEase) * 18;
    ctx.fillText(options.companyName.toUpperCase(), VIRTUAL_W * 0.5, 622 + yOffset);
    ctx.restore();
  }

  const tagPhase = clamp01((t - 3.52) / 0.42);
  if (tagPhase > 0.01) {
    const tagEase = easeOutCubic(tagPhase);
    ctx.save();
    ctx.globalAlpha = tagEase;
    const tagY = 696 + (1 - tagEase) * 14;

    // Subtle flanking gold rules
    ctx.strokeStyle = 'rgba(214, 168, 62, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(VIRTUAL_W * 0.5 - 295, tagY);
    ctx.lineTo(VIRTUAL_W * 0.5 - 220, tagY);
    ctx.moveTo(VIRTUAL_W * 0.5 + 220, tagY);
    ctx.lineTo(VIRTUAL_W * 0.5 + 295, tagY);
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '300 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.tagline, VIRTUAL_W * 0.5, tagY);
    ctx.restore();
  }

  ctx.restore();
}

function scheduleCinematicAudio(
  audioCtx: AudioContext,
  destination: AudioNode
) {
  const now = audioCtx.currentTime;

  // 1. Deep Sweeping Headlight Whoosh (0.25s -> 1.75s)
  const noiseLength = Math.floor(audioCtx.sampleRate * 1.6);
  const noiseBuffer = audioCtx.createBuffer(1, noiseLength, audioCtx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseLength; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  const noiseSrc = audioCtx.createBufferSource();
  noiseSrc.buffer = noiseBuffer;

  const bandpass = audioCtx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.Q.setValueAtTime(1.6, now + 0.25);
  bandpass.frequency.setValueAtTime(140, now + 0.25);
  bandpass.frequency.exponentialRampToValueAtTime(920, now + 1.05);
  bandpass.frequency.exponentialRampToValueAtTime(220, now + 1.8);

  const whooshGain = audioCtx.createGain();
  whooshGain.gain.setValueAtTime(0.0001, now + 0.22);
  whooshGain.gain.linearRampToValueAtTime(0.24, now + 0.95);
  whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

  noiseSrc.connect(bandpass);
  bandpass.connect(whooshGain);
  whooshGain.connect(destination);
  noiseSrc.start(now + 0.22);
  noiseSrc.stop(now + 1.9);

  // 2. Soft Low Impact Thud at Logo Lock-In (3.05s)
  const thudOsc = audioCtx.createOscillator();
  thudOsc.type = 'sine';
  thudOsc.frequency.setValueAtTime(112, now + 3.05);
  thudOsc.frequency.exponentialRampToValueAtTime(38, now + 3.45);

  const thudGain = audioCtx.createGain();
  thudGain.gain.setValueAtTime(0.0001, now + 3.04);
  thudGain.gain.linearRampToValueAtTime(0.45, now + 3.07);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.58);

  thudOsc.connect(thudGain);
  thudGain.connect(destination);
  thudOsc.start(now + 3.04);
  thudOsc.stop(now + 3.6);

  // 3. Uplifting Harmonic Tone Chord (3.42s -> 4.65s)
  const notes = [587.33, 739.99, 880.0, 1174.66]; // D5, F#5, A5, D6
  notes.forEach((freq, idx) => {
    const osc = audioCtx.createOscillator();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now + 3.42 + idx * 0.045);

    const g = audioCtx.createGain();
    const start = now + 3.42 + idx * 0.045;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.065 / (idx * 0.35 + 1), start + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);

    osc.connect(g);
    g.connect(destination);
    osc.start(start);
    osc.stop(start + 1.3);
  });
}

export function LogoRevealCinema({
  companyName = 'GMG TRANSPORT LLC',
  tagline = 'Book a Truck, Anytime.',
  primaryColor = GMG_THEME_TOKENS.colors.brandNavy,
  secondaryColor = GMG_THEME_TOKENS.colors.champagneGold,
  autoPlay = true,
  loop = false,
  compactMode = false,
  onComplete,
}: LogoRevealCinemaProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const startWallMsRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const completeCalledRef = useRef<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(autoPlay && !prefersReducedMotion());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [resolution, setResolution] = useState<'1080p' | '4k'>('1080p');
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(() =>
    prefersReducedMotion() ? DURATION_SEC : autoPlay ? 0 : DURATION_SEC
  );
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<string>('');

  const { dust, converge } = useMemo(
    () => createSceneParticles(secondaryColor),
    [secondaryColor]
  );

  const pixelSize = resolution === '4k'
    ? { width: 3840, height: 2160 }
    : { width: 1920, height: 1080 };

  const renderAt = useCallback(
    (tSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (canvas.width !== pixelSize.width || canvas.height !== pixelSize.height) {
        canvas.width = pixelSize.width;
        canvas.height = pixelSize.height;
      }

      drawRevealFrame(ctx, canvas.width, canvas.height, tSec, dust, converge, {
        companyName,
        tagline,
        primaryColor,
        secondaryColor,
      });
    },
    [
      companyName,
      converge,
      dust,
      pixelSize.height,
      pixelSize.width,
      primaryColor,
      secondaryColor,
      tagline,
    ]
  );

  const stopAudio = useCallback(() => {
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const triggerAudioFromStart = useCallback(() => {
    stopAudio();
    if (!soundEnabled || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      scheduleCinematicAudio(ctx, ctx.destination);
    } catch {
      // Audio playback blocked by browser autoplay policy
    }
  }, [soundEnabled, stopAudio]);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const currentTimeRef = useRef<number>(currentTimeSec);
  currentTimeRef.current = currentTimeSec;

  // Render static frame when paused or reduced motion
  useEffect(() => {
    if (prefersReducedMotion()) {
      renderAt(DURATION_SEC);
      return;
    }
    if (!isPlaying) {
      renderAt(currentTimeSec);
    }
  }, [currentTimeSec, isPlaying, renderAt]);

  // Smooth continuous 30fps / rAF loop locked to real 5.00s timeline
  useEffect(() => {
    if (prefersReducedMotion() || !isPlaying) {
      return;
    }

    const startOffset =
      currentTimeRef.current >= DURATION_SEC - 0.02 ? 0 : currentTimeRef.current;
    startWallMsRef.current = performance.now() - startOffset * 1000;
    completeCalledRef.current = false;

    const tick = (nowMs: number) => {
      const elapsed = Math.max(0, (nowMs - startWallMsRef.current) / 1000);
      if (elapsed >= DURATION_SEC) {
        renderAt(DURATION_SEC);
        currentTimeRef.current = DURATION_SEC;
        setCurrentTimeSec(DURATION_SEC);
        if (loop) {
          startWallMsRef.current = performance.now();
          if (soundEnabled) triggerAudioFromStart();
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          setIsPlaying(false);
          if (!completeCalledRef.current) {
            completeCalledRef.current = true;
            onCompleteRef.current?.();
          }
        }
        return;
      }

      renderAt(elapsed);
      currentTimeRef.current = elapsed;
      setCurrentTimeSec(elapsed);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, loop, renderAt, soundEnabled, triggerAudioFromStart]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  const handleReplay = (withSound?: boolean) => {
    setExportNotice('');
    if (typeof withSound === 'boolean') {
      setSoundEnabled(withSound);
    }
    const useAudio = typeof withSound === 'boolean' ? withSound : soundEnabled;
    stopAudio();
    if (useAudio) {
      const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          scheduleCinematicAudio(ctx, ctx.destination);
        } catch {
          // Ignore audio init errors
        }
      }
    }
    setCurrentTimeSec(0);
    setIsPlaying(true);
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      setExportNotice('Direct video recording is not supported in this browser.');
      return;
    }

    setExportNotice('');
    setExporting(true);
    setIsPlaying(false);
    stopAudio();

    try {
      const videoStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

      let recordAudioCtx: AudioContext | null = null;
      if (soundEnabled) {
        const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          recordAudioCtx = new AudioCtx();
          const dest = recordAudioCtx.createMediaStreamDestination();
          scheduleCinematicAudio(recordAudioCtx, dest);
          tracks.push(...dest.stream.getAudioTracks());
        }
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: resolution === '4k' ? 24_000_000 : 12_000_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start(100);

      const fps = 30;
      const totalFrames = DURATION_SEC * fps;
      const frameMs = 1000 / fps;
      for (let f = 0; f <= totalFrames; f += 1) {
        const t = Math.min(DURATION_SEC, f / fps);
        renderAt(t);
        setCurrentTimeSec(t);
        await new Promise((r) => window.setTimeout(r, frameMs));
      }

      recorder.stop();
      await donePromise;
      if (recordAudioCtx) {
        await recordAudioCtx.close().catch(() => {});
      }

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gmg-transport-logo-reveal-${resolution}-30fps.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportNotice(
        `Exported ${resolution.toUpperCase()} 16:9 30fps WebM (${(blob.size / (1024 * 1024)).toFixed(1)} MB).`
      );
    } catch {
      setExportNotice('Could not complete video recording. Try 1080p mode or Chrome/Edge.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={compactMode ? 'w-full' : 'space-y-4'}>
      <div
        className={
          compactMode
            ? 'relative w-full aspect-video overflow-hidden bg-[#040911]'
            : 'relative w-full aspect-video rounded-2xl overflow-hidden bg-[#040911] border border-white/15 shadow-[0_24px_70px_rgba(4,9,17,0.75)]'
        }
      >
        <canvas
          ref={canvasRef}
          width={pixelSize.width}
          height={pixelSize.height}
          className="w-full h-full block"
          aria-label={`${companyName} 5-second animated logo reveal`}
        />
      </div>

      {!compactMode && (
        <div className="bg-[#0B192C] border border-white/10 rounded-xl p-4 sm:p-5 text-white space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={exporting}
                onClick={() => {
                  if (currentTimeSec >= DURATION_SEC - 0.05) {
                    handleReplay();
                  } else {
                    setIsPlaying((p) => !p);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#D6A83E] text-[#07111E] text-xs font-bold hover:bg-[#e5ba54] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {isPlaying
                    ? 'Pause'
                    : currentTimeSec >= DURATION_SEC - 0.05
                    ? 'Replay Intro'
                    : 'Play'}
                </span>
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => handleReplay(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#F3D48B]" />
                <span>Play With Sound</span>
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (!next) stopAudio();
                }}
                aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#F3D48B]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center p-0.5 rounded-md bg-white/5 border border-white/10">
                {(['1080p', '4k'] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    disabled={exporting}
                    onClick={() => setResolution(res)}
                    className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                      resolution === res
                        ? 'bg-[#D6A83E] text-[#07111E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {res === '4k' ? '4K (3840×2160)' : '1080p HD'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExportVideo()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {exporting ? 'Rendering 5s Video...' : `Download ${resolution.toUpperCase()} (.webm)`}
                </span>
              </button>
            </div>
          </div>

          {/* 5.00s Interactive Timeline Scrubber */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
              <span>{currentTimeSec.toFixed(2)}s / 5.00s · 16:9 · 30 fps</span>
              <span>
                {currentTimeSec < 1.65
                  ? 'Phase 1: Headlight Sweep & Truck Silhouette'
                  : currentTimeSec < 3.05
                  ? 'Phase 2: Particle Dissolve & Shield Assembly'
                  : currentTimeSec < 4.0
                  ? 'Phase 3: Lock Pulse, Shine Sweep & Tagline'
                  : 'Phase 4: Final 1s Still Hold'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={DURATION_SEC}
              step={0.02}
              disabled={exporting}
              value={currentTimeSec}
              onChange={(e) => {
                setIsPlaying(false);
                stopAudio();
                const nextT = parseFloat(e.target.value);
                setCurrentTimeSec(nextT);
                renderAt(nextT);
              }}
              aria-label="Scrub 5-second logo reveal timeline"
              className="w-full accent-[#D6A83E] cursor-pointer"
            />
          </div>

          {exportNotice && (
            <p className="text-xs text-[#F3D48B] font-medium">{exportNotice}</p>
          )}
        </div>
      )}
    </div>
  );
}
