"use client"

import type React from "react"

import { Canvas, useThree, extend, useFrame, createPortal } from "@react-three/fiber"
import { OrbitControls, PerspectiveCamera, Environment, useGLTF, ContactShadows, Html, Decal, Line, Billboard } from "@react-three/drei"
// @ts-ignore
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader"
import { Suspense, useState, useEffect, useRef, useMemo, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Upload, ShoppingCart, Loader2, Plus, Trash2, Move, Type, Image as ImageIcon, Box, Search, Download, Video, Copy, RotateCw, ChevronDown, X, Palette, Layers } from "lucide-react"

import { addToCart } from "@/app/actions/cart"
import { useToast } from "@/hooks/use-toast"
import { AdvancedColorPicker } from "@/components/ui/advanced-color-picker"
import { GradientPicker } from "@/components/ui/gradient-picker"
import { ColorRecommender } from "@/components/ui/color-recommender"
import { ColorHarmonyAnalyzer } from "@/components/ui/color-harmony-analyzer"
import { ColorPaletteManager } from "@/components/ui/color-palette-manager"
import { ColorHistory } from "@/components/ui/color-history"
import * as THREE from "three"
import { TextureEditor } from "@/components/texture-editor"
import { getModels, type ModelCategory } from "@/app/actions/models"
import { formatPrice, getCurrencyData } from "@/lib/currency"


interface DesignLayer {
    id: string
    type: 'text' | 'image'
    content: string
    x: number
    y: number
    rotation: number
    scale: number
    color?: string
    fontSize?: number
    fontFamily?: string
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

const MATERIAL_PRESETS = [
    { id: "standard", name: "Standard", roughness: 0.5, metalness: 0.5 },
    { id: "metallic", name: "Metallic", roughness: 0.2, metalness: 0.9 },
    { id: "matte", name: "Matte", roughness: 0.8, metalness: 0 },
]

const COLOR_OPTIONS = [
    { name: "Stone", hex: "#d1d5db" },
    { name: "White", hex: "#f8fafc" },
    { name: "Black", hex: "#0f172a" },
    { name: "Navy", hex: "#1e3a8a" },
    { name: "Blue", hex: "#3b82f6" },
    { name: "Sky", hex: "#0ea5e9" },
    { name: "Emerald", hex: "#059669" },
    { name: "Green", hex: "#10b981" },
    { name: "Red", hex: "#dc2626" },
    { name: "Crimson", hex: "#e11d48" },
    { name: "Amber", hex: "#f59e0b" },
    { name: "Purple", hex: "#9333ea" },
]

const STEPS = [
    { id: 'models', label: 'Models', icon: Box },
    { id: 'color', label: 'Color', icon: Palette },
    { id: 'material', label: 'Material', icon: Layers },
    { id: 'decor', label: 'Decor', icon: ImageIcon },
    { id: 'export', label: 'Export', icon: Download },
]

interface BottomNavLayoutProps {
    // 3D Scene props
    modelUrl: string
    setModelUrl: (url: string) => void
    customization: CustomizationState
    setCustomization: React.Dispatch<React.SetStateAction<CustomizationState>>
    textureCanvas: HTMLCanvasElement | null
    meshColorOverrides: Record<string, string>
    autoRotate: boolean
    layers: DesignLayer[]
    selectedLayerId: string | null
    setSelectedLayerId: (id: string | null) => void
    // Handlers
    handleTargetFound: (data: any) => void
    handleMeshSelection: (id: string | null) => void
    handleMeshesDetected: (meshes: MeshInfo[]) => void
    handleLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void
    removeLayer: (id: string) => void
    duplicateLayer: (id: string) => void
    handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
    handleImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
    handleAddToCart: () => void
    handleExportImage: () => void
    handleExportVideo: () => void
    addTextLayer: () => void
    // State
    isUploading: boolean
    isAddingToCart: boolean
    currentCategory: string
    setCurrentCategory: (cat: string) => void
    basePrice: number
    locale: string
    searchQuery: string
    setSearchQuery: (q: string) => void
    filteredCategories: ModelCategory[]
    meshList: MeshInfo[]
    selectedMeshId: string | null
    selectedMeshColor: string
    handleMeshColorChange: (color: string) => void
    resetSelectedMeshColor: () => void
    // Scene component
    SceneComponent: React.ComponentType<any>
}

export function BottomNavLayout({
    modelUrl,
    setModelUrl,
    customization,
    setCustomization,
    textureCanvas,
    meshColorOverrides,
    autoRotate,
    layers,
    selectedLayerId,
    setSelectedLayerId,
    handleTargetFound,
    handleMeshSelection,
    handleMeshesDetected,
    handleLayerUpdate,
    removeLayer,
    duplicateLayer,
    handleFileUpload,
    handleImageUpload,
    handleAddToCart,
    handleExportImage,
    handleExportVideo,
    addTextLayer,
    isUploading,
    isAddingToCart,
    currentCategory,
    setCurrentCategory,
    basePrice,
    locale,
    searchQuery,
    setSearchQuery,
    filteredCategories,
    meshList,
    selectedMeshId,
    selectedMeshColor,
    handleMeshColorChange,
    resetSelectedMeshColor,
    SceneComponent,
}: BottomNavLayoutProps) {
    const [activeStep, setActiveStep] = useState<string | null>(null)

    return (
        <div className="h-screen w-screen flex flex-col bg-background overflow-hidden relative">
            {/* 3D Viewer - Full Screen */}
            <div className="flex-1 relative bg-gradient-to-b from-muted/50 to-muted">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-background/50 via-background/20 to-transparent pointer-events-none" />
                <Canvas shadows>
                    <SceneComponent
                        modelUrl={modelUrl}
                        customization={customization}
                        textureCanvas={textureCanvas}
                        onTargetFound={handleTargetFound}
                        meshColorOverrides={meshColorOverrides}
                        onMeshSelect={handleMeshSelection}
                        onMeshesReady={handleMeshesDetected}
                        currentCategory={currentCategory}
                        autoRotate={autoRotate}
                        layers={layers}
                        selectedLayerId={selectedLayerId}
                        onLayerUpdate={handleLayerUpdate}
                        onLayerDelete={removeLayer}
                        onLayerDuplicate={duplicateLayer}
                        onLayerSelect={setSelectedLayerId}
                    />
                </Canvas>

                {isUploading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-50">
                        <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    </div>
                )}

                {/* Floating Upload Button */}
                <div className="absolute top-4 left-4 z-20">
                    <Label htmlFor="model-upload-floating" className="cursor-pointer">
                        <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-card/90 backdrop-blur-sm border border-border/50 hover:border-primary transition-colors shadow-lg">
                            <Upload className="w-4 h-4 text-primary" />
                            <span className="text-xs font-medium hidden sm:inline">Upload</span>
                        </div>
                    </Label>
                    <input id="model-upload-floating" type="file" accept=".glb,.gltf" className="hidden" onChange={handleFileUpload} />
                </div>

                {/* Floating Price Badge */}
                <div className="absolute top-4 right-4 z-20">
                    <div className="px-3 py-2 rounded-full bg-card/90 backdrop-blur-sm border border-border/50 shadow-lg">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-foreground">{formatPrice(basePrice, locale)}</span>
                            <span className="px-1.5 py-0.5 rounded bg-primary/10 text-[8px] font-bold text-primary uppercase">
                                {getCurrencyData(locale).code}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Cart Button */}
                <div className="absolute bottom-24 right-4 z-20">
                    <Button
                        onClick={handleAddToCart}
                        disabled={isAddingToCart}
                        size="lg"
                        className="rounded-full shadow-lg shadow-primary/20 h-14 w-14 p-0"
                    >
                        {isAddingToCart ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                            <ShoppingCart className="w-5 h-5" />
                        )}
                    </Button>
                </div>
            </div>

            {/* Step Content Panel - Slides up from bottom */}
            {activeStep && (
                <div className="absolute bottom-20 left-0 right-0 z-30 max-h-[55vh] bg-card/95 backdrop-blur-md border-t border-border/50 rounded-t-3xl shadow-2xl overflow-hidden">
                    {/* Panel Header */}
                    <div className="sticky top-0 flex items-center justify-between px-4 py-3 border-b border-border/30 bg-card/90 backdrop-blur-sm">
                        <h2 className="text-base font-semibold capitalize">{activeStep}</h2>
                        <Button variant="ghost" size="icon" onClick={() => setActiveStep(null)} className="rounded-full h-8 w-8">
                            <X className="w-4 h-4" />
                        </Button>
                    </div>

                    {/* Panel Content - Scrollable */}
                    <div className="overflow-y-auto max-h-[calc(55vh-52px)] p-4 space-y-4">

                        {/* MODELS STEP */}
                        {activeStep === 'models' && (
                            <>
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search models..."
                                        className="pl-9 bg-secondary/50 border-0 focus-visible:ring-1"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                </div>
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                    {filteredCategories.flatMap(cat => cat.models).slice(0, 12).map((model) => (
                                        <button
                                            key={model.path}
                                            onClick={() => { setModelUrl(model.path); setActiveStep(null); }}
                                            className={`aspect-square rounded-xl flex flex-col items-center justify-center p-2 transition-all ${modelUrl === model.path ? 'ring-2 ring-primary bg-primary/10' : 'bg-secondary/30 hover:bg-secondary/50'}`}
                                        >
                                            <Box className={`w-6 h-6 mb-1 ${modelUrl === model.path ? 'text-primary' : 'text-muted-foreground'}`} />
                                            <span className="text-[10px] truncate w-full text-center">{model.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}

                        {/* COLOR STEP */}
                        {activeStep === 'color' && (
                            <>
                                <AdvancedColorPicker
                                    value={customization.color}
                                    onChange={(color) => {
                                        setCustomization((prev) => ({ ...prev, color, useGradient: false }))
                                        window.dispatchEvent(new CustomEvent("colorSelected", { detail: color }))
                                    }}
                                    label="Pick a Color"
                                />
                                <div className="grid grid-cols-6 gap-2">
                                    {COLOR_OPTIONS.map((color) => (
                                        <button
                                            key={color.hex}
                                            onClick={() => setCustomization((prev) => ({ ...prev, color: color.hex, useGradient: false }))}
                                            className={`h-10 rounded-lg border-2 transition-all ${customization.color === color.hex ? 'border-primary scale-110 shadow-lg' : 'border-border hover:border-primary/50'}`}
                                            style={{ backgroundColor: color.hex }}
                                            title={color.name}
                                        />
                                    ))}
                                </div>
                            </>
                        )}

                        {/* MATERIAL STEP */}
                        {activeStep === 'material' && (
                            <div className="grid grid-cols-3 gap-3">
                                {MATERIAL_PRESETS.map((preset) => (
                                    <button
                                        key={preset.id}
                                        onClick={() => setCustomization((prev) => ({ ...prev, material: preset.id as any, roughness: preset.roughness, metalness: preset.metalness }))}
                                        className={`p-4 rounded-xl border-2 text-center transition-all ${customization.material === preset.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
                                    >
                                        <p className="font-medium text-sm">{preset.name}</p>
                                        <p className="text-[10px] text-muted-foreground mt-1">R:{preset.roughness} M:{preset.metalness}</p>
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* DECOR STEP */}
                        {activeStep === 'decor' && (
                            <div className="space-y-4">
                                <div className="flex gap-2">
                                    <Button onClick={addTextLayer} variant="outline" size="sm" className="flex-1">
                                        <Type className="w-4 h-4 mr-2" /> Add Text
                                    </Button>
                                    <Label htmlFor="image-upload-step" className="flex-1">
                                        <Button variant="outline" size="sm" className="w-full" asChild>
                                            <span><ImageIcon className="w-4 h-4 mr-2" /> Add Image</span>
                                        </Button>
                                    </Label>
                                    <input id="image-upload-step" type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                                </div>
                                {layers.length > 0 && (
                                    <div className="space-y-2">
                                        <Label className="text-xs">Layers ({layers.length})</Label>
                                        {layers.map((layer, i) => (
                                            <div key={layer.id} onClick={() => setSelectedLayerId(layer.id)} className={`flex items-center gap-2 p-2 rounded-md border cursor-pointer text-xs ${selectedLayerId === layer.id ? 'border-primary bg-primary/10' : 'border-border'}`}>
                                                {layer.type === 'text' ? <Type className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                                                <span className="truncate flex-1">{layer.type === 'text' ? layer.content : `Image ${i + 1}`}</span>
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={(e) => { e.stopPropagation(); removeLayer(layer.id); }}>
                                                    <Trash2 className="w-3 h-3 text-destructive" />
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* EXPORT STEP */}
                        {activeStep === 'export' && (
                            <div className="grid grid-cols-2 gap-3">
                                <Button onClick={handleExportImage} variant="outline" className="h-20 flex-col gap-2">
                                    <Download className="w-5 h-5 text-primary" />
                                    <span className="text-xs">4K Image</span>
                                </Button>
                                <Button onClick={handleExportVideo} variant="outline" className="h-20 flex-col gap-2">
                                    <Video className="w-5 h-5 text-primary" />
                                    <span className="text-xs">360° Video</span>
                                </Button>
                            </div>
                        )}

                    </div>
                </div>
            )}

            {/* Bottom Navigation Bar */}
            <div className="h-20 bg-card/95 backdrop-blur-md border-t border-border/50 flex items-center justify-around px-2 z-40">
                {STEPS.map((step, index) => {
                    const Icon = step.icon
                    const isActive = activeStep === step.id
                    return (
                        <button
                            key={step.id}
                            onClick={() => setActiveStep(isActive ? null : step.id)}
                            className={`flex flex-col items-center justify-center gap-1 px-3 py-2 rounded-xl transition-all ${isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'}`}
                        >
                            <div className={`relative flex items-center justify-center w-10 h-10 rounded-full transition-all ${isActive ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/30' : 'bg-secondary/50'}`}>
                                <Icon className="w-5 h-5" />
                                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-card border border-border text-[10px] font-bold flex items-center justify-center">
                                    {index + 1}
                                </span>
                            </div>
                            <span className="text-[10px] font-medium">{step.label}</span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}
