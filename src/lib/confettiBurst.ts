export interface ConfettiBurstOptions {
  originElement?: HTMLElement | null;
  particleCount?: number;
  durationMs?: number;
}

const BRAND_COLORS = ['#10243A', '#D6A83E', '#F3D48B', '#38BDF8', '#10B981', '#1D4ED8'];

export function launchConfettiBurst(options: ConfettiBurstOptions = {}): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) {
    return () => {};
  }

  const count = Math.min(80, Math.max(60, options.particleCount ?? 72));
  const durationMs = Math.min(2000, Math.max(1500, options.durationMs ?? 1750));

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  canvas.width = Math.floor(vw * dpr);
  canvas.height = Math.floor(vh * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  ctx.scale(dpr, dpr);
  document.body.appendChild(canvas);

  let originX = vw * 0.5;
  let originY = vh * 0.35;
  if (options.originElement) {
    const rect = options.originElement.getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;
  }

  type Particle = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    angle: number;
    spin: number;
    color: string;
    shape: 'rect' | 'circle';
    drag: number;
  };

  const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
    const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
    const speed = 4.5 + Math.random() * 8.5;
    return {
      x: originX + (Math.random() - 0.5) * 24,
      y: originY + (Math.random() - 0.5) * 16,
      vx: Math.cos(spreadAngle) * speed,
      vy: Math.sin(spreadAngle) * speed - 1.5,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.24,
      color: BRAND_COLORS[idx % BRAND_COLORS.length],
      shape: idx % 4 === 0 ? 'circle' : 'rect',
      drag: 0.985 + Math.random() * 0.008,
    };
  });

  let rafId = 0;
  let startTime: number | null = null;
  let cleaned = false;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (rafId) cancelAnimationFrame(rafId);
    canvas.remove();
  };

  const step = (ts: number) => {
    if (startTime === null) startTime = ts;
    const elapsed = ts - startTime;
    const progress = Math.min(1, elapsed / durationMs);

    ctx.clearRect(0, 0, vw, vh);

    const alpha = progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35);
    ctx.globalAlpha = alpha;

    for (const p of particles) {
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + 0.24;
      p.x += p.vx;
      p.y += p.vy;
      p.angle += p.spin;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.w * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }

    if (progress < 1 && !cleaned) {
      rafId = requestAnimationFrame(step);
    } else {
      cleanup();
    }
  };

  rafId = requestAnimationFrame(step);
  return cleanup;
}
