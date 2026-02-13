"use client";

import { useMemo, useRef, useState } from "react";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Copy, Move, RotateCw, Trash2 } from "lucide-react";
import * as THREE from "three";

interface Layer3DControlsProps {
  layerId: string;
  position: THREE.Vector3;
  size: { width: number; height: number };
  onDelete: () => void;
  onDuplicate: () => void;
  onStartDrag: () => void;
  onRotate: () => void;
  /** Skip per-frame pulse animation on low-end devices */
  reducedMotion?: boolean;
}

export function Layer3DControls({
  layerId,
  position,
  size,
  onDelete,
  onDuplicate,
  onStartDrag,
  onRotate,
  reducedMotion = false,
}: Layer3DControlsProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const fillMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const outlineMaterialRef = useRef<THREE.LineBasicMaterial>(null);
  const pulseRef = useRef(0);
  const lastPulseUpdateRef = useRef(0);
  const [hovered, setHovered] = useState(false);

  const outlineGeometry = useMemo(
    () => new THREE.PlaneGeometry(size.width, size.height),
    [size.width, size.height],
  );

  useFrame((_, delta) => {
    // On reduced motion / low-end: skip per-frame pulse, use static opacity
    if (reducedMotion) {
      if (fillMaterialRef.current) {
        fillMaterialRef.current.opacity = hovered ? 0.25 : 0.1;
        fillMaterialRef.current.color.set(hovered ? "#111111" : "#ffffff");
      }
      if (outlineMaterialRef.current) {
        outlineMaterialRef.current.opacity = hovered ? 0.9 : 0.6;
        outlineMaterialRef.current.color.set(hovered ? "#111111" : "#9ca3af");
      }
      return;
    }

    // Throttle pulse to ~20fps (50ms) to save CPU on mid-range devices
    const now = performance.now();
    if (now - lastPulseUpdateRef.current < 50) return;
    lastPulseUpdateRef.current = now;

    pulseRef.current = (pulseRef.current + delta * 1.5) % 1;
    const intensity = hovered
      ? 0.35 + 0.25 * Math.sin(pulseRef.current * Math.PI * 2)
      : 0.1;

    if (fillMaterialRef.current) {
      fillMaterialRef.current.opacity = intensity;
      fillMaterialRef.current.color.set(hovered ? "#111111" : "#ffffff");
    }

    if (outlineMaterialRef.current) {
      outlineMaterialRef.current.opacity = hovered ? 0.9 : 0.6;
      outlineMaterialRef.current.color.set(hovered ? "#111111" : "#9ca3af");
    }
  });

  return (
    <group
      position={position}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <mesh ref={meshRef}>
        <planeGeometry args={[size.width, size.height]} />
        <meshBasicMaterial
          ref={fillMaterialRef}
          transparent
          opacity={hovered ? 0.2 : 0.1}
          color={hovered ? "#111111" : "#ffffff"}
          side={THREE.DoubleSide}
        />
      </mesh>

      <lineSegments>
        <edgesGeometry args={[outlineGeometry]} />
        <lineBasicMaterial
          ref={outlineMaterialRef}
          color="#111111"
          linewidth={2}
          transparent
          opacity={0.8}
        />
      </lineSegments>

      <Html
        position={[0, size.height / 2 + 0.2, 0]}
        center
        distanceFactor={5}
        style={{ pointerEvents: "auto", userSelect: "none" }}
      >
        <div className="mb-1 flex items-center gap-2 rounded-md border border-gray-200 bg-white/90 px-2 py-1 text-[10px] font-semibold text-slate-700 shadow-md">
          <span className="tracking-wide uppercase">Layer</span>
          <span className="text-slate-500">{layerId.slice(0, 8)}</span>
          <span className="text-slate-400">Move: drag · Rotate: button</span>
        </div>
      </Html>

      <Html
        position={[0, -size.height / 2 - 0.2, 0]}
        center
        distanceFactor={5}
        style={{ pointerEvents: "auto", userSelect: "none" }}
      >
        <div className="flex gap-3 rounded-2xl border border-white/20 bg-white/60 p-2 shadow-xl backdrop-blur-md">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onStartDrag();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 backdrop-blur-sm transition-all active:scale-95"
            title="Move layer"
          >
            <Move className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRotate();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-500/10 text-green-600 backdrop-blur-sm transition-all active:scale-95"
            title="Rotate 15°"
          >
            <RotateCw className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-200 text-gray-800 backdrop-blur-sm transition-all active:scale-95"
            title="Duplicate layer"
          >
            <Copy className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 backdrop-blur-sm transition-all active:scale-95"
            title="Delete layer"
          >
            <Trash2 className="h-5 w-5" />
          </button>
        </div>
      </Html>
    </group>
  );
}
