"use client"

import type React from "react"

import { Canvas, useThree, extend, useFrame, createPortal } from "@react-three/fiber"
import { OrbitControls, PerspectiveCamera, Environment, useGLTF, Decal, useTexture, ContactShadows } from "@react-three/drei"
import { Suspense, useState, useEffect, useRef, useMemo, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Upload, ShoppingCart, Loader2, Plus, Trash2, Move, Type, Image as ImageIcon, Box, Search, Download, Video } from "lucide-react"

import { addToCart } from "@/app/actions/cart"
import { useToast } from "@/hooks/use-toast"
import { AdvancedColorPicker } from "@/components/ui/advanced-color-picker"
import { GradientPicker } from "@/components/ui/gradient-picker"
import { ColorRecommender } from "@/components/ui/color-recommender"
import { ColorHarmonyAnalyzer } from "@/components/ui/color-harmony-analyzer"
import { ColorPaletteManager } from "@/components/ui/color-palette-manager"
import { ColorHistory } from "@/components/ui/color-history"
import * as THREE from "three"
import { PivotControls } from "@react-three/drei"
import { getModels, type ModelCategory } from "@/app/actions/models"
import { formatPrice, getCurrencyData } from "@/lib/currency"


interface DecalData {
  id: string
  type: "text" | "image"
  url: string // Data URL for text or Blob URL for image
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
  meshId?: string // The UUID of the mesh this decal is attached to
}

interface CustomizationState {
  color: string
  material: "standard" | "metallic" | "matte"
  roughness: number
  metalness: number
  useGradient: boolean
  gradient?: { stops: Array<{ color: string; position: number }>; angle: number }
}

interface MeshInfo {
  id: string
  name: string
}

// Function to generate text texture
const createTextTexture = (text: string, color: string, font: string = "Arial") => {
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")
  if (!ctx) return ""

  // Set canvas size (large enough for quality)
  canvas.width = 1024
  canvas.height = 1024

  // Clear
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  // Configure text
  ctx.font = `bold 200px ${font}`
  ctx.fillStyle = color
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"

  // Draw text
  ctx.fillText(text, canvas.width / 2, canvas.height / 2)

  return canvas.toDataURL("image/png")
}

function Model({
  modelUrl,
  customization,
  decals,
  updateDecal,
  selectedDecalId,
  setSelectedDecalId,
  onTargetFound,
  placementMode,
  onDecalPlace,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
}: {
  modelUrl: string
  customization: CustomizationState
  decals: DecalData[]
  updateDecal: (id: string, updates: Partial<DecalData>) => void
  selectedDecalId: string | null
  setSelectedDecalId: (id: string | null) => void
  onTargetFound?: (data: { center: THREE.Vector3; size: THREE.Vector3; autoPosition?: THREE.Vector3; autoRotation?: THREE.Euler; meshId?: string }) => void
  placementMode: 'text' | 'image' | null
  onDecalPlace: (position: THREE.Vector3, rotation: THREE.Euler, meshId: string) => void
  meshColorOverrides: Record<string, string>
  onMeshSelect: (id: string | null) => void
  onMeshesReady?: (meshes: MeshInfo[]) => void
}) {
  const { scene } = useGLTF(modelUrl)
  const groupRef = useRef<THREE.Group>(null)
  const [meshes, setMeshes] = useState<{ [key: string]: THREE.Mesh }>({})


  // Normalize model: center at origin and scale to fit unit size
  const { normalizedScene, scale, center } = useMemo(() => {
    // Clone the scene to avoid mutating the cached original
    const clonedScene = scene.clone(true)

    // Calculate bounding box
    const box = new THREE.Box3().setFromObject(clonedScene)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())

    // Find the largest dimension
    const maxDim = Math.max(size.x, size.y, size.z)

    // Target size - model should fit in a 2x2x2 cube
    const targetSize = 2
    const scale = maxDim > 0 ? targetSize / maxDim : 1

    return { normalizedScene: clonedScene, scale, center }
  }, [scene, modelUrl])

  useEffect(() => {
    if (!normalizedScene) return

    const meshMap: { [key: string]: THREE.Mesh } = {}
    const meshInfos: MeshInfo[] = []
    let meshCounter = 1

    normalizedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh
        meshMap[mesh.uuid] = mesh

        const defaultName = mesh.name?.trim() || `Mesh ${meshCounter}`
        meshInfos.push({ id: mesh.uuid, name: defaultName })
        meshCounter += 1
      }
    })

    setMeshes(meshMap)
    onMeshesReady?.(meshInfos)
  }, [normalizedScene, onMeshesReady])

  // Apply customizations to all meshes
  useEffect(() => {
    normalizedScene.traverse((child: any) => {
      if (child.isMesh) {
        child.material = child.material.clone()
        const appliedColor = meshColorOverrides[child.uuid] ?? customization.color
        child.material.color.set(appliedColor)

        if (customization.material === "metallic") {
          child.material.metalness = 0.9
          child.material.roughness = 0.2
        } else if (customization.material === "matte") {
          child.material.metalness = 0
          child.material.roughness = 0.8
        } else {
          child.material.metalness = customization.metalness
          child.material.roughness = customization.roughness
        }
      }
    })
  }, [normalizedScene, customization, meshColorOverrides])

  // Determine the target mesh for decals (usually the largest mesh or the first one)
  const targetMesh = useMemo((): THREE.Mesh | null => {
    let target: THREE.Mesh | null = null
    let maxVolume = 0
    let planeMesh: THREE.Mesh | null = null

    normalizedScene.traverse((child: any) => {
      if (child.isMesh) {
        // Prioritize mesh with 'Plane' in name (case insensitive)
        if (child.name && child.name.toLowerCase().includes('plane')) {
          planeMesh = child
        }

        // Simple heuristic: largest geometry box
        if (child.geometry) {
          child.geometry.computeBoundingBox()
          const box = child.geometry.boundingBox
          if (box) {
            const volume = (box.max.x - box.min.x) * (box.max.y - box.min.y) * (box.max.z - box.min.z)
            if (volume > maxVolume) {
              maxVolume = volume
              target = child
            }
          }
        }
        // Fallback to first if volume calc fails or 0
        if (!target) target = child
      }
    })
    return planeMesh || target
  }, [normalizedScene])

  const handleMeshClick = (e: any) => {
    e.stopPropagation()
    if (!placementMode) {
      setSelectedDecalId(null)
      onMeshSelect(e.object.uuid)
      return
    }
    // Calculate rotation based on normal
    const normal = e.face.normal.clone()
    // Transform normal to world space if needed, but here we are in local space of the mesh? 
    // Three.js raycast event usually gives `face` with normal.
    // We need to align the decal to this normal.
    // Create a dummy object to look at the normal
    const n = normal.clone()
    n.transformDirection(e.object.matrixWorld)

    const dummy = new THREE.Object3D()
    dummy.lookAt(n)
    const rotation = dummy.rotation

    // Convert point to local space of the group
    const point = e.point.clone()
    if (groupRef.current) {
      groupRef.current.worldToLocal(point)
    }

    onDecalPlace(point, rotation, e.object.uuid)
  }

  // Report target dims and auto-placement info
  useEffect(() => {
    if (targetMesh && targetMesh.geometry) {
      targetMesh.geometry.computeBoundingBox()
      const box = targetMesh.geometry.boundingBox
      if (box) {
        const size = new THREE.Vector3()
        box.getSize(size)
        const center = new THREE.Vector3()
        box.getCenter(center)

        // Calculate auto-placement position/rotation
        // We need to transform the local center/rotation of the targetMesh into the groupRef space
        // because decals are children of groupRef.

        let position = center.clone()
        let rotation = new THREE.Euler(0, 0, 0)

        // This is tricky because the mesh might be untransformed inside normalizedScene
        // but normalizedScene is scaled/positioned in the primitive.
        // However, we can approximate valid rotation from the mesh's normal or rotation.
        // For 'Plane' meshes in these GLBs, they are often flat.

        // Let's attempt to use the mesh's world transform logic but partially simulated
        // Since we are inside the component loop, we can rely on standard Three.js
        if (targetMesh.parent) {
          targetMesh.updateMatrixWorld()
        }

        // Use the mesh's rotation as a base
        rotation = targetMesh.rotation.clone()

        // If it's a "Plane", we often want to place it slightly off the surface in the direction of the normal
        // But Decal component handles projection. We just need a good center point and orientation.
        // center is in local space of targetMesh (geometry space).

        // We need to map this local point (center) to the <primitive> space?
        // Wait, <primitive> uses 'normalizedScene' which IS the parent hierarchy root for practical purposes here.
        // If targetMesh is a child of normalizedScene, we just need its transform relative to normalizedScene.
        // Then apply primitive's scale/position.

        // Simpler approach: Just pass the mesh properties, let the parent decide?
        // No, we need to pass ready-to-use values.

        // Let's assume the "Plane" is oriented correctly for the label.

        // Transform center to world space (of the scene graph inside <Model>)
        // Then transform to local space of `groupRef`.
        // Since `groupRef` contains `primitive`, and `primitive` has transforms:
        // P_group = P_primitive_local_space
        // P_primitive_local = P_mesh_world * ... 

        // Let's do this: calculate it relative to the mesh ID.
        // The Decal component takes `position` and `rotation`.
        // If we place the Decal, it will be a child of `groupRef`.
        // So we need coordinates in `groupRef` space.

        // We can get this by:
        // 1. targetMesh.updateMatrixWorld()
        // 2. vector.copy(center).applyMatrix4(targetMesh.matrixWorld) -> World Space
        // 3. groupRef.current.worldToLocal(vector) -> Group Space

        // We can't easily do updateMatrixWorld inside render loop without side effects, 
        // but useEffect is fine.

        if (groupRef.current) {
          // Force update to ensure matrices are correct after load
          groupRef.current.updateMatrixWorld(true)

          const worldPos = center.clone().applyMatrix4(targetMesh.matrixWorld)
          const localPosInGroup = groupRef.current.worldToLocal(worldPos.clone())

          position = localPosInGroup

          // For rotation:
          // The Decal needs an orientation.
          // If the Plane is the target, we likely want the Decal to match the Plane's orientation.
          // We can get the quaternion in world space, then convert to group space.
          const worldQuat = new THREE.Quaternion()
          targetMesh.getWorldQuaternion(worldQuat)

          // Convert world quat to local quat relative to group
          // q_local = q_parent_inverse * q_world
          const groupQuat = new THREE.Quaternion()
          groupRef.current.getWorldQuaternion(groupQuat)
          const localQuat = groupQuat.clone().invert().multiply(worldQuat)

          rotation = new THREE.Euler().setFromQuaternion(localQuat)
        }

        if (onTargetFound) {
          // @ts-ignore - extending the callback
          onTargetFound({ center, size, autoPosition: position, autoRotation: rotation, meshId: targetMesh.uuid })
        }
      }
    }
  }, [targetMesh, onTargetFound, scale, center])


  return (
    <group ref={groupRef}>
      {/* Apply scale and offset to center and normalize the model */}
      <primitive
        object={normalizedScene}
        scale={[scale, scale, scale]}
        position={[-center.x * scale, -center.y * scale, -center.z * scale]}
        onClick={handleMeshClick}
        onPointerMissed={(e: any) => {
          if (!placementMode) {
            setSelectedDecalId(null)
            onMeshSelect(null)
          }
        }}
      />
      {Object.keys(meshes).length > 0 && (
        <>
          {decals.map((decal) => {
            const target = decal.meshId ? meshes[decal.meshId] : targetMesh
            if (!target) return null
            return (
              <DecalItem
                key={decal.id}
                decal={decal}
                isSelected={selectedDecalId === decal.id}
                onSelect={() => setSelectedDecalId(decal.id)}
                onUpdate={(updates) => updateDecal(decal.id, updates)}
                targetMesh={target}
              />
            )
          })}
        </>
      )}
    </group>
  )
}

function DecalItem({ decal, isSelected, onSelect, onUpdate, targetMesh }: {
  decal: DecalData,
  isSelected: boolean,
  onSelect: () => void,
  onUpdate: (updates: Partial<DecalData>) => void
  targetMesh: THREE.Mesh
}) {
  const texture = useTexture(decal.url)
  // Create a stable ref-like object for the Decal component
  const meshRef = useMemo(() => ({ current: targetMesh }), [targetMesh])

  return (
    <PivotControls
      visible={isSelected}
      activeAxes={[true, true, true]}
      scale={0.5}
      onDrag={(l, dl, w, dw) => {
        // Optional: sync transform back to state
      }}
      disableAxes={!isSelected}
      disableSliders={!isSelected}
      disableRotations={!isSelected}
      autoTransform={true}
      anchor={[0, 0, 0]}
    >
      <Decal
        mesh={meshRef}
        position={decal.position}
        rotation={decal.rotation}
        // Force a deep projection box (Z) to ensure we catch the surface
        scale={[decal.scale[0], decal.scale[1], 1]}
        onClick={(e) => {
          e.stopPropagation()
          onSelect()
        }}
      >
        <meshPhysicalMaterial
          map={texture}
          transparent
          polygonOffset
          polygonOffsetFactor={-10} // Stronger offset to prevent z-fighting
          depthTest={true}
          depthWrite={false} // Crucial for transparent decals to not occlusion cull things behind them improperly
          roughness={0.5}
          metalness={0.1}
        />
      </Decal>
    </PivotControls>
  )
}

function CameraController({ modelUrl }: { modelUrl: string }) {
  const { camera, controls } = useThree()
  const controlsRef = useRef<any>(null)

  useEffect(() => {
    // Model is now normalized to ~2 units, so set fixed camera position
    const distance = 5
    camera.position.set(distance * 0.6, distance * 0.4, distance)
    camera.lookAt(0, 0, 0)

    if (controls && "target" in controls) {
      ; (controls as any).target.set(0, 0, 0)
        ; (controls as any).update()
    }

    camera.updateProjectionMatrix()
  }, [camera, controls, modelUrl])

  return null
}

function Scene({
  modelUrl,
  customization,
  decals,
  updateDecal,
  selectedDecalId,
  setSelectedDecalId,
  onTargetFound,
  placementMode,
  onDecalPlace,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
  currentCategory,
  autoRotate,
}: {
  modelUrl: string
  customization: CustomizationState
  decals: DecalData[]
  updateDecal: (id: string, updates: Partial<DecalData>) => void
  selectedDecalId: string | null
  setSelectedDecalId: (id: string | null) => void
  onTargetFound?: (data: { center: THREE.Vector3; size: THREE.Vector3; autoPosition?: THREE.Vector3; autoRotation?: THREE.Euler; meshId?: string }) => void
  placementMode: 'text' | 'image' | null
  onDecalPlace: (position: THREE.Vector3, rotation: THREE.Euler, meshId: string) => void
  meshColorOverrides: Record<string, string>
  onMeshSelect: (id: string | null) => void
  onMeshesReady?: (meshes: MeshInfo[]) => void
  currentCategory: string
  autoRotate: boolean
}) {
  const preset = MODEL_PRESETS[currentCategory] || MODEL_PRESETS.default

  return (
    <>
      <PerspectiveCamera makeDefault position={preset.cameraPos} fov={45} />
      <OrbitControls
        enablePan={true}
        enableZoom={true}
        enableRotate={true}
        autoRotate={autoRotate}
        autoRotateSpeed={4}
        minDistance={2}
        maxDistance={15}
        target={[0, 0, 0]}
      />
      <ambientLight intensity={preset.intensity} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <Environment preset={preset.env as any} />
      <ContactShadows position={[0, -2, 0]} opacity={0.4} scale={10} blur={2.5} far={10} />


      <Suspense fallback={null}>
        <Model
          modelUrl={modelUrl}
          customization={customization}
          decals={decals}
          updateDecal={updateDecal}
          selectedDecalId={selectedDecalId}
          setSelectedDecalId={setSelectedDecalId}
          onTargetFound={onTargetFound}
          placementMode={placementMode}
          onDecalPlace={onDecalPlace}
          meshColorOverrides={meshColorOverrides}
          onMeshSelect={onMeshSelect}
          onMeshesReady={onMeshesReady}
        />
        <CameraController modelUrl={modelUrl} />
      </Suspense>
    </>
  )
}

const MATERIAL_PRESETS = [
  { id: "standard", name: "Standard", roughness: 0.5, metalness: 0.5 },
  { id: "metallic", name: "Metallic", roughness: 0.2, metalness: 0.9 },
  { id: "matte", name: "Matte", roughness: 0.8, metalness: 0 },
]

const COLOR_OPTIONS = [
  // Neutrals
  { name: "Stone", hex: "#d1d5db" },
  { name: "White", hex: "#f8fafc" },
  { name: "Black", hex: "#0f172a" },
  { name: "Charcoal", hex: "#1f2937" },
  { name: "Gray", hex: "#6b7280" },

  // Blues
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Sky", hex: "#0ea5e9" },
  { name: "Cyan", hex: "#06b6d4" },

  // Greens
  { name: "Emerald", hex: "#059669" },
  { name: "Green", hex: "#10b981" },
  { name: "Mint", hex: "#6ee7b7" },

  // Reds & Pinks
  { name: "Red", hex: "#dc2626" },
  { name: "Crimson", hex: "#e11d48" },
  { name: "Rose", hex: "#f472b6" },

  // Yellows & Oranges
  { name: "Amber", hex: "#f59e0b" },
  { name: "Orange", hex: "#f97316" },
  { name: "Yellow", hex: "#eab308" },

  // Purples
  { name: "Purple", hex: "#9333ea" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Pink", hex: "#ec4899" },
]

const MODEL_PRESETS: Record<string, { intensity: number, cameraPos: [number, number, number], env: string }> = {
  "default": { intensity: 0.5, cameraPos: [3, 2, 5], env: "city" },
  "13 DRAM GLB": { intensity: 0.7, cameraPos: [2, 1.5, 3], env: "apartment" },
  "19 DRAM GLB": { intensity: 0.6, cameraPos: [2.5, 1.8, 4], env: "studio" },
  "30 DRAM GLB": { intensity: 0.8, cameraPos: [3, 2, 5], env: "lobby" },
  "60 DRAM GLB": { intensity: 0.9, cameraPos: [4, 3, 7], env: "warehouse" },
  "90 DRAM GLB": { intensity: 1.0, cameraPos: [5, 4, 8], env: "park" },
}

export default function ProductCustomizer() {
  const [modelUrl, setModelUrl] = useState("/assets/3d/duck.glb")
  const [currentCategory, setCurrentCategory] = useState<string>("default")
  const [isUploading, setIsUploading] = useState(false)
  const [isAddingToCart, setIsAddingToCart] = useState(false)
  const { toast } = useToast()

  const [customization, setCustomization] = useState<CustomizationState>({
    color: "#d1d5db",
    material: "standard",
    roughness: 0.5,
    metalness: 0.5,
    useGradient: false,
    gradient: {
      stops: [
        { color: "#d1d5db", position: 0 },
        { color: "#1e3a8a", position: 100 },
      ],
      angle: 90,
    },
  })

  const [meshList, setMeshList] = useState<MeshInfo[]>([])
  const [selectedMeshId, setSelectedMeshId] = useState<string | null>(null)
  const [meshColorOverrides, setMeshColorOverrides] = useState<Record<string, string>>({})

  // Models State
  const [modelCategories, setModelCategories] = useState<ModelCategory[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [locale, setLocale] = useState("en-US")
  const [autoRotate, setAutoRotate] = useState(false)
  const [customPalette, setCustomPalette] = useState<Array<{ name: string; hex: string; isFavorite?: boolean }>>([])
  const basePrice = 149.99

  useEffect(() => {
    // Detect locale from browser
    if (typeof window !== "undefined") {
      setLocale(navigator.language)
      // Load custom palette from localStorage
      const saved = localStorage.getItem("customColorPalette")
      if (saved) {
        try {
          setCustomPalette(JSON.parse(saved))
        } catch {
          setCustomPalette([])
        }
      }
    }
    // Fetch models on mount
    getModels().then(setModelCategories)
  }, [])

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return modelCategories

    return modelCategories.map(category => ({
      ...category,
      models: category.models.filter(model =>
        model.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    })).filter(category => category.models.length > 0)
  }, [modelCategories, searchQuery])


  useEffect(() => {
    setMeshList([])
    setSelectedMeshId(null)
    setMeshColorOverrides({})

  }, [modelUrl])

  const handleMeshesDetected = useCallback((meshes: MeshInfo[]) => {
    setMeshList(meshes)
    setSelectedMeshId((prev) => (prev && meshes.some((mesh) => mesh.id === prev) ? prev : null))
  }, [])

  const handleMeshSelection = useCallback((id: string | null) => {
    setSelectedMeshId(id)
  }, [])

  const handleMeshColorChange = (color: string) => {
    if (!selectedMeshId) return
    setMeshColorOverrides((prev) => ({ ...prev, [selectedMeshId]: color }))
  }

  const resetSelectedMeshColor = () => {
    if (!selectedMeshId) return
    setMeshColorOverrides((prev) => {
      const next = { ...prev }
      delete next[selectedMeshId]
      return next
    })
  }

  const selectedMeshColor = selectedMeshId ? (meshColorOverrides[selectedMeshId] ?? customization.color) : customization.color

  // Decal State
  const [decals, setDecals] = useState<DecalData[]>([])
  const [selectedDecalId, setSelectedDecalId] = useState<string | null>(null)

  const [targetDims, setTargetDims] = useState<{ center: THREE.Vector3; size: THREE.Vector3 } | null>(null)
  const [autoPlacement, setAutoPlacement] = useState<{ position: THREE.Vector3; rotation: THREE.Euler; meshId: string } | null>(null)

  // New Decal Inputs
  const [newText, setNewText] = useState("Your Text")
  const [newTextColor, setNewTextColor] = useState("#000000")
  const [placementMode, setPlacementMode] = useState<'text' | 'image' | null>(null)
  const [pendingDecalPayload, setPendingDecalPayload] = useState<{ type: 'text' | 'image', url: string } | null>(null)

  const initiateAddText = () => {
    const url = createTextTexture(newText, newTextColor)

    // Check for auto-placement
    if (autoPlacement) {
      const id = Math.random().toString(36).substr(2, 9)
      const scale: [number, number, number] = [0.5, 0.5, 0.5]

      const newDecal: DecalData = {
        id,
        type: 'text',
        url,
        position: [autoPlacement.position.x, autoPlacement.position.y, autoPlacement.position.z],
        rotation: [autoPlacement.rotation.x, autoPlacement.rotation.y, autoPlacement.rotation.z],
        scale,
        meshId: autoPlacement.meshId
      }

      setDecals([...decals, newDecal])
      setSelectedDecalId(id)
      toast({
        title: "Text Added",
        description: "Text automatically placed on the label area.",
      })
      return
    }

    setPendingDecalPayload({ type: 'text', url })
    setPlacementMode('text')
    toast({
      title: "Placement Mode",
      description: "Click on the model to place your text.",
    })
  }

  const handleDecalPlace = (position: THREE.Vector3, rotation: THREE.Euler, meshId: string) => {
    if (!pendingDecalPayload) return

    const id = Math.random().toString(36).substr(2, 9)
    const scale: [number, number, number] = [0.5, 0.5, 0.5] // Default scale

    const newDecal: DecalData = {
      id,
      type: pendingDecalPayload.type,
      url: pendingDecalPayload.url,
      position: [position.x, position.y, position.z],
      rotation: [rotation.x, rotation.y, rotation.z],
      scale,
      meshId
    }

    setDecals([...decals, newDecal])
    setSelectedDecalId(id)
    setPlacementMode(null)
    setPendingDecalPayload(null)

    toast({
      title: "Decal Added",
      description: "You can now drag, rotate and resize it.",
    })
  }

  // Legacy/Direct add function - kept for reference or direct usage if needed, but we use initiateAddText now.
  const addTextDecal = () => {
    initiateAddText()
  }

  const handleDecalImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const url = URL.createObjectURL(file)

    // Check for auto-placement
    if (autoPlacement) {
      const id = Math.random().toString(36).substr(2, 9)
      const scale: [number, number, number] = [0.5, 0.5, 0.5]

      const newDecal: DecalData = {
        id,
        type: 'image',
        url,
        position: [autoPlacement.position.x, autoPlacement.position.y, autoPlacement.position.z],
        rotation: [autoPlacement.rotation.x, autoPlacement.rotation.y, autoPlacement.rotation.z],
        scale,
        meshId: autoPlacement.meshId
      }

      setDecals([...decals, newDecal])
      setSelectedDecalId(id)
      toast({
        title: "Image Added",
        description: "Image automatically placed on the label area.",
      })
      return
    }

    setPendingDecalPayload({ type: 'image', url })
    setPlacementMode('image')

    toast({
      title: "Placement Mode",
      description: "Click on the model to place your image.",
    })
  }

  const updateDecal = (id: string, updates: Partial<DecalData>) => {
    setDecals(decals.map(d => d.id === id ? { ...d, ...updates } : d))
  }

  const removeDecal = (id: string) => {
    setDecals(decals.filter(d => d.id !== id))
    if (selectedDecalId === id) setSelectedDecalId(null)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.name.match(/\.(glb|gltf)$/i)) {
      toast({
        title: "Invalid file type",
        description: "Please upload a GLB or GLTF file",
        variant: "destructive",
      })
      return
    }

    setIsUploading(true)
    const url = URL.createObjectURL(file)
    setModelUrl(url)
    setIsUploading(false)

    toast({
      title: "Model uploaded!",
      description: `${file.name} loaded successfully`,
    })
  }

  const handleAddToCart = async () => {
    setIsAddingToCart(true)

    const result = await addToCart({
      productId: "custom-product-001",
      variantId: "custom-variant-001",
      quantity: 1,
      title: "Custom 3D Model",
      modelCategory: currentCategory,
      modelName: modelUrl,
      basePrice: basePrice,
      currency: getCurrencyData(locale).code,
      customization: {
        modelUrl,
        category: currentCategory,
        color: customization.color,
        material: customization.material,
        roughness: customization.roughness,
        metalness: customization.metalness,
        decals: decals.map(d => ({
          type: d.type,
          content: d.url,
          position: d.position,
          rotation: d.rotation,
          scale: d.scale,
          meshId: d.meshId
        })),
        meshColorOverrides,
        // meshColors required by interface, map overrides to it
        meshColors: meshColorOverrides,
        totalPrice: basePrice,
        currency: getCurrencyData(locale).code
      },
    })

    setIsAddingToCart(false)

    if (result.success) {
      toast({
        title: "Added to cart!",
        description: "Your customized product has been added to cart",
      })
    } else {
      toast({
        title: "Error",
        description: result.error || "Failed to add to cart",
        variant: "destructive",
      })
    }
  }

  const handleExportImage = async () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    // Clear selection for clean export
    const prevSelected = selectedDecalId;
    setSelectedDecalId(null);

    // Wait a frame for React to update and R3F to render
    setTimeout(() => {
      const link = document.createElement('a');
      link.download = `custom-design-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png', 1.0);
      link.click();

      toast({
        title: "Image Exported",
        description: "Your 4K render has been downloaded.",
      })

      // Restore selection
      setSelectedDecalId(prevSelected);
    }, 100);
  };

  const handleExportVideo = async () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    toast({
      title: "Starting Video Export",
      description: "Recording a 360 rotation... Please wait.",
    })

    setAutoRotate(true)

    const stream = canvas.captureStream(30);
    const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: Blob[] = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    mediaRecorder.onstop = () => {
      setAutoRotate(false)
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `custom-rotation-${Date.now()}.webm`;
      link.click();

      toast({
        title: "Video Exported",
        description: "Your 360 video has been downloaded.",
      })
    };

    mediaRecorder.start();

    // Rotate for one full cycle (assuming 4 speed, it takes about 5-6 seconds for 360)
    setTimeout(() => {
      mediaRecorder.stop();
    }, 6000);
  };


  return (
    <div className="h-screen w-screen flex flex-col lg:flex-row bg-background overflow-hidden">
      {/* 3D Viewer */}
      <div className="flex-1 relative bg-gradient-to-b from-muted/50 to-muted min-h-[50vh] lg:min-h-screen">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-background/50 via-background/20 to-transparent pointer-events-none" />
        <Canvas shadows>
          <Scene
            modelUrl={modelUrl}
            customization={customization}
            decals={decals}
            updateDecal={updateDecal}
            selectedDecalId={selectedDecalId}
            setSelectedDecalId={setSelectedDecalId}
            onTargetFound={(data) => {
              setTargetDims({ center: data.center, size: data.size })
              if (data.autoPosition && data.autoRotation && data.meshId) {
                setAutoPlacement({ position: data.autoPosition, rotation: data.autoRotation, meshId: data.meshId })
              } else {
                setAutoPlacement(null)
              }
            }}
            placementMode={placementMode}
            onDecalPlace={handleDecalPlace}
            meshColorOverrides={meshColorOverrides}
            onMeshSelect={handleMeshSelection}
            onMeshesReady={handleMeshesDetected}
            currentCategory={currentCategory}
            autoRotate={autoRotate}
          />
        </Canvas>

        {isUploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        )}
      </div>

      {/* Control Panel */}
      <div className="w-full lg:w-[420px] bg-card/80 backdrop-blur-md border-l border-border/50 overflow-y-auto z-10 shadow-2xl max-h-screen lg:max-h-screen">
        <div className="p-6 space-y-6 pb-24 lg:pb-6">
          {/* Header */}
          <div>
            <h1 className="text-2xl font-bold text-foreground">Customize Your Product</h1>
            <p className="text-sm text-muted-foreground mt-1">Configure materials, colors, and textures in real-time</p>
          </div>

          {/* Upload Model */}
          <Card className="p-4 border-2 border-dashed border-border hover:border-primary transition-colors">
            <Label htmlFor="model-upload" className="cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Upload className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">Upload 3D Model</p>
                  <p className="text-xs text-muted-foreground">GLB or GLTF format</p>
                </div>
              </div>
            </Label>
            <input id="model-upload" type="file" accept=".glb,.gltf" className="hidden" onChange={handleFileUpload} />
          </Card>

          {/* Customization Controls */}
          <Tabs defaultValue="models" className="w-full">
            <TabsList className="grid w-full grid-cols-5 p-1 bg-muted/50 rounded-xl">
              <TabsTrigger
                value="models"
                className="rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all duration-300"
              >
                Models
              </TabsTrigger>
              <TabsTrigger
                value="color"
                className="rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all duration-300"
              >
                Color
              </TabsTrigger>
              <TabsTrigger
                value="material"
                className="rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all duration-300"
              >
                Material
              </TabsTrigger>
              <TabsTrigger
                value="decorations"
                className="rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all duration-300"
              >
                Decor
              </TabsTrigger>
              <TabsTrigger
                value="export"
                className="rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all duration-300"
              >
                Export
              </TabsTrigger>
            </TabsList>


            <TabsContent value="export" className="mt-4 space-y-6">
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-border bg-secondary/20">
                  <h3 className="font-semibold text-sm mb-1 flex items-center gap-2">
                    <Download className="w-4 h-4 text-primary" />
                    High-Resolution Render
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Generate a studio-quality 4K PNG of your current design with transparency.
                  </p>
                  <Button onClick={handleExportImage} className="w-full" variant="outline">
                    Export Studio Image
                  </Button>
                </div>

                <div className="p-4 rounded-xl border border-border bg-secondary/20">
                  <h3 className="font-semibold text-sm mb-1 flex items-center gap-2">
                    <Video className="w-4 h-4 text-primary" />
                    360° Cinematic Video
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Create a smooth 360-degree rotation video of your customized product.
                  </p>
                  <Button onClick={handleExportVideo} className="w-full" variant="outline">
                    Generate Showcase Video
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="models" className="mt-4 space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search models..."
                  className="pl-9 bg-secondary/50 border-0 focus-visible:ring-1"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="space-y-6 max-h-[60vh] overflow-y-auto pr-2 pb-4">
                {modelCategories.length === 0 ? (
                  <div className="space-y-6 animate-pulse">
                    {/* Skeleton Loading State */}
                    {[1, 2].map((i) => (
                      <div key={i} className="space-y-3">
                        <div className="h-6 w-24 bg-muted/50 rounded-md" />
                        <div className="grid grid-cols-2 gap-3">
                          {[1, 2, 3, 4].map((j) => (
                            <div key={j} className="aspect-square bg-muted/30 rounded-xl" />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredCategories.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <p>No models found matching "{searchQuery}"</p>
                  </div>
                ) : (
                  filteredCategories.map((category) => (
                    <div key={category.name} className="space-y-3">
                      <div className="flex items-center gap-2 sticky top-0 bg-card py-2 z-10 border-b border-border/50 backdrop-blur-sm">
                        <div className="h-1 w-1 rounded-full bg-primary" />
                        <h3 className="font-semibold text-sm text-foreground/90">
                          {category.name}
                        </h3>
                        <span className="text-xs text-muted-foreground ml-auto bg-secondary px-2 py-0.5 rounded-full">
                          {category.models.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {category.models.map((model) => (
                          <button
                            key={model.path}
                            onClick={() => {
                              setModelUrl(model.path)
                              setCurrentCategory(category.name)
                            }}
                            className={`
                              group relative aspect-square rounded-xl overflow-hidden transition-all duration-300 text-left flex flex-col justify-end
                              hover:shadow-lg hover:shadow-primary/5 hover:-translate-y-0.5
                              ${modelUrl === model.path
                                ? "ring-2 ring-primary ring-offset-2 ring-offset-card bg-primary/5"
                                : "border border-border/50 bg-secondary/30 hover:border-primary/30 hover:bg-secondary/50"
                              }
                            `}
                          >
                            {/* Abstract Pattern Background since no thumbnails */}
                            <div className={`
                              absolute inset-0 opacity-10 transition-transform duration-500 group-hover:scale-110 
                              bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] 
                              ${modelUrl === model.path ? "from-primary via-primary/50 to-transparent" : "from-foreground via-foreground/50 to-transparent"}
                            `} />

                            <div className="absolute inset-0 flex items-center justify-center">
                              <Box className={`
                                w-8 h-8 transition-all duration-300
                                ${modelUrl === model.path ? "text-primary scale-110" : "text-muted-foreground/40 group-hover:text-primary/60 group-hover:scale-110"}
                              `} />
                            </div>

                            <div className="relative z-10 p-3 w-full bg-gradient-to-t from-background/90 via-background/60 to-transparent pt-6">
                              <span className={`
                                text-xs font-medium truncate block transition-colors
                                ${modelUrl === model.path ? "text-primary" : "text-card-foreground/80 group-hover:text-card-foreground"}
                              `}>
                                {model.name}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>



            <TabsContent value="color" className="space-y-4 mt-4 max-h-screen overflow-y-auto">
              {/* Advanced Color Picker */}
              <AdvancedColorPicker
                value={customization.color}
                onChange={(color) => {
                  setCustomization((prev) => ({
                    ...prev,
                    color,
                    useGradient: false,
                  }))
                  window.dispatchEvent(new CustomEvent("colorSelected", { detail: color }))
                }}
                label="Advanced Color Picker"
              />

              {/* Color History */}
              <ColorHistory
                onColorSelect={(color) => {
                  setCustomization((prev) => ({
                    ...prev,
                    color,
                    useGradient: false,
                  }))
                }}
              />

              {/* Color Harmony Analyzer */}
              <ColorHarmonyAnalyzer
                baseColor={customization.color}
                onColorSelect={(color) => {
                  setCustomization((prev) => ({
                    ...prev,
                    color,
                    useGradient: false,
                  }))
                  window.dispatchEvent(new CustomEvent("colorSelected", { detail: color }))
                }}
              />

              {/* Quick Presets */}
              <div>
                <Label className="text-sm font-medium mb-3 block">Quick Color Presets</Label>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color.hex}
                      onClick={() => {
                        setCustomization((prev) => ({ ...prev, color: color.hex, useGradient: false }))
                        window.dispatchEvent(new CustomEvent("colorSelected", { detail: color.hex }))
                      }}
                      className={`
                        h-10 rounded-lg border-2 transition-all text-xs
                        ${customization.color === color.hex && !customization.useGradient
                          ? "border-primary scale-105 shadow-lg"
                          : "border-border hover:border-primary/50"
                        }
                      `}
                      style={{ backgroundColor: color.hex }}
                      title={color.name}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {COLOR_OPTIONS.find(c => c.hex === customization.color)?.name || "Custom"}
                </p>
              </div>

              {/* Custom Palette Manager */}
              <ColorPaletteManager
                colors={customPalette}
                onAddColor={(color) => {
                  const updated = [...customPalette, { ...color, isFavorite: false }]
                  setCustomPalette(updated)
                  localStorage.setItem("customColorPalette", JSON.stringify(updated))
                }}
                onRemoveColor={(hex) => {
                  const updated = customPalette.filter(c => c.hex !== hex)
                  setCustomPalette(updated)
                  localStorage.setItem("customColorPalette", JSON.stringify(updated))
                }}
                onToggleFavorite={(hex) => {
                  const updated = customPalette.map(c =>
                    c.hex === hex ? { ...c, isFavorite: !c.isFavorite } : c
                  )
                  setCustomPalette(updated)
                  localStorage.setItem("customColorPalette", JSON.stringify(updated))
                }}
                onSelectColor={(color) => {
                  setCustomization((prev) => ({
                    ...prev,
                    color,
                    useGradient: false,
                  }))
                  window.dispatchEvent(new CustomEvent("colorSelected", { detail: color }))
                }}
                title="My Color Palette"
                showFavorites={true}
              />

              {/* Gradient Option */}
              <div className="border-t pt-4">
                <div className="flex items-center gap-2 mb-4">
                  <input
                    type="checkbox"
                    id="use-gradient"
                    checked={customization.useGradient}
                    onChange={(e) =>
                      setCustomization((prev) => ({
                        ...prev,
                        useGradient: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 rounded"
                  />
                  <Label htmlFor="use-gradient" className="text-sm font-medium cursor-pointer">
                    Use Gradient Color
                  </Label>
                </div>

                {customization.useGradient && customization.gradient && (
                  <GradientPicker
                    value={customization.gradient}
                    onChange={(gradient) =>
                      setCustomization((prev) => ({ ...prev, gradient }))
                    }
                  />
                )}
              </div>

              {/* Per-Mesh Color Customization */}
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-3">
                  <Label className="text-sm font-medium">Mesh-Specific Colors</Label>
                  <p className="text-xs text-muted-foreground flex-1">
                    Click a mesh in the viewport or pick a name to color it individually.
                  </p>
                </div>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {meshList.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Upload a model to reveal its meshes.</p>
                  ) : (
                    meshList.map((mesh) => {
                      const isActive = mesh.id === selectedMeshId
                      const indicatorColor = meshColorOverrides[mesh.id] ?? customization.color
                      return (
                        <button
                          key={mesh.id}
                          type="button"
                          onClick={() => handleMeshSelection(mesh.id)}
                          className={`w-full flex items-center justify-between p-3 rounded-lg border text-sm transition-colors ${isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                        >
                          <span className="truncate">{mesh.name}</span>
                          <span
                            className="h-4 w-4 rounded-full border border-border"
                            style={{ backgroundColor: indicatorColor }}
                          />
                        </button>
                      )
                    })
                  )}
                </div>
                {selectedMeshId && (
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Color for selected mesh</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={selectedMeshColor}
                        onChange={(e) => handleMeshColorChange(e.target.value)}
                        className="h-10 w-14 rounded border border-border cursor-pointer"
                      />
                      <Input
                        value={selectedMeshColor}
                        onChange={(e) => handleMeshColorChange(e.target.value)}
                        className="flex-1 h-10 text-sm"
                      />
                      <Button variant="outline" size="sm" onClick={resetSelectedMeshColor}>
                        Reset
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Color Recommendations */}
              <div className="border-t pt-4">
                <ColorRecommender
                  currentColor={customization.color}
                  onColorSelect={(color) => {
                    setCustomization((prev) => ({
                      ...prev,
                      color,
                      useGradient: false,
                    }))
                    window.dispatchEvent(new CustomEvent("colorSelected", { detail: color }))
                  }}
                  material={customization.material}
                />
              </div>
            </TabsContent>

            <TabsContent value="material" className="space-y-4 mt-4">
              <div>
                <Label className="text-sm font-medium mb-3 block">Material Type</Label>
                <div className="grid gap-2">
                  {MATERIAL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() =>
                        setCustomization((prev) => ({
                          ...prev,
                          material: preset.id as any,
                          roughness: preset.roughness,
                          metalness: preset.metalness,
                        }))
                      }
                      className={`
                        p-4 rounded-lg border-2 text-left transition-all
                        ${customization.material === preset.id
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/50"
                        }
                      `}
                    >
                      <p className="font-medium text-sm">{preset.name}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Roughness: {preset.roughness} • Metalness: {preset.metalness}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <Label className="text-sm font-medium mb-2 block">
                    Roughness: {customization.roughness.toFixed(2)}
                  </Label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={customization.roughness}
                    onChange={(e) =>
                      setCustomization((prev) => ({
                        ...prev,
                        roughness: Number.parseFloat(e.target.value),
                        material: "standard",
                      }))
                    }
                    className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer"
                  />
                </div>

                <div>
                  <Label className="text-sm font-medium mb-2 block">
                    Metalness: {customization.metalness.toFixed(2)}
                  </Label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={customization.metalness}
                    onChange={(e) =>
                      setCustomization((prev) => ({
                        ...prev,
                        metalness: Number.parseFloat(e.target.value),
                        material: "standard",
                      }))
                    }
                    className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer"
                  />
                </div>

                <div className="pt-4 flex items-center gap-2 border-t border-border/50">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={() => {
                      setCustomization({
                        color: "#d1d5db",
                        material: "standard",
                        roughness: 0.5,
                        metalness: 0.5,
                        useGradient: false,
                      })
                      setMeshColorOverrides({})
                      setSelectedMeshId(null)
                    }}
                  >
                    Reset Design
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="decorations" className="space-y-6 mt-4">

              {/* Text Decals */}
              <div className="space-y-3">
                {placementMode ? (
                  <div className="p-4 bg-primary/10 border border-primary rounded-lg text-center animate-pulse">
                    <p className="font-medium text-primary">Click on the model to place decal</p>
                    <Button variant="outline" size="sm" className="mt-2" onClick={() => setPlacementMode(null)}>Cancel</Button>
                  </div>
                ) : (
                  <>
                    <Label className="text-sm font-medium">Add Text</Label>
                    <div className="flex flex-col gap-2">
                      <Input
                        value={newText}
                        onChange={(e) => setNewText(e.target.value)}
                        placeholder="Enter text..."
                      />
                      <div className="flex gap-2">
                        <input
                          type="color"
                          value={newTextColor}
                          onChange={(e) => setNewTextColor(e.target.value)}
                          className="h-10 w-10 rounded border cursor-pointer"
                        />
                        <Button onClick={initiateAddText} className="flex-1" variant="outline">
                          <Plus className="w-4 h-4 mr-2" />
                          Add Text
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="h-px bg-border" />

              {/* Image Decals */}
              <div className="space-y-3">
                <Label className="text-sm font-medium">Add Image</Label>
                <div className="grid w-full max-w-sm items-center gap-1.5">
                  <Label htmlFor="decal-upload" className="cursor-pointer border-2 border-dashed border-border p-4 rounded-lg flex items-center justify-center gap-2 hover:border-primary transition-colors">
                    <ImageIcon className="w-4 h-4" />
                    <span className="text-sm">Upload PNG/JPG</span>
                  </Label>
                  <Input id="decal-upload" type="file" accept="image/*" className="hidden" onChange={handleDecalImageUpload} />
                </div>
              </div>

              {/* Decal List */}
              {decals.length > 0 && (
                <div className="space-y-2 mt-4">
                  <Label className="text-sm font-medium">Active Items</Label>
                  <div className="space-y-2">
                    {decals.map(decal => (
                      <div
                        key={decal.id}
                        className={`
                                        flex items-center justify-between p-3 rounded-lg border 
                                        ${decal.id === selectedDecalId ? 'border-primary bg-primary/5' : 'border-border'}
                                    `}
                        onClick={() => setSelectedDecalId(decal.id)}
                      >
                        <div className="flex items-center gap-2">
                          {decal.type === 'text' ? <Type className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
                          <span className="text-sm truncate w-32">
                            {decal.type === 'text' ? 'Text Layer' : 'Image Layer'}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeDecal(decal.id)
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </TabsContent>
          </Tabs>

          {/* Add to Cart */}
          <div className="space-y-4 pt-4 border-t border-border">
            <div className="flex items-center justify-between px-1">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-muted-foreground">Total Price</p>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold text-foreground">
                    {formatPrice(basePrice, locale)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-primary/10 text-[10px] font-bold text-primary uppercase tracking-wider">
                    {getCurrencyData(locale).code}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-semibold">Local Price Active</p>
                <p className="text-xs text-primary font-medium">Real-time Conversion</p>
              </div>
            </div>

            <Button
              onClick={handleAddToCart}
              disabled={isAddingToCart}
              className="w-full h-14 text-base font-semibold shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all duration-300 active:scale-[0.98]"
              size="lg"
            >
              {isAddingToCart ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <ShoppingCart className="w-5 h-5 mr-2" />
                  Secure Checkout
                </>
              )}
            </Button>
          </div>

          {/* Summary */}
          <Card className="p-4 bg-muted/50 border-none shadow-inner">
            <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Enterprise Configuration</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Base Model</span>
                <span className="font-medium">{currentCategory}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Primary Finish</span>
                <span className="font-medium capitalize">{customization.material}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Active Decorations</span>
                <span className="font-medium">{decals.length}</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-border/50">
                <span className="text-muted-foreground">Precision Controls</span>
                <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-tighter">Active</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
