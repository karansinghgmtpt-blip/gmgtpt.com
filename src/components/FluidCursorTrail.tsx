import { useEffect, useRef } from 'react';

interface FluidCursorTrailProps {
  enabled: boolean;
}

interface TrailNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const NODE_COUNT = 22;
const SPRING = 0.42;
const FRICTION = 0.62;

export function FluidCursorTrail({ enabled }: FluidCursorTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotionQuery.matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const nodes: TrailNode[] = Array.from({ length: NODE_COUNT }, () => ({
      x: -200,
      y: -200,
      vx: 0,
      vy: 0,
    }));

    let targetX = -200;
    let targetY = -200;
    let lastMoveAt = 0;
    let isPointerInside = false;
    let isHoveringInteractive = false;
    let fadeAlpha = 0;
    let rafId = 0;
    let isRunning = false;

    const wakeLoop = () => {
      if (!isRunning) {
        isRunning = true;
        rafId = window.requestAnimationFrame(render);
      }
    };

    const seedPosition = (x: number, y: number) => {
      for (let i = 0; i < nodes.length; i++) {
        nodes[i].x = x;
        nodes[i].y = y;
        nodes[i].vx = 0;
        nodes[i].vy = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!isPointerInside) {
        seedPosition(e.clientX, e.clientY);
      }
      isPointerInside = true;
      targetX = e.clientX;
      targetY = e.clientY;
      lastMoveAt = performance.now();

      const el = e.target as HTMLElement | null;
      isHoveringInteractive = Boolean(
        el?.closest('a, button, input, textarea, select, [role="button"], [data-cursor="grow"]')
      );

      wakeLoop();
    };

    const onPointerLeave = () => {
      isPointerInside = false;
      wakeLoop();
    };

    const onReducedMotionChange = () => {
      if (reducedMotionQuery.matches) {
        if (rafId) window.cancelAnimationFrame(rafId);
        isRunning = false;
        ctx.clearRect(0, 0, width, height);
      }
    };

    const render = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      const timeSinceMove = now - lastMoveAt;
      const targetFade = isPointerInside && timeSinceMove < 360 ? 1 : 0;
      fadeAlpha += (targetFade - fadeAlpha) * (targetFade > fadeAlpha ? 0.25 : 0.08);

      // Update damped spring chain from pointer head to fluid tail
      let leadX = targetX;
      let leadY = targetY;

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const stiffness = i === 0 ? 0.78 : SPRING * (1 - i * 0.012);
        node.vx = (node.vx + (leadX - node.x) * stiffness) * FRICTION;
        node.vy = (node.vy + (leadY - node.y) * stiffness) * FRICTION;
        node.x += node.vx;
        node.y += node.vy;
        leadX = node.x;
        leadY = node.y;
      }

      // Compute total kinetic travel to decide whether trail is visible
      let maxDelta = 0;
      for (let i = 1; i < nodes.length; i++) {
        const dx = nodes[i].x - nodes[0].x;
        const dy = nodes[i].y - nodes[0].y;
        const dist = Math.hypot(dx, dy);
        if (dist > maxDelta) maxDelta = dist;
      }

      if (fadeAlpha > 0.015 && maxDelta > 0.4) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const count = nodes.length;

        // Draw smooth tapered quadratic Bezier segments from tail to head
        for (let i = count - 2; i >= 0; i--) {
          const curr = nodes[i];
          const next = nodes[i + 1];
          const prev = i > 0 ? nodes[i - 1] : { x: targetX, y: targetY };

          const midStartX = i === 0 ? targetX : (prev.x + curr.x) * 0.5;
          const midStartY = i === 0 ? targetY : (prev.y + curr.y) * 0.5;
          const midEndX = (curr.x + next.x) * 0.5;
          const midEndY = (curr.y + next.y) * 0.5;

          const t = 1 - i / (count - 1); // 0 at tail -> 1 at cursor tip
          const easeT = t * t;

          // Subtle ambient glow ribbon
          ctx.beginPath();
          ctx.moveTo(midStartX, midStartY);
          ctx.quadraticCurveTo(curr.x, curr.y, midEndX, midEndY);
          ctx.lineWidth = 1.5 + easeT * (isHoveringInteractive ? 7.5 : 5.5);
          ctx.strokeStyle = isHoveringInteractive
            ? `rgba(214, 168, 62, ${(0.22 * easeT * fadeAlpha).toFixed(3)})`
            : `rgba(56, 189, 248, ${(0.18 * easeT * fadeAlpha).toFixed(3)})`;
          ctx.stroke();

          // Core fluid ink/light filament blending cyan tail -> champagne gold tip
          const r = Math.round(56 + (243 - 56) * t);
          const g = Math.round(189 + (212 - 189) * t);
          const b = Math.round(248 + (139 - 248) * t);
          const coreAlpha = (0.85 * easeT * fadeAlpha).toFixed(3);

          ctx.beginPath();
          ctx.moveTo(midStartX, midStartY);
          ctx.quadraticCurveTo(curr.x, curr.y, midEndX, midEndY);
          ctx.lineWidth = 0.6 + easeT * (isHoveringInteractive ? 3.2 : 2.4);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${coreAlpha})`;
          ctx.stroke();
        }

        ctx.restore();
      }

      if (fadeAlpha <= 0.015 && maxDelta < 0.25 && (!isPointerInside || timeSinceMove > 450)) {
        isRunning = false;
        ctx.clearRect(0, 0, width, height);
        return;
      }

      rafId = window.requestAnimationFrame(render);
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    reducedMotionQuery.addEventListener?.('change', onReducedMotionChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      reducedMotionQuery.removeEventListener?.('change', onReducedMotionChange);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="gmg-fluid-cursor-trail fixed inset-0 w-screen h-screen pointer-events-none z-[79]"
    />
  );
}
