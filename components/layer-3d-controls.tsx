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
}

export function Layer3DControls({
  layerId,
  position,
  size,
  onDelete,
  onDuplicate,
  onStartDrag,
  onRotate,
}: Layer3DControlsProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const fillMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const outlineMaterialRef = useRef<THREE.LineBasicMaterial>(null);
  const pulseRef = useRef(0);
  const [hovered, setHovered] = useState(false);

  const outlineGeometry = useMemo(
    () => new THREE.PlaneGeometry(size.width, size.height),
    [size.width, size.height],
  );

  useFrame((_, delta) => {
    pulseRef.current = (pulseRef.current + delta * 1.5) % 1;
    const intensity = hovered
      ? 0.35 + 0.25 * Math.sin(pulseRef.current * Math.PI * 2)
      : 0.1;

    if (fillMaterialRef.current) {
      fillMaterialRef.current.opacity = intensity;
      fillMaterialRef.current.color.set(hovered ? "#2563eb" : "#ffffff");
    }

    if (outlineMaterialRef.current) {
      outlineMaterialRef.current.opacity = hovered ? 0.9 : 0.6;
      outlineMaterialRef.current.color.set(hovered ? "#2563eb" : "#7c8a9a");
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
          color={hovered ? "#3b82f6" : "#ffffff"}
          side={THREE.DoubleSide}
        />
      </mesh>

      <lineSegments>
        <edgesGeometry args={[outlineGeometry]} />
        <lineBasicMaterial
          ref={outlineMaterialRef}
          color="#3b82f6"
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
        <div className="flex gap-1 rounded-lg border border-gray-200 bg-white/95 p-1 shadow-lg backdrop-blur-sm">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onStartDrag();
            }}
            className="rounded p-2 text-blue-700 transition-colors hover:bg-blue-100"
            title="Move layer"
          >
            <Move className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRotate();
            }}
            className="rounded p-2 text-green-700 transition-colors hover:bg-green-100"
            title="Rotate 15°"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="rounded p-2 text-purple-700 transition-colors hover:bg-purple-100"
            title="Duplicate layer"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="rounded p-2 text-red-700 transition-colors hover:bg-red-100"
            title="Delete layer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </Html>
    </group>
  );
}
