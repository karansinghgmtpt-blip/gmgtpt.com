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
import { ChevronDown, ChevronUp, DoorOpen, Layers } from 'lucide-react';
import type { ServiceSceneMode } from '../../config/servicesConfig';

export interface Services3DShowcaseProps {
  sceneMode: ServiceSceneMode;
  onChangeSceneMode: (mode: ServiceSceneMode) => void;
  containerSize: '20ft' | '40ft';
  onChangeContainerSize: (size: '20ft' | '40ft') => void;
  isRtl?: boolean;
}

const _camTargetPos = new THREE.Vector3();
const _lookTargetPos = new THREE.Vector3();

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

function createCorrugatedTex(maxAnisotropy: number): THREE.CanvasTexture {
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
    ctx.fillStyle = '#D6A83E';
    ctx.fillRect(28, 88, 456, 5);
    ctx.font = 'bold 34px Outfit, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('GMG TRANSPORT', 34, 134);
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = '#F3D48B';
    ctx.fillText('UAE & OMAN · 20FT / 40FT', 34, 165);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

/** Accessible 2D SVG Fallback (when WebGL disabled or mobile/2D switch active) */
export function Services2DFallback({
  sceneMode,
  onChangeSceneMode,
  containerSize,
  onChangeContainerSize,
  isRtl = false,
}: Services3DShowcaseProps) {
  const [doorsOpen, setDoorsOpen] = useState(false);
  const is40 = containerSize === '40ft';

  const modeLabels: Record<ServiceSceneMode, { en: string; ar: string }> = {
    port: { en: 'Port Crane Loading', ar: 'التحميل في الميناء' },
    highway: { en: 'Inter-Emirate Highway', ar: 'الطريق السريع بين الإمارات' },
    border: { en: 'UAE–Oman Border Gate', ar: 'المنفذ الحدودي لعُمان' },
    warehouse: { en: 'Warehouse Drop-Off', ar: 'التسليم في المستودع' },
  };

  return (
    <div className="w-full rounded-xl border border-white/15 bg-[#07111E] text-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
            {isRtl ? 'استعراض العمليات اللوجستية (2D)' : 'Container Operations View (2D)'}
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {isRtl ? modeLabels[sceneMode].ar : modeLabels[sceneMode].en}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['20ft', '40ft'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onChangeContainerSize(sz)}
              className={`min-h-[38px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                containerSize === sz
                  ? 'bg-[#D6A83E] text-[#07111E]'
                  : 'bg-[#10243A] text-white'
              }`}
            >
              {sz.toUpperCase()}
            </button>
          ))}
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
        viewBox="0 0 640 200"
        className={`w-full h-44 ${isRtl ? '-scale-x-100' : ''}`}
        role="img"
        aria-label={isRtl ? 'رسم تفاعلي لشاحنة حاويات' : 'Container trucking operations illustration'}
      >
        <line x1="20" y1="168" x2="620" y2="168" stroke="#1E3A5F" strokeWidth="3" />
        {sceneMode === 'port' && (
          <path d="M 140 168 L 140 26 L 460 26" fill="none" stroke="#D6A83E" strokeWidth="4" />
        )}
        {sceneMode === 'border' && (
          <g>
            <rect x="64" y="42" width="16" height="126" fill="#334155" />
            <line x1="80" y1="74" x2="178" y2="38" stroke="#D6A83E" strokeWidth="5" />
          </g>
        )}
        {sceneMode === 'warehouse' && (
          <rect x="495" y="48" width="95" height="120" fill="#10243A" stroke="#D6A83E" strokeWidth="2" />
        )}

        <path d="M 88 148 L 88 86 Q 88 70 108 66 L 156 66 L 156 148 Z" fill="#E2E8F0" />
        <rect x="96" y="76" width="38" height="24" rx="3" fill="#10243A" />
        <rect x="162" y="138" width={is40 ? 310 : 190} height="10" rx="2" fill="#334155" />
        <rect
          x="166"
          y="58"
          width={is40 ? 302 : 182}
          height="78"
          rx="3"
          fill="#14304E"
          stroke="#D6A83E"
          strokeWidth="2.5"
        />
        <text x="184" y="102" fill="#F3D48B" fontSize="14" fontWeight="700">
          GMG {containerSize.toUpperCase()} {doorsOpen ? '· DOORS OPEN' : ''}
        </text>
        <circle cx="114" cy="156" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
        <circle cx="150" cy="156" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
        <circle cx={is40 ? 430 : 318} cy="156" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
      </svg>

      <div className="flex flex-wrap gap-1.5">
        {(['port', 'highway', 'border', 'warehouse'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChangeSceneMode(m)}
            className={`min-h-[36px] px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
              sceneMode === m ? 'bg-[#D6A83E] text-[#07111E]' : 'bg-[#10243A] text-slate-200'
            }`}
          >
            {isRtl ? modeLabels[m].ar : modeLabels[m].en}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   R3F Diorama Scene Content
   ============================================================================ */

function WheelMesh({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.33, 0.33, 0.22, 12]} />
        <meshStandardMaterial color="#111827" roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.17, 0.17, 0.24, 10]} />
        <meshStandardMaterial color="#94A3B8" roughness={0.25} metalness={0.85} />
      </mesh>
    </group>
  );
}

function ServicesSceneContent({
  sceneMode,
  containerSize,
  doorsOpen,
  onToggleDoors,
  reducedMotion,
  isSoftwareGl,
}: {
  sceneMode: ServiceSceneMode;
  containerSize: '20ft' | '40ft';
  doorsOpen: boolean;
  onToggleDoors: () => void;
  reducedMotion: boolean;
  isSoftwareGl: boolean;
}) {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const truckRootRef = useRef<THREE.Group | null>(null);
  const chassisScaleRef = useRef<THREE.Group | null>(null);
  const rearBogieRef = useRef<THREE.Group | null>(null);
  const containerScaleRef = useRef<THREE.Group | null>(null);
  const rearDoorsPivotRef = useRef<THREE.Group | null>(null);
  const leftDoorRef = useRef<THREE.Group | null>(null);
  const rightDoorRef = useRef<THREE.Group | null>(null);

  const portGroupRef = useRef<THREE.Group | null>(null);
  const craneHookRef = useRef<THREE.Group | null>(null);
  const highwayGroupRef = useRef<THREE.Group | null>(null);
  const borderGroupRef = useRef<THREE.Group | null>(null);
  const borderBoomRef = useRef<THREE.Group | null>(null);
  const warehouseGroupRef = useRef<THREE.Group | null>(null);

  const cameraAutoGlideRef = useRef(true);
  const prevModeRef = useRef<ServiceSceneMode>(sceneMode);
  const prevSizeRef = useRef<'20ft' | '40ft'>(containerSize);
  const userInteractingRef = useRef(false);

  const containerTex = useMemo(
    () => createCorrugatedTex(gl.capabilities.getMaxAnisotropy()),
    [gl]
  );

  const cabGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.74, 0);
    s.lineTo(0.8, 0);
    s.lineTo(0.8, 1.38);
    s.lineTo(-0.22, 1.38);
    s.lineTo(-0.6, 0.88);
    s.lineTo(-0.74, 0.74);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.0,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    g.translate(0, 0, -0.5);
    g.computeVertexNormals();
    return g;
  }, []);

  useEffect(() => {
    return () => {
      containerTex.dispose();
      cabGeo.dispose();
    };
  }, [containerTex, cabGeo]);

  useEffect(() => {
    if (prevModeRef.current !== sceneMode || prevSizeRef.current !== containerSize) {
      prevModeRef.current = sceneMode;
      prevSizeRef.current = containerSize;
      cameraAutoGlideRef.current = true;
    }
  }, [sceneMode, containerSize]);

  const is40 = containerSize === '40ft';

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const speed = reducedMotion ? 100 : 6.0;
    const scaleTarget = is40 ? 1.0 : 0.56;

    // 1. Scale / slide 20ft vs 40ft container & chassis
    if (truckRootRef.current) {
      truckRootRef.current.position.x = THREE.MathUtils.damp(
        truckRootRef.current.position.x,
        is40 ? -0.9 : -0.2,
        speed,
        delta
      );
      if (!reducedMotion && !userInteractingRef.current) {
        const targetYaw =
          state.pointer.x * 0.08 + Math.sin(state.clock.elapsedTime * 0.25) * 0.05;
        truckRootRef.current.rotation.y = THREE.MathUtils.damp(
          truckRootRef.current.rotation.y,
          targetYaw,
          3.2,
          delta
        );
      }
    }
    if (chassisScaleRef.current) {
      chassisScaleRef.current.scale.x = THREE.MathUtils.damp(
        chassisScaleRef.current.scale.x,
        scaleTarget,
        speed,
        delta
      );
    }
    if (rearBogieRef.current) {
      rearBogieRef.current.position.x = THREE.MathUtils.damp(
        rearBogieRef.current.position.x,
        is40 ? 3.38 : 1.48,
        speed,
        delta
      );
    }
    if (containerScaleRef.current) {
      containerScaleRef.current.scale.x = THREE.MathUtils.damp(
        containerScaleRef.current.scale.x,
        scaleTarget,
        speed,
        delta
      );
    }
    if (rearDoorsPivotRef.current) {
      rearDoorsPivotRef.current.position.x = THREE.MathUtils.damp(
        rearDoorsPivotRef.current.position.x,
        4.45 * scaleTarget,
        speed,
        delta
      );
    }

    // 2. Doors swing open/close
    const targetAngle = doorsOpen ? 1.85 : 0;
    if (leftDoorRef.current) {
      leftDoorRef.current.rotation.y = THREE.MathUtils.damp(
        leftDoorRef.current.rotation.y,
        -targetAngle,
        7,
        delta
      );
    }
    if (rightDoorRef.current) {
      rightDoorRef.current.rotation.y = THREE.MathUtils.damp(
        rightDoorRef.current.rotation.y,
        targetAngle,
        7,
        delta
      );
    }

    // 3. Stage Diorama Transitions (Port / Highway / Border / Warehouse)
    if (portGroupRef.current) {
      portGroupRef.current.position.y = THREE.MathUtils.damp(
        portGroupRef.current.position.y,
        sceneMode === 'port' ? 0 : -5.5,
        5.5,
        delta
      );
    }
    if (craneHookRef.current && !reducedMotion) {
      const targetCraneY = sceneMode === 'port' ? 2.55 + Math.sin(state.clock.elapsedTime * 1.4) * 0.14 : 3.9;
      craneHookRef.current.position.y = THREE.MathUtils.damp(
        craneHookRef.current.position.y,
        targetCraneY,
        4.5,
        delta
      );
    }

    if (highwayGroupRef.current) {
      highwayGroupRef.current.position.y = THREE.MathUtils.damp(
        highwayGroupRef.current.position.y,
        sceneMode === 'highway' ? 0 : -4.5,
        5.5,
        delta
      );
    }

    if (borderGroupRef.current) {
      borderGroupRef.current.position.y = THREE.MathUtils.damp(
        borderGroupRef.current.position.y,
        sceneMode === 'border' ? 0 : -5.0,
        5.5,
        delta
      );
    }
    if (borderBoomRef.current) {
      borderBoomRef.current.rotation.z = THREE.MathUtils.damp(
        borderBoomRef.current.rotation.z,
        sceneMode === 'border' ? 0.62 : 0,
        4.5,
        delta
      );
    }

    if (warehouseGroupRef.current) {
      warehouseGroupRef.current.position.y = THREE.MathUtils.damp(
        warehouseGroupRef.current.position.y,
        sceneMode === 'warehouse' ? 0 : -5.0,
        5.5,
        delta
      );
    }

    // 4. Smooth Camera Transitions per Service Scene Mode
    if (cameraAutoGlideRef.current && controlsRef.current) {
      const m = is40 ? 1.05 : 0.88;
      if (sceneMode === 'port') _camTargetPos.set(-4.3 * m, 2.95, 5.5 * m);
      else if (sceneMode === 'highway') _camTargetPos.set(-3.2 * m, 2.25, 6.2 * m);
      else if (sceneMode === 'border') _camTargetPos.set(-5.6 * m, 2.35, 3.8 * m);
      else _camTargetPos.set(4.5 * m, 2.45, 5.1 * m);

      _lookTargetPos.set(0.2, 1.0, 0);

      if (reducedMotion) {
        state.camera.position.copy(_camTargetPos);
        controlsRef.current.target.copy(_lookTargetPos);
        cameraAutoGlideRef.current = false;
      } else {
        state.camera.position.x = THREE.MathUtils.damp(state.camera.position.x, _camTargetPos.x, 4.4, delta);
        state.camera.position.y = THREE.MathUtils.damp(state.camera.position.y, _camTargetPos.y, 4.4, delta);
        state.camera.position.z = THREE.MathUtils.damp(state.camera.position.z, _camTargetPos.z, 4.4, delta);
        controlsRef.current.target.x = THREE.MathUtils.damp(controlsRef.current.target.x, _lookTargetPos.x, 4.4, delta);
        controlsRef.current.target.y = THREE.MathUtils.damp(controlsRef.current.target.y, _lookTargetPos.y, 4.4, delta);
        controlsRef.current.target.z = THREE.MathUtils.damp(controlsRef.current.target.z, _lookTargetPos.z, 4.4, delta);
        if (state.camera.position.distanceTo(_camTargetPos) < 0.04) {
          cameraAutoGlideRef.current = false;
        }
      }
      controlsRef.current.update();
    }
  });

  return (
    <>
      <color attach="background" args={['#07111E']} />
      <fog attach="fog" args={['#07111E', 14, 30]} />

      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.3} position={[0, 6, 3]} scale={[12, 5, 1]} rotation={[Math.PI / 2.2, 0, 0]} color="#FFFFFF" />
        <Lightformer form="rect" intensity={1.2} position={[-6, 3, -4]} scale={[8, 4, 1]} rotation={[0, Math.PI / 3, 0]} color="#BAE6FD" />
        <Lightformer form="rect" intensity={1.1} position={[6, 2.5, 4]} scale={[6, 3, 1]} rotation={[0, -Math.PI / 3, 0]} color="#FDE68A" />
      </Environment>

      <hemisphereLight args={['#BAE6FD', '#0F172A', 0.92]} />
      <directionalLight
        position={[-6, 9, 6]}
        intensity={2.1}
        color="#FFF3D6"
        castShadow={!isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[7, 4, -5]} intensity={1.0} color="#38BDF8" />

      {/* Ground Yard & Road Lanes */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[48, 48]} />
        <meshStandardMaterial color="#0A1626" roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 1.35]}>
        <planeGeometry args={[20, 0.06]} />
        <meshBasicMaterial color="#D6A83E" transparent opacity={0.45} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -1.35]}>
        <planeGeometry args={[20, 0.06]} />
        <meshBasicMaterial color="#D6A83E" transparent opacity={0.45} />
      </mesh>

      <ContactShadows
        position={[0, 0.005, 0]}
        frames={1}
        resolution={256}
        scale={13}
        blur={1.8}
        opacity={0.42}
        far={2.8}
        color="#020617"
      />

      {/* STAGE 1: PORT GANTRY CRANE & YARD STACKS */}
      <group ref={portGroupRef} position={[0, 0, 0]}>
        <mesh position={[0.4, 2.1, -1.9]} castShadow>
          <boxGeometry args={[0.32, 4.2, 0.32]} />
          <meshStandardMaterial color="#D6A83E" roughness={0.42} metalness={0.5} />
        </mesh>
        <mesh position={[0.4, 2.1, 1.9]} castShadow>
          <boxGeometry args={[0.32, 4.2, 0.32]} />
          <meshStandardMaterial color="#D6A83E" roughness={0.42} metalness={0.5} />
        </mesh>
        <mesh position={[0.4, 4.15, 0]} castShadow>
          <boxGeometry args={[0.42, 0.35, 4.4]} />
          <meshStandardMaterial color="#D6A83E" roughness={0.4} metalness={0.5} />
        </mesh>
        <group ref={craneHookRef} position={[0.4, 2.55, 0]}>
          <mesh position={[0, 0.65, 0]}>
            <boxGeometry args={[0.1, 1.2, 0.1]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.3} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[2.1, 0.12, 1.15]} />
            <meshStandardMaterial color="#F3D48B" roughness={0.35} metalness={0.6} />
          </mesh>
        </group>
        {/* Background yard stacked containers */}
        <mesh position={[1.8, 0.55, -2.9]}>
          <boxGeometry args={[2.6, 1.1, 1.1]} />
          <meshStandardMaterial color="#193555" roughness={0.6} metalness={0.2} />
        </mesh>
      </group>

      {/* STAGE 2: HIGHWAY PORTAL & KILOMETER MARKER */}
      <group ref={highwayGroupRef} position={[0, -4.5, 0]}>
        <mesh position={[-3.4, 1.5, -1.8]}>
          <boxGeometry args={[0.16, 3.0, 0.16]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.35} metalness={0.7} />
        </mesh>
        <mesh position={[-3.4, 1.5, 1.8]}>
          <boxGeometry args={[0.16, 3.0, 0.16]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.35} metalness={0.7} />
        </mesh>
        <mesh position={[-3.4, 2.95, 0]}>
          <boxGeometry args={[0.18, 0.52, 3.9]} />
          <meshStandardMaterial color="#10243A" roughness={0.4} metalness={0.3} />
        </mesh>
      </group>

      {/* STAGE 3: UAE–OMAN CUSTOMS BORDER GATE */}
      <group ref={borderGroupRef} position={[0, -5.0, 0]}>
        <mesh position={[-3.6, 1.4, -1.65]}>
          <boxGeometry args={[0.34, 2.8, 0.34]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.45} metalness={0.2} />
        </mesh>
        <mesh position={[-3.6, 1.4, 1.65]}>
          <boxGeometry args={[0.34, 2.8, 0.34]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.45} metalness={0.2} />
        </mesh>
        <mesh position={[-3.6, 2.7, 0]}>
          <boxGeometry args={[0.45, 0.38, 3.8]} />
          <meshStandardMaterial color="#10243A" roughness={0.4} metalness={0.35} />
        </mesh>
        {/* Lifting Barrier Arm */}
        <group ref={borderBoomRef} position={[-3.6, 0.85, 1.4]}>
          <mesh position={[0, 0, -1.25]}>
            <boxGeometry args={[0.08, 0.08, 2.5]} />
            <meshStandardMaterial color="#D6A83E" roughness={0.35} metalness={0.5} />
          </mesh>
        </group>
      </group>

      {/* STAGE 4: WAREHOUSE LOADING DOCK */}
      <group ref={warehouseGroupRef} position={[0, -5.0, 0]}>
        <mesh position={[4.75, 1.25, 0]} receiveShadow>
          <boxGeometry args={[1.4, 2.5, 3.6]} />
          <meshStandardMaterial color="#1E293B" roughness={0.65} metalness={0.2} />
        </mesh>
        <mesh position={[4.02, 0.9, 0]}>
          <boxGeometry args={[0.08, 1.5, 1.6]} />
          <meshStandardMaterial color="#D6A83E" roughness={0.4} metalness={0.5} />
        </mesh>
      </group>

      {/* HERO TRUCK RIG */}
      <group ref={truckRootRef} position={[-0.9, 0, 0]}>
        {/* Tractor */}
        <group>
          <mesh position={[-1.3, 0.42, 0]} castShadow>
            <boxGeometry args={[2.35, 0.18, 0.9]} />
            <meshStandardMaterial color="#1E293B" roughness={0.55} metalness={0.5} />
          </mesh>
          <mesh geometry={cabGeo} position={[-1.6, 0.48, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#F1F5F9" roughness={0.38} metalness={0.14} />
          </mesh>
          <mesh position={[-2.07, 1.4, 0]} rotation={[0, 0, 0.56]}>
            <boxGeometry args={[0.06, 0.58, 0.92]} />
            <meshStandardMaterial color="#0B192B" roughness={0.08} metalness={0.35} />
          </mesh>
          <mesh position={[-2.4, 0.56, 0.38]}>
            <boxGeometry args={[0.05, 0.1, 0.17]} />
            <meshStandardMaterial color="#FEF9C3" emissive="#FDE047" emissiveIntensity={1.5} />
          </mesh>
          <mesh position={[-2.4, 0.56, -0.38]}>
            <boxGeometry args={[0.05, 0.1, 0.17]} />
            <meshStandardMaterial color="#FEF9C3" emissive="#FDE047" emissiveIntensity={1.5} />
          </mesh>
          <WheelMesh position={[-1.98, 0.33, 0.48]} />
          <WheelMesh position={[-1.98, 0.33, -0.48]} />
          <WheelMesh position={[-0.9, 0.33, 0.48]} />
          <WheelMesh position={[-0.9, 0.33, -0.48]} />
          <WheelMesh position={[-0.26, 0.33, 0.48]} />
          <WheelMesh position={[-0.26, 0.33, -0.48]} />
        </group>

        {/* Extendable Skeletal Chassis */}
        <group position={[-0.42, 0, 0]}>
          <group ref={chassisScaleRef}>
            <mesh position={[2.3, 0.58, 0.4]} castShadow>
              <boxGeometry args={[4.6, 0.13, 0.13]} />
              <meshStandardMaterial color="#334155" roughness={0.34} metalness={0.72} />
            </mesh>
            <mesh position={[2.3, 0.58, -0.4]} castShadow>
              <boxGeometry args={[4.6, 0.13, 0.13]} />
              <meshStandardMaterial color="#334155" roughness={0.34} metalness={0.72} />
            </mesh>
          </group>

          <group ref={rearBogieRef} position={[3.38, 0, 0]}>
            <WheelMesh position={[-0.5, 0.33, 0.48]} />
            <WheelMesh position={[-0.5, 0.33, -0.48]} />
            <WheelMesh position={[0, 0.33, 0.48]} />
            <WheelMesh position={[0, 0.33, -0.48]} />
            <WheelMesh position={[0.5, 0.33, 0.48]} />
            <WheelMesh position={[0.5, 0.33, -0.48]} />
          </group>
        </group>

        {/* Corrugated Container + Clickable Rear Doors */}
        <group position={[-0.36, 0.68, 0]}>
          <group ref={containerScaleRef}>
            <mesh position={[2.225, 0.56, 0]} castShadow receiveShadow>
              <boxGeometry args={[4.45, 1.12, 1.12]} />
              <meshStandardMaterial map={containerTex} roughness={0.5} metalness={0.28} />
            </mesh>
            <mesh position={[3.8, 0.26, 0.18]}>
              <boxGeometry args={[0.6, 0.4, 0.38]} />
              <meshStandardMaterial color="#D97706" roughness={0.75} metalness={0.05} />
            </mesh>
          </group>

          <group
            ref={rearDoorsPivotRef}
            position={[4.45, 0.56, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onToggleDoors();
            }}
          >
            <group ref={leftDoorRef} position={[0, 0, 0.56]}>
              <mesh position={[0.02, 0, -0.28]}>
                <boxGeometry args={[0.05, 1.08, 0.54]} />
                <meshStandardMaterial color="#0F263E" roughness={0.45} metalness={0.42} />
              </mesh>
            </group>
            <group ref={rightDoorRef} position={[0, 0, -0.56]}>
              <mesh position={[0.02, 0, 0.28]}>
                <boxGeometry args={[0.05, 1.08, 0.54]} />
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
        minDistance={3.4}
        maxDistance={12}
        minPolarAngle={0.24}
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

/** Hero + Service-Linked 3D Diorama */
export function Services3DShowcase({
  sceneMode,
  onChangeSceneMode,
  containerSize,
  onChangeContainerSize,
  isRtl = false,
}: Services3DShowcaseProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [force2D, setForce2D] = useState(false);

  const webglProbe = useMemo(() => detectSoftwareWebGL(), []);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Pause rendering loop cleanly when off-screen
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
        <Services2DFallback
          sceneMode={sceneMode}
          onChangeSceneMode={onChangeSceneMode}
          containerSize={containerSize}
          onChangeContainerSize={onChangeContainerSize}
          isRtl={isRtl}
        />
        {webglProbe.supported && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setForce2D(false)}
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md border border-white/20 bg-[#10243A] text-white cursor-pointer"
            >
              {isRtl ? 'عرض مشهد 3D' : 'Switch to 3D Scene'}
            </button>
          </div>
        )}
      </div>
    );
  }

  const modeLabels: Array<{ id: ServiceSceneMode; en: string; ar: string }> = [
    { id: 'port', en: 'Port Crane', ar: 'الميناء' },
    { id: 'highway', en: 'Highway', ar: 'الطريق' },
    { id: 'border', en: 'Border Gate', ar: 'الحدود' },
    { id: 'warehouse', en: 'Warehouse', ar: 'المستودع' },
  ];

  return (
    <div
      ref={hostRef}
      className="relative w-full h-[380px] sm:h-[450px] rounded-xl overflow-hidden border border-white/15 bg-[#07111E]"
    >
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div className="w-full h-full">
        <Canvas
          frameloop={inView ? 'always' : 'demand'}
          shadows={!webglProbe.isSoftwareGl}
          dpr={webglProbe.isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [-4.4, 2.9, 5.5], fov: 40, near: 0.1, far: 80 }}
          gl={{
            antialias: !webglProbe.isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          aria-label={
            isRtl
              ? 'مشهد ثلاثي الأبعاد لخدمات نقل حاويات 20 و40 قدم في الموانئ والحدود'
              : 'Interactive 3D container trucking scene across port, highway, border gate, and warehouse'
          }
        >
          <ServicesSceneContent
            sceneMode={sceneMode}
            containerSize={containerSize}
            doorsOpen={doorsOpen}
            onToggleDoors={() => setDoorsOpen((d) => !d)}
            reducedMotion={reducedMotion}
            isSoftwareGl={webglProbe.isSoftwareGl}
          />
        </Canvas>
      </div>

      {/* Top-left static scene readout */}
      <div
        className={`pointer-events-none absolute top-3.5 ${
          isRtl ? 'right-3.5 text-right' : 'left-3.5 text-left'
        } z-10 rounded-lg bg-[#0B192B]/90 border border-white/15 px-3 py-1.5 text-white`}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D6A83E]">
          {isRtl
            ? modeLabels.find((m) => m.id === sceneMode)?.ar
            : modeLabels.find((m) => m.id === sceneMode)?.en}
        </p>
        <p className="text-[11px] font-mono text-slate-200 tabular-nums">
          {containerSize.toUpperCase()} ISO ·{' '}
          {isRtl ? 'انقر على الأبواب الخلفية للفتح' : 'Click rear doors to open'}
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
                  onClick={() => onChangeContainerSize(sz)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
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
                onClick={() => setDoorsOpen((d) => !d)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-md font-semibold inline-flex items-center gap-1 border cursor-pointer ${
                  doorsOpen
                    ? 'bg-white text-[#10243A] border-white'
                    : 'bg-[#10243A] text-slate-200 border-white/15 hover:border-[#D6A83E]'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                <span>{isRtl ? 'الأبواب' : 'Doors'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {modeLabels.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeSceneMode(m.id)}
                  className={`min-h-[36px] px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    sceneMode === m.id
                      ? 'bg-white/20 text-[#F3D48B]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isRtl ? m.ar : m.en}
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
