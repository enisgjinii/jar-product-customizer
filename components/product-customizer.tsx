"use client"

import type React from "react"

import { Canvas, useThree } from "@react-three/fiber"
import { OrbitControls, PerspectiveCamera, Environment, useGLTF } from "@react-three/drei"
import { Suspense, useState, useEffect, useRef, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Upload, ShoppingCart, Loader2 } from "lucide-react"
import { addToCart } from "@/app/actions/cart"
import { useToast } from "@/hooks/use-toast"
import * as THREE from "three"

interface CustomizationState {
  color: string
  material: "standard" | "metallic" | "matte"
  roughness: number
  metalness: number
}

function Model({
  modelUrl,
  customization,
}: {
  modelUrl: string
  customization: CustomizationState
}) {
  const { scene } = useGLTF(modelUrl)
  const groupRef = useRef<THREE.Group>(null)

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

  // Apply customizations to all meshes
  useEffect(() => {
    normalizedScene.traverse((child: any) => {
      if (child.isMesh) {
        child.material = child.material.clone()
        child.material.color.set(customization.color)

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
  }, [normalizedScene, customization])

  return (
    <group ref={groupRef}>
      {/* Apply scale and offset to center and normalize the model */}
      <primitive
        object={normalizedScene}
        scale={[scale, scale, scale]}
        position={[-center.x * scale, -center.y * scale, -center.z * scale]}
      />
    </group>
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
      ;(controls as any).target.set(0, 0, 0)
      ;(controls as any).update()
    }

    camera.updateProjectionMatrix()
  }, [camera, controls, modelUrl])

  return null
}

function Scene({
  modelUrl,
  customization,
}: {
  modelUrl: string
  customization: CustomizationState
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
        <Model modelUrl={modelUrl} customization={customization} />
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
    color: "#1e3a8a",
    material: "standard",
    roughness: 0.5,
    metalness: 0.5,
  })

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
          <Scene modelUrl={modelUrl} customization={customization} />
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
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="color">Color</TabsTrigger>
              <TabsTrigger value="material">Material</TabsTrigger>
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
                        ${
                          customization.color === color.hex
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
                        ${
                          customization.material === preset.id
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
