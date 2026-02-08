"use client";

import type React from "react";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { addToCart } from "@/app/actions/cart";
import { type ModelCategory, getModels } from "@/app/actions/models";
import {
  Billboard,
  ContactShadows,
  Decal,
  Environment,
  Html,
  Line,
  OrbitControls,
  PerspectiveCamera,
  useGLTF,
} from "@react-three/drei";
import {
  Canvas,
  createPortal,
  extend,
  useFrame,
  useThree,
} from "@react-three/fiber";
import {
  Box,
  ChevronDown,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  Move,
  Palette,
  Plus,
  RotateCw,
  Search,
  ShoppingCart,
  Trash2,
  Type,
  Upload,
  Video,
  X,
} from "lucide-react";
import * as THREE from "three";
// @ts-ignore
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

import { AdvancedColorPicker } from "@/components/ui/advanced-color-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ColorHarmonyAnalyzer } from "@/components/ui/color-harmony-analyzer";
import { ColorHistory } from "@/components/ui/color-history";
import { ColorPaletteManager } from "@/components/ui/color-palette-manager";
import { ColorRecommender } from "@/components/ui/color-recommender";
import { GradientPicker } from "@/components/ui/gradient-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

import { TextureEditor } from "@/components/texture-editor";

import { formatPrice, getCurrencyData } from "@/lib/currency";

import { useToast } from "@/hooks/use-toast";

interface DesignLayer {
  id: string;
  type: "text" | "image";
  content: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
}

interface CustomizationState {
  color: string;
  material:
    | "standard"
    | "matte"
    | "glossy"
    | "satin"
    | "frosted"
    | "translucent"
    | "soft_touch"
    | "hard_plastic"
    | "ceramic"
    | "rubber";
  roughness: number;
  metalness: number;
  useGradient: boolean;
  gradient?: {
    stops: Array<{ color: string; position: number }>;
    angle: number;
  };
}

interface MeshInfo {
  id: string;
  name: string;
}

const MATERIAL_PRESETS = [
  { id: "standard", name: "Standard", roughness: 0.5, metalness: 0.5 },
  { id: "glossy", name: "Glossy", roughness: 0.15, metalness: 0.1 },
  { id: "matte", name: "Matte", roughness: 0.8, metalness: 0 },
  { id: "frosted", name: "Frosted", roughness: 0.6, metalness: 0 },
];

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
];

const STEPS = [
  { id: "upload", label: "Upload", icon: Upload },
  { id: "models", label: "Models", icon: Box },
  { id: "color", label: "Color", icon: Palette },
  { id: "material", label: "Material", icon: Layers },
  { id: "export", label: "Export", icon: Download },
];

interface BottomNavLayoutProps {
  // 3D Scene props
  modelUrl: string;
  setModelUrl: (url: string) => void;
  customization: CustomizationState;
  setCustomization: React.Dispatch<React.SetStateAction<CustomizationState>>;
  textureCanvas: HTMLCanvasElement | null;
  meshColorOverrides: Record<string, string>;
  autoRotate: boolean;
  layers: DesignLayer[];
  selectedLayerId: string | null;
  setSelectedLayerId: (id: string | null) => void;
  // Handlers
  handleTargetFound: (data: any) => void;
  handleMeshSelection: (id: string | null) => void;
  handleMeshesDetected: (meshes: MeshInfo[]) => void;
  handleLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleAddToCart: () => void;
  handleExportImage: () => void;
  handleExportVideo: () => void;
  addTextLayer: () => void;
  // State
  isUploading: boolean;
  isAddingToCart: boolean;
  currentCategory: string;
  setCurrentCategory: (cat: string) => void;
  basePrice: number;
  locale: string;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  filteredCategories: ModelCategory[];
  meshList: MeshInfo[];
  selectedMeshId: string | null;
  selectedMeshColor: string;
  handleMeshColorChange: (color: string) => void;
  resetSelectedMeshColor: () => void;
  // Scene component
  SceneComponent: React.ComponentType<any>;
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
  const [activeStep, setActiveStep] = useState<string | null>(null);

  return (
    <div className="bg-background relative flex min-h-[100svh] min-w-[100svw] flex-col overflow-hidden">
      {/* 3D Viewer - Full Screen */}
      <div className="from-muted/50 to-muted relative flex-1 bg-gradient-to-b">
        <div className="from-background/50 via-background/20 pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] to-transparent" />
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
          <div className="bg-background/80 absolute inset-0 z-50 flex items-center justify-center">
            <Loader2 className="text-primary h-8 w-8 animate-spin" />
          </div>
        )}

        {/* Top Navbar Floating Elements */}
        <div className="absolute top-0 right-0 left-0 z-20 flex items-center justify-between p-4">
          {/* Upload Button */}
          <div>
            <Label htmlFor="model-upload-floating" className="cursor-pointer">
              <div className="text-foreground/80 flex items-center gap-2 rounded-full border border-white/20 bg-white/80 px-4 py-2.5 shadow-lg backdrop-blur-md transition-all hover:bg-white active:scale-95">
                <Upload className="h-4 w-4" />
                <span className="text-xs font-semibold">Upload</span>
              </div>
            </Label>
            <input
              id="model-upload-floating"
              type="file"
              accept=".glb,.gltf"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>

          {/* Price Badge */}
          <div className="rounded-full border border-white/20 bg-white/80 px-4 py-2.5 shadow-lg backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="text-foreground text-sm font-bold">
                {formatPrice(basePrice, locale)}
              </span>
              <span className="text-foreground/60 rounded bg-black/5 px-1.5 py-0.5 text-[8px] font-bold uppercase">
                {getCurrencyData(locale).code}
              </span>
            </div>
          </div>
        </div>

        {/* Cart Button - Floating Bottom Right */}
        <div className="absolute right-4 bottom-28 z-20 md:bottom-24">
          <Button
            onClick={handleAddToCart}
            disabled={isAddingToCart}
            size="lg"
            className="h-14 w-14 rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.15)] transition-transform active:scale-90"
          >
            {isAddingToCart ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <ShoppingCart className="h-6 w-6" />
            )}
          </Button>
        </div>
      </div>

      {/* Step Content Panel - Slides up from bottom */}
      {activeStep && (
        <div className="absolute right-0 bottom-[80px] left-0 z-30 max-h-[60vh] overflow-hidden rounded-t-3xl border-t border-white/20 bg-white/90 shadow-[0_-10px_40px_rgba(0,0,0,0.1)] backdrop-blur-xl md:bottom-20">
          {/* Panel Header */}
          <div className="flex items-center justify-between border-b border-black/5 px-6 py-4">
            <h2 className="text-lg font-bold tracking-tight capitalize">
              {activeStep}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setActiveStep(null)}
              className="-mr-2 h-8 w-8 rounded-full bg-black/5 hover:bg-black/10"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Panel Content - Scrollable */}
          <div className="max-h-[calc(55vh-52px)] space-y-4 overflow-y-auto p-4">
            {/* MODELS STEP */}
            {activeStep === "models" && (
              <>
                <div className="relative">
                  <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                  <Input
                    placeholder="Search models..."
                    className="bg-secondary/50 border-0 pl-9 focus-visible:ring-1"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {filteredCategories
                    .flatMap((cat) => cat.models)
                    .slice(0, 12)
                    .map((model) => (
                      <button
                        key={model.path}
                        onClick={() => {
                          setModelUrl(model.path);
                          setActiveStep(null);
                        }}
                        className={`flex aspect-square flex-col items-center justify-center rounded-xl p-2 transition-all ${modelUrl === model.path ? "ring-primary bg-primary/10 ring-2" : "bg-secondary/30 hover:bg-secondary/50"}`}
                      >
                        <Box
                          className={`mb-1 h-6 w-6 ${modelUrl === model.path ? "text-primary" : "text-muted-foreground"}`}
                        />
                        <span className="w-full truncate text-center text-[10px]">
                          {model.name}
                        </span>
                      </button>
                    ))}
                </div>
              </>
            )}

            {/* COLOR STEP */}
            {activeStep === "color" && (
              <>
                <AdvancedColorPicker
                  value={customization.color}
                  onChange={(color) => {
                    setCustomization((prev) => ({
                      ...prev,
                      color,
                      useGradient: false,
                    }));
                    window.dispatchEvent(
                      new CustomEvent("colorSelected", { detail: color }),
                    );
                  }}
                  label="Pick a Color"
                />
                <div className="grid grid-cols-6 gap-2">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color.hex}
                      onClick={() =>
                        setCustomization((prev) => ({
                          ...prev,
                          color: color.hex,
                          useGradient: false,
                        }))
                      }
                      className={`h-10 rounded-lg border-2 transition-all ${customization.color === color.hex ? "border-primary scale-110 shadow-lg" : "border-border hover:border-primary/50"}`}
                      style={{ backgroundColor: color.hex }}
                      title={color.name}
                    />
                  ))}
                </div>
              </>
            )}

            {/* MATERIAL STEP */}
            {activeStep === "material" && (
              <div className="grid grid-cols-3 gap-3">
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
                    className={`rounded-xl border-2 p-4 text-center transition-all ${customization.material === preset.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`}
                  >
                    <p className="text-sm font-medium">{preset.name}</p>
                    <p className="text-muted-foreground mt-1 text-[10px]">
                      R:{preset.roughness} M:{preset.metalness}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {/* UPLOAD STEP */}
            {activeStep === "upload" && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <Button
                    onClick={addTextLayer}
                    variant="outline"
                    size="sm"
                    className="flex-1"
                  >
                    <Type className="mr-2 h-4 w-4" /> Add Text
                  </Button>
                  <Label htmlFor="image-upload-step" className="flex-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      asChild
                    >
                      <span>
                        <ImageIcon className="mr-2 h-4 w-4" /> Add Image
                      </span>
                    </Button>
                  </Label>
                  <input
                    id="image-upload-step"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </div>
                {layers.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-xs">Layers ({layers.length})</Label>
                    {layers.map((layer, i) => (
                      <div
                        key={layer.id}
                        onClick={() => setSelectedLayerId(layer.id)}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-xs ${selectedLayerId === layer.id ? "border-primary bg-primary/10" : "border-border"}`}
                      >
                        {layer.type === "text" ? (
                          <Type className="h-3 w-3" />
                        ) : (
                          <ImageIcon className="h-3 w-3" />
                        )}
                        <span className="flex-1 truncate">
                          {layer.type === "text"
                            ? layer.content
                            : `Image ${i + 1}`}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeLayer(layer.id);
                          }}
                        >
                          <Trash2 className="text-destructive h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* EXPORT STEP */}
            {activeStep === "export" && (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  onClick={handleExportImage}
                  variant="outline"
                  className="h-20 flex-col gap-2"
                >
                  <Download className="text-primary h-5 w-5" />
                  <span className="text-xs">4K Image</span>
                </Button>
                <Button
                  onClick={handleExportVideo}
                  variant="outline"
                  className="h-20 flex-col gap-2"
                >
                  <Video className="text-primary h-5 w-5" />
                  <span className="text-xs">360° Video</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Navigation Bar */}
      <div className="bg-card/95 border-border/50 z-40 flex h-20 items-center justify-around border-t px-2 backdrop-blur-md">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          const isActive = activeStep === step.id;
          return (
            <button
              key={step.id}
              onClick={() => setActiveStep(isActive ? null : step.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-2 transition-all ${isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"}`}
            >
              <div
                className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-all ${isActive ? "bg-primary text-primary-foreground shadow-primary/30 shadow-lg" : "bg-secondary/50"}`}
              >
                <Icon className="h-5 w-5" />
                <span className="bg-card border-border absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold">
                  {index + 1}
                </span>
              </div>
              <span className="text-[10px] font-medium">{step.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
