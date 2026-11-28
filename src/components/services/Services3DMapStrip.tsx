import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Layers } from 'lucide-react';
import { SERVICES_MAP_PINS, type ServiceMapPin } from '../../config/servicesConfig';

export interface Services3DMapStripProps {
  selectedPinId: string | null;
  onSelectPin: (pin: ServiceMapPin | null) => void;
  isRtl?: boolean;
}

const _arcVec = new THREE.Vector3();
const _pinProjVec = new THREE.Vector3();

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof document === 'undefined') return { supported: false, isSoftwareGl: true };
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      supported: true,
      isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

const ROUTE_CURVES = [
  { from: [-2.9, 0.72], to: [-1.15, -0.2] },
  { from: [-1.15, -0.2], to: [-0.15, -0.95] },
  { from: [-1.15, -0.2], to: [1.48, -0.78] },
  { from: [-1.15, -0.2], to: [2.35, 0.55] },
  { from: [2.35, 0.55], to: [3.35, 1.45] },
];

function createLandShape(pts: Array<[number, number]>): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    s.lineTo(pts[i][0], pts[i][1]);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function ServicesMap2DFallback({
  selectedPinId,
  onSelectPin,
  isRtl = false,
}: Services3DMapStripProps) {
  return (
    <div className="rounded-xl border border-white/15 bg-[#07111E] text-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
          {isRtl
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

function MapStripScene({
  selectedPinId,
  onSelectPin,
  reducedMotion,
  isSoftwareGl,
  pinBtnRefs,
}: {
  selectedPinId: string | null;
  onSelectPin: (pin: ServiceMapPin | null) => void;
  reducedMotion: boolean;
  isSoftwareGl: boolean;
  pinBtnRefs: React.MutableRefObject<Record<string, HTMLButtonElement | null>>;
}) {
  const pulseMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const pinAnchorRefs = useRef<Record<string, THREE.Group | null>>({});

  const uaeGeo = useMemo(
    () =>
      createLandShape([
        [-4.2, 1.35],
        [-2.8, 1.45],
        [-1.4, 0.7],
        [-0.35, -0.35],
        [1.15, -1.75],
        [1.92, -1.2],
        [1.82, -0.2],
        [0.45, -0.45],
        [-1.35, 0.05],
        [-3.95, 0.7],
      ]),
    []
  );

  const omanGeo = useMemo(
    () =>
      createLandShape([
        [0.65, 0.45],
        [2.25, 0.12],
        [3.95, 1.15],
        [3.85, 2.25],
        [2.1, 2.15],
        [0.85, 1.4],
      ]),
    []
  );

  const routeData = useMemo(() => {
    return ROUTE_CURVES.map((rc) => {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(rc.from[0], 0.25, rc.from[1]),
        new THREE.Vector3(
          (rc.from[0] + rc.to[0]) / 2,
          0.62,
          (rc.from[1] + rc.to[1]) / 2
        ),
        new THREE.Vector3(rc.to[0], 0.25, rc.to[1])
      );
      const geo = new THREE.TubeGeometry(curve, 24, 0.032, 8, false);
      return { curve, geo };
    });
  }, []);

  useEffect(() => {
    return () => {
      uaeGeo.dispose();
      omanGeo.dispose();
      routeData.forEach((r) => r.geo.dispose());
    };
  }, [uaeGeo, omanGeo, routeData]);

  useFrame((state) => {
    if (!reducedMotion) {
      const t = state.clock.elapsedTime;
      routeData.forEach((r, idx) => {
        const m = pulseMeshRefs.current[idx];
        if (!m) return;
        const u = (t * 0.28 + idx * 0.22) % 1;
        r.curve.getPoint(u, _arcVec);
        m.position.copy(_arcVec);
      });
    }

    // Project 3D port pin positions directly onto sibling DOM overlay buttons
    const { width, height } = state.size;
    SERVICES_MAP_PINS.forEach((pin) => {
      const anchor = pinAnchorRefs.current[pin.id];
      const btn = pinBtnRefs.current[pin.id];
      if (!anchor || !btn) return;
      anchor.getWorldPosition(_pinProjVec);
      _pinProjVec.project(state.camera);
      if (_pinProjVec.z > 1) {
        btn.style.opacity = '0';
        btn.style.pointerEvents = 'none';
      } else {
        const sx = ((_pinProjVec.x + 1) / 2) * width;
        const sy = ((-_pinProjVec.y + 1) / 2) * height;
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
        btn.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
      }
    });
  });

  return (
    <>
      <color attach="background" args={['#07111E']} />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2}
          position={[0, 6, 2]}
          scale={[10, 4, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          color="#FFFFFF"
        />
      </Environment>

      <hemisphereLight args={['#BAE6FD', '#0F172A', 1.0]} />
      <directionalLight position={[-4, 7, 5]} intensity={1.7} color="#FFF3D6" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[28, 18]} />
        <meshStandardMaterial color="#0A192D" roughness={0.85} metalness={0.1} />
      </mesh>

      <mesh geometry={uaeGeo} position={[0, 0.22, 0]}>
        <meshStandardMaterial color="#193555" roughness={0.62} metalness={0.18} />
      </mesh>
      <mesh geometry={omanGeo} position={[0, 0.22, 0]}>
        <meshStandardMaterial color="#152E4A" roughness={0.65} metalness={0.18} />
      </mesh>

      {routeData.map((r, idx) => (
        <group key={idx}>
          <mesh geometry={r.geo}>
            <meshStandardMaterial
              color="#D6A83E"
              emissive="#D6A83E"
              emissiveIntensity={0.45}
              roughness={0.3}
              metalness={0.6}
            />
          </mesh>
          <mesh
            ref={(el) => {
              pulseMeshRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[0.075, 10, 10]} />
            <meshBasicMaterial color="#FEF08A" />
          </mesh>
        </group>
      ))}

      {SERVICES_MAP_PINS.map((pin) => {
        const isActive = selectedPinId === pin.id;
        return (
          <group key={pin.id} position={[pin.x, 0.26, pin.z]}>
            <mesh
              position={[0, 0.14, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin(isActive ? null : pin);
              }}
            >
              <cylinderGeometry args={[0.06, 0.1, 0.28, 12]} />
              <meshStandardMaterial
                color={isActive ? '#FEF08A' : '#D6A83E'}
                emissive="#D6A83E"
                emissiveIntensity={isActive ? 0.9 : 0.35}
                roughness={0.25}
                metalness={0.8}
              />
            </mesh>
            <group
              ref={(el) => {
                pinAnchorRefs.current[pin.id] = el;
              }}
              position={[0, 0.36, 0]}
            />
          </group>
        );
      })}

      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom={false}
        enableDamping={!isSoftwareGl}
        minPolarAngle={0.55}
        maxPolarAngle={1.15}
      />
    </>
  );
}

/** Interactive 3D Map Strip of UAE & Northern Oman Ports */
export function Services3DMapStrip({
  selectedPinId,
  onSelectPin,
  isRtl = false,
}: Services3DMapStripProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const pinBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [inView, setInView] = useState(true);
  const [force2D, setForce2D] = useState(false);

  const webglProbe = useMemo(() => detectSoftwareWebGL(), []);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!webglProbe.supported || force2D) {
    return (
      <div className="space-y-2">
        <ServicesMap2DFallback
          selectedPinId={selectedPinId}
          onSelectPin={onSelectPin}
          isRtl={isRtl}
        />
        {webglProbe.supported && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setForce2D(false)}
              className="min-h-[38px] px-3 py-1 text-xs font-semibold rounded border border-slate-300 text-[#10243A] bg-white cursor-pointer"
            >
              {isRtl ? 'عرض الخريطة ثلاثية الأبعاد' : 'Switch to 3D Map Strip'}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className="relative w-full h-[260px] sm:h-[300px] rounded-xl overflow-hidden border border-white/15 bg-[#07111E]"
    >
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div className="w-full h-full">
        <Canvas
          frameloop={inView ? 'always' : 'demand'}
          dpr={webglProbe.isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0.1, 4.3, 5.2], fov: 38, near: 0.1, far: 50 }}
          gl={{
            antialias: !webglProbe.isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
          }}
          aria-label={
            isRtl
              ? 'خريطة ثلاثية الأبعاد لموانئ الإمارات وشمال عُمان'
              : '3D map strip of UAE and Northern Oman ports and container routes'
          }
        >
          <MapStripScene
            selectedPinId={selectedPinId}
            onSelectPin={onSelectPin}
            reducedMotion={reducedMotion}
            isSoftwareGl={webglProbe.isSoftwareGl}
            pinBtnRefs={pinBtnRefs}
          />
        </Canvas>
      </div>

      {/* Sibling Projected Pin Labels Overlay (React 19 safe, zero nested createRoot) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {SERVICES_MAP_PINS.map((pin) => {
          const isActive = selectedPinId === pin.id;
          return (
            <button
              key={pin.id}
              ref={(el) => {
                pinBtnRefs.current[pin.id] = el;
              }}
              type="button"
              onClick={() => onSelectPin(isActive ? null : pin)}
              style={{ opacity: 0 }}
              className={`absolute top-0 left-0 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap border shadow cursor-pointer transition-colors ${
                isActive
                  ? 'bg-[#D6A83E] text-[#07111E] border-white'
                  : 'bg-[#07111E]/95 text-white border-[#D6A83E]/60 hover:border-white'
              }`}
            >
              {isRtl ? pin.labelAr : pin.labelEn}
            </button>
          );
        })}
      </div>

      <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-center gap-2">
        {selectedPinId && (
          <button
            type="button"
            onClick={() => onSelectPin(null)}
            className="min-h-[34px] px-3 py-1 rounded bg-[#D6A83E] text-[#07111E] text-xs font-semibold cursor-pointer"
          >
            {isRtl ? 'إلغاء تحديد الميناء' : 'Clear Port Filter'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setForce2D(true)}
          className="min-h-[34px] px-2.5 py-1 rounded bg-[#0B192B]/95 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer hover:border-[#D6A83E]"
        >
          <Layers className="w-3 h-3" />
          <span>2D</span>
        </button>
      </div>
    </div>
  );
}
