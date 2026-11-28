import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
} from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  Layers,
  Maximize2,
  X,
} from 'lucide-react';
import {
  FLEET_HOTSPOTS,
  type TruckHighlightTarget,
  type TruckHotspotId,
} from '../../config/fleetConfig';

export type FleetCameraView = 'iso' | 'front' | 'side' | 'rear' | 'top';

export interface FleetTruck3DProps {
  /** Optional external initial/controlled container size; internal containerSize state always handles scale/slide */
  selectedSize?: '20ft' | '40ft';
  onChangeSize?: (size: '20ft' | '40ft') => void;
  exploded?: boolean;
  onToggleExploded?: (next: boolean) => void;
  cameraView?: FleetCameraView;
  onChangeCameraView?: (view: FleetCameraView) => void;
  highlightedPart?: TruckHighlightTarget | null;
  isRtl?: boolean;
}

const _camTargetPos = new THREE.Vector3();
const _lookTargetPos = new THREE.Vector3();
const _projVec = new THREE.Vector3();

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

function createFleetContainerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#14304E';
    ctx.fillRect(0, 0, 512, 256);

    for (let x = 0; x < 512; x += 16) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x, 14, 5, 228);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 6, 14, 5, 228);
    }

    ctx.fillStyle = '#0D2136';
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillRect(0, 240, 512, 16);

    ctx.fillStyle = '#D6A83E';
    ctx.fillRect(28, 86, 456, 5);
    ctx.font = 'bold 34px Outfit, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('GMG TRANSPORT', 34, 132);
    ctx.font = 'bold 19px monospace';
    ctx.fillStyle = '#F3D48B';
    ctx.fillText('HEAVY FLEET · 20FT / 40FT', 34, 164);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

/** Accessible 2D SVG Fallback Truck (WebGL disabled, reduced motion, or user toggle) */
export function FleetTruck2DFallback({
  selectedSize = '40ft',
  onChangeSize,
  exploded = false,
  onToggleExploded,
  isRtl = false,
}: {
  selectedSize?: '20ft' | '40ft';
  onChangeSize?: (size: '20ft' | '40ft') => void;
  exploded?: boolean;
  onToggleExploded?: (next: boolean) => void;
  isRtl?: boolean;
}) {
  const [activeHotspot, setActiveHotspot] = useState<TruckHotspotId>('cab');
  const [doorsOpen, setDoorsOpen] = useState(false);
  const is40 = selectedSize === '40ft';
  const spot = FLEET_HOTSPOTS.find((h) => h.id === activeHotspot) || FLEET_HOTSPOTS[0];

  return (
    <div className="w-full rounded-xl border border-white/15 bg-[#07111E] text-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
            {isRtl ? 'نموذج الأسطول التفاعلي' : 'Interactive Fleet Model (2D View)'}
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {isRtl ? spot.titleAr : spot.titleEn}: {isRtl ? spot.specAr : spot.specEn}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['20ft', '40ft'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onChangeSize?.(sz)}
              className={`min-h-[38px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                selectedSize === sz ? 'bg-[#D6A83E] text-[#07111E]' : 'bg-[#10243A] text-white'
              }`}
            >
              {sz.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onToggleExploded?.(!exploded)}
            className="min-h-[38px] px-3 py-1 rounded-md text-xs font-semibold bg-[#10243A] border border-white/15 cursor-pointer"
          >
            {exploded ? (isRtl ? 'تجميع' : 'Assemble') : isRtl ? 'تفكيك' : 'Explode'}
          </button>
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
        viewBox="0 0 640 220"
        className={`w-full h-48 ${isRtl ? '-scale-x-100' : ''}`}
        role="img"
        aria-label={isRtl ? 'نموذج شاحنة حاويات 20 و40 قدم' : '20ft and 40ft container truck diagram'}
      >
        <line x1="20" y1="184" x2="620" y2="184" stroke="#1E3A5F" strokeWidth="3" />
        <g transform={`translate(${exploded ? -22 : 0}, 0)`}>
          <path d="M 48 158 L 48 92 Q 48 74 68 70 L 122 70 L 122 158 Z" fill="#E2E8F0" />
          <rect x="56" y="82" width="44" height="28" rx="4" fill="#10243A" />
          <rect x="44" y="136" width="12" height="10" rx="2" fill="#FDE047" />
          <circle cx="80" cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
          <circle cx="136" cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
        </g>

        <g transform={`translate(0, ${exploded ? 10 : 0})`}>
          <rect x="130" y="148" width={is40 ? 410 : 252} height="11" rx="2" fill="#334155" />
          <circle cx={is40 ? 462 : 322} cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
          <circle cx={is40 ? 498 : 358} cy="168" r="15" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
        </g>

        <g transform={`translate(0, ${exploded ? -26 : 0})`}>
          <rect
            x="138"
            y="62"
            width={is40 ? 396 : 236}
            height="84"
            rx="4"
            fill="#14304E"
            stroke="#D6A83E"
            strokeWidth="2.5"
          />
          <text x="160" y="110" fill="#F3D48B" fontSize="16" fontWeight="700">
            GMG {selectedSize.toUpperCase()} {doorsOpen ? '· DOORS OPEN' : ''}
          </text>
        </g>
      </svg>

      <div className="flex flex-wrap gap-2">
        {FLEET_HOTSPOTS.map((hs) => (
          <button
            key={hs.id}
            type="button"
            onClick={() => setActiveHotspot(hs.id)}
            className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
              activeHotspot === hs.id
                ? 'bg-[#D6A83E] text-[#07111E]'
                : 'bg-[#10243A] text-slate-200 border border-white/15'
            }`}
          >
            {isRtl ? hs.titleAr : hs.titleEn}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   R3F SUB-COMPONENTS (Low-Poly Wheel & Scene Content)
   ============================================================================ */

function LowPolyWheel({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.35, 0.35, 0.24, 14]} />
        <meshStandardMaterial color="#111827" roughness={0.86} metalness={0.08} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.19, 0.19, 0.26, 10]} />
        <meshStandardMaterial color="#94A3B8" roughness={0.25} metalness={0.85} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.28, 8]} />
        <meshStandardMaterial color="#D6A83E" roughness={0.28} metalness={0.82} />
      </mesh>
    </group>
  );
}

interface TruckSceneContentProps {
  containerSize: '20ft' | '40ft';
  exploded: boolean;
  cameraView: FleetCameraView;
  containerDoorsOpen: boolean;
  cabDoorOpen: boolean;
  activeHotspot: TruckHotspotId | null;
  highlightedPart: TruckHighlightTarget | null;
  reducedMotion: boolean;
  isSoftwareGl: boolean;
  onSelectHotspot: (id: TruckHotspotId | null) => void;
  hotspotBtnRefs: React.MutableRefObject<Record<string, HTMLButtonElement | null>>;
  tooltipRef: React.MutableRefObject<HTMLDivElement | null>;
}

function TruckSceneContent({
  containerSize,
  exploded,
  cameraView,
  containerDoorsOpen,
  cabDoorOpen,
  activeHotspot,
  highlightedPart,
  reducedMotion,
  isSoftwareGl,
  onSelectHotspot,
  hotspotBtnRefs,
  tooltipRef,
}: TruckSceneContentProps) {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const truckRootRef = useRef<THREE.Group | null>(null);
  const tractorGroupRef = useRef<THREE.Group | null>(null);
  const chassisPivotRef = useRef<THREE.Group | null>(null);
  const chassisBeamScaleRef = useRef<THREE.Group | null>(null);
  const rearBogieRef = useRef<THREE.Group | null>(null);
  const containerPivotRef = useRef<THREE.Group | null>(null);
  const containerScaleRef = useRef<THREE.Group | null>(null);
  const rearTailDoorsRef = useRef<THREE.Group | null>(null);
  const leftDoorRef = useRef<THREE.Group | null>(null);
  const rightDoorRef = useRef<THREE.Group | null>(null);
  const cabDoorPivotRef = useRef<THREE.Group | null>(null);
  const shadowEllipseRef = useRef<THREE.Mesh | null>(null);

  // 3D anchor groups attached directly to truck parts so projection tracks scale/slide & explode
  const anchorRefs = useRef<Record<TruckHotspotId, THREE.Group | null>>({
    cab: null,
    engine: null,
    fifthWheel: null,
    twistLocks: null,
    axles: null,
    tracker: null,
  });

  const cameraAutoGlideRef = useRef(true);
  const prevCamViewRef = useRef<FleetCameraView>(cameraView);
  const prevSizeRef = useRef<'20ft' | '40ft'>(containerSize);
  const userInteractingRef = useRef(false);

  const cabGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.78, 0);
    shape.lineTo(0.84, 0);
    shape.lineTo(0.84, 1.46);
    shape.lineTo(-0.24, 1.46);
    shape.lineTo(-0.62, 0.92);
    shape.lineTo(-0.78, 0.78);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.06,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -0.53);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const containerTexture = useMemo(
    () => createFleetContainerTexture(gl.capabilities.getMaxAnisotropy()),
    [gl]
  );

  useEffect(() => {
    return () => {
      cabGeometry.dispose();
      containerTexture.dispose();
    };
  }, [cabGeometry, containerTexture]);

  useEffect(() => {
    if (prevCamViewRef.current !== cameraView || prevSizeRef.current !== containerSize) {
      prevCamViewRef.current = cameraView;
      prevSizeRef.current = containerSize;
      cameraAutoGlideRef.current = true;
    }
  }, [cameraView, containerSize]);

  const is40 = containerSize === '40ft';

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const dampSpeed = reducedMotion ? 100 : 6.2;

    const targetScaleFactor = is40 ? 1.0 : 0.56;
    const targetRootX = is40 ? -0.95 : -0.2;
    const targetBogieX = is40 ? 3.55 : 1.56;
    const targetRearDoorX = 4.65 * targetScaleFactor;
    const targetExplode = exploded ? 1 : 0;

    if (truckRootRef.current) {
      truckRootRef.current.position.x = THREE.MathUtils.damp(
        truckRootRef.current.position.x,
        targetRootX,
        dampSpeed,
        delta
      );
      if (!reducedMotion && !userInteractingRef.current) {
        const gentleSway = state.pointer.x * 0.08;
        truckRootRef.current.rotation.y = THREE.MathUtils.damp(
          truckRootRef.current.rotation.y,
          gentleSway,
          3.5,
          delta
        );
      }
    }

    if (chassisBeamScaleRef.current) {
      chassisBeamScaleRef.current.scale.x = THREE.MathUtils.damp(
        chassisBeamScaleRef.current.scale.x,
        targetScaleFactor,
        dampSpeed,
        delta
      );
    }

    if (rearBogieRef.current) {
      rearBogieRef.current.position.x = THREE.MathUtils.damp(
        rearBogieRef.current.position.x,
        targetBogieX,
        dampSpeed,
        delta
      );
    }

    if (containerScaleRef.current) {
      containerScaleRef.current.scale.x = THREE.MathUtils.damp(
        containerScaleRef.current.scale.x,
        targetScaleFactor,
        dampSpeed,
        delta
      );
    }
    if (containerPivotRef.current) {
      containerPivotRef.current.position.y = THREE.MathUtils.damp(
        containerPivotRef.current.position.y,
        0.72 + targetExplode * 0.88,
        dampSpeed,
        delta
      );
    }

    if (rearTailDoorsRef.current) {
      rearTailDoorsRef.current.position.x = THREE.MathUtils.damp(
        rearTailDoorsRef.current.position.x,
        targetRearDoorX,
        dampSpeed,
        delta
      );
    }
    const targetDoorAngle = containerDoorsOpen ? 1.85 : 0;
    if (leftDoorRef.current) {
      leftDoorRef.current.rotation.y = THREE.MathUtils.damp(
        leftDoorRef.current.rotation.y,
        -targetDoorAngle,
        7,
        delta
      );
    }
    if (rightDoorRef.current) {
      rightDoorRef.current.rotation.y = THREE.MathUtils.damp(
        rightDoorRef.current.rotation.y,
        targetDoorAngle,
        7,
        delta
      );
    }

    if (tractorGroupRef.current) {
      tractorGroupRef.current.position.x = THREE.MathUtils.damp(
        tractorGroupRef.current.position.x,
        -targetExplode * 0.92,
        dampSpeed,
        delta
      );
    }
    if (chassisPivotRef.current) {
      chassisPivotRef.current.position.y = THREE.MathUtils.damp(
        chassisPivotRef.current.position.y,
        -targetExplode * 0.14,
        dampSpeed,
        delta
      );
    }
    if (cabDoorPivotRef.current) {
      cabDoorPivotRef.current.rotation.y = THREE.MathUtils.damp(
        cabDoorPivotRef.current.rotation.y,
        cabDoorOpen ? -1.05 : 0,
        7,
        delta
      );
    }

    if (shadowEllipseRef.current) {
      shadowEllipseRef.current.scale.x = THREE.MathUtils.damp(
        shadowEllipseRef.current.scale.x,
        is40 ? 1.0 : 0.72,
        dampSpeed,
        delta
      );
    }

    if (cameraAutoGlideRef.current && controlsRef.current) {
      const distMult = is40 ? 1.08 : 0.88;
      if (cameraView === 'iso') _camTargetPos.set(-4.3 * distMult, 2.55, 5.1 * distMult);
      else if (cameraView === 'front') _camTargetPos.set(-6.0 * distMult, 1.55, 0.35);
      else if (cameraView === 'side') _camTargetPos.set(0.15, 1.65, 6.4 * distMult);
      else if (cameraView === 'rear') _camTargetPos.set(5.6 * distMult, 1.85, 1.65);
      else _camTargetPos.set(0.2, 6.9 * distMult, 1.45);

      _lookTargetPos.set(0.2, 0.92 + targetExplode * 0.3, 0);

      if (reducedMotion) {
        state.camera.position.copy(_camTargetPos);
        controlsRef.current.target.copy(_lookTargetPos);
        cameraAutoGlideRef.current = false;
      } else {
        state.camera.position.x = THREE.MathUtils.damp(state.camera.position.x, _camTargetPos.x, 4.8, delta);
        state.camera.position.y = THREE.MathUtils.damp(state.camera.position.y, _camTargetPos.y, 4.8, delta);
        state.camera.position.z = THREE.MathUtils.damp(state.camera.position.z, _camTargetPos.z, 4.8, delta);
        controlsRef.current.target.x = THREE.MathUtils.damp(controlsRef.current.target.x, _lookTargetPos.x, 4.8, delta);
        controlsRef.current.target.y = THREE.MathUtils.damp(controlsRef.current.target.y, _lookTargetPos.y, 4.8, delta);
        controlsRef.current.target.z = THREE.MathUtils.damp(controlsRef.current.target.z, _lookTargetPos.z, 4.8, delta);

        if (state.camera.position.distanceTo(_camTargetPos) < 0.04) {
          cameraAutoGlideRef.current = false;
        }
      }
      controlsRef.current.update();
    }

    // Project 3D anchor world positions directly to sibling React overlay buttons (zero nested roots)
    const { width, height } = state.size;
    (Object.keys(anchorRefs.current) as TruckHotspotId[]).forEach((id) => {
      const anchor = anchorRefs.current[id];
      const btn = hotspotBtnRefs.current[id];
      if (!anchor || !btn) return;

      anchor.getWorldPosition(_projVec);
      _projVec.project(state.camera);

      if (_projVec.z > 1) {
        btn.style.opacity = '0';
        btn.style.pointerEvents = 'none';
      } else {
        const sx = ((_projVec.x + 1) / 2) * width;
        const sy = ((-_projVec.y + 1) / 2) * height;
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
        btn.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;

        if (activeHotspot === id && tooltipRef.current) {
          const clampedX = Math.max(132, Math.min(width - 132, sx));
          const aboveY = sy > 140 ? sy - 22 : sy + 28;
          const clampedY = Math.max(18, Math.min(height - 135, aboveY));
          tooltipRef.current.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, ${
            sy > 140 ? '-100%' : '0%'
          })`;
          tooltipRef.current.style.opacity = '1';
        }
      }
    });
  });

  const isLit = (part: TruckHighlightTarget) =>
    highlightedPart === part || activeHotspot === part;

  const toggleHotspot = (id: TruckHotspotId) => {
    onSelectHotspot(activeHotspot === id ? null : id);
  };

  return (
    <>
      <color attach="background" args={['#07111E']} />
      <fog attach="fog" args={['#07111E', 14, 30]} />

      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.4}
          position={[0, 6, 3]}
          scale={[12, 5, 1]}
          rotation={[Math.PI / 2.2, 0, 0]}
          color="#FFFFFF"
        />
        <Lightformer
          form="rect"
          intensity={1.3}
          position={[-6, 3, -4]}
          scale={[8, 4, 1]}
          rotation={[0, Math.PI / 3, 0]}
          color="#BAE6FD"
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          position={[6, 2.5, 4]}
          scale={[6, 3, 1]}
          rotation={[0, -Math.PI / 3, 0]}
          color="#FDE68A"
        />
      </Environment>

      <hemisphereLight args={['#BAE6FD', '#0F172A', 0.92]} />
      <directionalLight
        position={[-6, 9, 6]}
        intensity={2.15}
        color="#FFF3D6"
        castShadow={!isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[7, 4, -5]} intensity={1.0} color="#38BDF8" />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        onClick={() => onSelectHotspot(null)}
      >
        <planeGeometry args={[48, 48]} />
        <meshStandardMaterial color="#0A1626" roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 1.35]}>
        <planeGeometry args={[18, 0.06]} />
        <meshBasicMaterial color="#D6A83E" transparent opacity={0.45} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -1.35]}>
        <planeGeometry args={[18, 0.06]} />
        <meshBasicMaterial color="#D6A83E" transparent opacity={0.45} />
      </mesh>

      <mesh ref={shadowEllipseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 0.008, 0]}>
        <planeGeometry args={[6.8, 1.85]} />
        <meshBasicMaterial color="#020617" transparent opacity={0.46} depthWrite={false} />
      </mesh>
      <ContactShadows
        position={[0, 0.004, 0]}
        frames={1}
        resolution={256}
        scale={13}
        blur={1.8}
        opacity={0.42}
        far={2.8}
        color="#020617"
      />

      {/* COMPOSITE TRUCK RIG */}
      <group ref={truckRootRef} position={[-0.95, 0, 0]}>
        {/* 1. PRIME MOVER */}
        <group ref={tractorGroupRef}>
          <mesh position={[-1.35, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.5, 0.2, 0.94]} />
            <meshStandardMaterial color="#1E293B" roughness={0.55} metalness={0.5} />
          </mesh>

          <mesh
            geometry={cabGeometry}
            position={[-1.65, 0.52, 0]}
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              toggleHotspot('cab');
            }}
          >
            <meshStandardMaterial
              color={isLit('cab') ? '#FEF08A' : '#F1F5F9'}
              roughness={0.38}
              metalness={0.14}
              emissive={isLit('cab') ? '#D6A83E' : '#000000'}
              emissiveIntensity={isLit('cab') ? 0.35 : 0}
            />
          </mesh>

          <mesh position={[-1.24, 2.08, 0]} rotation={[0, 0, 0.14]} castShadow>
            <boxGeometry args={[0.92, 0.24, 1.06]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.4} metalness={0.16} />
          </mesh>

          <mesh position={[-2.14, 1.48, 0]} rotation={[0, 0, 0.56]}>
            <boxGeometry args={[0.06, 0.62, 0.98]} />
            <meshStandardMaterial color="#0B192B" roughness={0.08} metalness={0.35} />
          </mesh>

          <mesh position={[-2.47, 0.88, 0]} castShadow>
            <boxGeometry args={[0.08, 0.52, 0.88]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.22} metalness={0.86} />
          </mesh>
          <mesh position={[-2.51, 0.46, 0]} castShadow>
            <boxGeometry args={[0.14, 0.2, 1.18]} />
            <meshStandardMaterial color="#1E293B" roughness={0.48} metalness={0.5} />
          </mesh>

          <mesh position={[-2.53, 0.58, 0.41]}>
            <boxGeometry args={[0.05, 0.11, 0.19]} />
            <meshStandardMaterial color="#FEF9C3" emissive="#FDE047" emissiveIntensity={1.6} />
          </mesh>
          <mesh position={[-2.53, 0.58, -0.41]}>
            <boxGeometry args={[0.05, 0.11, 0.19]} />
            <meshStandardMaterial color="#FEF9C3" emissive="#FDE047" emissiveIntensity={1.6} />
          </mesh>

          <mesh
            position={[-2.05, 0.68, 0]}
            onClick={(e) => {
              e.stopPropagation();
              toggleHotspot('engine');
            }}
          >
            <boxGeometry args={[0.76, 0.44, 0.56]} />
            <meshStandardMaterial
              color={isLit('engine') ? '#FACC15' : '#475569'}
              roughness={0.42}
              metalness={0.78}
              emissive={isLit('engine') ? '#D6A83E' : '#000000'}
              emissiveIntensity={isLit('engine') ? 0.35 : 0}
            />
          </mesh>

          <mesh position={[-0.78, 1.48, 0.5]} castShadow>
            <cylinderGeometry args={[0.036, 0.036, 1.38, 10]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.18} metalness={0.92} />
          </mesh>
          <mesh position={[-0.78, 1.48, -0.5]} castShadow>
            <cylinderGeometry args={[0.036, 0.036, 1.38, 10]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.18} metalness={0.92} />
          </mesh>

          <mesh position={[-2.05, 1.44, 0.64]}>
            <boxGeometry args={[0.08, 0.24, 0.07]} />
            <meshStandardMaterial color="#1E293B" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[-2.05, 1.44, -0.64]}>
            <boxGeometry args={[0.08, 0.24, 0.07]} />
            <meshStandardMaterial color="#1E293B" roughness={0.5} metalness={0.4} />
          </mesh>

          <mesh position={[-1.4, 0.38, 0.54]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.14, 0.14, 0.68, 10]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.28} metalness={0.8} />
          </mesh>
          <mesh position={[-1.4, 0.38, -0.54]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.14, 0.14, 0.68, 10]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.28} metalness={0.8} />
          </mesh>

          <mesh
            position={[-1.25, 2.22, 0]}
            onClick={(e) => {
              e.stopPropagation();
              toggleHotspot('tracker');
            }}
          >
            <cylinderGeometry args={[0.13, 0.16, 0.11, 10]} />
            <meshStandardMaterial
              color={isLit('tracker') ? '#FEF08A' : '#D6A83E'}
              roughness={0.22}
              metalness={0.84}
              emissive={isLit('tracker') ? '#D6A83E' : '#000000'}
              emissiveIntensity={isLit('tracker') ? 0.45 : 0}
            />
          </mesh>

          <group ref={cabDoorPivotRef} position={[-1.85, 0.65, 0.57]}>
            <mesh position={[0.25, 0.42, 0]}>
              <boxGeometry args={[0.5, 0.78, 0.04]} />
              <meshStandardMaterial color="#E2E8F0" roughness={0.38} metalness={0.15} />
            </mesh>
          </group>

          <mesh
            position={[-0.36, 0.61, 0]}
            onClick={(e) => {
              e.stopPropagation();
              toggleHotspot('fifthWheel');
            }}
          >
            <cylinderGeometry args={[0.31, 0.31, 0.08, 14]} />
            <meshStandardMaterial
              color={isLit('fifthWheel') ? '#FDE047' : '#D6A83E'}
              roughness={0.3}
              metalness={0.82}
              emissive={isLit('fifthWheel') ? '#D6A83E' : '#000000'}
              emissiveIntensity={isLit('fifthWheel') ? 0.38 : 0}
            />
          </mesh>

          <LowPolyWheel position={[-2.06, 0.35, 0.52]} />
          <LowPolyWheel position={[-2.06, 0.35, -0.52]} />
          <LowPolyWheel position={[-0.95, 0.35, 0.52]} />
          <LowPolyWheel position={[-0.95, 0.35, -0.52]} />
          <LowPolyWheel position={[-0.26, 0.35, 0.52]} />
          <LowPolyWheel position={[-0.26, 0.35, -0.52]} />

          {/* Tractor-attached 3D Hotspot Anchors */}
          <group
            ref={(el) => {
              anchorRefs.current.cab = el;
            }}
            position={[-1.55, 1.75, 0.58]}
          />
          <group
            ref={(el) => {
              anchorRefs.current.engine = el;
            }}
            position={[-2.42, 0.92, 0.32]}
          />
          <group
            ref={(el) => {
              anchorRefs.current.fifthWheel = el;
            }}
            position={[-0.36, 0.78, 0.32]}
          />
          <group
            ref={(el) => {
              anchorRefs.current.tracker = el;
            }}
            position={[-1.25, 2.38, 0]}
          />
        </group>

        {/* 2. EXTENDABLE SKELETAL TRAILER CHASSIS */}
        <group ref={chassisPivotRef} position={[-0.45, 0, 0]}>
          <group ref={chassisBeamScaleRef}>
            <mesh position={[2.42, 0.62, 0.42]} castShadow receiveShadow>
              <boxGeometry args={[4.84, 0.14, 0.14]} />
              <meshStandardMaterial color="#334155" roughness={0.34} metalness={0.72} />
            </mesh>
            <mesh position={[2.42, 0.62, -0.42]} castShadow receiveShadow>
              <boxGeometry args={[4.84, 0.14, 0.14]} />
              <meshStandardMaterial color="#334155" roughness={0.34} metalness={0.72} />
            </mesh>
            <mesh position={[1.2, 0.62, 0]}>
              <boxGeometry args={[0.14, 0.1, 0.96]} />
              <meshStandardMaterial color="#1E293B" roughness={0.42} metalness={0.65} />
            </mesh>
            <mesh position={[2.8, 0.62, 0]}>
              <boxGeometry args={[0.14, 0.1, 0.96]} />
              <meshStandardMaterial color="#1E293B" roughness={0.42} metalness={0.65} />
            </mesh>
          </group>

          <group
            position={[0.12, 0.7, 0]}
            onClick={(e) => {
              e.stopPropagation();
              toggleHotspot('twistLocks');
            }}
          >
            <mesh position={[0, 0, 0.53]}>
              <boxGeometry args={[0.1, 0.08, 0.1]} />
              <meshStandardMaterial
                color={isLit('twistLocks') ? '#FEF08A' : '#D6A83E'}
                roughness={0.25}
                metalness={0.85}
                emissive={isLit('twistLocks') ? '#D6A83E' : '#000000'}
                emissiveIntensity={isLit('twistLocks') ? 0.45 : 0}
              />
            </mesh>
            <mesh position={[0, 0, -0.53]}>
              <boxGeometry args={[0.1, 0.08, 0.1]} />
              <meshStandardMaterial
                color={isLit('twistLocks') ? '#FEF08A' : '#D6A83E'}
                roughness={0.25}
                metalness={0.85}
                emissive={isLit('twistLocks') ? '#D6A83E' : '#000000'}
                emissiveIntensity={isLit('twistLocks') ? 0.45 : 0}
              />
            </mesh>
            <group
              ref={(el) => {
                anchorRefs.current.twistLocks = el;
              }}
              position={[0.35, 0.18, 0.6]}
            />
          </group>

          {/* Sliding Tri-Axle Rear Bogie */}
          <group
            ref={rearBogieRef}
            position={[3.55, 0, 0]}
            onClick={(e) => {
              e.stopPropagation();
              toggleHotspot('axles');
            }}
          >
            <mesh position={[0, 0.52, 0]}>
              <boxGeometry args={[1.65, 0.12, 0.9]} />
              <meshStandardMaterial
                color={isLit('axles') ? '#D6A83E' : '#1E293B'}
                roughness={0.45}
                metalness={0.62}
                emissive={isLit('axles') ? '#D6A83E' : '#000000'}
                emissiveIntensity={isLit('axles') ? 0.3 : 0}
              />
            </mesh>
            <LowPolyWheel position={[-0.55, 0.35, 0.52]} />
            <LowPolyWheel position={[-0.55, 0.35, -0.52]} />
            <LowPolyWheel position={[0, 0.35, 0.52]} />
            <LowPolyWheel position={[0, 0.35, -0.52]} />
            <LowPolyWheel position={[0.55, 0.35, 0.52]} />
            <LowPolyWheel position={[0.55, 0.35, -0.52]} />

            <mesh position={[0.92, 0.52, 0]}>
              <boxGeometry args={[0.1, 0.14, 1.12]} />
              <meshStandardMaterial color="#0F172A" roughness={0.5} metalness={0.5} />
            </mesh>
            <mesh position={[0.98, 0.53, 0.42]}>
              <boxGeometry args={[0.03, 0.08, 0.14]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={1.2} />
            </mesh>
            <mesh position={[0.98, 0.53, -0.42]}>
              <boxGeometry args={[0.03, 0.08, 0.14]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={1.2} />
            </mesh>

            {/* Axles hotspot slides smoothly with rear bogie */}
            <group
              ref={(el) => {
                anchorRefs.current.axles = el;
              }}
              position={[0, 0.62, 0.65]}
            />
          </group>
        </group>

        {/* 3. CORRUGATED ISO CONTAINER */}
        <group ref={containerPivotRef} position={[-0.38, 0.72, 0]}>
          <group ref={containerScaleRef}>
            <mesh
              position={[2.325, 0.59, 0]}
              castShadow
              receiveShadow
              onClick={(e) => {
                e.stopPropagation();
                toggleHotspot('twistLocks');
              }}
            >
              <boxGeometry args={[4.65, 1.18, 1.18]} />
              <meshStandardMaterial
                map={containerTexture}
                roughness={0.52}
                metalness={0.28}
                emissive={highlightedPart === 'container' ? '#D6A83E' : '#000000'}
                emissiveIntensity={highlightedPart === 'container' ? 0.25 : 0}
              />
            </mesh>
            <mesh position={[3.95, 0.28, 0.2]}>
              <boxGeometry args={[0.68, 0.44, 0.42]} />
              <meshStandardMaterial color="#B45309" roughness={0.78} metalness={0.05} />
            </mesh>
            <mesh position={[3.95, 0.28, -0.22]}>
              <boxGeometry args={[0.68, 0.44, 0.42]} />
              <meshStandardMaterial color="#D97706" roughness={0.78} metalness={0.05} />
            </mesh>
          </group>

          <group ref={rearTailDoorsRef} position={[4.65, 0.59, 0]}>
            <group ref={leftDoorRef} position={[0, 0, 0.59]}>
              <mesh position={[0.02, 0, -0.29]}>
                <boxGeometry args={[0.05, 1.14, 0.57]} />
                <meshStandardMaterial color="#0F263E" roughness={0.45} metalness={0.42} />
              </mesh>
            </group>
            <group ref={rightDoorRef} position={[0, 0, -0.59]}>
              <mesh position={[0.02, 0, 0.29]}>
                <boxGeometry args={[0.05, 1.14, 0.57]} />
                <meshStandardMaterial color="#0F263E" roughness={0.45} metalness={0.42} />
              </mesh>
            </group>
          </group>
        </group>
      </group>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping={!isSoftwareGl}
        dampingFactor={0.07}
        enablePan={false}
        minDistance={3.2}
        maxDistance={12.5}
        minPolarAngle={0.22}
        maxPolarAngle={Math.PI / 2 - 0.06}
        onStart={() => {
          userInteractingRef.current = true;
          cameraAutoGlideRef.current = false;
        }}
        onEnd={() => {
          userInteractingRef.current = false;
        }}
      />
    </>
  );
}

/**
 * Interactive 3D Container Truck Component (@react-three/fiber + @react-three/drei)
 * ---------------------------------------------------------------------------------
 * - Isolated Canvas container + sibling React projected hotspot pins & tooltips (React 19 safe)
 * - Internal `containerSize` state ('20ft' vs '40ft') driving scale/slide animation
 */
export function FleetTruck3D({
  selectedSize,
  onChangeSize,
  exploded: controlledExploded,
  onToggleExploded,
  cameraView: controlledCameraView,
  onChangeCameraView,
  highlightedPart = null,
  isRtl = false,
}: FleetTruck3DProps) {
  const [containerSize, setContainerSize] = useState<'20ft' | '40ft'>(
    selectedSize ?? '40ft'
  );
  const [internalExploded, setInternalExploded] = useState(false);
  const [internalCameraView, setInternalCameraView] = useState<FleetCameraView>('iso');

  const [containerDoorsOpen, setContainerDoorsOpen] = useState(false);
  const [cabDoorOpen, setCabDoorOpen] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<TruckHotspotId | null>(null);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [force2D, setForce2D] = useState(false);

  const hotspotBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const webglProbe = useMemo(() => detectSoftwareWebGL(), []);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (selectedSize) setContainerSize(selectedSize);
  }, [selectedSize]);

  const exploded = controlledExploded ?? internalExploded;
  const cameraView = controlledCameraView ?? internalCameraView;

  const activeHotspotObj = useMemo(
    () => FLEET_HOTSPOTS.find((h) => h.id === activeHotspot) || null,
    [activeHotspot]
  );

  const handleSizeToggle = (next: '20ft' | '40ft') => {
    setContainerSize(next);
    onChangeSize?.(next);
  };

  const handleExplodedToggle = (next: boolean) => {
    setInternalExploded(next);
    onToggleExploded?.(next);
  };

  const handleCameraChange = (view: FleetCameraView) => {
    setInternalCameraView(view);
    onChangeCameraView?.(view);
  };

  if (!webglProbe.supported || force2D) {
    return (
      <div className="space-y-2">
        <FleetTruck2DFallback
          selectedSize={containerSize}
          onChangeSize={handleSizeToggle}
          exploded={exploded}
          onToggleExploded={handleExplodedToggle}
          isRtl={isRtl}
        />
        {webglProbe.supported && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setForce2D(false)}
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md border border-white/20 bg-[#10243A] text-white cursor-pointer"
            >
              {isRtl ? 'عرض نموذج 3D' : 'Switch to 3D Truck'}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-[420px] sm:h-[490px] rounded-xl overflow-hidden border border-white/15 bg-[#07111E]">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div className="w-full h-full">
        <Canvas
          shadows={!webglProbe.isSoftwareGl}
          dpr={webglProbe.isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [-4.6, 2.55, 5.4], fov: 40, near: 0.1, far: 80 }}
          gl={{
            antialias: !webglProbe.isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          aria-label={
            isRtl
              ? 'نموذج ثلاثي الأبعاد تفاعلي لشاحنة حاويات 20 و40 قدم'
              : 'Interactive 3D low-poly prime mover with 20ft and 40ft container trailer'
          }
        >
          <TruckSceneContent
            containerSize={containerSize}
            exploded={exploded}
            cameraView={cameraView}
            containerDoorsOpen={containerDoorsOpen}
            cabDoorOpen={cabDoorOpen}
            activeHotspot={activeHotspot}
            highlightedPart={highlightedPart}
            reducedMotion={reducedMotion}
            isSoftwareGl={webglProbe.isSoftwareGl}
            onSelectHotspot={setActiveHotspot}
            hotspotBtnRefs={hotspotBtnRefs}
            tooltipRef={tooltipRef}
          />
        </Canvas>
      </div>

      {/* Sibling React DOM Projected Hotspot Overlay (zero nested createRoot) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {FLEET_HOTSPOTS.map((hs) => {
          const isOpen = activeHotspot === hs.id;
          const isHighlighted = highlightedPart === hs.id || isOpen;
          return (
            <button
              key={hs.id}
              ref={(el) => {
                hotspotBtnRefs.current[hs.id] = el;
              }}
              type="button"
              aria-expanded={isOpen}
              aria-label={`${isRtl ? hs.titleAr : hs.titleEn}: ${isRtl ? hs.specAr : hs.specEn}`}
              onClick={() => setActiveHotspot((cur) => (cur === hs.id ? null : hs.id))}
              className={`absolute top-0 left-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold border shadow-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isHighlighted
                  ? 'bg-[#D6A83E] text-[#07111E] border-white'
                  : 'bg-[#10243A] text-[#F3D48B] border-[#D6A83E]'
              }`}
              style={{ opacity: 0 }}
            >
              {isOpen ? '×' : '+'}
            </button>
          );
        })}

        {activeHotspotObj && (
          <div
            ref={tooltipRef}
            dir={isRtl ? 'rtl' : 'ltr'}
            style={{ opacity: 0 }}
            className="pointer-events-auto absolute top-0 left-0 w-60 rounded-lg bg-[#07111E] border border-[#D6A83E]/70 px-3 py-2.5 text-white shadow-xl text-start z-20"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-[#D6A83E] leading-snug">
                {isRtl ? activeHotspotObj.titleAr : activeHotspotObj.titleEn}
              </p>
              <button
                type="button"
                aria-label={isRtl ? 'إغلاق التلميح' : 'Close tooltip'}
                onClick={() => setActiveHotspot(null)}
                className="text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-200 mt-1 leading-snug">
              {isRtl ? activeHotspotObj.specAr : activeHotspotObj.specEn}
            </p>
          </div>
        )}
      </div>

      {/* Top-Left Static Spec Badge */}
      <div
        className={`pointer-events-none absolute top-3.5 ${
          isRtl ? 'right-3.5 text-right' : 'left-3.5 text-left'
        } z-10 rounded-lg bg-[#0B192B]/90 border border-white/15 px-3 py-1.5 text-white`}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D6A83E]">
          {containerSize === '40ft'
            ? isRtl
              ? 'مقطورة 40 قدم / High Cube'
              : '40ft ISO Skeletal Trailer'
            : isRtl
            ? 'مقطورة 20 قدم ثقيلة'
            : '20ft Heavy ISO Trailer'}
        </p>
        <p className="text-[11px] font-mono text-slate-200 tabular-nums">
          {containerSize === '40ft' ? '12.03m · Max 30,000 kg' : '5.90m · Max 28,200 kg'}
        </p>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-auto absolute bottom-3.5 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-3xl flex flex-col items-center gap-1.5 z-20">
        <button
          type="button"
          onClick={() => setControlsCollapsed((c) => !c)}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#10243A]/95 border border-white/15 text-[11px] font-semibold text-slate-200 hover:text-[#D6A83E] cursor-pointer"
        >
          {controlsCollapsed ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
          <span>
            {controlsCollapsed
              ? isRtl
                ? 'إظهار التحكم'
                : 'Show Controls'
              : isRtl
              ? 'إخفاء التحكم'
              : 'Hide Controls'}
          </span>
        </button>

        {!controlsCollapsed && (
          <div className="w-full rounded-xl bg-[#0B192B]/95 border border-white/15 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white shadow-lg">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['20ft', '40ft'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => handleSizeToggle(sz)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                    containerSize === sz
                      ? 'bg-[#D6A83E] text-[#07111E]'
                      : 'bg-[#10243A] text-slate-200 hover:text-white'
                  }`}
                >
                  {sz.toUpperCase()}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setContainerDoorsOpen((d) => !d)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-md font-semibold inline-flex items-center gap-1 border cursor-pointer ${
                  containerDoorsOpen
                    ? 'bg-white text-[#10243A] border-white'
                    : 'bg-[#10243A] text-slate-200 border-white/15 hover:border-[#D6A83E]'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                <span>{isRtl ? 'الأبواب' : 'Container Doors'}</span>
              </button>

              <button
                type="button"
                onClick={() => setCabDoorOpen((d) => !d)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-md font-semibold border cursor-pointer ${
                  cabDoorOpen
                    ? 'bg-white text-[#10243A] border-white'
                    : 'bg-[#10243A] text-slate-200 border-white/15 hover:border-[#D6A83E]'
                }`}
              >
                {isRtl ? 'باب المقصورة' : 'Cab Door'}
              </button>

              <button
                type="button"
                onClick={() => handleExplodedToggle(!exploded)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-md font-semibold inline-flex items-center gap-1 border cursor-pointer ${
                  exploded
                    ? 'bg-[#D6A83E] text-[#07111E] border-[#D6A83E]'
                    : 'bg-[#10243A] text-slate-200 border-white/15 hover:border-[#D6A83E]'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{isRtl ? 'تفكيك الأجزاء' : 'Explode'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'iso', label: '3/4' },
                  { id: 'front', label: 'Front' },
                  { id: 'side', label: 'Side' },
                  { id: 'rear', label: 'Rear' },
                  { id: 'top', label: 'Top' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleCameraChange(cam.id)}
                  className={`min-h-[36px] px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    cameraView === cam.id
                      ? 'bg-white/20 text-[#F3D48B]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cam.id === 'iso' && <Camera className="w-3 h-3" />}
                  <span>{cam.label}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setForce2D(true)}
                className="min-h-[36px] px-2.5 py-1 rounded border border-white/15 text-[11px] font-semibold text-slate-200 hover:border-[#D6A83E] inline-flex items-center gap-1 cursor-pointer"
              >
                <Layers className="w-3 h-3" />
                <span>2D</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
