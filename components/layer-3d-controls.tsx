"use client"

import { useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Html } from '@react-three/drei'
import { Copy, Trash2, Move, RotateCw } from 'lucide-react'

interface Layer3DControlsProps {
  layerId: string
  position: THREE.Vector3
  size: { width: number; height: number }
  onDelete: () => void
  onDuplicate: () => void
  onStartDrag: () => void
  onRotate: () => void
}

export function Layer3DControls({
  layerId,
  position,
  size,
  onDelete,
  onDuplicate,
  onStartDrag,
  onRotate
}: Layer3DControlsProps) {
  const meshRef = useRef<THREE.Mesh>(null)
  const [hovered, setHovered] = useState(false)

  return (
    <group position={position}>
      {/* Visual boundary box */}
      <mesh ref={meshRef}>
        <planeGeometry args={[size.width, size.height]} />
        <meshBasicMaterial
          transparent
          opacity={hovered ? 0.2 : 0.1}
          color={hovered ? "#3b82f6" : "#ffffff"}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Outline */}
      <lineSegments>
        <edgesGeometry args={[new THREE.PlaneGeometry(size.width, size.height)]} />
        <lineBasicMaterial color="#3b82f6" linewidth={2} />
      </lineSegments>

      {/* Control buttons */}
      <Html
        position={[0, size.height / 2 + 0.15, 0]}
        center
        distanceFactor={5}
        style={{
          pointerEvents: 'auto',
          userSelect: 'none'
        }}
      >
        <div className="flex gap-1 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg p-1 border border-gray-200">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onStartDrag()
            }}
            className="p-2 hover:bg-blue-100 rounded transition-colors"
            title="Move"
          >
            <Move className="w-4 h-4 text-blue-600" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onRotate()
            }}
            className="p-2 hover:bg-green-100 rounded transition-colors"
            title="Rotate"
          >
            <RotateCw className="w-4 h-4 text-green-600" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onDuplicate()
            }}
            className="p-2 hover:bg-purple-100 rounded transition-colors"
            title="Duplicate"
          >
            <Copy className="w-4 h-4 text-purple-600" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onDelete()
            }}
            className="p-2 hover:bg-red-100 rounded transition-colors"
            title="Delete"
          >
            <Trash2 className="w-4 h-4 text-red-600" />
          </button>
        </div>
      </Html>
    </group>
  )
}
