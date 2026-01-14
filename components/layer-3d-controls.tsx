"use client";

import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import { Copy, Trash2, Move, RotateCw } from "lucide-react";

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
        <div className="flex items-center gap-2 mb-1 px-2 py-1 rounded-md bg-white/90 shadow-md border border-gray-200 text-[10px] font-semibold text-slate-700">
          <span className="uppercase tracking-wide">Layer</span>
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
        <div className="flex gap-1 bg-white/95 backdrop-blur-sm rounded-lg shadow-lg p-1 border border-gray-200">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onStartDrag();
            }}
            className="p-2 hover:bg-blue-100 rounded transition-colors text-blue-700"
            title="Move layer"
          >
            <Move className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRotate();
            }}
            className="p-2 hover:bg-green-100 rounded transition-colors text-green-700"
            title="Rotate 15°"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="p-2 hover:bg-purple-100 rounded transition-colors text-purple-700"
            title="Duplicate layer"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-2 hover:bg-red-100 rounded transition-colors text-red-700"
            title="Delete layer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </Html>
    </group>
  );
}
