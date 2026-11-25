import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import lottie from 'lottie-web';
import { SafeImage } from './SafeImage';
import { isFinePointerDesktop, prefersReducedMotion } from './MotionShell';
import { EFFECTS_CONFIG } from '../config/effectsConfig';

/* ---------------------------------------------------------------------------
   Micro-interaction helpers: button ripple, magnetic pull, 3D tilt + spotlight
   --------------------------------------------------------------------------- */
export function triggerButtonRipple(e: React.MouseEvent<HTMLElement>) {
  if (prefersReducedMotion()) return;
  const btn = e.currentTarget;
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const ripple = document.createElement('span');
  ripple.className = 'gmg-ripple-el';
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
  ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
  btn.appendChild(ripple);
  window.setTimeout(() => ripple.remove(), 540);
}

export function handleMagneticMove(e: React.MouseEvent<HTMLElement>) {
  if (!EFFECTS_CONFIG.magneticButtonsAndGrid || prefersReducedMotion() || !isFinePointerDesktop()) {
    return;
  }
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = (e.clientX - rect.left - rect.width / 2) * 0.22;
  const y = (e.clientY - rect.top - rect.height / 2) * 0.22;
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
}

export function handleMagneticLeave(e: React.MouseEvent<HTMLElement>) {
  e.currentTarget.style.transform = 'translate3d(0, 0, 0)';
}

export function handleCardTiltMove(e: React.MouseEvent<HTMLElement>) {
  const card = e.currentTarget;
  const rect = card.getBoundingClientRect();
  const relX = e.clientX - rect.left;
  const relY = e.clientY - rect.top;

  if (EFFECTS_CONFIG.cursorSpotlight) {
    card.style.setProperty('--mx', `${relX}px`);
    card.style.setProperty('--my', `${relY}px`);
    card.style.setProperty('--gx', `${(relX / rect.width) * 100}%`);
    card.style.setProperty('--gy', `${(relY / rect.height) * 100}%`);
  }

  if (!EFFECTS_CONFIG.tiltGlareCards || prefersReducedMotion() || !isFinePointerDesktop()) return;
  const rotateY = ((relX / rect.width) - 0.5) * 7;
  const rotateX = (0.5 - (relY / rect.height)) * 7;
  card.style.transform = `perspective(950px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translate3d(0, -2px, 0)`;
}

export function handleCardTiltLeave(e: React.MouseEvent<HTMLElement>) {
  const card = e.currentTarget;
  card.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
}

/* ---------------------------------------------------------------------------
   Three.js Hero Interactive WebGL Backdrop
   --------------------------------------------------------------------------- */
export function HeroWebGL() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (
      !container ||
      !EFFECTS_CONFIG.threeJsHero ||
      prefersReducedMotion() ||
      !isFinePointerDesktop()
    ) {
      return;
    }

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || 620;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.z = 5.4;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const group = new THREE.Group();
    group.position.set(1.65, 0.15, 0);
    scene.add(group);

    const icoGeo = new THREE.IcosahedronGeometry(1.55, 1);
    const wireGeo = new THREE.WireframeGeometry(icoGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xd6a83e,
      transparent: true,
      opacity: 0.36,
    });
    const wireframe = new THREE.LineSegments(wireGeo, wireMat);
    group.add(wireframe);

    const octGeo = new THREE.OctahedronGeometry(0.95, 0);
    const octWire = new THREE.WireframeGeometry(octGeo);
    const octMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
    });
    const innerMesh = new THREE.LineSegments(octWire, octMat);
    group.add(innerMesh);

    const count = 200;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 11;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4.5;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: 0xf3d48b,
      size: 0.032,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(ptsGeo, ptsMat);
    scene.add(particles);

    let targetMouseX = 0;
    let targetMouseY = 0;
    const onPointerMove = (e: PointerEvent) => {
      targetMouseX = (e.clientX / window.innerWidth - 0.5) * 0.7;
      targetMouseY = (e.clientY / window.innerHeight - 0.5) * 0.5;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width === 0 || rect.height === 0) return;
      width = rect.width;
      height = rect.height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });
    ro.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const renderLoop = () => {
      const t = clock.getElapsedTime();
      wireframe.rotation.y = t * 0.14 + targetMouseX;
      wireframe.rotation.x = t * 0.08 + targetMouseY;
      innerMesh.rotation.y = -t * 0.2;
      innerMesh.rotation.z = t * 0.12;
      particles.rotation.y = t * 0.025 + targetMouseX * 0.25;
      particles.rotation.x = targetMouseY * 0.15;
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      ro.disconnect();
      icoGeo.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      octGeo.dispose();
      octWire.dispose();
      octMat.dispose();
      ptsGeo.dispose();
      ptsMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={hostRef} className="absolute inset-0 pointer-events-none z-10 opacity-85" aria-hidden="true" />;
}

/* ---------------------------------------------------------------------------
   WebGL Fluid Aurora Shader Background (Desktop Capabilities Section)
   --------------------------------------------------------------------------- */
export function WebGLAuroraBg() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (
      !container ||
      !EFFECTS_CONFIG.webglAuroraShader ||
      prefersReducedMotion() ||
      !isFinePointerDesktop()
    ) {
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 640;
    renderer.setPixelRatio(1);
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      u_time: { value: 0 },
      u_res: { value: new THREE.Vector2(width, height) },
    };

    const material = new THREE.ShaderMaterial({
      transparent: true,
      uniforms,
      vertexShader: `
        void main() {
          gl_Position = vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float u_time;
        uniform vec2 u_res;
        void main() {
          vec2 uv = gl_FragCoord.xy / u_res.xy;
          float wave1 = sin(uv.x * 3.1 + u_time * 0.35 + cos(uv.y * 2.4 - u_time * 0.2));
          float wave2 = cos(uv.y * 3.8 - u_time * 0.25 + sin(uv.x * 2.1 + u_time * 0.3));
          float blend = smoothstep(-0.6, 0.9, wave1 * 0.5 + wave2 * 0.5);
          vec3 baseNavy = vec3(0.027, 0.067, 0.118);
          vec3 goldTint = vec3(0.839, 0.659, 0.243);
          vec3 cyanTint = vec3(0.220, 0.741, 0.973);
          vec3 col = mix(baseNavy, mix(cyanTint, goldTint, uv.x), blend * 0.14);
          gl_FragColor = vec4(col, 0.55);
        }
      `,
    });

    const plane = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.Mesh(plane, material);
    scene.add(mesh);

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width === 0 || rect.height === 0) return;
      uniforms.u_res.value.set(rect.width, rect.height);
      renderer.setSize(rect.width, rect.height);
    });
    ro.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      uniforms.u_time.value = clock.getElapsedTime();
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      plane.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={hostRef} className="absolute inset-0 pointer-events-none z-0" aria-hidden="true" />;
}

/* ---------------------------------------------------------------------------
   Scroll-Scrubbed Canvas Sequence (Forward & Backward Container Dispatch)
   --------------------------------------------------------------------------- */
export function ScrollScrubCanvas({ progress }: { progress: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const p = EFFECTS_CONFIG.scrollScrubSequence && !prefersReducedMotion()
      ? Math.max(0, Math.min(1, progress))
      : 0.72;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle nautical grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, h - 12);
      ctx.stroke();
    }

    // Highway corridor spine
    const roadY = h * 0.68;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, roadY);
    ctx.lineTo(w - 28, roadY);
    ctx.stroke();

    // Illuminated traveled progress line
    const truckX = 48 + (w - 136) * p;
    ctx.strokeStyle = '#D6A83E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(28, roadY);
    ctx.lineTo(truckX + 20, roadY);
    ctx.stroke();

    // Terminal milestone nodes
    const nodes = [
      { x: 40, label: 'PORT GATE' },
      { x: w * 0.5, label: 'TRANSIT' },
      { x: w - 42, label: 'POD' },
    ];
    nodes.forEach((n, idx) => {
      const reached = p >= idx * 0.45;
      ctx.beginPath();
      ctx.arc(n.x, roadY, 5, 0, Math.PI * 2);
      ctx.fillStyle = reached ? '#D6A83E' : '#1E3A5F';
      ctx.fill();
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillStyle = reached ? '#F3D48B' : '#94A3B8';
      ctx.textAlign = 'center';
      ctx.fillText(n.label, n.x, roadY + 20);
    });

    // Articulated container silhouette moving forward/backward on scroll scrub
    ctx.save();
    ctx.translate(truckX, roadY - 28);
    // 40ft Container body
    ctx.fillStyle = 'rgba(214, 168, 62, 0.24)';
    ctx.strokeStyle = '#D6A83E';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-34, 0, 56, 20);
    ctx.strokeRect(-34, 0, 56, 20);
    // Container vertical ribs
    for (let rx = -26; rx <= 14; rx += 8) {
      ctx.beginPath();
      ctx.moveTo(rx, 2);
      ctx.lineTo(rx, 18);
      ctx.strokeStyle = 'rgba(243, 212, 139, 0.4)';
      ctx.stroke();
    }
    // Prime mover cab
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(25, 4, 16, 16);
    // Wheels
    ctx.fillStyle = '#E2E8F0';
    [-24, -14, 32].forEach((wx) => {
      ctx.beginPath();
      ctx.arc(wx, 23, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }, [progress]);

  return (
    <canvas
      ref={canvasRef}
      width={460}
      height={116}
      className="w-full h-[104px] rounded-lg bg-[#07111E]/75 border border-white/10"
      aria-label="Scroll-scrubbed container haulage progression graphic"
    />
  );
}

/* ---------------------------------------------------------------------------
   Scroll-Driven SVG Corridor Route Line Drawing
   --------------------------------------------------------------------------- */
export function ScrollSvgCorridorLine({ progress }: { progress: number }) {
  const pathLength = 340;
  const clamped = EFFECTS_CONFIG.scrollSvgLineDraw && !prefersReducedMotion()
    ? Math.max(0.08, Math.min(1, progress))
    : 1;
  const offset = pathLength * (1 - clamped);

  return (
    <svg viewBox="0 0 360 36" className="w-full h-8 overflow-visible" aria-hidden="true">
      <path
        d="M 10 18 C 80 4, 130 32, 185 18 C 240 4, 290 28, 350 18"
        fill="none"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="2"
      />
      <path
        d="M 10 18 C 80 4, 130 32, 185 18 C 240 4, 290 28, 350 18"
        fill="none"
        stroke="url(#gmgRouteGrad)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={pathLength}
        strokeDashoffset={offset}
      />
      <defs>
        <linearGradient id="gmgRouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#D6A83E" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/* ---------------------------------------------------------------------------
   Video Masked Inside Large Headline Text
   --------------------------------------------------------------------------- */
export function VideoMaskedDisplay({
  title = 'GMG UAE',
  videoSrc = '/assets/videos/port-terminal.mp4',
  posterSrc = '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
}: {
  title?: string;
  videoSrc?: string;
  posterSrc?: string;
}) {
  const reduced = prefersReducedMotion() || !EFFECTS_CONFIG.videoMaskedHeadline;

  return (
    <div className="relative overflow-hidden bg-[#07111E] py-8 sm:py-12 border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative h-24 sm:h-36 md:h-44 flex items-center justify-center rounded-xl overflow-hidden bg-[#07111E]">
          {!reduced ? (
            <video
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              poster={posterSrc}
              className="absolute inset-0 w-full h-full object-cover opacity-90"
            >
              <source src={videoSrc} type="video/mp4" />
            </video>
          ) : (
            <SafeImage src={posterSrc} alt={title} className="absolute inset-0 w-full h-full object-cover opacity-50" />
          )}

          {/* Crisp SVG knockout mask revealing moving terminal footage solely inside display typography */}
          <svg
            viewBox="0 0 1200 180"
            preserveAspectRatio="xMidYMid slice"
            className="relative z-10 w-full h-full pointer-events-none select-none"
            aria-label={title}
          >
            <defs>
              <mask id="gmg-text-cutout">
                <rect width="1200" height="180" fill="white" />
                <text
                  x="600"
                  y="132"
                  textAnchor="middle"
                  fill="black"
                  fontFamily="Outfit, sans-serif"
                  fontWeight="800"
                  fontSize="132"
                  letterSpacing="6"
                >
                  {title}
                </text>
              </mask>
            </defs>
            <rect width="1200" height="180" fill="#07111E" mask="url(#gmg-text-cutout)" />
            <text
              x="600"
              y="132"
              textAnchor="middle"
              fill="none"
              stroke="rgba(214, 168, 62, 0.45)"
              strokeWidth="1.5"
              fontFamily="Outfit, sans-serif"
              fontWeight="800"
              fontSize="132"
              letterSpacing="6"
            >
              {title}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Hover-to-Play Video Card (Poster Fallback under Reduced Motion)
   --------------------------------------------------------------------------- */
export function HoverVideoCard({
  videoSrc,
  posterSrc,
  alt,
  className = '',
}: {
  videoSrc: string;
  posterSrc: string;
  alt: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const allowVideo = EFFECTS_CONFIG.hoverVideoCards && !prefersReducedMotion();

  const onEnter = () => {
    if (!allowVideo || !videoRef.current) return;
    videoRef.current.play().catch(() => {});
    setPlaying(true);
  };

  const onLeave = () => {
    if (!videoRef.current) return;
    videoRef.current.pause();
    setPlaying(false);
  };

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <SafeImage
        src={posterSrc}
        alt={alt}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          playing ? 'opacity-0' : 'opacity-100'
        }`}
      />
      {allowVideo && (
        <video
          ref={videoRef}
          muted
          loop
          playsInline
          preload="none"
          poster={posterSrc}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            playing ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <source src={videoSrc} type="video/mp4" />
        </video>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Subtle RGB-Split Chromatic Glitch Hover Image
   --------------------------------------------------------------------------- */
export function GlitchMedia({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  if (!EFFECTS_CONFIG.rgbSplitGlitchHover || prefersReducedMotion()) {
    return <SafeImage src={src} alt={alt} className={className} />;
  }

  return (
    <div className={`gmg-rgb-glitch ${className}`}>
      <SafeImage src={src} alt={alt} className="w-full h-full object-cover" />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="gmg-rgb-glitch-layer gmg-rgb-glitch-r w-full h-full object-cover opacity-0 brightness-110 contrast-125"
      />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="gmg-rgb-glitch-layer gmg-rgb-glitch-b w-full h-full object-cover opacity-0 saturate-150"
      />
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Floating Constellation Particles with Connecting Lines (Testimonials section)
   --------------------------------------------------------------------------- */
export function ConstellationCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !EFFECTS_CONFIG.constellationParticles ||
      prefersReducedMotion() ||
      window.innerWidth < 768
    ) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = (canvas.width = canvas.offsetWidth);
    let h = (canvas.height = canvas.offsetHeight);

    const nodes = Array.from({ length: 34 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: 1.4 + Math.random() * 1.4,
    }));

    const ro = new ResizeObserver(() => {
      w = canvas.width = canvas.offsetWidth;
      h = canvas.height = canvas.offsetHeight;
    });
    ro.observe(canvas);

    let rafId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        a.x += a.vx;
        a.y += a.vy;
        if (a.x < 0 || a.x > w) a.vx *= -1;
        if (a.y < 0 || a.y > h) a.vy *= -1;

        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(214, 168, 62, 0.42)';
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - dist / 135) * 0.18})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />;
}

/* ---------------------------------------------------------------------------
   Ripple Distortion Overlay on Showcase Images
   --------------------------------------------------------------------------- */
export function RippleMedia({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ripplesRef = useRef<Array<{ x: number; y: number; r: number; a: number }>>([]);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startLoop = () => {
    if (rafRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const tick = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ripplesRef.current = ripplesRef.current.filter((rp) => rp.a > 0.02);
      for (const rp of ripplesRef.current) {
        rp.r += 3.2;
        rp.a *= 0.93;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(214, 168, 62, ${rp.a.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(rp.x, rp.y, Math.max(0, rp.r - 12), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(rp.a * 0.6).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (ripplesRef.current.length > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = 0;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const onEnter = (e: React.MouseEvent<HTMLDivElement>) => {
    if (
      !EFFECTS_CONFIG.rippleDistortionMedia ||
      prefersReducedMotion() ||
      !isFinePointerDesktop()
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    ripplesRef.current.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      r: 8,
      a: 0.65,
    });
    startLoop();
  };

  return (
    <div className={`relative overflow-hidden group ${className}`} onMouseEnter={onEnter}>
      <SafeImage
        src={src}
        alt={alt}
        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
      />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Morphing Liquid SVG Shape Accent
   --------------------------------------------------------------------------- */
export function MorphingLiquidBlob({ className = '' }: { className?: string }) {
  if (!EFFECTS_CONFIG.morphingLiquidBlobs) return null;
  return (
    <svg
      viewBox="0 0 260 260"
      className={`gmg-liquid-blob pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gmgBlobGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(214, 168, 62, 0.16)" />
          <stop offset="100%" stopColor="rgba(56, 189, 248, 0.10)" />
        </linearGradient>
      </defs>
      <path
        fill="url(#gmgBlobGrad)"
        d="M57.6,-66.3C73.9,-54.8,85.7,-35.8,88.6,-15.8C91.5,4.2,85.5,25.2,73.1,41.4C60.7,57.6,41.9,69.1,21.5,75.4C1.1,81.7,-20.8,82.8,-40.3,74.9C-59.8,67,-76.8,50.1,-83.1,29.8C-89.4,9.5,-84.9,-14.3,-72.8,-32.5C-60.7,-50.7,-41,-63.3,-21.7,-70.7C-2.4,-78.1,16.5,-80.3,35.2,-76.4C53.9,-72.5,41.3,-77.8,57.6,-66.3Z"
        transform="translate(130 130)"
      />
    </svg>
  );
}

/* ---------------------------------------------------------------------------
   Inline Lottie Vector Dispatch Radar Icon (Zero external CDN fetch)
   --------------------------------------------------------------------------- */
const DISPATCH_LOTTIE_JSON = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 90,
  w: 64,
  h: 64,
  nm: 'DispatchOrbit',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'OuterRing',
      sr: 1,
      ks: {
        o: { a: 0, k: 85 },
        r: { a: 1, k: [{ t: 0, s: [0] }, { t: 90, s: [360] }] },
        p: { a: 0, k: [32, 32, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      shapes: [
        {
          ty: 'el',
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [46, 46] },
          nm: 'Circle',
        },
        {
          ty: 'st',
          c: { a: 0, k: [0.839, 0.659, 0.243, 1] },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 2 },
          lc: 2,
          d: [{ n: 'd', nm: 'dash', v: { a: 0, k: 12 } }, { n: 'g', nm: 'gap', v: { a: 0, k: 8 } }],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'InnerRing',
      sr: 1,
      ks: {
        o: { a: 1, k: [{ t: 0, s: [45] }, { t: 45, s: [100] }, { t: 90, s: [45] }] },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [32, 32, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 1, k: [{ t: 0, s: [82, 82, 100] }, { t: 45, s: [105, 105, 100] }, { t: 90, s: [82, 82, 100] }] },
      },
      shapes: [
        {
          ty: 'el',
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [22, 22] },
          nm: 'InnerCircle',
        },
        {
          ty: 'st',
          c: { a: 0, k: [0.22, 0.741, 0.973, 1] },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 2 },
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
    },
  ],
};

export function LottieDispatchIcon({ className = 'w-11 h-11' }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !EFFECTS_CONFIG.lottieDispatchIcon) return;

    const anim = lottie.loadAnimation({
      container: el,
      renderer: 'svg',
      loop: !prefersReducedMotion(),
      autoplay: !prefersReducedMotion(),
      animationData: JSON.parse(JSON.stringify(DISPATCH_LOTTIE_JSON)),
    });

    return () => {
      anim.destroy();
    };
  }, []);

  return <div ref={hostRef} className={className} aria-hidden="true" />;
}
