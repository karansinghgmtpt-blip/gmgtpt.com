import React, { forwardRef, useEffect, useImperativeHandle, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls as ThreeOrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type OrbitControlsImpl = ThreeOrbitControls;

export interface LightOrbitControlsProps {
  makeDefault?: boolean;
  enableDamping?: boolean;
  dampingFactor?: number;
  enablePan?: boolean;
  enableZoom?: boolean;
  minDistance?: number;
  maxDistance?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

/**
 * Lightweight native-Three OrbitControls wrapper replacing @react-three/drei
 * (avoids ~108 MB of transitive drei dependencies such as hls.js, stats-gl, @mediapipe).
 */
export const LightOrbitControls = forwardRef<ThreeOrbitControls, LightOrbitControlsProps>(
  function LightOrbitControls(
    {
      enableDamping = true,
      dampingFactor = 0.07,
      enablePan = false,
      enableZoom = true,
      minDistance = 0,
      maxDistance = Infinity,
      minPolarAngle = 0,
      maxPolarAngle = Math.PI,
      onStart,
      onEnd,
    },
    forwardedRef
  ) {
    const { camera, gl } = useThree();
    const controls = useMemo(
      () => new ThreeOrbitControls(camera, gl.domElement),
      [camera, gl.domElement]
    );

    useImperativeHandle(forwardedRef, () => controls, [controls]);

    useEffect(() => {
      controls.enableDamping = enableDamping;
      controls.dampingFactor = dampingFactor;
      controls.enablePan = enablePan;
      controls.enableZoom = enableZoom;
      controls.minDistance = minDistance;
      controls.maxDistance = maxDistance;
      controls.minPolarAngle = minPolarAngle;
      controls.maxPolarAngle = maxPolarAngle;
    }, [
      controls,
      enableDamping,
      dampingFactor,
      enablePan,
      enableZoom,
      minDistance,
      maxDistance,
      minPolarAngle,
      maxPolarAngle,
    ]);

    useEffect(() => {
      const handleStart = () => onStart?.();
      const handleEnd = () => onEnd?.();
      controls.addEventListener('start', handleStart);
      controls.addEventListener('end', handleEnd);
      return () => {
        controls.removeEventListener('start', handleStart);
        controls.removeEventListener('end', handleEnd);
      };
    }, [controls, onStart, onEnd]);

    useEffect(() => {
      return () => {
        controls.dispose();
      };
    }, [controls]);

    useFrame(() => {
      controls.update();
    });

    return null;
  }
);

/**
 * Generates an environment PMREM map from Three's built-in RoomEnvironment
 * with zero external dependencies.
 */
export function LightEnvironment({ intensity = 0.85 }: { intensity?: number }) {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    const prevEnv = scene.environment;
    scene.environment = target.texture;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = intensity;
    }
    return () => {
      scene.environment = prevEnv;
      target.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, intensity]);

  return null;
}

/**
 * Fast radial gradient ground shadow plane (replaces multi-pass ContactShadows).
 */
export function LightGroundShadow({
  position = [0, 0.005, 0],
  scale = 13,
  opacity = 0.42,
  color = '#020617',
}: {
  position?: [number, number, number];
  scale?: number;
  opacity?: number;
  color?: string;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
      grad.addColorStop(0, color);
      grad.addColorStop(0.55, color);
      grad.addColorStop(1, 'rgba(2,6,23,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, [color]);

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={position}>
      <planeGeometry args={[scale, scale * 0.45]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={opacity}
        depthWrite={false}
      />
    </mesh>
  );
}
