"use client"

import type React from "react"

import { Canvas, useThree, extend, useFrame, createPortal } from "@react-three/fiber"
import { OrbitControls, PerspectiveCamera, Environment, useGLTF, Decal, useTexture } from "@react-three/drei"
import { Suspense, useState, useEffect, useRef, useMemo, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Upload, ShoppingCart, Loader2, Plus, Trash2, Move, Type, Image as ImageIcon } from "lucide-react"
import { addToCart } from "@/app/actions/cart"
import { useToast } from "@/hooks/use-toast"
import * as THREE from "three"
import { PivotControls } from "@react-three/drei"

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
  onTargetFound?: (data: { center: THREE.Vector3; size: THREE.Vector3 }) => void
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

    normalizedScene.traverse((child: any) => {
      if (child.isMesh) {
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
    return target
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

  // Report target dims
  useEffect(() => {
    if (targetMesh && targetMesh.geometry) {
      targetMesh.geometry.computeBoundingBox()
      const box = targetMesh.geometry.boundingBox
      if (box) {
        const size = new THREE.Vector3()
        box.getSize(size)
        const center = new THREE.Vector3()
        box.getCenter(center)

        if (onTargetFound) {
          onTargetFound({ center, size })
        }
      }
    }
  }, [targetMesh, onTargetFound])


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
}: {
  modelUrl: string
  customization: CustomizationState
  decals: DecalData[]
  updateDecal: (id: string, updates: Partial<DecalData>) => void
  selectedDecalId: string | null
  setSelectedDecalId: (id: string | null) => void
  onTargetFound?: (data: { center: THREE.Vector3; size: THREE.Vector3 }) => void
  placementMode: 'text' | 'image' | null
  onDecalPlace: (position: THREE.Vector3, rotation: THREE.Euler, meshId: string) => void
  meshColorOverrides: Record<string, string>
  onMeshSelect: (id: string | null) => void
  onMeshesReady?: (meshes: MeshInfo[]) => void
}) {
  return (
    <>
      <PerspectiveCamera makeDefault position={[3, 2, 5]} fov={45} />
      <OrbitControls
        enablePan={true}
        enableZoom={true}
        enableRotate={true}
        minDistance={2}
        maxDistance={15}
        target={[0, 0, 0]}
      />
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <Environment preset="studio" />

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
  { name: "Stone", hex: "#d1d5db" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Red", hex: "#dc2626" },
  { name: "Emerald", hex: "#059669" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "White", hex: "#f8fafc" },
  { name: "Black", hex: "#0f172a" },
]

export default function ProductCustomizer() {
  const [modelUrl, setModelUrl] = useState("/assets/3d/duck.glb")
  const [isUploading, setIsUploading] = useState(false)
  const [isAddingToCart, setIsAddingToCart] = useState(false)
  const { toast } = useToast()

  const [customization, setCustomization] = useState<CustomizationState>({
    color: "#d1d5db",
    material: "standard",
    roughness: 0.5,
    metalness: 0.5,
  })

  const [meshList, setMeshList] = useState<MeshInfo[]>([])
  const [selectedMeshId, setSelectedMeshId] = useState<string | null>(null)
  const [meshColorOverrides, setMeshColorOverrides] = useState<Record<string, string>>({})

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

  // New Decal Inputs
  const [newText, setNewText] = useState("Your Text")
  const [newTextColor, setNewTextColor] = useState("#000000")
  const [placementMode, setPlacementMode] = useState<'text' | 'image' | null>(null)
  const [pendingDecalPayload, setPendingDecalPayload] = useState<{ type: 'text' | 'image', url: string } | null>(null)

  const initiateAddText = () => {
    const url = createTextTexture(newText, newTextColor)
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
      customization: {
        color: customization.color,
        material: customization.material,
        roughness: customization.roughness,
        metalness: customization.metalness,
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

  return (
    <div className="h-screen flex flex-col lg:flex-row bg-background">
      {/* 3D Viewer */}
      <div className="flex-1 relative bg-muted">
        <Canvas shadows>
          <Scene
            modelUrl={modelUrl}
            customization={customization}
            decals={decals}
            updateDecal={updateDecal}
            selectedDecalId={selectedDecalId}
            setSelectedDecalId={setSelectedDecalId}
            onTargetFound={setTargetDims}
            placementMode={placementMode}
            onDecalPlace={handleDecalPlace}
            meshColorOverrides={meshColorOverrides}
            onMeshSelect={handleMeshSelection}
            onMeshesReady={handleMeshesDetected}
          />
        </Canvas>

        {isUploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        )}
      </div>

      {/* Control Panel */}
      <div className="w-full lg:w-96 bg-card border-l border-border overflow-y-auto">
        <div className="p-6 space-y-6">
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
          <Tabs defaultValue="color" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="color">Color</TabsTrigger>
              <TabsTrigger value="material">Material</TabsTrigger>
              <TabsTrigger value="decorations">Decor</TabsTrigger>
            </TabsList>

            <TabsContent value="color" className="space-y-4 mt-4">
              <div>
                <Label className="text-sm font-medium mb-3 block">Select Color</Label>
                <div className="grid grid-cols-3 gap-3">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color.hex}
                      onClick={() => setCustomization((prev) => ({ ...prev, color: color.hex }))}
                      className={`
                        h-16 rounded-lg border-2 transition-all
                        ${customization.color === color.hex
                          ? "border-primary scale-105 shadow-lg"
                          : "border-border hover:border-primary/50"
                        }
                      `}
                      style={{ backgroundColor: color.hex }}
                      title={color.name}
                    />
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="custom-color" className="text-sm font-medium mb-2 block">
                  Custom Color
                </Label>
                <div className="flex gap-2">
                  <input
                    id="custom-color"
                    type="color"
                    value={customization.color}
                    onChange={(e) => setCustomization((prev) => ({ ...prev, color: e.target.value }))}
                    className="h-10 w-20 rounded border border-border cursor-pointer"
                  />
                  <input
                    type="text"
                    value={customization.color}
                    onChange={(e) => setCustomization((prev) => ({ ...prev, color: e.target.value }))}
                    className="flex-1 h-10 px-3 rounded-md border border-input bg-background text-sm"
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-3">
                  <Label className="text-sm font-medium">Mesh List</Label>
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
          <Button
            onClick={handleAddToCart}
            disabled={isAddingToCart}
            className="w-full h-12 text-base font-medium"
            size="lg"
          >
            {isAddingToCart ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Adding to Cart...
              </>
            ) : (
              <>
                <ShoppingCart className="w-4 h-4 mr-2" />
                Add to Cart
              </>
            )}
          </Button>

          {/* Summary */}
          <Card className="p-4 bg-muted/50">
            <h3 className="text-sm font-medium mb-2">Current Configuration</h3>
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>
                Color: <span className="font-medium text-foreground">{customization.color}</span>
              </p>
              <p>
                Material: <span className="font-medium text-foreground capitalize">{customization.material}</span>
              </p>
              <p>
                Roughness: <span className="font-medium text-foreground">{customization.roughness.toFixed(2)}</span>
              </p>
              <p>
                Metalness: <span className="font-medium text-foreground">{customization.metalness.toFixed(2)}</span>
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
