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
  const textOffsetPct = `${Math.round(8 + clamped * 68)}%`;

  return (
    <svg viewBox="0 0 360 44" className="w-full h-10 overflow-visible" aria-hidden="true">
      <defs>
        <path
          id="gmgCorridorSpline"
          d="M 10 24 C 80 10, 130 38, 185 24 C 240 10, 290 34, 350 24"
        />
        <linearGradient id="gmgRouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#D6A83E" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <use
        href="#gmgCorridorSpline"
        fill="none"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="2"
      />
      <use
        href="#gmgCorridorSpline"
        fill="none"
        stroke="url(#gmgRouteGrad)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={pathLength}
        strokeDashoffset={offset}
      />
      {EFFECTS_CONFIG.followText && (
        <text
          fill="#F3D48B"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
          letterSpacing="1.6"
          dy="-6"
        >
          <textPath href="#gmgCorridorSpline" startOffset={textOffsetPct}>
            PORT GATE · TRANSIT · POD
          </textPath>
        </text>
      )}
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

/* ---------------------------------------------------------------------------
   Physics-Driven Glass Shatter Animation Engine & Interactive Shatter Media
   --------------------------------------------------------------------------- */
export interface GlassShatterPayload {
  x: number;
  y: number;
  intensity?: 'subtle' | 'medium' | 'dramatic';
  palette?: 'crystal' | 'emerald';
}

interface GlassShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  alpha: number;
  decay: number;
  gravity: number;
  vertices: Array<{ x: number; y: number }>;
  fill: string;
  edge: string;
}

interface CrackSpoke {
  points: Array<{ x: number; y: number }>;
  width: number;
}

interface FractureBurst {
  cx: number;
  cy: number;
  age: number;
  maxCrackAge: number;
  shockRadius: number;
  maxShockRadius: number;
  spokes: CrackSpoke[];
  shards: GlassShard[];
}

export function triggerGlobalGlassShatter(
  clientX?: number,
  clientY?: number,
  options?: { intensity?: 'subtle' | 'medium' | 'dramatic'; palette?: 'crystal' | 'emerald' }
) {
  if (typeof window === 'undefined' || !EFFECTS_CONFIG.glassShatter || prefersReducedMotion()) {
    return;
  }
  const x = typeof clientX === 'number' && clientX > 0 ? clientX : window.innerWidth * 0.5;
  const y = typeof clientY === 'number' && clientY > 0 ? clientY : window.innerHeight * 0.45;
  window.dispatchEvent(
    new CustomEvent<GlassShatterPayload>('gmg:glass-shatter', {
      detail: {
        x,
        y,
        intensity: options?.intensity ?? 'medium',
        palette: options?.palette ?? 'crystal',
      },
    })
  );
}

function createFractureBurst(
  cx: number,
  cy: number,
  intensity: 'subtle' | 'medium' | 'dramatic' = 'medium',
  palette: 'crystal' | 'emerald' = 'crystal'
): FractureBurst {
  const shardCount = intensity === 'dramatic' ? 38 : intensity === 'medium' ? 24 : 16;
  const spokeCount = intensity === 'dramatic' ? 14 : intensity === 'medium' ? 10 : 7;
  const speedScale = intensity === 'dramatic' ? 1.35 : intensity === 'medium' ? 1 : 0.78;

  const fills =
    palette === 'emerald'
      ? [
          'rgba(255, 255, 255, 0.34)',
          'rgba(52, 211, 153, 0.30)',
          'rgba(167, 243, 208, 0.26)',
          'rgba(214, 168, 62, 0.22)',
        ]
      : [
          'rgba(255, 255, 255, 0.36)',
          'rgba(56, 189, 248, 0.26)',
          'rgba(214, 168, 62, 0.22)',
          'rgba(226, 232, 240, 0.28)',
        ];

  const spokes: CrackSpoke[] = [];
  for (let i = 0; i < spokeCount; i += 1) {
    const baseAngle = (Math.PI * 2 * i) / spokeCount + (Math.random() - 0.5) * 0.35;
    const len = (55 + Math.random() * 110) * speedScale;
    const segs = 4;
    const pts: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
    for (let s = 1; s <= segs; s += 1) {
      const dist = (len * s) / segs;
      const jitterAngle = baseAngle + (Math.random() - 0.5) * 0.24;
      pts.push({
        x: cx + Math.cos(jitterAngle) * dist,
        y: cy + Math.sin(jitterAngle) * dist,
      });
    }
    spokes.push({ points: pts, width: 0.7 + Math.random() * 0.9 });
  }

  const shards: GlassShard[] = [];
  for (let i = 0; i < shardCount; i += 1) {
    const angle = (Math.PI * 2 * i) / shardCount + (Math.random() - 0.5) * 0.45;
    const radialOffset = 4 + Math.random() * 24;
    const speed = (3.2 + Math.random() * 7.8) * speedScale;
    const size = (8 + Math.random() * 16) * (intensity === 'dramatic' ? 1.15 : 0.95);
    const vertCount = Math.random() > 0.45 ? 3 : 4;
    const vertices: Array<{ x: number; y: number }> = [];
    for (let v = 0; v < vertCount; v += 1) {
      const va = (Math.PI * 2 * v) / vertCount + (Math.random() - 0.5) * 0.55;
      const vr = size * (0.55 + Math.random() * 0.75);
      vertices.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
    }

    shards.push({
      x: cx + Math.cos(angle) * radialOffset,
      y: cy + Math.sin(angle) * radialOffset,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (1.2 + Math.random() * 2.2),
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.22,
      tilt: Math.random() * Math.PI,
      vTilt: (Math.random() - 0.5) * 0.16,
      alpha: 0.95,
      decay: 0.016 + Math.random() * 0.012,
      gravity: 0.26 + Math.random() * 0.12,
      vertices,
      fill: fills[i % fills.length],
      edge:
        palette === 'emerald'
          ? 'rgba(209, 250, 229, 0.85)'
          : 'rgba(255, 255, 255, 0.82)',
    });
  }

  return {
    cx,
    cy,
    age: 0,
    maxCrackAge: 22,
    shockRadius: 6,
    maxShockRadius: 115 * speedScale,
    spokes,
    shards,
  };
}

function stepAndDrawBursts(
  ctx: CanvasRenderingContext2D,
  bursts: FractureBurst[],
  width: number,
  height: number
): FractureBurst[] {
  ctx.clearRect(0, 0, width, height);
  const alive: FractureBurst[] = [];

  for (const burst of bursts) {
    burst.age += 1;

    // 1. Expanding crystalline shockwave & spiderweb hairline fractures
    if (burst.age <= burst.maxCrackAge) {
      const crackAlpha = Math.max(0, 1 - burst.age / burst.maxCrackAge);
      burst.shockRadius += (burst.maxShockRadius - burst.shockRadius) * 0.24;

      ctx.save();
      ctx.beginPath();
      ctx.arc(burst.cx, burst.cy, burst.shockRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(crackAlpha * 0.55).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      for (const spoke of burst.spokes) {
        ctx.beginPath();
        spoke.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = `rgba(241, 245, 249, ${(crackAlpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = spoke.width;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Tumbling faceted glass shards with specular bevels
    const activeShards: GlassShard[] = [];
    for (const shard of burst.shards) {
      shard.vx *= 0.985;
      shard.vy = shard.vy * 0.985 + shard.gravity;
      shard.x += shard.vx;
      shard.y += shard.vy;
      shard.rot += shard.vRot;
      shard.tilt += shard.vTilt;
      shard.alpha -= shard.decay;

      if (shard.alpha <= 0.02) continue;
      activeShards.push(shard);

      const scaleY = 0.35 + 0.65 * Math.abs(Math.cos(shard.tilt));
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, shard.alpha));
      ctx.translate(shard.x, shard.y);
      ctx.rotate(shard.rot);
      ctx.scale(1, scaleY);

      ctx.beginPath();
      shard.vertices.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();

      ctx.fillStyle = shard.fill;
      ctx.fill();
      ctx.strokeStyle = shard.edge;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Internal specular sheen diagonal across shard facet
      if (shard.vertices.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(shard.vertices[0].x * 0.65, shard.vertices[0].y * 0.65);
        ctx.lineTo(shard.vertices[2].x * 0.65, shard.vertices[2].y * 0.65);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

      ctx.restore();
    }

    burst.shards = activeShards;
    if (burst.shards.length > 0 || burst.age <= burst.maxCrackAge) {
      alive.push(burst);
    }
  }

  return alive;
}

export function GlassShatterOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const burstsRef = useRef<FractureBurst[]>([]);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!EFFECTS_CONFIG.glassShatter || prefersReducedMotion()) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncCanvasSize();

    const tick = () => {
      burstsRef.current = stepAndDrawBursts(
        ctx,
        burstsRef.current,
        window.innerWidth,
        window.innerHeight
      );
      if (burstsRef.current.length > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        rafRef.current = 0;
      }
    };

    const onShatter = (e: Event) => {
      const detail = (e as CustomEvent<GlassShatterPayload>).detail;
      if (!detail) return;
      burstsRef.current.push(
        createFractureBurst(detail.x, detail.y, detail.intensity, detail.palette)
      );
      if (!rafRef.current) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener('resize', syncCanvasSize);
    window.addEventListener('gmg:glass-shatter', onShatter);

    return () => {
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('gmg:glass-shatter', onShatter);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  if (!EFFECTS_CONFIG.glassShatter || prefersReducedMotion()) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-[160]"
    />
  );
}

/* ---------------------------------------------------------------------------
   Interactive Frosted Glass Pane Media Card (Shatters on Hover / Click)
   --------------------------------------------------------------------------- */
export function ShatterGlassMedia({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const burstsRef = useRef<FractureBurst[]>([]);
  const rafRef = useRef<number>(0);
  const [shattered, setShattered] = useState(false);

  const allowShatter = EFFECTS_CONFIG.glassShatter && !prefersReducedMotion();

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const triggerLocalBurst = (relX: number, relY: number) => {
    if (!allowShatter) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.width = Math.max(1, canvas.offsetWidth);
    canvas.height = Math.max(1, canvas.offsetHeight);

    burstsRef.current.push(createFractureBurst(relX, relY, 'medium', 'crystal'));

    if (!rafRef.current) {
      const tick = () => {
        burstsRef.current = stepAndDrawBursts(
          ctx,
          burstsRef.current,
          canvas.width,
          canvas.height
        );
        if (burstsRef.current.length > 0) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          rafRef.current = 0;
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    }
  };

  const handleInteraction = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!allowShatter) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setShattered(true);
    triggerLocalBurst(e.clientX - rect.left, e.clientY - rect.top);
  };

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      onMouseEnter={handleInteraction}
      onClick={handleInteraction}
      onMouseLeave={() => setShattered(false)}
    >
      <SafeImage
        src={src}
        alt={alt}
        className={`w-full h-full object-cover transition-transform duration-500 ease-out ${
          shattered ? 'scale-[1.06]' : 'scale-100'
        }`}
      />

      {/* Frosted Glass Pane Layer that fractures away on hover/click */}
      {allowShatter && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 transition-all duration-300 ${
            shattered
              ? 'opacity-0 backdrop-blur-0 scale-105'
              : 'opacity-100 backdrop-blur-[2px] bg-gradient-to-br from-white/[0.10] via-sky-200/[0.04] to-transparent'
          }`}
        >
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />
        </div>
      )}

      {/* Local Glass Fracture Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
      />
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Pour Scroll Stream (Global Scroll-Velocity Liquid Pour Spine & Droplets)
   --------------------------------------------------------------------------- */
interface PourDrop {
  x: number;
  y: number;
  vy: number;
  r: number;
  alpha: number;
  color: string;
}

export function PourScrollStream() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const dropletTipRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!EFFECTS_CONFIG.pourScroll || prefersReducedMotion()) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') || null;
    const drops: PourDrop[] = [];
    let lastScrollY = window.scrollY;
    let currentRatio = 0;
    let velocityStretch = 0;
    let rafId = 0;

    const syncCanvas = () => {
      if (!canvas || !trackRef.current) return;
      canvas.width = 24;
      canvas.height = Math.max(120, trackRef.current.clientHeight);
    };
    syncCanvas();

    const step = () => {
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const targetRatio = Math.min(1, Math.max(0.02, window.scrollY / scrollable));
      const deltaY = window.scrollY - lastScrollY;
      lastScrollY = window.scrollY;

      currentRatio += (targetRatio - currentRatio) * 0.22;
      const targetStretch = Math.min(1.65, Math.abs(deltaY) * 0.04);
      velocityStretch += (targetStretch - velocityStretch) * 0.25;

      const trackHeight = trackRef.current?.clientHeight || 320;
      const fillHeightPx = currentRatio * trackHeight;

      if (streamRef.current) {
        streamRef.current.style.transform = `scaleY(${currentRatio.toFixed(4)})`;
      }
      if (dropletTipRef.current) {
        const stretchY = (1 + velocityStretch * 0.55).toFixed(3);
        dropletTipRef.current.style.transform = `translate3d(0, ${fillHeightPx.toFixed(
          1
        )}px, 0) scaleY(${stretchY})`;
      }

      if (Math.abs(deltaY) > 6 && drops.length < 18 && canvas) {
        drops.push({
          x: 12 + (Math.random() - 0.5) * 4,
          y: Math.min(canvas.height - 8, fillHeightPx),
          vy: (deltaY > 0 ? 1.8 : -0.8) + Math.random() * 1.4,
          r: 1.3 + Math.random() * 1.5,
          alpha: 0.85,
          color: Math.random() > 0.35 ? '214, 168, 62' : '56, 189, 248',
        });
      }

      if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = drops.length - 1; i >= 0; i -= 1) {
          const d = drops[i];
          d.vy += 0.14;
          d.y += d.vy;
          d.alpha -= 0.028;
          if (d.alpha <= 0.02 || d.y > canvas.height) {
            drops.splice(i, 1);
            continue;
          }
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${d.color}, ${d.alpha.toFixed(2)})`;
          ctx.fill();
        }
      }

      const needsMoreFrames =
        Math.abs(targetRatio - currentRatio) > 0.001 ||
        velocityStretch > 0.02 ||
        drops.length > 0;

      if (needsMoreFrames) {
        rafId = window.requestAnimationFrame(step);
      } else {
        rafId = 0;
      }
    };

    const kick = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', syncCanvas, { passive: true });
    kick();

    return () => {
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', syncCanvas);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  if (!EFFECTS_CONFIG.pourScroll || prefersReducedMotion()) return null;

  return (
    <div
      aria-hidden="true"
      className="hidden xl:flex fixed right-3 top-24 bottom-12 w-6 pointer-events-none z-40 flex-col items-center"
    >
      <div
        ref={trackRef}
        className="relative w-full h-full flex justify-center"
      >
        {/* Subtle Glass Vessel Track */}
        <div className="w-[3px] h-full rounded-full bg-slate-400/15 backdrop-blur-xs overflow-hidden">
          <div
            ref={streamRef}
            className="w-full h-full origin-top rounded-full bg-gradient-to-b from-[#D6A83E] via-[#F3D48B] to-[#38BDF8]"
            style={{ transform: 'scaleY(0.02)' }}
          />
        </div>

        {/* Elastic Liquid Meniscus Droplet Tip */}
        <div
          ref={dropletTipRef}
          className="absolute -top-1.5 w-2.5 h-3.5 rounded-full bg-gradient-to-b from-[#F3D48B] to-[#38BDF8] shadow-[0_0_12px_rgba(214,168,62,0.75)] origin-top"
          style={{ transform: 'translate3d(0, 6px, 0)' }}
        />

        {/* Scroll-Velocity Falling Micro-Droplets */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-6 h-full pointer-events-none"
        />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Pour Scroll Section Transition (Liquid Stream Pouring Into Wave Pool)
   --------------------------------------------------------------------------- */
export function PourScrollWaveTransition({
  topBg = '#07111E',
  bottomBg = '#F2F5F8',
  accentColor = '#D6A83E',
}: {
  topBg?: string;
  bottomBg?: string;
  accentColor?: string;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [pourProgress, setPourProgress] = useState<number>(0.45);

  useEffect(() => {
    if (!EFFECTS_CONFIG.pourScroll || prefersReducedMotion()) {
      setPourProgress(1);
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const raw = (vh - rect.top) / (vh * 0.72 + rect.height);
      const clamped = Math.max(0.08, Math.min(1, raw));
      setPourProgress(clamped);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  if (!EFFECTS_CONFIG.pourScroll) return null;

  const streamScale = Math.min(1, pourProgress * 1.25);
  const waveLift = (1 - pourProgress) * 18;

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="relative w-full h-16 sm:h-24 overflow-hidden select-none pointer-events-none"
      style={{ backgroundColor: topBg }}
    >
      {/* Vertical Liquid Pour Column */}
      <div
        className="absolute left-1/2 -translate-x-1/2 top-0 w-3 sm:w-4 h-full origin-top rounded-b-full opacity-85"
        style={{
          background: `linear-gradient(180deg, ${accentColor} 0%, #F3D48B 60%, #38BDF8 100%)`,
          transform: `scaleY(${streamScale.toFixed(3)})`,
          boxShadow: `0 0 22px ${accentColor}88`,
        }}
      />

      {/* Double Animated Meniscus Liquid Wave */}
      <div
        className="absolute inset-x-0 bottom-0 h-14 sm:h-20"
        style={{
          transform: `translate3d(0, ${waveLift.toFixed(1)}px, 0)`,
          transition: 'transform 120ms ease-out',
        }}
      >
        {/* Back Translucent Gold/Cyan Wave */}
        <svg
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          className="gmg-pour-wave-path-slow absolute bottom-0 left-0 w-[200%] h-full opacity-55"
        >
          <path
            d="M0,44 C180,10 360,72 540,40 C720,8 900,72 1080,40 C1260,10 1350,55 1440,44 L1440,80 L0,80 Z"
            fill={accentColor}
            fillOpacity="0.28"
          />
        </svg>

        {/* Front Solid Destination Surface Wave */}
        <svg
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          className="gmg-pour-wave-path absolute bottom-0 left-0 w-[200%] h-full"
        >
          <path
            d="M0,36 C160,68 320,12 480,38 C640,64 800,12 960,38 C1120,64 1280,18 1440,36 L1440,80 L0,80 Z"
            fill={bottomBg}
          />
        </svg>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Pointer-Following Kinetic Headline Characters (Desktop Fine-Pointer)
   --------------------------------------------------------------------------- */
export function PointerFollowText({
  text,
  className = '',
  accentColor = '#F3D48B',
}: {
  text: string;
  className?: string;
  accentColor?: string;
}) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const charRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [active, setActive] = useState(false);

  const allowFollow =
    EFFECTS_CONFIG.followText && !prefersReducedMotion() && typeof window !== 'undefined';

  const onMouseMove = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (!allowFollow || !isFinePointerDesktop()) return;
    if (!active) setActive(true);
    const radius = 115;

    charRefs.current.forEach((span) => {
      if (!span) return;
      const rect = span.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);

      if (dist < radius) {
        const pull = (1 - dist / radius) * 0.28;
        const tx = Math.max(-7, Math.min(7, dx * pull));
        const ty = Math.max(-6, Math.min(6, dy * pull));
        const scale = 1 + (1 - dist / radius) * 0.08;
        span.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        span.style.color = dist < 56 ? accentColor : '';
      } else {
        span.style.transform = 'translate3d(0, 0, 0) scale(1)';
        span.style.color = '';
      }
    });
  };

  const onMouseLeave = () => {
    setActive(false);
    charRefs.current.forEach((span) => {
      if (!span) return;
      span.style.transform = 'translate3d(0, 0, 0) scale(1)';
      span.style.color = '';
    });
  };

  if (!allowFollow) {
    return <span className={className}>{text}</span>;
  }

  let charCounter = 0;
  const words = text.split(' ');

  return (
    <span
      ref={containerRef}
      aria-label={text}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className={`inline ${className}`}
    >
      {words.map((word, wIdx) => (
        <span
          key={`${word}-${wIdx}`}
          className={`inline-block whitespace-nowrap ${wIdx < words.length - 1 ? 'mr-[0.26em]' : ''}`}
          aria-hidden="true"
        >
          {word.split('').map((ch, cIdx) => {
            const idx = charCounter;
            charCounter += 1;
            return (
              <span
                key={`${wIdx}-${cIdx}`}
                ref={(el) => {
                  charRefs.current[idx] = el;
                }}
                className="gmg-follow-char"
              >
                {ch}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

/* ---------------------------------------------------------------------------
   Scroll-Following Dual Kinetic Text Lanes (Follows Vertical Scroll Direction)
   --------------------------------------------------------------------------- */
export function ScrollFollowTextBand() {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const topLaneRef = useRef<HTMLDivElement | null>(null);
  const bottomLaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!EFFECTS_CONFIG.followText || prefersReducedMotion()) return;

    let currentTopX = 0;
    let currentBottomX = 0;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const section = sectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const progress = Math.max(-0.5, Math.min(1.5, (vh - rect.top) / (vh + rect.height)));

      const targetTopX = (progress - 0.5) * -140;
      const targetBottomX = (progress - 0.5) * 140;

      currentTopX += (targetTopX - currentTopX) * 0.2;
      currentBottomX += (targetBottomX - currentBottomX) * 0.2;

      if (topLaneRef.current) {
        topLaneRef.current.style.transform = `translate3d(${currentTopX.toFixed(1)}px, 0, 0)`;
      }
      if (bottomLaneRef.current) {
        bottomLaneRef.current.style.transform = `translate3d(${currentBottomX.toFixed(1)}px, 0, 0)`;
      }

      if (
        Math.abs(targetTopX - currentTopX) > 0.3 ||
        Math.abs(targetBottomX - currentBottomX) > 0.3
      ) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  if (!EFFECTS_CONFIG.followText) return null;

  const laneOne = [
    'JEBEL ALI PORT',
    'KHALIFA PORT KIZAD',
    'MUSSAFAH ICAD',
    'DUBAI INDUSTRIAL CITY',
    'FUJAIRAH TERMINALS',
  ];
  const laneTwo = [
    '20FT SKELETAL CHASSIS',
    '40FT HIGH-CUBE HAULAGE',
    'HEAVY FLATBED CARGO',
    'PORT-TO-WAREHOUSE DISPATCH',
    'PHOTOGRAPHIC POD',
  ];

  return (
    <section
      ref={sectionRef}
      aria-label="UAE Freight Corridors"
      className="bg-[#07111E] border-y border-white/10 py-6 overflow-hidden select-none"
    >
      <div className="space-y-2.5">
        <div
          ref={topLaneRef}
          className="flex items-center justify-center gap-6 whitespace-nowrap will-change-transform"
        >
          {[...laneOne, ...laneOne].map((item, i) => (
            <span key={`top-${i}`} className="inline-flex items-center gap-6">
              <span className="font-display font-bold text-base sm:text-xl tracking-wide text-white">
                {item}
              </span>
              <span className="text-[#D6A83E] text-sm" aria-hidden="true">
                ·
              </span>
            </span>
          ))}
        </div>

        <div
          ref={bottomLaneRef}
          className="flex items-center justify-center gap-6 whitespace-nowrap will-change-transform"
        >
          {[...laneTwo, ...laneTwo].map((item, i) => (
            <span key={`bot-${i}`} className="inline-flex items-center gap-6">
              <span className="font-mono font-semibold text-xs sm:text-sm tracking-widest text-[#F3D48B]">
                {item}
              </span>
              <span className="text-[#38BDF8] text-xs" aria-hidden="true">
                /
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
