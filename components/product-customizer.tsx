"use client";

import type React from "react";
import {
  Suspense,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useTheme } from "next-themes";
import NextImage from "next/image";
import { useRouter, useSearchParams } from "next/navigation";

import { addToCart } from "@/app/actions/cart";
import { getLiveCurrencyRate } from "@/app/actions/currency";
import { detectUserCurrency } from "@/app/actions/location";
import { type ModelCategory, getModels } from "@/app/actions/models";
import {
  Billboard,
  Bounds,
  Bvh,
  Center,
  ContactShadows,
  Decal,
  Environment,
  Html,
  Line,
  OrbitControls,
  PerformanceMonitor,
  PerspectiveCamera,
  useBounds,
  useGLTF,
} from "@react-three/drei";
import {
  Canvas,
  createPortal,
  extend,
  useFrame,
  useThree,
} from "@react-three/fiber";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bot,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  Hand,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LockOpen,
  Menu,
  Minus,
  MousePointer2,
  Move,
  Palette,
  PencilLine,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCw,
  Save,
  Search,
  Share2,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Video,
  Wand2,
  X,
} from "lucide-react";
import * as THREE from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// @ts-ignore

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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  AnimationController,
  type AnimationType,
} from "@/components/animation-controller";
import { MockupLayout } from "@/components/mockup-layout";
import {
  ModelErrorBoundary,
  ModelLoadingSkeleton,
} from "@/components/model-error-boundary";
import { ViewerSkeleton } from "@/components/skeleton-loaders";
import { TextureEditor } from "@/components/texture-editor";
import { UploadSettingsPanel } from "@/components/upload-settings-panel";

import { getCurrencyData } from "@/lib/currency";
import { applyDielineOverlay } from "@/lib/dieline";
import {
  getCategoryDisplayName,
  matchShopifyProductToModel,
} from "@/lib/shopify-model-matcher";

import { type BackgroundSettings } from "./mockup-layout";

// Shared DRACO loader instance - reuse across all models for better performance
const sharedDracoLoader = new DRACOLoader();
sharedDracoLoader.setDecoderPath("/draco/");
if (typeof window !== "undefined") {
  sharedDracoLoader.preload();
}

// Model loading state tracking for retry functionality
const modelLoadAttempts = new Map<string, number>();
const MAX_LOAD_RETRIES = 3;

type DeviceTier = "ultra-low" | "low" | "mid" | "high";

type DeviceRenderProfile = {
  tier: DeviceTier;
  mainDpr: number;
  minMainDpr: number;
  maxMainDpr: number;
  previewDpr: number;
  preloadCount: number;
  enableBvh: boolean;
  mainAntialias: boolean;
  mainPrecision: "highp" | "mediump";
  preferReducedEffects: boolean;
  textureSize: number;
  maxTextureSize: number;
  enableShadows: boolean;
  maxAnisotropy: number;
  geometryDetail: "low" | "medium" | "high";
  /** Max number of lights to render (reduces draw calls on weak GPUs) */
  maxLights: number;
  /** Whether to skip Environment map entirely */
  disableEnvironmentMap: boolean;
  /** Simplify geometry by merging close vertices on load */
  simplifyGeometry: boolean;
  /** Skip OrbitControls damping to avoid per-frame calculations */
  disableDamping: boolean;
};

const DEFAULT_DEVICE_RENDER_PROFILE: DeviceRenderProfile = {
  tier: "mid",
  mainDpr: 1.1,
  minMainDpr: 0.95,
  maxMainDpr: 1.5,
  previewDpr: 1,
  preloadCount: 2,
  enableBvh: false,
  mainAntialias: true,
  mainPrecision: "highp",
  preferReducedEffects: false,
  textureSize: 2048,
  maxTextureSize: 4096,
  enableShadows: false,
  maxAnisotropy: 8,
  geometryDetail: "medium",
  maxLights: 4,
  disableEnvironmentMap: false,
  simplifyGeometry: false,
  disableDamping: false,
};

/** Detect GPU tier via WebGL renderer info (runs once). */
const detectGpuTier = (): {
  renderer: string;
  vendor: string;
  tier: number;
} => {
  try {
    const c = document.createElement("canvas");
    const gl =
      (c.getContext("webgl2") as WebGL2RenderingContext | null) ??
      (c.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return { renderer: "unknown", vendor: "unknown", tier: 0 };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = ext
      ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)?.toString() ?? "")
      : "";
    const vendor = ext
      ? (gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)?.toString() ?? "")
      : "";
    const rl = renderer.toLowerCase();
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 4096;

    // Known low-end patterns
    const isLowGpu =
      /mali-[gt]4|mali-400|adreno 3[0-2]|adreno 200|powervr sgx|sgx5|intel hd [2-4]|vivante|videocore/.test(
        rl,
      );
    // Known high-end patterns
    const isHighGpu =
      /apple gpu|apple m[1-9]|adreno 7[0-9]|adreno 6[3-9]|mali-g[7-9]|nvidia|geforce|radeon rx|radeon pro|intel iris|intel arc/.test(
        rl,
      );

    // Free the context
    const loseExt = gl.getExtension("WEBGL_lose_context");
    loseExt?.loseContext();

    if (isLowGpu || maxTex < 4096) return { renderer, vendor, tier: 0 };
    if (isHighGpu) return { renderer, vendor, tier: 2 };
    return { renderer, vendor, tier: 1 };
  } catch {
    return { renderer: "unknown", vendor: "unknown", tier: 1 };
  }
};

const detectDeviceRenderProfile = (): DeviceRenderProfile => {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return DEFAULT_DEVICE_RENDER_PROFILE;
  }

  try {
    const nav = navigator as any;
    const deviceMemory =
      typeof nav?.deviceMemory === "number" ? nav.deviceMemory : undefined;
    const hardwareConcurrency =
      typeof nav?.hardwareConcurrency === "number"
        ? nav.hardwareConcurrency
        : undefined;
    const saveData = Boolean(nav?.connection?.saveData);
    const isMobile = window.matchMedia("(max-width: 767px)").matches;
    const isTablet = window.matchMedia(
      "(min-width: 768px) and (max-width: 1024px)",
    ).matches;
    const dpr = window.devicePixelRatio || 1;
    const userAgent = navigator.userAgent.toLowerCase();

    // OS version detection
    const androidVersionMatch = userAgent.match(/android\s(\d+)/);
    const iosVersionMatch = userAgent.match(/os (\d+)_/);
    const androidMajor = androidVersionMatch
      ? Number.parseInt(androidVersionMatch[1], 10)
      : null;
    const iosMajor = iosVersionMatch
      ? Number.parseInt(iosVersionMatch[1], 10)
      : null;
    const isLegacyMobileOs =
      (typeof androidMajor === "number" &&
        androidMajor > 0 &&
        androidMajor < 10) ||
      (typeof iosMajor === "number" && iosMajor > 0 && iosMajor < 15);
    const isModernMobileOs =
      (typeof androidMajor === "number" && androidMajor >= 13) ||
      (typeof iosMajor === "number" && iosMajor >= 16);

    // Connection speed detection
    const connection = nav?.connection;
    const effectiveType = connection?.effectiveType ?? "4g";
    const isSlow = effectiveType === "2g" || effectiveType === "slow-2g";
    const isMediumConnection = effectiveType === "3g";

    // GPU capability detection
    const gpu = detectGpuTier();

    // ── Tier scoring ──
    let score = 5; // Start at middle

    // Device form factor
    if (isMobile) score -= 1;
    if (isTablet) score -= 0.5;

    // Memory & CPU
    if (typeof deviceMemory === "number") {
      if (deviceMemory <= 2) score -= 3;
      else if (deviceMemory <= 4) score -= 1;
      else if (deviceMemory >= 8) score += 1;
    }
    if (typeof hardwareConcurrency === "number") {
      if (hardwareConcurrency <= 2) score -= 2;
      else if (hardwareConcurrency <= 4) score -= 1;
      else if (hardwareConcurrency >= 8) score += 1;
    }

    // OS
    if (isLegacyMobileOs) score -= 2;
    if (isModernMobileOs) score += 1;

    // GPU
    score += gpu.tier - 1; // -1, 0, or +1

    // Network/data-saver
    if (saveData || isSlow) score -= 2;
    if (isMediumConnection) score -= 1;

    // Clamp to tier
    let tier: DeviceTier;
    if (score <= 1) tier = "ultra-low";
    else if (score <= 3) tier = "low";
    else if (score <= 6) tier = "mid";
    else tier = "high";

    // ── Profiles per tier ──
    switch (tier) {
      case "ultra-low":
        return {
          tier,
          mainDpr: Math.min(0.5, dpr),
          minMainDpr: 0.4,
          maxMainDpr: 0.65,
          previewDpr: 0.4,
          preloadCount: 0,
          enableBvh: false,
          mainAntialias: false,
          mainPrecision: "mediump",
          preferReducedEffects: true,
          textureSize: 512,
          maxTextureSize: 1024,
          enableShadows: false,
          maxAnisotropy: 1,
          geometryDetail: "low",
          maxLights: 2,
          disableEnvironmentMap: true,
          simplifyGeometry: true,
          disableDamping: true,
        };
      case "low":
        return {
          tier,
          mainDpr: Math.min(0.75, dpr),
          minMainDpr: 0.6,
          maxMainDpr: 0.9,
          previewDpr: 0.6,
          preloadCount: 1,
          enableBvh: false,
          mainAntialias: false,
          mainPrecision: "highp",
          preferReducedEffects: true,
          textureSize: 1024,
          maxTextureSize: 1536,
          enableShadows: false,
          maxAnisotropy: 2,
          geometryDetail: "medium",
          maxLights: 3,
          disableEnvironmentMap: true,
          simplifyGeometry: true,
          disableDamping: true,
        };
      case "mid":
        return {
          tier,
          mainDpr: Math.min(1.0, dpr),
          minMainDpr: 0.85,
          maxMainDpr: 1.3,
          previewDpr: 0.85,
          preloadCount: 2,
          enableBvh: false,
          mainAntialias: true,
          mainPrecision: "highp",
          preferReducedEffects: false,
          textureSize: 2048,
          maxTextureSize: 4096,
          enableShadows: false,
          maxAnisotropy: 8,
          geometryDetail: "medium",
          maxLights: 4,
          disableEnvironmentMap: false,
          simplifyGeometry: false,
          disableDamping: false,
        };
      case "high":
        return {
          tier,
          mainDpr: Math.min(1.2, dpr),
          minMainDpr: 1.0,
          maxMainDpr: 1.8,
          previewDpr: 1.0,
          preloadCount: 3,
          enableBvh: true,
          mainAntialias: true,
          mainPrecision: "highp",
          preferReducedEffects: false,
          textureSize: 3072,
          maxTextureSize: 4096,
          enableShadows: true,
          maxAnisotropy: 16,
          geometryDetail: "high",
          maxLights: 5,
          disableEnvironmentMap: false,
          simplifyGeometry: false,
          disableDamping: false,
        };
    }
  } catch {
    return DEFAULT_DEVICE_RENDER_PROFILE;
  }
};

// Module-level cached device profile (computed once, shared across all components)
const _cachedDeviceProfile: DeviceRenderProfile =
  typeof window !== "undefined"
    ? detectDeviceRenderProfile()
    : DEFAULT_DEVICE_RENDER_PROFILE;

const noopToastFn = (() => "") as (
  message?: string,
  options?: Record<string, unknown>,
) => string;

const toast = Object.assign(noopToastFn, {
  success: noopToastFn,
  error: noopToastFn,
  loading: noopToastFn,
  dismiss: (_id?: string) => undefined,
});

// Enhanced preload with retry tracking
const preloadWithRetry = (url: string) => {
  const attempts = modelLoadAttempts.get(url) || 0;
  if (attempts < MAX_LOAD_RETRIES) {
    try {
      (useGLTF.preload as any)(url, true, true, (loader: any) => {
        loader.setDRACOLoader(sharedDracoLoader);
      });
      modelLoadAttempts.delete(url);
    } catch (e) {
      modelLoadAttempts.set(url, attempts + 1);
      console.warn(`[Preload] Failed attempt ${attempts + 1} for ${url}`);
    }
  }
};

const FONT_FAMILIES = [
  "Poppins, sans-serif",
  "Inter, sans-serif",
  "Roboto, sans-serif",
  "Outfit, sans-serif",
  "Playfair Display, serif",
  "Montserrat, sans-serif",
];

// Video Export Animation Presets
const VIDEO_PRESETS = [
  { id: "rotation", name: "360° Rotation", duration: 8 },
  { id: "rotation2", name: "Multi-Axis Spin", duration: 10 },
  { id: "float", name: "Gentle Float", duration: 8 },
  { id: "heartbeat", name: "Heartbeat Pulse", duration: 7 },
  { id: "scale", name: "Zoom In / Scale", duration: 7 },
  { id: "drop", name: "Drop In", duration: 7 },
  { id: "entrance", name: "Side Entrance", duration: 7 },
  { id: "shake", name: "Shake", duration: 7 },
  { id: "swing", name: "Swing", duration: 8 },
  { id: "wobble", name: "Wobble", duration: 7 },
  { id: "emphasis", name: "Emphasis", duration: 7 },
];

type CameraPose = {
  position: [number, number, number];
  target: [number, number, number];
};

type CameraViewPresetId =
  | "front-right"
  | "front-left"
  | "front"
  | "top-left"
  | "top-right"
  | "top";

type CameraViewAction =
  | { kind: "preset"; preset: CameraViewPresetId; timestamp: number }
  | { kind: "saved"; pose: CameraPose; timestamp: number };

const CAMERA_VIEW_PRESETS: Array<{
  id: CameraViewPresetId;
  label: string;
  polar: number;
  azimuth: number;
  iconClassName?: string;
}> = [
  {
    id: "front-right",
    label: "Front Right",
    polar: Math.PI * 0.52,
    azimuth: -Math.PI * 0.26,
    iconClassName: "rotate-[18deg]",
  },
  {
    id: "front-left",
    label: "Front Left",
    polar: Math.PI * 0.52,
    azimuth: Math.PI * 0.26,
    iconClassName: "-rotate-[18deg]",
  },
  {
    id: "front",
    label: "Front",
    polar: Math.PI * 0.52,
    azimuth: 0,
  },
  {
    id: "top-left",
    label: "Top Left",
    polar: Math.PI * 0.3,
    azimuth: Math.PI * 0.2,
    iconClassName: "-rotate-[22deg]",
  },
  {
    id: "top-right",
    label: "Top Right",
    polar: Math.PI * 0.3,
    azimuth: -Math.PI * 0.2,
    iconClassName: "rotate-[22deg]",
  },
  {
    id: "top",
    label: "Top",
    polar: Math.PI * 0.18,
    azimuth: 0,
    iconClassName: "rotate-90",
  },
];

const LABEL_FINISH_MATERIAL_PRESETS: Record<
  string,
  {
    roughness: number;
    metalness: number;
    clearcoat: number;
    clearcoatRoughness: number;
    envMapIntensity: number;
  }
> = {
  "Gloss UV": {
    roughness: 0.15,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.2,
  },
  "Gloss Laminated": {
    roughness: 0.22,
    metalness: 0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.1,
  },
  "Spot Gloss": {
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.0,
  },
  Gloss: {
    roughness: 0.35,
    metalness: 0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.0,
  },
  Satin: {
    roughness: 0.5,
    metalness: 0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
    envMapIntensity: 0.9,
  },
  "Drip Off": {
    roughness: 0.6,
    metalness: 0,
    clearcoat: 0.2,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.8,
  },
  "Softouch Lamination": {
    roughness: 0.85,
    metalness: 0,
    clearcoat: 0.05,
    clearcoatRoughness: 0.6,
    envMapIntensity: 0.7,
  },
  "Matte Lamination": {
    roughness: 0.9,
    metalness: 0,
    clearcoat: 0.02,
    clearcoatRoughness: 0.7,
    envMapIntensity: 0.6,
  },
};

const DEFAULT_LABEL_FINISH_MATERIAL = {
  roughness: 0.7,
  metalness: 0,
  clearcoat: 0.1,
  clearcoatRoughness: 0.5,
  envMapIntensity: 0.9,
};

const LABEL_FINISH_PRIORITY = [
  "Gloss UV",
  "Gloss Laminated",
  "Spot Gloss",
  "Gloss",
  "Satin",
  "Drip Off",
  "Softouch Lamination",
  "Matte Lamination",
];

const LABEL_FINISH_OPTIONS = [
  "Gloss UV",
  "Gloss Laminated",
  "Drip Off",
  "Softouch Lamination",
  "Matte Lamination",
  "Spot Gloss",
  "Gloss",
] as const;

const LABEL_FINISH_GLOSS_GROUP = [
  "Gloss UV",
  "Gloss Laminated",
  "Spot Gloss",
  "Gloss",
];

const LABEL_FINISH_MATTE_GROUP = [
  "Drip Off",
  "Softouch Lamination",
  "Matte Lamination",
];

const applyExclusiveFinishSelection = (
  currentFinishes: string[],
  finish: string,
  checked: boolean,
) => {
  if (!checked) return currentFinishes.filter((f) => f !== finish);

  const isGloss = LABEL_FINISH_GLOSS_GROUP.includes(finish);
  const isMatte = LABEL_FINISH_MATTE_GROUP.includes(finish);
  const conflictGroup = isGloss
    ? LABEL_FINISH_MATTE_GROUP
    : isMatte
      ? LABEL_FINISH_GLOSS_GROUP
      : [];

  return [...currentFinishes.filter((f) => !conflictGroup.includes(f)), finish];
};

const STICKER_MATERIAL_PRESETS: Record<
  string,
  {
    roughness: number;
    metalness: number;
    clearcoat?: number;
    clearcoatRoughness?: number;
    envMapIntensity?: number;
  }
> = {
  Clear: { roughness: 0.25, metalness: 0, clearcoat: 0.4 },
  White: { roughness: 0.45, metalness: 0, clearcoat: 0.2 },
  Vinyl: { roughness: 0.35, metalness: 0.05, clearcoat: 0.5 },
  Silver: { roughness: 0.2, metalness: 0.85, envMapIntensity: 1.2 },
  Holographic: { roughness: 0.25, metalness: 0.6, envMapIntensity: 1.4 },
  Paper: { roughness: 0.85, metalness: 0 },
  Matte: { roughness: 0.9, metalness: 0 },
};

const getLabelFinishMaterialProps = (finishes: string[]) => {
  if (!finishes.length) return DEFAULT_LABEL_FINISH_MATERIAL;
  for (const finish of LABEL_FINISH_PRIORITY) {
    if (finishes.includes(finish)) {
      return {
        ...DEFAULT_LABEL_FINISH_MATERIAL,
        ...LABEL_FINISH_MATERIAL_PRESETS[finish],
      };
    }
  }
  return DEFAULT_LABEL_FINISH_MATERIAL;
};

// Dieline dimensions per model category (width x height in mm)
const DIELINE_DIMENSIONS: Record<
  string,
  { width: number; height: number; label: string }
> = {
  "6 DRAM GLB": { width: 125, height: 32, label: "6 DRAM" },
  "13 DRAM GLB": { width: 175, height: 37, label: "13 DRAM" },
  "13 DRAM GLB NEW": { width: 175, height: 37, label: "13 DRAM" },
  "19 DRAM GLB": { width: 210, height: 40, label: "19 DRAM" },
  "30 DRAM GLB": { width: 285, height: 42, label: "30 DRAM" },
  "60 DRAM GLB": { width: 330, height: 55, label: "60 DRAM" },
  default: { width: 285, height: 42, label: "Standard" },
};

interface DesignLayer {
  id: string;
  type: "text" | "image";
  content: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  imageAspect?: number;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  visible?: boolean;
  opacity?: number;
  locked?: boolean;
  name?: string;
}

type DielineFeatureAction = {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "danger";
};

interface CustomizationState {
  color: string;
  material: string;
  roughness: number;
  metalness: number;
  useGradient: boolean;
  gradient?: {
    stops: Array<{ color: string; position: number }>;
    angle: number;
  };
  labelFinish: {
    finishes: string[];
    extraFinishes: string[];
    stickerMaterial: string;
  };
}

type CustomizationUpdater =
  | Partial<CustomizationState>
  | ((prev: CustomizationState) => Partial<CustomizationState>);

interface MeshInfo {
  id: string;
  name: string;
}

const ThemeBackground = memo(function ThemeBackground({
  backgroundSettings,
  isRecording,
}: {
  backgroundSettings: BackgroundSettings;
  isRecording: boolean;
}) {
  const { scene } = useThree();
  const backgroundTextureRef = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    let cancelled = false;

    const disposeBackgroundTexture = () => {
      const tex = backgroundTextureRef.current;
      if (!tex) return;
      backgroundTextureRef.current = null;
      tex.dispose();
    };

    disposeBackgroundTexture();

    if (backgroundSettings.type === "solid") {
      scene.background = new THREE.Color(backgroundSettings.value);
      return () => {
        cancelled = true;
        disposeBackgroundTexture();
      };
    }

    // Force background into scene only during recording
    if (isRecording) {
      if (backgroundSettings.type === "image") {
        const loader = new THREE.TextureLoader();
        loader.load(backgroundSettings.value, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          if (cancelled) {
            texture.dispose();
            return;
          }
          backgroundTextureRef.current = texture;
          scene.background = texture;
        });
      } else if (backgroundSettings.type === "gradient") {
        const canvas = document.createElement("canvas");
        canvas.width = 1024;
        canvas.height = 1024;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const gradient = ctx.createLinearGradient(0, 0, 0, 1024);

          // Extract colors or use default
          const matches = backgroundSettings.value.match(/#[a-fA-F0-9]{3,6}/g);
          if (matches && matches.length >= 2) {
            gradient.addColorStop(0, matches[0]);
            gradient.addColorStop(1, matches[matches.length - 1]);
          } else {
            gradient.addColorStop(0, "#f9fafb");
            gradient.addColorStop(1, "#e5e7eb");
          }

          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, 1024, 1024);

          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          backgroundTextureRef.current = texture;
          scene.background = texture;
        }
      }
    } else {
      scene.background = null;
    }

    return () => {
      cancelled = true;
      disposeBackgroundTexture();
    };
  }, [scene, backgroundSettings, isRecording]);

  return null;
});

type UvBounds = {
  min: [number, number];
  max: [number, number];
  center: [number, number];
};

type TargetFoundData = {
  center: THREE.Vector3;
  size: THREE.Vector3;
  uvMapUrl?: string;
  uvBounds?: UvBounds;
  modelSize?: THREE.Vector3;
  dielineEdgesUrl?: string | null;
  modelUrl?: string;
  meshId?: string;
  meshName?: string;
  meshColor?: string;
};

const getContrastTextColor = (
  baseColor?: string,
  fallback: string = "#ffffff",
) => {
  if (!baseColor) return fallback;
  try {
    const color = new THREE.Color(baseColor);
    const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
    return luminance > 0.5 ? "#000000" : "#ffffff";
  } catch {
    return fallback;
  }
};

// Function to generate text texture (adaptive size based on device tier)
const createTextTexture = (
  text: string,
  color: string,
  font: string = "Poppins, sans-serif",
) => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return ""; // Return empty string or handle error appropriately

  // Adaptive canvas size - smaller on low-end devices to save GPU memory
  const texSize =
    _cachedDeviceProfile.tier === "ultra-low"
      ? 256
      : _cachedDeviceProfile.tier === "low"
        ? 512
        : 1024;
  canvas.width = texSize;
  canvas.height = texSize;

  // Clear
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Configure text - adaptive font size
  const fontSize = Math.round(texSize * 0.195);
  ctx.font = `bold ${fontSize}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Draw text
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  return canvas.toDataURL("image/png");
};

const Model = memo(function Model({
  modelUrl,
  customization,
  textureCanvas,
  capTextureCanvas,
  disableCap,
  onTargetFound,
  onCapTargetFound,
  requestUvOverlay,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
  onCapPresenceChange,
  layers,
  selectedLayerId,
  onLayerUpdate,
  onDragStateChange,
  onLayerDelete,
  onLayerDuplicate,
  onLayerSelect,

  globalMaterialOverride,
  activeTool,
  activeAnimation,
  isRecording,
  printAreaMeshName,
  capRotationAngle,
}: {
  modelUrl: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas?: HTMLCanvasElement | null;
  disableCap?: boolean;
  onTargetFound?: (data: TargetFoundData) => void;
  onCapTargetFound?: (data: {
    uvBounds?: UvBounds;
    size?: THREE.Vector3;
    center?: THREE.Vector3;
    modelUrl?: string;
    meshId?: string;
    meshName?: string;
    meshColor?: string;
  }) => void;
  requestUvOverlay?: boolean;
  meshColorOverrides: Record<string, string>;
  onMeshSelect: (id: string | null) => void;
  onMeshesReady?: (meshes: MeshInfo[]) => void;
  onCapPresenceChange?: (hasCap: boolean) => void;
  layers: DesignLayer[];
  selectedLayerId: string | null;
  onLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  onDragStateChange: (isDragging: boolean) => void;
  onLayerDelete: (id: string) => void;
  onLayerDuplicate: (id: string) => void;
  onLayerSelect: (id: string | null) => void;
  globalMaterialOverride: boolean;
  activeTool: "select" | "hand";
  activeAnimation: AnimationType;
  isRecording: boolean;
  printAreaMeshName?: string;
  capRotationAngle?: number;
}) {
  const { scene } = useGLTF(modelUrl, true, true, (loader) => {
    (loader as any).setDRACOLoader(sharedDracoLoader);
  });
  const { camera, raycaster, pointer, controls, invalidate, gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const [meshes, setMeshes] = useState<{ [key: string]: THREE.Mesh }>({});
  const [meshInfos, setMeshInfos] = useState<MeshInfo[]>([]);
  const spotMaskRef = useRef<THREE.CanvasTexture | null>(null);
  const spotInverseMaskRef = useRef<THREE.CanvasTexture | null>(null);
  const spotMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spotInverseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uvOverlayUrlRef = useRef<string | null>(null);
  const uvOverlayGenerationRef = useRef<{
    modelUrl: string;
    inFlight: boolean;
  } | null>(null);
  const preserveAuthoredShading = useMemo(
    () => modelUrl.includes("/models/30 DRAM GLB/"),
    [modelUrl],
  );
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{
    initialLayerX: number;
    initialLayerY: number;
    initialMouseX: number;
    initialMouseY: number;
  } | null>(null);
  const originalMaterialsRef = useRef<
    Record<string, THREE.MeshStandardMaterial>
  >({});
  const TEXTURE_WIDTH = textureCanvas?.width ?? 2048;
  const TEXTURE_HEIGHT = textureCanvas?.height ?? 2048;
  const IMAGE_BASE_SIZE = Math.min(TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const maxSupportedAnisotropy = useMemo(() => {
    const maxAnisotropy = gl.capabilities.getMaxAnisotropy?.() ?? 8;
    return Math.max(4, Math.min(16, maxAnisotropy));
  }, [gl]);
  const configureCanvasTextureSampling = useCallback(
    (texture: THREE.Texture) => {
      texture.flipY = false;
      texture.generateMipmaps = false;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.anisotropy = 1;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
    },
    [],
  );
  const getMeshColorHex = useCallback((mesh: THREE.Mesh) => {
    const extractColor = (material: any) =>
      material?.color?.getHexString
        ? `#${material.color.getHexString()}`
        : undefined;
    const material = mesh.material as any;
    if (Array.isArray(material)) {
      for (const mat of material) {
        const color = extractColor(mat);
        if (color) return color;
      }
      return undefined;
    }
    return extractColor(material);
  }, []);

  const revokeObjectUrl = useCallback((url: string | null) => {
    if (!url) return;
    if (url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
  }, []);

  const canvasToObjectUrl = useCallback(
    (canvas: HTMLCanvasElement, type: string = "image/png", quality?: number) =>
      new Promise<string | null>((resolve) => {
        if (typeof canvas.toBlob !== "function") {
          try {
            resolve(canvas.toDataURL(type, quality));
          } catch {
            resolve(null);
          }
          return;
        }
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(null);
            resolve(URL.createObjectURL(blob));
          },
          type,
          quality,
        );
      }),
    [],
  );

  // Refs to prevent stale closures during drag
  const selectedLayerIdRef = useRef(selectedLayerId);
  const onLayerUpdateRef = useRef(onLayerUpdate);
  const pointerCaptureTargetRef = useRef<EventTarget | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const dragLayerIdRef = useRef<string | null>(null);
  const dragLastUpdateRef = useRef<{
    x: number;
    y: number;
    time: number;
  } | null>(null);

  // Keep refs in sync with props
  useEffect(() => {
    selectedLayerIdRef.current = selectedLayerId;
  }, [selectedLayerId]);
  useEffect(() => {
    onLayerUpdateRef.current = onLayerUpdate;
  }, [onLayerUpdate]);

  // Normalize model: scale to fit unit size (centering handled by <Center>)
  const { normalizedScene, scale, originalSize } = useMemo(() => {
    const clonedScene = scene.clone(true);
    const box = new THREE.Box3().setFromObject(clonedScene);
    const originalSize = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(originalSize.x, originalSize.y, originalSize.z);
    const targetSize = 2;
    const scale = maxDim > 0 ? targetSize / maxDim : 1;
    return { normalizedScene: clonedScene, scale, originalSize };
  }, [scene]);

  useEffect(() => {
    if (!normalizedScene) return;

    const meshMap: { [key: string]: THREE.Mesh } = {};
    const nextMeshInfos: MeshInfo[] = [];
    let meshCounter = 1;
    originalMaterialsRef.current = {};

    // Read device profile for geometry simplification (module-level cached)
    const profile = _cachedDeviceProfile;
    const shouldSimplifyGeometry = profile.simplifyGeometry;
    const geometryDetail = profile.geometryDetail;

    normalizedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        meshMap[mesh.uuid] = mesh;
        const defaultName = mesh.name?.trim() || `Mesh ${meshCounter}`;
        nextMeshInfos.push({ id: mesh.uuid, name: defaultName });
        meshCounter += 1;

        if (mesh.geometry && !preserveAuthoredShading) {
          const geometry = mesh.geometry as THREE.BufferGeometry;
          const hasNormals = !!geometry.attributes.normal;

          // On low-end devices, aggressively merge vertices to reduce vertex count
          if (shouldSimplifyGeometry || !hasNormals) {
            try {
              // Use a larger tolerance for low-detail to merge more vertices
              const tolerance = geometryDetail === "low" ? 1e-2 : 1e-4;
              const merged = mergeVertices(geometry, tolerance);
              merged.computeVertexNormals();

              // On ultra-low devices, remove unused geometry attributes to save GPU memory
              if (geometryDetail === "low") {
                if (merged.attributes.tangent)
                  merged.deleteAttribute("tangent");
                if (merged.attributes.color) merged.deleteAttribute("color");
              }

              if (merged !== geometry) {
                geometry.dispose();
                mesh.geometry = merged;
              }
            } catch (e) {
              console.warn("Failed to simplify geometry:", e);
            }
          }

          // Disable frustum culling for small scenes (avoids per-frame bounding box calc)
          mesh.frustumCulled = false;
        }

        if (mesh.material && !Array.isArray(mesh.material)) {
          const sourceMat = mesh.material as THREE.MeshStandardMaterial;
          if (sourceMat && typeof sourceMat.clone === "function") {
            const cloned = sourceMat.clone();

            // Force smooth shading to fix faceted look
            cloned.flatShading = false;

            // Adjust material properties based on device tier
            if (geometryDetail === "low") {
              // On ultra-low: disable expensive material features
              cloned.envMapIntensity = 0.4;
              (cloned as any).clearcoat = 0;
              (cloned as any).clearcoatRoughness = 0;
              (cloned as any).sheen = 0;
            } else {
              cloned.envMapIntensity = 1.2;
            }
            cloned.needsUpdate = true;

            mesh.material = cloned;
            originalMaterialsRef.current[mesh.uuid] = sourceMat;
          }
        }
      }
    });

    setMeshes(meshMap);
    setMeshInfos(nextMeshInfos);
  }, [normalizedScene, preserveAuthoredShading]);

  useEffect(() => {
    onMeshesReady?.(meshInfos);
  }, [onMeshesReady, meshInfos]);

  const applyMeshMaterialOverrides = useCallback(() => {
    Object.values(meshes).forEach((mesh) => {
      if (!mesh.material || Array.isArray(mesh.material)) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const overrideColor = meshColorOverrides[mesh.uuid];

      if (overrideColor) {
        mat.color.set(overrideColor);
        mat.roughness = customization.roughness;
        mat.metalness = customization.metalness;
        if (!preserveAuthoredShading) {
          mat.flatShading = false;
        }
        mat.envMapIntensity = 0.85;
        mat.needsUpdate = true;
        return;
      }

      if (globalMaterialOverride) {
        mat.color.set(customization.color);
        mat.roughness = customization.roughness;
        mat.metalness = customization.metalness;
        if (!preserveAuthoredShading) {
          mat.flatShading = false;
        }
        mat.envMapIntensity = 0.85;
        mat.needsUpdate = true;
        return;
      }

      const original = originalMaterialsRef.current[mesh.uuid];
      if (original) {
        mat.copy(original);
        if (!preserveAuthoredShading) {
          mat.flatShading = false;
        }
        mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1, 0.95);
        mat.needsUpdate = true;
      }
    });
  }, [
    meshes,
    meshColorOverrides,
    customization.color,
    customization.roughness,
    customization.metalness,
    globalMaterialOverride,
    preserveAuthoredShading,
  ]);

  // Update colors and material properties when customization changes
  useEffect(() => {
    applyMeshMaterialOverrides();
  }, [applyMeshMaterialOverrides]);

  // Release generated UV overlay when it isn't needed (saves memory).
  useEffect(() => {
    if (requestUvOverlay) return;
    if (!uvOverlayUrlRef.current) return;
    revokeObjectUrl(uvOverlayUrlRef.current);
    uvOverlayUrlRef.current = null;
    uvOverlayGenerationRef.current = null;
  }, [requestUvOverlay, revokeObjectUrl]);

  // Cleanup GPU resources on unmount.
  useEffect(() => {
    return () => {
      revokeObjectUrl(uvOverlayUrlRef.current);
      uvOverlayUrlRef.current = null;
      uvOverlayGenerationRef.current = null;

      spotMaskRef.current?.dispose();
      spotInverseMaskRef.current?.dispose();
      spotMaskRef.current = null;
      spotInverseMaskRef.current = null;
      spotMaskCanvasRef.current = null;
      spotInverseCanvasRef.current = null;
    };
  }, [revokeObjectUrl]);

  const isCapMeshName = useCallback((name?: string) => {
    const n = (name ?? "").toLowerCase().trim();
    // More forgiving: allow common cap/top variants
    return (
      n === "circle001" ||
      n === "circle.001" ||
      n === "circle 001" ||
      n.includes("cap") ||
      n.includes("top")
    );
  }, []);

  useEffect(() => {
    if (!normalizedScene) return;
    normalizedScene.traverse((child: any) => {
      if (!child?.isMesh) return;
      if (isCapMeshName(child.name)) {
        child.visible = !disableCap;
      }
    });
  }, [normalizedScene, isCapMeshName, disableCap]);

  // Determine target mesh (Plane or largest)
  const targetMesh = useMemo((): THREE.Mesh | null => {
    let target: THREE.Mesh | null = null;
    let maxVolume = 0;

    let namedPrintArea: THREE.Mesh | null = null;
    let namedPlane: THREE.Mesh | null = null;
    let namedCylinder: THREE.Mesh | null = null;
    let namedCgab: THREE.Mesh | null = null;
    let largestPlane: THREE.Mesh | null = null;
    let maxPlaneVol = 0;

    normalizedScene.traverse((child: any) => {
      if (child.isMesh) {
        if (isCapMeshName(child.name)) {
          return;
        }
        if (child.geometry) {
          child.geometry.computeBoundingBox();
          const box = child.geometry.boundingBox;
          if (box) {
            const vol =
              (box.max.x - box.min.x) *
              (box.max.y - box.min.y) *
              (box.max.z - box.min.z);

            // Track largest mesh overall
            if (vol > maxVolume) {
              target = child;
              maxVolume = vol;
            }

            const meshName = child.name?.toLowerCase();

            // Check for explicit print area override FIRST
            if (
              printAreaMeshName &&
              meshName === printAreaMeshName.toLowerCase()
            ) {
              namedPrintArea = child;
            }

            // Preferred targets in order
            const preferredTargets = [
              { key: "plane001", type: "exact" as const },
              { key: "plane", type: "contains" as const },
              { key: "cgab1-10mlv3002", type: "contains" as const },
              { key: "cylinder001", type: "exact" as const },
              { key: "cylinder", type: "exact" as const },
            ];

            if (meshName) {
              for (const targetDef of preferredTargets) {
                const isMatch =
                  targetDef.type === "exact"
                    ? meshName === targetDef.key
                    : meshName.includes(targetDef.key);

                if (!isMatch) continue;

                if (targetDef.key === "plane001" && !namedPlane) {
                  namedPlane = child;
                  break;
                }
                if (targetDef.key === "plane" && !namedPlane) {
                  namedPlane = child;
                  break;
                }
                if (targetDef.key === "cgab1-10mlv3002" && !namedCgab) {
                  namedCgab = child;
                  break;
                }
                if (targetDef.key === "cylinder001" && !namedCylinder) {
                  namedCylinder = child;
                  break;
                }
                if (targetDef.key === "cylinder" && !namedCylinder) {
                  namedCylinder = child;
                  break;
                }
              }
            }

            // Track largest Plane fallback
            if (child.name && child.name.toLowerCase().includes("plane")) {
              if (vol > maxPlaneVol) {
                largestPlane = child;
                maxPlaneVol = vol;
              }
            }
          }
        }
        if (!target) target = child;
      }
    });
    return (
      namedPrintArea ||
      namedPlane ||
      namedCgab ||
      namedCylinder ||
      largestPlane ||
      target
    );
  }, [normalizedScene, isCapMeshName, printAreaMeshName]);

  // Find Cap Mesh (Circle001)
  const capMesh = useMemo((): THREE.Mesh | null => {
    if (disableCap) return null;
    let namedCircle: THREE.Mesh | null = null;
    const candidates: Array<{
      mesh: THREE.Mesh;
      score: number;
      volume: number;
    }> = [];

    normalizedScene.traverse((child: any) => {
      if (!child.isMesh || !isCapMeshName(child.name)) return;

      const name = (child.name as string | undefined)?.toLowerCase() ?? "";

      if (!namedCircle) {
        const isExactCircle = name === "circle001";
        if (isExactCircle) {
          namedCircle = child;
        }
      }

      // Heuristic: prefer explicit circle/top names, then fall back to largest cap-like mesh
      let score = 0;
      if (name === "circle001") score += 6;

      let volume = 0;
      if (child.geometry) {
        child.geometry.computeBoundingBox();
        const box = child.geometry.boundingBox;
        if (box) {
          const size = new THREE.Vector3();
          box.getSize(size);
          volume = size.x * size.y * size.z;
        }
      }

      candidates.push({ mesh: child, score, volume });
    });

    if (namedCircle) return namedCircle;
    if (!candidates.length) return null;

    candidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.volume - a.volume;
    });

    return candidates[0]?.mesh ?? null;
  }, [normalizedScene, isCapMeshName, disableCap]);

  useEffect(() => {
    onCapPresenceChange?.(disableCap ? false : Boolean(capMesh));
  }, [capMesh, onCapPresenceChange, disableCap]);

  // Apply cap rotation angle (open/close animation)
  useEffect(() => {
    if (!capMesh || capRotationAngle === undefined) return;
    const radians = (capRotationAngle * Math.PI) / 180;
    capMesh.rotation.x = radians;
    invalidate();
  }, [capMesh, capRotationAngle, invalidate]);

  // Cap Shell Lifecycle
  useEffect(() => {
    if (!capMesh) return;

    let existingShell = capMesh.children.find((c) => c.name === "CapShell") as
      | THREE.Mesh
      | undefined;
    if (existingShell) return;

    const shellGeometry = capMesh.geometry.clone();
    applyPlanarUVAuto(shellGeometry);

    const shell = new THREE.Mesh(
      shellGeometry,
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        color: new THREE.Color("#ffffff"),
        side: THREE.DoubleSide,
      }),
    );
    shell.name = "CapShell";
    shell.scale.setScalar(1.001);
    shell.renderOrder = 1;
    capMesh.add(shell);

    return () => {
      if (capMesh && shell) {
        capMesh.remove(shell);
        shell.geometry.dispose();
        if (shell.material) {
          const m = shell.material as THREE.MeshBasicMaterial;
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    };
  }, [capMesh]);

  const lastCapTextureLogRef = useRef<string>("");

  // Cap Texture Update
  useEffect(() => {
    if (!capMesh || !capTextureCanvas) return;

    const applyMap = (mat: THREE.Material) => {
      const targetMat = mat as THREE.MeshBasicMaterial;
      targetMat.transparent = true;
      targetMat.opacity = 1;
      targetMat.side = THREE.DoubleSide;
      targetMat.toneMapped = false;
      targetMat.depthTest = true;
      targetMat.depthWrite = false;
      targetMat.color = new THREE.Color("#ffffff");
      if (!targetMat.map) {
        targetMat.map = new THREE.CanvasTexture(capTextureCanvas);
        targetMat.map.colorSpace = THREE.SRGBColorSpace;
        targetMat.map.center.set(0.5, 0.5);
        targetMat.map.rotation = -Math.PI / 2;
        configureCanvasTextureSampling(targetMat.map);
      } else {
        targetMat.map.image = capTextureCanvas;
        targetMat.map.center.set(0.5, 0.5);
        targetMat.map.rotation = -Math.PI / 2;
        configureCanvasTextureSampling(targetMat.map);
      }
      targetMat.map.needsUpdate = true;
      targetMat.needsUpdate = true;
    };

    const logSig = `${capMesh.uuid}-${capTextureCanvas.width}x${capTextureCanvas.height}`;
    if (lastCapTextureLogRef.current !== logSig) {
      lastCapTextureLogRef.current = logSig;
      console.log("[CAP] Applying cap texture", {
        mesh: capMesh.name,
        hasShell: Boolean(capMesh.children.find((c) => c.name === "CapShell")),
        canvasSize: {
          w: capTextureCanvas.width,
          h: capTextureCanvas.height,
        },
      });
    }

    const shell = capMesh.children.find(
      (c) => c.name === "CapShell",
    ) as THREE.Mesh;

    if (shell && shell.material) {
      if (Array.isArray(shell.material)) {
        shell.material.forEach(applyMap);
      } else {
        applyMap(shell.material as THREE.Material);
      }
    } else if (capMesh.material) {
      if (Array.isArray(capMesh.material)) {
        capMesh.material.forEach(applyMap);
      } else {
        applyMap(capMesh.material as THREE.Material);
      }
    }
  }, [capMesh, capTextureCanvas, configureCanvasTextureSampling]);

  const applyPlanarUV = useCallback((geometry: THREE.BufferGeometry) => {
    if (!geometry.attributes.position) return;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) return;

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const count = positions.count;
    const uvArray = new Float32Array(count * 2);
    const spanX = Math.max(1e-5, box.max.x - box.min.x);
    const spanZ = Math.max(1e-5, box.max.z - box.min.z);

    for (let i = 0; i < count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      uvArray[i * 2] = (x - box.min.x) / spanX;
      uvArray[i * 2 + 1] = 1 - (z - box.min.z) / spanZ; // Flip V to match canvas
    }

    geometry.setAttribute("uv", new THREE.BufferAttribute(uvArray, 2));
    geometry.attributes.uv.needsUpdate = true;
  }, []);

  const applyPlanarUVAuto = (geometry: THREE.BufferGeometry) => {
    if (!geometry.attributes.position) return;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) return;

    const span = new THREE.Vector3();
    box.getSize(span);
    const axes = [span.x, span.y, span.z];
    const normalAxis = axes.indexOf(Math.min(...axes));
    const axisA = (normalAxis + 1) % 3;
    const axisB = (normalAxis + 2) % 3;

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const count = positions.count;
    const uvArray = new Float32Array(count * 2);

    const minA = [box.min.x, box.min.y, box.min.z][axisA];
    const minB = [box.min.x, box.min.y, box.min.z][axisB];
    const maxA = [box.max.x, box.max.y, box.max.z][axisA];
    const maxB = [box.max.x, box.max.y, box.max.z][axisB];
    const spanA = Math.max(1e-5, maxA - minA);
    const spanB = Math.max(1e-5, maxB - minB);

    for (let i = 0; i < count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);
      const coords = [x, y, z];
      const a = coords[axisA];
      const b = coords[axisB];
      uvArray[i * 2] = (a - minA) / spanA;
      uvArray[i * 2 + 1] = 1 - (b - minB) / spanB;
    }

    geometry.setAttribute("uv", new THREE.BufferAttribute(uvArray, 2));
    geometry.attributes.uv.needsUpdate = true;
  };

  const ensureGeometryUVs = useCallback(
    (geometry: THREE.BufferGeometry) => {
      if (geometry.attributes.uv) return;
      applyPlanarUV(geometry);
    },
    [applyPlanarUV],
  );

  const computeUvBounds = (mesh: THREE.Mesh): UvBounds | null => {
    const uvs = mesh.geometry?.attributes?.uv as
      | THREE.BufferAttribute
      | undefined;
    if (!uvs) return null;

    let minU = Infinity;
    let minV = Infinity;
    let maxU = -Infinity;
    let maxV = -Infinity;

    for (let i = 0; i < uvs.count; i++) {
      const u = uvs.getX(i);
      const v = uvs.getY(i);
      if (u < minU) minU = u;
      if (v < minV) minV = v;
      if (u > maxU) maxU = u;
      if (v > maxV) maxV = v;
    }

    if (
      !Number.isFinite(minU) ||
      !Number.isFinite(minV) ||
      !Number.isFinite(maxU) ||
      !Number.isFinite(maxV)
    )
      return null;

    // Clamp to [0,1] just in case the model has slightly out-of-range UVs
    minU = Math.max(0, Math.min(1, minU));
    minV = Math.max(0, Math.min(1, minV));
    maxU = Math.max(0, Math.min(1, maxU));
    maxV = Math.max(0, Math.min(1, maxV));

    return {
      min: [minU, minV],
      max: [maxU, maxV],
      center: [(minU + maxU) / 2, (minV + maxV) / 2],
    };
  };

  const updateSpotMaskTextures = useCallback(
    (sourceCanvas: HTMLCanvasElement) => {
      const width = sourceCanvas.width;
      const height = sourceCanvas.height;
      if (!width || !height) return;

      let maskCanvas = spotMaskCanvasRef.current;
      let inverseCanvas = spotInverseCanvasRef.current;

      if (
        !maskCanvas ||
        maskCanvas.width !== width ||
        maskCanvas.height !== height
      ) {
        maskCanvas = document.createElement("canvas");
        maskCanvas.width = width;
        maskCanvas.height = height;
        spotMaskCanvasRef.current = maskCanvas;
      }

      if (
        !inverseCanvas ||
        inverseCanvas.width !== width ||
        inverseCanvas.height !== height
      ) {
        inverseCanvas = document.createElement("canvas");
        inverseCanvas.width = width;
        inverseCanvas.height = height;
        spotInverseCanvasRef.current = inverseCanvas;
      }

      const maskCtx = maskCanvas.getContext("2d");
      const inverseCtx = inverseCanvas.getContext("2d");
      if (!maskCtx || !inverseCtx) return;

      maskCtx.clearRect(0, 0, width, height);
      inverseCtx.clearRect(0, 0, width, height);

      maskCtx.drawImage(sourceCanvas, 0, 0, width, height);
      const imageData = maskCtx.getImageData(0, 0, width, height);
      const data = imageData.data;
      const inverseData = new Uint8ClampedArray(data.length);

      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        const value = Math.round(alpha * 255);
        const invValue = 255 - value;
        data[i] = value;
        data[i + 1] = value;
        data[i + 2] = value;
        data[i + 3] = 255;

        inverseData[i] = invValue;
        inverseData[i + 1] = invValue;
        inverseData[i + 2] = invValue;
        inverseData[i + 3] = 255;
      }

      maskCtx.putImageData(imageData, 0, 0);
      inverseCtx.putImageData(new ImageData(inverseData, width, height), 0, 0);

      if (!spotMaskRef.current) {
        spotMaskRef.current = new THREE.CanvasTexture(maskCanvas);
        spotMaskRef.current.colorSpace = THREE.NoColorSpace;
        configureCanvasTextureSampling(spotMaskRef.current);
      } else {
        spotMaskRef.current.image = maskCanvas;
        configureCanvasTextureSampling(spotMaskRef.current);
      }

      if (!spotInverseMaskRef.current) {
        spotInverseMaskRef.current = new THREE.CanvasTexture(inverseCanvas);
        spotInverseMaskRef.current.colorSpace = THREE.NoColorSpace;
        configureCanvasTextureSampling(spotInverseMaskRef.current);
      } else {
        spotInverseMaskRef.current.image = inverseCanvas;
        configureCanvasTextureSampling(spotInverseMaskRef.current);
      }

      spotMaskRef.current.needsUpdate = true;
      spotInverseMaskRef.current.needsUpdate = true;
    },
    [configureCanvasTextureSampling],
  );

  const lastCapTargetLogRef = useRef<string>("");

  useEffect(() => {
    if (!capMesh) return;

    if (!capMesh.geometry.boundingBox) {
      capMesh.geometry.computeBoundingBox();
    }
    const box = capMesh.geometry.boundingBox;
    const size = box ? new THREE.Vector3() : undefined;
    const center = box ? new THREE.Vector3() : undefined;
    if (box && size && center) {
      box.getSize(size);
      box.getCenter(center);
    }
    if (capMesh.userData.uvBounds === undefined) {
      try {
        const tempGeometry = capMesh.geometry.clone();
        applyPlanarUVAuto(tempGeometry);
        const tempMesh = new THREE.Mesh(tempGeometry, undefined as any);
        capMesh.userData.uvBounds = computeUvBounds(tempMesh);
        tempGeometry.dispose();
      } catch {
        capMesh.userData.uvBounds = null;
      }
    }

    const logSig = JSON.stringify({
      modelUrl,
      uvBounds: capMesh.userData.uvBounds,
      size: size ? { x: size.x, y: size.y, z: size.z } : null,
    });
    if (lastCapTargetLogRef.current !== logSig) {
      lastCapTargetLogRef.current = logSig;
      console.log("[CAP] Cap target found", {
        name: capMesh.name,
        uvBounds: capMesh.userData.uvBounds,
        size,
        center,
        modelUrl,
      });
    }

    onCapTargetFound?.({
      uvBounds: capMesh.userData.uvBounds ?? undefined,
      size,
      center,
      modelUrl,
      meshId: capMesh.uuid,
      meshName: capMesh.name,
      meshColor: getMeshColorHex(capMesh),
    });
  }, [capMesh, onCapTargetFound, modelUrl, getMeshColorHex]);

  // Split Effect: Shell Lifecycle (Stable & Idempotent)
  useEffect(() => {
    if (!targetMesh) return;

    // IMPORTANT: Check if shell already exists (React Strict Mode can run effects twice)
    let existingShell = targetMesh.children.find(
      (c) => c.name === "DecalShell",
    ) as THREE.Mesh | undefined;
    if (existingShell) {
      // Shell already exists, do nothing on mount
      return () => {}; // No cleanup needed for existing shell in this effect instance
    }

    const sourceGeometry = targetMesh.geometry;
    ensureGeometryUVs(sourceGeometry);

    const shell = new THREE.Mesh(
      sourceGeometry.clone(),
      new THREE.MeshPhysicalMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide, // FrontSide only to prevent mirrored text on transparent bottles
        polygonOffset: true,
        polygonOffsetFactor: -1,
        roughness: DEFAULT_LABEL_FINISH_MATERIAL.roughness,
        metalness: DEFAULT_LABEL_FINISH_MATERIAL.metalness,
        clearcoat: DEFAULT_LABEL_FINISH_MATERIAL.clearcoat,
        clearcoatRoughness: DEFAULT_LABEL_FINISH_MATERIAL.clearcoatRoughness,
      }),
    );
    shell.name = "DecalShell";
    shell.scale.setScalar(1.001);
    targetMesh.add(shell);

    return () => {
      if (targetMesh && shell) {
        targetMesh.remove(shell);
        shell.geometry.dispose();
        if (shell.material) {
          const m = shell.material as THREE.MeshPhysicalMaterial;
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    };
  }, [targetMesh, ensureGeometryUVs]);

  // Split Effect: Texture Update (Dynamic)
  useEffect(() => {
    if (!targetMesh || !textureCanvas) return;

    const shell = targetMesh.children.find(
      (c) => c.name === "DecalShell",
    ) as THREE.Mesh;
    if (shell && shell.material) {
      const mat = shell.material as THREE.MeshStandardMaterial;
      mat.side = THREE.FrontSide;
      mat.transparent = true;
      mat.depthWrite = false;
      if (!mat.map) {
        mat.map = new THREE.CanvasTexture(textureCanvas);
        mat.map.colorSpace = THREE.SRGBColorSpace;
        configureCanvasTextureSampling(mat.map);
      } else {
        mat.map.image = textureCanvas;
        configureCanvasTextureSampling(mat.map);
      }
      mat.map.needsUpdate = true;
      mat.needsUpdate = true;
      invalidate();
    }
  }, [targetMesh, textureCanvas, invalidate, configureCanvasTextureSampling]);

  useEffect(() => {
    if (!targetMesh) return;
    const shell = targetMesh.children.find((c) => c.name === "DecalShell") as
      | THREE.Mesh
      | undefined;
    if (!shell || !shell.material) return;

    const mat = shell.material as THREE.MeshPhysicalMaterial;
    const hasSpotGloss =
      customization.labelFinish.finishes.includes("Spot Gloss");
    const hasSpotFoil =
      customization.labelFinish.extraFinishes.includes("Spot Foil");
    const hasRaisedUV =
      customization.labelFinish.extraFinishes.includes("3D Raised UV");

    if (!textureCanvas || (!hasSpotGloss && !hasSpotFoil && !hasRaisedUV)) {
      mat.clearcoatMap = null;
      mat.metalnessMap = null;
      mat.roughnessMap = null;
      mat.bumpMap = null;
      mat.bumpScale = 0;
      mat.needsUpdate = true;
      return;
    }

    updateSpotMaskTextures(textureCanvas);
    const spotMask = spotMaskRef.current ?? null;
    const spotInverse = spotInverseMaskRef.current ?? null;

    if (hasSpotGloss) {
      mat.clearcoat = Math.max(mat.clearcoat ?? 0, 0.9);
      mat.clearcoatRoughness = Math.min(mat.clearcoatRoughness ?? 0.2, 0.15);
      mat.clearcoatMap = spotMask;
    } else {
      mat.clearcoatMap = null;
    }

    if (hasSpotFoil) {
      mat.metalness = Math.max(mat.metalness ?? 0, 0.9);
      mat.metalnessMap = spotMask;
      mat.roughnessMap = spotInverse;
      mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.2);
    } else {
      mat.metalnessMap = null;
      mat.roughnessMap = null;
    }

    if (hasRaisedUV) {
      mat.bumpMap = spotMask;
      mat.bumpScale = 0.06;
    } else {
      mat.bumpMap = null;
      mat.bumpScale = 0;
    }

    mat.needsUpdate = true;
  }, [
    targetMesh,
    textureCanvas,
    customization.labelFinish.finishes,
    customization.labelFinish.extraFinishes,
    updateSpotMaskTextures,
  ]);

  useEffect(() => {
    if (!targetMesh) return;

    const shell = targetMesh.children.find((c) => c.name === "DecalShell") as
      | THREE.Mesh
      | undefined;
    if (!shell || !shell.material) return;

    const mat = shell.material as THREE.MeshPhysicalMaterial;
    const finishProps = getLabelFinishMaterialProps(
      customization.labelFinish.finishes,
    );
    const stickerProps =
      STICKER_MATERIAL_PRESETS[customization.labelFinish.stickerMaterial] ??
      null;

    mat.roughness = stickerProps?.roughness ?? finishProps.roughness;
    mat.metalness = stickerProps?.metalness ?? finishProps.metalness;
    mat.clearcoat = stickerProps?.clearcoat ?? finishProps.clearcoat;
    mat.clearcoatRoughness =
      stickerProps?.clearcoatRoughness ?? finishProps.clearcoatRoughness;
    mat.envMapIntensity =
      stickerProps?.envMapIntensity ?? finishProps.envMapIntensity;
    mat.needsUpdate = true;
  }, [
    customization.labelFinish.finishes,
    customization.labelFinish.stickerMaterial,
    targetMesh,
  ]);

  // Lightweight UV overlay: draw UV bounds rectangle (fast + low memory).
  const renderUvOverlayCanvas = (
    mesh: THREE.Mesh,
    size: number = 512,
  ): HTMLCanvasElement | null => {
    const geom = mesh.geometry;
    const uvs = geom?.attributes?.uv as THREE.BufferAttribute | undefined;
    if (!geom || !uvs) return null;

    let minU = Infinity;
    let minV = Infinity;
    let maxU = -Infinity;
    let maxV = -Infinity;

    for (let i = 0; i < uvs.count; i++) {
      const u = uvs.getX(i);
      const v = uvs.getY(i);
      if (u < minU) minU = u;
      if (v < minV) minV = v;
      if (u > maxU) maxU = u;
      if (v > maxV) maxV = v;
    }

    if (
      !Number.isFinite(minU) ||
      !Number.isFinite(minV) ||
      !Number.isFinite(maxU) ||
      !Number.isFinite(maxV)
    ) {
      return null;
    }

    minU = Math.max(0, Math.min(1, minU));
    minV = Math.max(0, Math.min(1, minV));
    maxU = Math.max(0, Math.min(1, maxU));
    maxV = Math.max(0, Math.min(1, maxV));

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const x = minU * size;
    const y = (1 - maxV) * size; // keep legacy UV->canvas mapping
    const w = (maxU - minU) * size;
    const h = (maxV - minV) * size;

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(100, 100, 255, 0.85)";
    ctx.lineWidth = Math.max(2, Math.round(size * 0.004));
    ctx.setLineDash([Math.max(8, size * 0.02), Math.max(6, size * 0.015)]);
    ctx.strokeRect(x, y, w, h);

    // Center marker for quick visual alignment
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(1, Math.round(size * 0.002));
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.02, cy);
    ctx.lineTo(cx + size * 0.02, cy);
    ctx.moveTo(cx, cy - size * 0.02);
    ctx.lineTo(cx, cy + size * 0.02);
    ctx.stroke();

    return canvas;
  };

  const generateDielineEdges = (mesh: THREE.Mesh, size: number = 1024) => {
    const geom = mesh.geometry;
    if (!geom) {
      // Fallback: generate simple rectangular dieline
      return generateFallbackDieline(size);
    }

    geom.computeBoundingBox();
    const box = geom.boundingBox;
    if (!box) {
      return generateFallbackDieline(size);
    }

    const dims = new THREE.Vector3();
    box.getSize(dims);
    const axes = [dims.x, dims.y, dims.z];
    const normalAxis = axes.indexOf(Math.min(...axes));
    const axisA = (normalAxis + 1) % 3;
    const axisB = (normalAxis + 2) % 3;

    const edges = new THREE.EdgesGeometry(geom, 10);
    const pos = edges.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos || pos.count < 2) {
      // Fallback: generate rectangular dieline from bounding box
      return generateBoundingBoxDieline(mesh, size);
    }

    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const coords = [x, y, z];
      const a = coords[axisA];
      const b = coords[axisB];
      if (a < minA) minA = a;
      if (a > maxA) maxA = a;
      if (b < minB) minB = b;
      if (b > maxB) maxB = b;
    }

    if (!Number.isFinite(minA) || !Number.isFinite(minB)) {
      return generateBoundingBoxDieline(mesh, size);
    }

    const width = Math.max(0.00001, maxA - minA);
    const height = Math.max(0.00001, maxB - minB);
    const pad = size * 0.06;
    const usable = size - pad * 2;
    const scale = Math.min(usable / width, usable / height);
    const drawW = width * scale;
    const drawH = height * scale;
    const offsetX = (size - drawW) / 2;
    const offsetY = (size - drawH) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return generateFallbackDieline(size);

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "#00a7ff";
    ctx.lineWidth = Math.max(2, size * 0.002);
    ctx.beginPath();

    for (let i = 0; i < pos.count; i += 2) {
      const x1 = pos.getX(i);
      const y1 = pos.getY(i);
      const z1 = pos.getZ(i);
      const x2 = pos.getX(i + 1);
      const y2 = pos.getY(i + 1);
      const z2 = pos.getZ(i + 1);
      const c1 = [x1, y1, z1];
      const c2 = [x2, y2, z2];
      const a1 = c1[axisA];
      const b1 = c1[axisB];
      const a2 = c2[axisA];
      const b2 = c2[axisB];

      const px1 = (a1 - minA) * scale + offsetX;
      const py1 = (maxB - b1) * scale + offsetY;
      const px2 = (a2 - minA) * scale + offsetX;
      const py2 = (maxB - b2) * scale + offsetY;

      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
    }

    ctx.stroke();
    return canvas.toDataURL("image/png");
  };

  // Fallback: simple rectangular dieline when edge extraction fails
  const generateFallbackDieline = (size: number = 1024) => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const pad = size * 0.08;
    const rectW = size - pad * 2;
    const rectH = size - pad * 2;

    ctx.clearRect(0, 0, size, size);

    // Bleed line (outer)
    ctx.strokeStyle = "#ff3ea5";
    ctx.lineWidth = 3;
    ctx.strokeRect(pad - 10, pad - 10, rectW + 20, rectH + 20);

    // Trim line (middle)
    ctx.strokeStyle = "#00a7ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, rectW, rectH);

    // Safe line (inner, dashed)
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(pad + 20, pad + 20, rectW - 40, rectH - 40);

    return canvas.toDataURL("image/png");
  };

  // Generate dieline from mesh bounding box
  const generateBoundingBoxDieline = (
    mesh: THREE.Mesh,
    size: number = 1024,
  ) => {
    const geom = mesh.geometry;
    if (!geom) return generateFallbackDieline(size);

    geom.computeBoundingBox();
    const box = geom.boundingBox;
    if (!box) return generateFallbackDieline(size);

    const dims = new THREE.Vector3();
    box.getSize(dims);

    // Determine aspect ratio from mesh
    const axes = [dims.x, dims.y, dims.z];
    const normalAxis = axes.indexOf(Math.min(...axes));
    const axisA = (normalAxis + 1) % 3;
    const axisB = (normalAxis + 2) % 3;
    const meshWidth = axes[axisA];
    const meshHeight = axes[axisB];
    const aspect = meshWidth / Math.max(0.001, meshHeight);

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return generateFallbackDieline(size);

    const pad = size * 0.08;
    const usable = size - pad * 2;

    // Calculate rectangle dimensions maintaining aspect ratio
    let rectW, rectH;
    if (aspect >= 1) {
      rectW = usable;
      rectH = usable / aspect;
    } else {
      rectH = usable;
      rectW = usable * aspect;
    }

    const offsetX = (size - rectW) / 2;
    const offsetY = (size - rectH) / 2;

    ctx.clearRect(0, 0, size, size);

    // Bleed line (outer)
    ctx.strokeStyle = "#ff3ea5";
    ctx.lineWidth = 3;
    ctx.strokeRect(offsetX - 10, offsetY - 10, rectW + 20, rectH + 20);

    // Trim line (middle)
    ctx.strokeStyle = "#00a7ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(offsetX, offsetY, rectW, rectH);

    // Safe line (inner, dashed)
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    const safeInset = Math.min(rectW, rectH) * 0.08;
    ctx.strokeRect(
      offsetX + safeInset,
      offsetY + safeInset,
      rectW - safeInset * 2,
      rectH - safeInset * 2,
    );

    return canvas.toDataURL("image/png");
  };

  const handleMeshClick = (e: any) => {
    e.stopPropagation();
    onMeshSelect(e.object.uuid);
  };

  // Helper to get layer size (scaled)
  const getLayerSize = (layer: DesignLayer) => {
    if (layer.type === "image") {
      const aspect = layer.imageAspect ?? 1;
      const base = IMAGE_BASE_SIZE;
      const width = aspect >= 1 ? base : base * aspect;
      const height = aspect >= 1 ? base / aspect : base;
      return { width: width * layer.scale, height: height * layer.scale };
    } else {
      const fontSize = layer.fontSize || 48;
      const width = fontSize * layer.content.length * 0.6 * layer.scale;
      const height = fontSize * layer.scale;
      return { width, height };
    }
  };

  // Helper to check if click is on a layer and get layer info
  const getLayerAtPoint = (uv: THREE.Vector2): string | null => {
    if (!layers || layers.length === 0) return null;

    // Convert UV to canvas coordinates (invert Y: UV v=0 is bottom, canvas y=0 is top)
    const canvasX = uv.x * TEXTURE_WIDTH;
    const canvasY = uv.y * TEXTURE_HEIGHT;

    // Check each layer (in reverse order - topmost first)
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      const { width: layerWidth, height: layerHeight } = getLayerSize(layer);

      // Add padding to make clicking easier
      const padding = 40;
      const left = layer.x - layerWidth / 2 - padding;
      const right = layer.x + layerWidth / 2 + padding;
      const top = layer.y - layerHeight / 2 - padding;
      const bottom = layer.y + layerHeight / 2 + padding;

      if (
        canvasX >= left &&
        canvasX <= right &&
        canvasY >= top &&
        canvasY <= bottom
      ) {
        return layer.id;
      }
    }
    return null;
  };

  // Handle pointer down on the shell mesh (start drag)
  const handleShellPointerDown = (e: any) => {
    if (activeTool !== "select") return;
    e.stopPropagation();
    const isDecalHit =
      e.object?.name === "DecalShell" || e.object === targetMesh;
    if (!isDecalHit) return;
    if (!layers || layers.length === 0 || !e.uv) return;

    const layerId = getLayerAtPoint(e.uv);
    if (!layerId) {
      onLayerSelect(null);
      return;
    }

    const layer = layers.find((l) => l.id === layerId);
    if (!layer) return;

    // Prevent interaction with locked layers
    if (layer.locked) {
      if (selectedLayerId === layer.id) onLayerSelect(null);
      return;
    }

    // Convert UV to canvas coordinates (invert Y: UV v=0 is bottom, canvas y=0 is top)
    const canvasX = e.uv.x * TEXTURE_WIDTH;
    const canvasY = e.uv.y * TEXTURE_HEIGHT;

    // Use consistent sizing matching getLayerAtPoint
    const { width, height } = getLayerSize(layer);
    const halfW = width / 2;
    const halfH = height / 2;

    const dx = canvasX - layer.x;
    const dy = canvasY - layer.y;
    const angleRad = (-layer.rotation * Math.PI) / 180;
    const rx = dx * Math.cos(angleRad) - dy * Math.sin(angleRad);
    const ry = dx * Math.sin(angleRad) + dy * Math.cos(angleRad);

    // ONLY check corner controls if the layer is ALREADY selected
    // This prevents accidental scale/rotate when trying to move an unselected layer
    const isLayerSelected = selectedLayerId === layer.id;
    const hitR = 35; // Reduced hit radius for better precision

    if (isLayerSelected) {
      // Controls (corner buttons) - only active when layer is already selected
      if (Math.hypot(rx - -halfW, ry - -halfH) < hitR) {
        onLayerDuplicate(layer.id);
        return;
      }
      if (Math.hypot(rx - halfW, ry - -halfH) < hitR) {
        onLayerUpdate(layer.id, { rotation: (layer.rotation + 15) % 360 });
        return;
      }
      if (Math.hypot(rx - -halfW, ry - halfH) < hitR) {
        onLayerDelete(layer.id);
        return;
      }
      if (Math.hypot(rx - halfW, ry - halfH) < hitR) {
        onLayerUpdate(layer.id, {
          scale: Math.max(0.2, Math.min(layer.scale * 1.1, 4)),
        });
        return;
      }
    }

    // Inside bounds -> start drag (for both selected and unselected layers)
    const dragPadding = 30;
    if (
      Math.abs(rx) < halfW + dragPadding &&
      Math.abs(ry) < halfH + dragPadding
    ) {
      dragStartRef.current = {
        initialLayerX: layer.x,
        initialLayerY: layer.y,
        initialMouseX: canvasX,
        initialMouseY: canvasY,
      };
      dragLastUpdateRef.current = null;
      onLayerSelect(layerId);
      isDraggingRef.current = true;
      dragLayerIdRef.current = layerId;
      onDragStateChange(true);
      if (controls) (controls as any).enabled = false;
      document.body.style.cursor = "grabbing";
      const target = (e.target || e.nativeEvent?.target) as Element | null;
      if (target?.setPointerCapture) {
        target.setPointerCapture(e.pointerId);
        pointerCaptureTargetRef.current = target;
        pointerIdRef.current = e.pointerId;
      }
      invalidate();
    } else {
      onLayerSelect(null);
    }
  };

  // Handle pointer move for cursor feedback
  const handleShellPointerMove = (e: any) => {
    if (activeTool !== "select") return;
    const isDecalHit =
      e.object?.name === "DecalShell" || e.object === targetMesh;
    if (!isDecalHit) return;
    if (!layers || layers.length === 0 || !e.uv) return;
    if (isDraggingRef.current) return;
    if (!selectedLayerId) {
      document.body.style.cursor = "default";
      return;
    }
    const layerId = getLayerAtPoint(e.uv);
    if (!layerId) {
      document.body.style.cursor = "default";
      return;
    }

    const layer = layers.find((l) => l.id === layerId);
    if (!layer) {
      document.body.style.cursor = "default";
      return;
    }

    // Convert UV to canvas coordinates (invert Y)
    const canvasX = e.uv.x * TEXTURE_WIDTH;
    const canvasY = e.uv.y * TEXTURE_HEIGHT;
    // Use consistent sizing
    const { width, height } = getLayerSize(layer);
    const halfW = width / 2;
    const halfH = height / 2;
    const dx = canvasX - layer.x;
    const dy = canvasY - layer.y;
    const angleRad = (-layer.rotation * Math.PI) / 180;
    const rx = dx * Math.cos(angleRad) - dy * Math.sin(angleRad);
    const ry = dx * Math.sin(angleRad) + dy * Math.cos(angleRad);
    const hitR = 50;

    // More forgiving move cursor area
    if (Math.abs(rx) < halfW + 20 && Math.abs(ry) < halfH + 20) {
      document.body.style.cursor = "move";
      return;
    }
    if (
      Math.hypot(rx - -halfW, ry - -halfH) < hitR ||
      Math.hypot(rx - halfW, ry - -halfH) < hitR ||
      Math.hypot(rx - -halfW, ry - halfH) < hitR ||
      Math.hypot(rx - halfW, ry - halfH) < hitR
    ) {
      document.body.style.cursor = "pointer";
      return;
    }
    document.body.style.cursor = "default";
  };

  // Drag update: update position directly for instant response
  useFrame(() => {
    if (activeTool !== "select") return;
    const draggingLayerId = dragLayerIdRef.current;
    if (!isDraggingRef.current || !draggingLayerId || !targetMesh) return;

    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(targetMesh, false)[0];
    if (!hit?.uv || !dragStartRef.current) return;

    const currentMouseX = hit.uv.x * TEXTURE_WIDTH;
    const currentMouseY = hit.uv.y * TEXTURE_HEIGHT;
    const deltaX = currentMouseX - dragStartRef.current.initialMouseX;
    const deltaY = currentMouseY - dragStartRef.current.initialMouseY;
    const newX = dragStartRef.current.initialLayerX + deltaX;
    const newY = dragStartRef.current.initialLayerY + deltaY;

    const now = performance.now();
    const last = dragLastUpdateRef.current;
    if (last) {
      const movedX = Math.abs(newX - last.x);
      const movedY = Math.abs(newY - last.y);
      const elapsed = now - last.time;

      // Throttle layer state updates to reduce UI lag while dragging.
      // More aggressive throttling on low-end devices to prevent frame drops.
      const minMovement = _cachedDeviceProfile.tier === "ultra-low" ? 3 : 1;
      const minInterval =
        _cachedDeviceProfile.tier === "ultra-low"
          ? 66
          : _cachedDeviceProfile.tier === "low"
            ? 50
            : 33;
      if (movedX < minMovement && movedY < minMovement) return;
      if (elapsed < minInterval) return;
    }

    dragLastUpdateRef.current = { x: newX, y: newY, time: now };
    onLayerUpdateRef.current(draggingLayerId, { x: newX, y: newY });
    invalidate();
  });

  // Handle pointer up globally
  useEffect(() => {
    const handlePointerUp = (event?: PointerEvent) => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        dragStartRef.current = null;
        dragLayerIdRef.current = null;
        dragLastUpdateRef.current = null;
        onDragStateChange(false);
        if (controls) (controls as any).enabled = true;
        document.body.style.cursor = "default";
      }
      const target = pointerCaptureTargetRef.current as Element | null;
      const pointerId = pointerIdRef.current ?? event?.pointerId;
      if (target?.releasePointerCapture && typeof pointerId === "number") {
        target.releasePointerCapture(pointerId);
      }
      pointerCaptureTargetRef.current = null;
      pointerIdRef.current = null;
    };

    window.addEventListener("pointerup", handlePointerUp);
    return () => window.removeEventListener("pointerup", handlePointerUp);
  }, [onDragStateChange, controls]);

  // Report target dims & UV bounds (and generate overlays on demand).
  useEffect(() => {
    if (!targetMesh?.geometry) return;

    targetMesh.geometry.computeBoundingBox();
    const box = targetMesh.geometry.boundingBox;
    if (!box) return;

    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);

    ensureGeometryUVs(targetMesh.geometry);

    let bounds = targetMesh.userData.uvBounds as UvBounds | null | undefined;
    if (bounds === undefined) {
      try {
        bounds = computeUvBounds(targetMesh);
      } catch {
        bounds = null;
      }
      targetMesh.userData.uvBounds = bounds;
    }

    onTargetFound?.({
      center,
      size,
      uvMapUrl: requestUvOverlay
        ? (uvOverlayUrlRef.current ?? undefined)
        : undefined,
      uvBounds: bounds ?? undefined,
      modelSize: originalSize,
      modelUrl,
      meshId: targetMesh.uuid,
      meshName: targetMesh.name,
      meshColor: getMeshColorHex(targetMesh),
    });

    if (!requestUvOverlay) return;
    if (uvOverlayUrlRef.current) return;

    const generation = uvOverlayGenerationRef.current;
    if (generation?.modelUrl === modelUrl && generation.inFlight) return;
    uvOverlayGenerationRef.current = { modelUrl, inFlight: true };

    let cancelled = false;
    const win = window as any;

    const run = async () => {
      try {
        const overlayCanvas = renderUvOverlayCanvas(targetMesh, 512);
        if (!overlayCanvas) return;

        const url = await canvasToObjectUrl(overlayCanvas, "image/png");
        if (cancelled || !url) {
          if (cancelled) revokeObjectUrl(url);
          return;
        }

        uvOverlayUrlRef.current = url;
        onTargetFound?.({
          center,
          size,
          uvMapUrl: url,
          uvBounds: bounds ?? undefined,
          modelSize: originalSize,
          modelUrl,
          meshId: targetMesh.uuid,
          meshName: targetMesh.name,
          meshColor: getMeshColorHex(targetMesh),
        });
      } finally {
        if (uvOverlayGenerationRef.current?.modelUrl === modelUrl) {
          uvOverlayGenerationRef.current.inFlight = false;
        }
      }
    };

    const handle: number =
      typeof win.requestIdleCallback === "function"
        ? win.requestIdleCallback(run, { timeout: 800 })
        : window.setTimeout(run, 0);

    return () => {
      cancelled = true;
      if (typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(handle);
      } else {
        window.clearTimeout(handle);
      }
    };
  }, [
    targetMesh,
    onTargetFound,
    originalSize,
    getMeshColorHex,
    modelUrl,
    ensureGeometryUVs,
    requestUvOverlay,
    canvasToObjectUrl,
    revokeObjectUrl,
  ]);

  const handlePointerMissed = useCallback(
    (e: any) => {
      onMeshSelect(null);
      document.body.style.cursor = "default";
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        dragLayerIdRef.current = null;
        onDragStateChange(false);
        if (controls) (controls as any).enabled = true;
      }
    },
    [onMeshSelect, onDragStateChange, controls],
  );

  return (
    <group ref={groupRef} onPointerMissed={handlePointerMissed}>
      <primitive
        object={normalizedScene}
        scale={[scale, scale, scale]}
        onClick={handleMeshClick}
        onPointerDown={
          activeTool === "select" ? handleShellPointerDown : undefined
        }
        onPointerMove={
          activeTool === "select" ? handleShellPointerMove : undefined
        }
      />
    </group>
  );
});

const CameraController = memo(function CameraController({
  modelUrl,
}: {
  modelUrl: string;
}) {
  const { camera, controls } = useThree();
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    // Model is now normalized to ~2 units, so set fixed camera position
    const distance = 5;
    camera.position.set(distance * 0.6, distance * 0.4, distance);
    camera.lookAt(0, 0, 0);

    if (controls && "target" in controls) {
      (controls as any).target.set(0, 0, 0);
      (controls as any).update();
    }

    camera.updateProjectionMatrix();
  }, [camera, controls, modelUrl]);

  return null;
});

// AutoResize keeps the WebGL canvas sized to its parent element using ResizeObserver.
const AutoResize = memo(function AutoResize({ dpr }: { dpr?: number }) {
  const { gl, camera } = useThree();

  useEffect(() => {
    const canvas = gl.domElement as HTMLCanvasElement;
    if (!canvas) return;

    // R3F wraps the canvas in a wrapper div; try to observe the outer container (grandparent)
    const wrapper = canvas.parentElement as HTMLElement | null;
    const container =
      (wrapper?.parentElement as HTMLElement | null) || wrapper || canvas;
    if (!container) return;

    // Ensure wrapper can be stretched
    if (wrapper) {
      wrapper.style.width = "100%";
      wrapper.style.height = "100%";
      wrapper.style.display = "block";
    }

    const resize = (width: number, height: number) => {
      const w = Math.max(1, Math.floor(width));
      const h = Math.max(1, Math.floor(height));
      // Cap DPR more aggressively on mobile to prevent GPU memory issues
      const maxDpr =
        _cachedDeviceProfile.tier === "ultra-low"
          ? 1
          : _cachedDeviceProfile.tier === "low"
            ? 1.5
            : 2;
      const effectiveDpr = Math.min(
        dpr ?? (window.devicePixelRatio || 1),
        maxDpr,
      );

      // Keep GL sized to container
      gl.setPixelRatio(effectiveDpr);
      gl.setSize(w, h, false);

      // Also explicitly set the wrapper size in pixels to avoid it staying at a previous small height
      if (wrapper) {
        wrapper.style.width = `${w}px`;
        wrapper.style.height = `${h}px`;
      }

      if ((camera as any).isPerspectiveCamera) {
        (camera as any).aspect = w / h;
        (camera as any).updateProjectionMatrix();
      }
    };

    const observer = new ResizeObserver((entries: ResizeObserverEntry[]) => {
      const entry = entries[0];
      if (!entry) return;
      const cr = entry.contentRect;
      resize(cr.width, cr.height);
    });

    observer.observe(container);

    const handleWindow = () => {
      let rect = container.getBoundingClientRect();

      // If the container is collapsed (height <= 2px), compute a sensible fallback
      // using the viewport height minus reserved UI space (header/footer) so the
      // canvas doesn't end up at 1px tall.
      if (rect.height <= 2) {
        const reserved = 120; // space for top bar / controls
        const fallbackHeight = Math.max(200, window.innerHeight - reserved);
        rect = {
          width: rect.width || Math.max(300, window.innerWidth - 48),
          height: fallbackHeight,
          x: rect.x,
          y: rect.y,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          left: rect.left,
          toJSON: rect.toJSON,
        } as DOMRect;
      }

      resize(rect.width, rect.height);
    };

    // Fallbacks for cases where ResizeObserver may miss updates
    window.addEventListener("resize", handleWindow);
    document.addEventListener("visibilitychange", handleWindow);

    // Initial size
    handleWindow();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleWindow);
      document.removeEventListener("visibilitychange", handleWindow);
    };
  }, [gl, camera, dpr]);

  return null;
});

const FitOnMount = memo(function FitOnMount() {
  const bounds = useBounds();
  useEffect(() => {
    bounds.refresh().fit();
  }, [bounds]);
  return null;
});

// Helper to auto-fit zoom limits based on Bounds
function AdaptiveZoomLimits() {
  const { size, camera } = useThree();
  const controls = useThree((state) => state.controls) as any;
  const bounds = useBounds();

  useEffect(() => {
    if (controls && bounds) {
      // Refresh bounds calculation to get current size
      bounds.refresh().fit().clip();

      const box = bounds.getSize();
      const maxDim = Math.max(
        box.box.max.x - box.box.min.x,
        box.box.max.y - box.box.min.y,
        box.box.max.z - box.box.min.z,
      );

      // Safety check for empty/tiny bounds
      if (maxDim < 0.01) return;

      // Set limits proportional to object size
      // Min: prevent clipping (approx 0.5x size)
      // Max: prevent losing context (approx 3x-4x size)
      const safeMaxDim = Math.max(maxDim, 1); // Ensure at least unit size
      controls.minDistance = safeMaxDim * 0.5;
      controls.maxDistance = safeMaxDim * 5;
      controls.update();
    }
  }, [bounds, controls]);

  return null;
}

const Scene = memo(function Scene({
  modelUrl,
  customization,
  textureCanvas,
  capTextureCanvas,
  disableCap,
  onCapPresenceChange,
  onCapTargetFound,
  onTargetFound,
  requestUvOverlay,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
  currentCategory,
  autoRotate,
  layers,
  selectedLayerId,
  onLayerUpdate,
  onLayerDelete,
  onLayerDuplicate,
  onLayerSelect,
  onLayerRotate,
  globalMaterialOverride,
  activeTool,
  activeAnimation,
  isRecording,
  zoomAction,
  cameraViewAction,
  onCameraPoseChange,
  printAreaMeshName,
  capRotationAngle,
  renderQuality = "full",
  lowPerformanceMode = false,
}: {
  modelUrl: string;
  printAreaMeshName?: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas?: HTMLCanvasElement | null;
  disableCap?: boolean;
  onCapPresenceChange?: (hasCap: boolean) => void;
  onCapTargetFound?: (data: {
    uvBounds?: UvBounds;
    size?: THREE.Vector3;
    center?: THREE.Vector3;
    modelUrl?: string;
  }) => void;
  onTargetFound?: (data: {
    center: THREE.Vector3;
    size: THREE.Vector3;
    uvMapUrl?: string;
    uvBounds?: UvBounds;
    modelSize?: THREE.Vector3;
    dielineEdgesUrl?: string | null;
  }) => void;
  requestUvOverlay?: boolean;
  meshColorOverrides: Record<string, string>;
  onMeshSelect: (id: string | null) => void;
  onMeshesReady?: (meshes: MeshInfo[]) => void;
  currentCategory: string;
  autoRotate: boolean;
  layers: DesignLayer[];
  selectedLayerId: string | null;
  onLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  onLayerDelete: (id: string) => void;
  onLayerDuplicate: (id: string) => void;
  onLayerSelect: (id: string | null) => void;
  onLayerRotate: (id: string) => void;
  globalMaterialOverride: boolean;
  activeTool: "select" | "hand";
  activeAnimation: AnimationType;
  isRecording: boolean;
  zoomAction: { type: "in" | "out" | "reset"; timestamp: number } | null;
  cameraViewAction: CameraViewAction | null;
  onCameraPoseChange?: (pose: CameraPose) => void;
  capRotationAngle?: number;
  renderQuality?: "full" | "preview";
  lowPerformanceMode?: boolean;
}) {
  const preset = MODEL_PRESETS[currentCategory] || MODEL_PRESETS.default;
  const { size } = useThree();
  const isMobile = size.width < 768;
  const modelYOffset = isMobile ? 0.25 : 0;
  const isPreviewQuality = renderQuality === "preview";
  const shouldReduceEffects = lowPerformanceMode && !isRecording;
  const useHighQualityLighting = !isPreviewQuality && !shouldReduceEffects;
  const shouldRenderShadows =
    !isPreviewQuality && (!shouldReduceEffects || isRecording);
  const controlsRef = useRef<any>(null);
  const animationGroupRef = useRef<THREE.Group>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastPoseSignatureRef = useRef("");

  const captureCurrentPose = useCallback((): CameraPose | null => {
    const controls = controlsRef.current;
    if (!controls?.object || !controls?.target) return null;
    const cam = controls.object as THREE.PerspectiveCamera;
    const target = controls.target as THREE.Vector3;
    return {
      position: [cam.position.x, cam.position.y, cam.position.z],
      target: [target.x, target.y, target.z],
    };
  }, []);

  const applyPose = useCallback((pose: CameraPose) => {
    const controls = controlsRef.current;
    if (!controls?.object || !controls?.target) return;
    const cam = controls.object as THREE.PerspectiveCamera;
    controls.target.set(...pose.target);
    cam.position.set(...pose.position);
    cam.lookAt(controls.target);
    controls.update();
  }, []);

  // Handle Zoom Actions
  useEffect(() => {
    if (controlsRef.current && zoomAction) {
      const controls = controlsRef.current;
      switch (zoomAction.type) {
        case "in":
          controls.dollyOut(1.2);
          controls.update();
          break;
        case "out":
          controls.dollyIn(1.2);
          controls.update();
          break;
        case "reset":
          controls.reset();
          controls.update();
          break;
      }
    }
  }, [zoomAction]);

  useEffect(() => {
    if (!cameraViewAction) return;

    if (cameraViewAction.kind === "saved") {
      applyPose(cameraViewAction.pose);
      return;
    }

    const controls = controlsRef.current;
    if (!controls?.object || !controls?.target) return;
    const preset = CAMERA_VIEW_PRESETS.find(
      (entry) => entry.id === cameraViewAction.preset,
    );
    if (!preset) return;

    const target = (controls.target as THREE.Vector3).clone();
    const camera = controls.object as THREE.PerspectiveCamera;
    const currentDistance = camera.position.distanceTo(target);
    const distance = Math.max(2.6, currentDistance || 4);
    const nextPos = new THREE.Vector3()
      .setFromSpherical(
        new THREE.Spherical(distance, preset.polar, preset.azimuth),
      )
      .add(target);

    camera.position.copy(nextPos);
    camera.lookAt(target);
    controls.update();
  }, [cameraViewAction, applyPose]);

  useEffect(() => {
    if (!onCameraPoseChange) return;
    let frame = 0;
    const emitWhenReady = () => {
      const pose = captureCurrentPose();
      if (pose) {
        onCameraPoseChange(pose);
        return;
      }
      frame = requestAnimationFrame(emitWhenReady);
    };
    emitWhenReady();
    return () => {
      if (frame) cancelAnimationFrame(frame);
    };
  }, [captureCurrentPose, onCameraPoseChange, modelUrl]);

  const cameraPoseThrottleRef = useRef(0);
  useFrame(() => {
    if (!onCameraPoseChange) return;
    const now = performance.now();
    // More aggressive throttling on low-end devices
    const interval =
      _cachedDeviceProfile.tier === "ultra-low"
        ? 250
        : _cachedDeviceProfile.tier === "low"
          ? 150
          : 100;
    if (now - cameraPoseThrottleRef.current < interval) return;
    cameraPoseThrottleRef.current = now;
    const pose = captureCurrentPose();
    if (!pose) return;

    const signature = `${pose.position.map((n) => n.toFixed(3)).join(",")}|${pose.target.map((n) => n.toFixed(3)).join(",")}`;
    if (signature === lastPoseSignatureRef.current) return;
    lastPoseSignatureRef.current = signature;
    onCameraPoseChange(pose);
  });

  // Disable controls when dragging
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled = !isDragging;
    }
  }, [isDragging]);

  return (
    <>
      <PerspectiveCamera makeDefault position={preset.cameraPos} fov={40} />
      <OrbitControls
        ref={controlsRef}
        enablePan={activeTool === "hand"}
        enableZoom={true}
        enableRotate={activeTool === "select"}
        enableDamping={
          !isPreviewQuality &&
          !shouldReduceEffects &&
          !_cachedDeviceProfile.disableDamping
        }
        dampingFactor={0.08}
        minPolarAngle={0}
        maxPolarAngle={Math.PI}
        mouseButtons={{
          LEFT: activeTool === "hand" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: activeTool === "hand" ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
        }}
        touches={{
          ONE: activeTool === "hand" ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_ROTATE,
        }}
        autoRotate={autoRotate}
        autoRotateSpeed={_cachedDeviceProfile.tier === "ultra-low" ? 1 : 2}
        target={[0, 0, 0]}
        makeDefault
      />
      {/* Adaptive lighting: reduce light count on weak GPUs */}
      <ambientLight
        intensity={isPreviewQuality ? 0.24 : shouldReduceEffects ? 0.35 : 0.2}
      />
      {_cachedDeviceProfile.maxLights >= 3 && (
        <hemisphereLight
          color="#ffffff"
          groundColor="#d4dbe3"
          intensity={isPreviewQuality ? 0.2 : 0.24}
        />
      )}
      <directionalLight
        position={[3.5, 5.2, 5]}
        intensity={isPreviewQuality ? 0.5 : shouldReduceEffects ? 0.6 : 0.72}
        castShadow={shouldRenderShadows}
        shadow-mapSize-width={shouldReduceEffects ? 256 : 1024}
        shadow-mapSize-height={shouldReduceEffects ? 256 : 1024}
        shadow-normalBias={0.02}
      />
      {_cachedDeviceProfile.maxLights >= 4 && (
        <directionalLight
          position={[-4, 2, -3]}
          intensity={isPreviewQuality ? 0.12 : 0.16}
          color="#cfe4ff"
        />
      )}
      {useHighQualityLighting &&
        !_cachedDeviceProfile.disableEnvironmentMap && (
          <>
            <Environment preset="studio" background={false} />
            <ContactShadows
              position={[0, -1.15 + modelYOffset, 0]}
              opacity={0.3}
              scale={6}
              blur={2}
              far={2.6}
              resolution={256}
              frames={1}
            />
          </>
        )}

      {/* 3D Layer Controls Overlay */}

      <Suspense fallback={null}>
        <group ref={animationGroupRef}>
          <AnimationController
            activeAnimation={activeAnimation}
            modelGroup={animationGroupRef}
            isPlaying={isRecording}
          />
          <Bounds key={modelUrl} clip margin={1.6}>
            <FitOnMount />
            <AdaptiveZoomLimits />
            <Center>
              <group position={[0, modelYOffset, 0]}>
                <Model
                  modelUrl={modelUrl}
                  printAreaMeshName={printAreaMeshName}
                  customization={customization}
                  textureCanvas={textureCanvas}
                  capTextureCanvas={capTextureCanvas}
                  disableCap={disableCap}
                  onTargetFound={onTargetFound}
                  onCapTargetFound={onCapTargetFound}
                  requestUvOverlay={requestUvOverlay}
                  meshColorOverrides={meshColorOverrides}
                  onMeshSelect={onMeshSelect}
                  onMeshesReady={onMeshesReady}
                  onCapPresenceChange={onCapPresenceChange}
                  layers={layers}
                  selectedLayerId={selectedLayerId}
                  onLayerUpdate={onLayerUpdate}
                  onDragStateChange={setIsDragging}
                  onLayerDelete={onLayerDelete}
                  onLayerDuplicate={onLayerDuplicate}
                  onLayerSelect={onLayerSelect}
                  globalMaterialOverride={globalMaterialOverride}
                  activeTool={activeTool}
                  activeAnimation={activeAnimation}
                  isRecording={isRecording}
                  capRotationAngle={capRotationAngle}
                />
              </group>
            </Center>
          </Bounds>
        </group>
        {/* Bounds handles camera framing now, CameraController removed for Enterprise automation */}
      </Suspense>
    </>
  );
});

const MATERIAL_PRESETS = [
  { id: "standard", name: "Standard", roughness: 0.5, metalness: 0 },
  { id: "glossy", name: "Glossy", roughness: 0.1, metalness: 0 },
  { id: "matte", name: "Matte", roughness: 0.8, metalness: 0 },
  { id: "satin", name: "Satin", roughness: 0.3, metalness: 0 },
  { id: "frosted", name: "Frosted", roughness: 0.6, metalness: 0 },
  { id: "translucent", name: "Translucent", roughness: 0.2, metalness: 0 },
  { id: "soft_touch", name: "Soft Touch", roughness: 0.85, metalness: 0 },
  {
    id: "hard_plastic",
    name: "Hard Plastic",
    roughness: 0.4,
    metalness: 0.05,
  },
];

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
];

const MATERIALS = [
  { id: "standard", label: "Standard", roughness: 0.5, metalness: 0.0 },
  { id: "matte", label: "Matte", roughness: 1.0, metalness: 0.0 },
  { id: "glossy", label: "Glossy", roughness: 0.1, metalness: 0.0 },
  { id: "satin", label: "Satin", roughness: 0.3, metalness: 0.0 },
  { id: "frosted", label: "Frosted", roughness: 0.6, metalness: 0.0 },
  { id: "translucent", label: "Translucent", roughness: 0.2, metalness: 0.0 },
  { id: "soft_touch", label: "Soft Touch", roughness: 0.85, metalness: 0.0 },
  {
    id: "hard_plastic",
    label: "Hard Plastic",
    roughness: 0.4,
    metalness: 0.05,
  },
  { id: "ceramic", label: "Ceramic", roughness: 0.1, metalness: 0.05 },
  { id: "rubber", label: "Rubber", roughness: 0.9, metalness: 0.0 },
];

const SUPPORTED_MATERIAL_IDS = new Set(MATERIALS.map((mat) => mat.id));

const normalizeMaterialId = (material?: string) => {
  if (!material) return "standard";
  if (material === "metallic") return "glossy";
  if (SUPPORTED_MATERIAL_IDS.has(material)) return material;
  return "standard";
};

const MODEL_PRESETS: Record<
  string,
  { intensity: number; cameraPos: [number, number, number]; env: string }
> = {
  default: { intensity: 0.5, cameraPos: [3, 2, 5], env: "city" },
  "13 TRIANGLE GLB": {
    intensity: 0.7,
    cameraPos: [2, 1.5, 3],
    env: "apartment",
  },
  "19 TRIANGLE GLB": {
    intensity: 0.6,
    cameraPos: [2.5, 1.8, 4],
    env: "studio",
  },
  "30 TRIANGLE GLB": { intensity: 0.8, cameraPos: [3, 2, 5], env: "lobby" },
  "60 TRIANGLE GLB": { intensity: 0.9, cameraPos: [4, 3, 7], env: "warehouse" },
  "90 TRIANGLE GLB": { intensity: 1.0, cameraPos: [5, 4, 8], env: "park" },
};

const normalizeModelUrl = (url?: string) => {
  if (!url) return url;
  const normalized = url.replace(
    /\/DRAM(?:%20| )Download(?:%20| )Dec(?:%20| )27(?:%20| )2025\//g,
    "/models/",
  );
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
};

export default function ProductCustomizer() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Check for Shopify product EARLY to determine initial model
  const shopifyTitle = searchParams.get("title")
    ? decodeURIComponent(searchParams.get("title")!)
    : null;
  const shopifyHandle = searchParams.get("product");
  const shopifySku = searchParams.get("sku");

  // Function to get initial model URL based on Shopify product (if present)
  const getInitialModelUrl = () => {
    const match = matchShopifyProductToModel(
      shopifyTitle,
      shopifyHandle,
      shopifySku,
    );
    if (match) {
      console.log(
        "🎯 Initial model match:",
        match.modelName,
        "score:",
        match.score,
      );
      return match.modelPath;
    }
    return "/models/30 DRAM GLB/30 DRAM CLEAR.glb";
  };

  const [modelUrl, setModelUrl] = useState(getInitialModelUrl);
  const [currentCategory, setCurrentCategory] = useState<string>("default");
  const [isUploading, setIsUploading] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);

  // ==========================================
  // SHOPIFY PRODUCT DATA FROM URL PARAMETERS
  // ==========================================
  const shopifyProduct = useMemo(
    () => ({
      handle: searchParams.get("product"),
      productId: searchParams.get("product_id"),
      variantId: searchParams.get("variant_id"),
      title: searchParams.get("title")
        ? decodeURIComponent(searchParams.get("title")!)
        : null,
      sku: searchParams.get("sku"),
      vendor: searchParams.get("vendor")
        ? decodeURIComponent(searchParams.get("vendor")!)
        : null,
      image: searchParams.get("image")
        ? decodeURIComponent(searchParams.get("image")!)
        : null,
      price: searchParams.get("price"),
      shop: searchParams.get("shop"),
      shopName: searchParams.get("shop_name")
        ? decodeURIComponent(searchParams.get("shop_name")!)
        : null,
    }),
    [searchParams],
  );

  // Check if embedded in Shopify iframe
  const [isEmbeddedInShopify, setIsEmbeddedInShopify] = useState(false);

  useEffect(() => {
    setIsEmbeddedInShopify(
      typeof window !== "undefined" && window.self !== window.top,
    );
  }, []);

  // ==========================================
  // AUTO-LOAD 3D MODEL BASED ON SHOPIFY PRODUCT DATA
  // ==========================================

  // Debug state for visibility
  const [shopifyDebug, setShopifyDebug] = useState<{
    productText: string | null;
    matchedFolder: string | null;
    detectedColor: string | null;
    modelPath: string | null;
  }>({
    productText: null,
    matchedFolder: null,
    detectedColor: null,
    modelPath: null,
  });

  useEffect(() => {
    // Debug log all URL parameters
    console.log("🔍 Shopify URL Parameters:", {
      title: shopifyProduct.title,
      handle: shopifyProduct.handle,
      productId: shopifyProduct.productId,
      sku: shopifyProduct.sku,
      fullUrl: typeof window !== "undefined" ? window.location.href : "SSR",
    });

    if (!shopifyProduct.title && !shopifyProduct.handle) {
      console.log("❌ No shopify product title or handle found in URL");
      return;
    }

    // Use smart fuzzy matcher to find best 3D model
    const match = matchShopifyProductToModel(
      shopifyProduct.title,
      shopifyProduct.handle,
      shopifyProduct.sku,
    );

    if (match) {
      console.log("✅ Smart model match:", {
        product: shopifyProduct.title || shopifyProduct.handle,
        matchedModel: match.modelName,
        category: match.categoryName,
        score: match.score,
        topCandidates: match.debug.topCandidates,
        extractedTokens: match.debug.extractedTokens,
      });

      setShopifyDebug({
        productText: match.debug.productText,
        matchedFolder: match.categoryName,
        detectedColor: match.debug.extractedTokens.color,
        modelPath: match.modelPath,
      });

      setModelUrl(match.modelPath);
      setCurrentCategory(getCategoryDisplayName(match.categoryName));

      const matchLabel =
        match.score > 0
          ? `Loaded ${match.modelName} model!`
          : `Using default model (no close match found)`;

      toast.success(matchLabel, {
        icon: "🎨",
        duration: 3000,
      });
    } else {
      console.log(
        "❌ No model match found for product:",
        shopifyProduct.title || shopifyProduct.handle,
      );
      setShopifyDebug({
        productText: shopifyProduct.title || shopifyProduct.handle || "",
        matchedFolder: "None",
        detectedColor: null,
        modelPath: null,
      });
    }
  }, [
    shopifyProduct.title,
    shopifyProduct.handle,
    shopifyProduct.productId,
    shopifyProduct.sku,
  ]);

  useEffect(() => {
    const normalized = normalizeModelUrl(modelUrl);
    if (normalized && normalized !== modelUrl) {
      setModelUrl(normalized);
    }
  }, [modelUrl]);

  const [customization, setCustomization] = useState<CustomizationState>({
    color: "#d1d5db",
    material: "matte",
    roughness: 1.0,
    metalness: 0.0,
    useGradient: false,
    gradient: {
      stops: [
        { color: "#d1d5db", position: 0 },
        { color: "#1e3a8a", position: 100 },
      ],
      angle: 90,
    },
    labelFinish: {
      finishes: [],
      extraFinishes: [],
      stickerMaterial: "Clear",
    },
  });

  const [meshList, setMeshList] = useState<MeshInfo[]>([]);
  const [selectedMeshId, setSelectedMeshId] = useState<string | null>(null);
  const [meshColorOverrides, setMeshColorOverrides] = useState<
    Record<string, string>
  >({});
  const [targetMeshInfo, setTargetMeshInfo] = useState<{
    id?: string;
    name?: string;
    color?: string;
  } | null>(null);
  const [capMeshInfo, setCapMeshInfo] = useState<{
    id?: string;
    name?: string;
    color?: string;
  } | null>(null);

  // Model loading state
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [modelLoadProgress, setModelLoadProgress] = useState(0);
  const modelLoadTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const preloadedModelUrlsRef = useRef<Set<string>>(new Set());
  const initialRenderProfileRef = useRef<DeviceRenderProfile>(
    detectDeviceRenderProfile(),
  );
  const [deviceTier] = useState(() => initialRenderProfileRef.current.tier);
  const [modelPreloadCount, setModelPreloadCount] = useState(() => {
    return initialRenderProfileRef.current.preloadCount;
  });
  const [enableBvh, setEnableBvh] = useState(() => {
    return initialRenderProfileRef.current.enableBvh;
  });
  const [enableShadows, setEnableShadows] = useState(() => {
    return initialRenderProfileRef.current.enableShadows;
  });
  const [renderDpr, setRenderDpr] = useState(() => {
    return initialRenderProfileRef.current.mainDpr;
  });
  const [minRenderDpr, setMinRenderDpr] = useState(() => {
    return initialRenderProfileRef.current.minMainDpr;
  });
  const [maxRenderDpr, setMaxRenderDpr] = useState(() => {
    return initialRenderProfileRef.current.maxMainDpr;
  });
  const [previewDpr, setPreviewDpr] = useState(() => {
    return initialRenderProfileRef.current.previewDpr;
  });
  const [mainAntialias, setMainAntialias] = useState(() => {
    return initialRenderProfileRef.current.mainAntialias;
  });
  const [mainPrecision, setMainPrecision] = useState<"highp" | "mediump">(
    () => initialRenderProfileRef.current.mainPrecision,
  );
  const [useReducedEffects, setUseReducedEffects] = useState(() => {
    return initialRenderProfileRef.current.preferReducedEffects;
  });
  const pipPreviewDpr = useMemo(
    () => Math.min(1.2, Math.max(previewDpr, 0.55)),
    [previewDpr],
  );
  const mainViewerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const getMainViewerCanvas = useCallback((): HTMLCanvasElement | null => {
    const current = mainViewerCanvasRef.current;
    if (current && current.isConnected) {
      return current;
    }

    const tagged = document.querySelector('canvas[data-viewer-role="main"]');
    if (tagged instanceof HTMLCanvasElement) {
      mainViewerCanvasRef.current = tagged;
      return tagged;
    }

    const fallback = document.querySelector("canvas");
    return fallback instanceof HTMLCanvasElement ? fallback : null;
  }, []);

  useEffect(() => {
    const profile = detectDeviceRenderProfile();
    console.info(
      `[Device] Tier: ${profile.tier} | DPR: ${profile.mainDpr} | Texture: ${profile.textureSize} | Shadows: ${profile.enableShadows}`,
    );
    setModelPreloadCount(profile.preloadCount);
    setEnableBvh(profile.enableBvh);
    setEnableShadows(profile.enableShadows);
    setRenderDpr(profile.mainDpr);
    setMinRenderDpr(profile.minMainDpr);
    setMaxRenderDpr(profile.maxMainDpr);
    setPreviewDpr(profile.previewDpr);
    setMainAntialias(profile.mainAntialias);
    setMainPrecision(profile.mainPrecision);
    setUseReducedEffects(profile.preferReducedEffects);
  }, []);

  // Track model loading state
  useEffect(() => {
    setIsModelLoading(true);
    setModelLoadProgress(0);

    // Simulate progress while loading
    const startTime = Date.now();
    const progressInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      // Logarithmic progress curve - fast start, slow finish
      const progress = Math.min(90, Math.log10(elapsed / 100 + 1) * 40);
      setModelLoadProgress(Math.round(progress));
    }, 100);

    // Set loading timeout
    modelLoadTimeoutRef.current = setTimeout(() => {
      setIsModelLoading(false);
      setModelLoadProgress(100);
    }, 10000);

    return () => {
      clearInterval(progressInterval);
      if (modelLoadTimeoutRef.current) {
        clearTimeout(modelLoadTimeoutRef.current);
      }
    };
  }, [modelUrl]);

  // Mark loading complete when meshes are ready
  const handleMeshesReadyWithLoading = useCallback((meshes: MeshInfo[]) => {
    setIsModelLoading(false);
    setModelLoadProgress(100);
    if (modelLoadTimeoutRef.current) {
      clearTimeout(modelLoadTimeoutRef.current);
    }
  }, []);

  const [isGlobalMaterialOverrideActive, setIsGlobalMaterialOverrideActive] =
    useState(false);
  const [activeAnimation, setActiveAnimation] = useState<AnimationType>("none");
  const [isRecording, setIsRecording] = useState(false);
  const [zoomAction, setZoomAction] = useState<{
    type: "in" | "out" | "reset";
    timestamp: number;
  } | null>(null);
  const [isCameraDockOpen, setIsCameraDockOpen] = useState(false);
  const [cameraViewAction, setCameraViewAction] =
    useState<CameraViewAction | null>(null);
  const [activeCameraViewKey, setActiveCameraViewKey] =
    useState<string>("preset:front");
  const [savedCameraViews, setSavedCameraViews] = useState<
    Array<{ id: string; label: string; pose: CameraPose }>
  >([]);
  const latestCameraPoseRef = useRef<CameraPose | null>(null);

  const handleCameraPoseChange = useCallback((pose: CameraPose) => {
    latestCameraPoseRef.current = pose;
  }, []);

  const applyCameraPreset = useCallback((preset: CameraViewPresetId) => {
    setActiveCameraViewKey(`preset:${preset}`);
    setCameraViewAction({
      kind: "preset",
      preset,
      timestamp: Date.now(),
    });
  }, []);

  const applySavedCameraView = useCallback(
    (viewId: string) => {
      const entry = savedCameraViews.find((view) => view.id === viewId);
      if (!entry) return;
      setActiveCameraViewKey(`saved:${entry.id}`);
      setCameraViewAction({
        kind: "saved",
        pose: entry.pose,
        timestamp: Date.now(),
      });
    },
    [savedCameraViews],
  );

  const handleSaveCameraView = useCallback(() => {
    const pose = latestCameraPoseRef.current;
    if (!pose) return;

    const newView = {
      id: crypto.randomUUID(),
      label: "",
      pose: {
        position: [...pose.position] as [number, number, number],
        target: [...pose.target] as [number, number, number],
      },
    };

    setSavedCameraViews((prev) => {
      const nextNumber = prev.length + 1;
      const normalized = { ...newView, label: `Saved ${nextNumber}` };
      return [...prev.slice(-2), normalized];
    });
    setActiveCameraViewKey(`saved:${newView.id}`);
    setCameraViewAction({
      kind: "saved",
      pose: newView.pose,
      timestamp: Date.now(),
    });
  }, []);

  // 2D Dieline Editor Mode
  const [isDielineEditorOpen, setIsDielineEditorOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0); // Current step index
  const [editorSidebarTab, setEditorSidebarTab] = useState<
    "uploads" | "elements" | "inspirations"
  >("uploads");
  const [showDielinePreview3D, setShowDielinePreview3D] = useState(true);
  const [dielineZoom, setDielineZoom] = useState(1);
  const [uploadUrlInput, setUploadUrlInput] = useState("");
  const [isAddingUploadUrl, setIsAddingUploadUrl] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(true);
  const [showTextActions, setShowTextActions] = useState(false);
  const [showTextLayers, setShowTextLayers] = useState(true);
  const dielineEditorRef = useRef<any>(null);
  const dielineCanvasContainerRef = useRef<HTMLDivElement | null>(null);
  const [dielineCanvasRect, setDielineCanvasRect] = useState({
    width: 940,
    height: 250,
  });

  useEffect(() => {
    if (stepIndex !== 0) return;

    const updateSize = () => {
      const container = dielineCanvasContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const isMobile = window.matchMedia("(max-width: 767px)").matches;
      const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
      const dims =
        DIELINE_DIMENSIONS[currentCategory] || DIELINE_DIMENSIONS.default;
      const aspect = Math.max(1, dims.width / Math.max(dims.height, 1));
      const reservedRight = isDesktop ? 40 : isMobile ? 16 : 56;
      const availableW = Math.max(280, rect.width - reservedRight);
      const availableH = Math.max(180, rect.height - 64);

      let nextWidth = Math.min(1040, availableW, availableH * aspect);
      nextWidth = Math.max(200, nextWidth);
      let nextHeight = nextWidth / aspect;

      if (nextHeight > availableH) {
        nextHeight = availableH;
        nextWidth = nextHeight * aspect;
      }

      const roundedWidth = Math.round(nextWidth);
      const roundedHeight = Math.round(nextHeight);
      if (
        !Number.isFinite(roundedWidth) ||
        !Number.isFinite(roundedHeight) ||
        roundedWidth <= 0 ||
        roundedHeight <= 0
      ) {
        return;
      }
      setDielineCanvasRect((prev) => {
        if (
          Math.abs(prev.width - roundedWidth) <= 1 &&
          Math.abs(prev.height - roundedHeight) <= 1
        ) {
          return prev;
        }
        return {
          width: roundedWidth,
          height: roundedHeight,
        };
      });
    };

    // Small delay to allow DOM to render
    const timeout = setTimeout(updateSize, 50);

    const observer = new ResizeObserver(() => updateSize());
    const container = dielineCanvasContainerRef.current;
    if (container) observer.observe(container);

    return () => {
      clearTimeout(timeout);
      observer.disconnect();
    };
  }, [stepIndex, currentCategory]);

  const adjustDielineZoom = useCallback((delta: number) => {
    setDielineZoom((prev) => {
      const next = Math.max(
        0.6,
        Math.min(1.8, Number((prev + delta).toFixed(2))),
      );
      return next;
    });
  }, []);

  const handleDielineCanvasWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      adjustDielineZoom(event.deltaY > 0 ? -0.06 : 0.06);
    },
    [adjustDielineZoom],
  );

  // Cap Rotation State
  const [capRotationAngle, setCapRotationAngle] = useState(0);

  // Top Cap Customization State
  const [hasCap, setHasCap] = useState(false);
  const [capLayers, setCapLayers] = useState<DesignLayer[]>([]);
  const [selectedCapLayerId, setSelectedCapLayerId] = useState<string | null>(
    null,
  );
  const [capTextureCanvas, setCapTextureCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [capTexturePreviewUrl, setCapTexturePreviewUrl] = useState<
    string | null
  >(null);
  const capTexturePreviewObjectUrlRef = useRef<string | null>(null);
  const [capShowWatermarkOverlay, setCapShowWatermarkOverlay] = useState(true);
  const [layerPlacementMode, setLayerPlacementMode] = useState<
    "ask" | "main" | "cap"
  >("ask");
  const [capUvBounds, setCapUvBounds] = useState<UvBounds | null>(null);
  const [capTargetDims, setCapTargetDims] = useState<{
    center: THREE.Vector3;
    size: THREE.Vector3;
  } | null>(null);

  const modelNameFallbackTextColor = useMemo(() => {
    const name = modelUrl.toLowerCase();
    if (name.includes("black")) return "#ffffff";
    if (name.includes("white")) return "#000000";
    return undefined;
  }, [modelUrl]);

  const capEffectiveColor = useMemo(() => {
    if (!capMeshInfo?.id) return capMeshInfo?.color;
    const override = meshColorOverrides[capMeshInfo.id];
    if (override) return override;
    if (isGlobalMaterialOverrideActive) return customization.color;
    return capMeshInfo?.color;
  }, [
    capMeshInfo,
    meshColorOverrides,
    isGlobalMaterialOverrideActive,
    customization.color,
  ]);
  const revokeCapTexturePreviewUrl = useCallback((url: string | null) => {
    if (!url || !url.startsWith("blob:")) return;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, []);
  const scheduleIdleTask = useCallback((task: () => void, timeout = 1200) => {
    const win = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout?: number },
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(task, { timeout });
      return () => win.cancelIdleCallback?.(id);
    }

    const id = window.setTimeout(task, 0);
    return () => window.clearTimeout(id);
  }, []);

  const targetEffectiveColor = useMemo(() => {
    if (!targetMeshInfo?.id) return targetMeshInfo?.color;
    const override = meshColorOverrides[targetMeshInfo.id];
    if (override) return override;
    if (isGlobalMaterialOverrideActive) return customization.color;
    return targetMeshInfo?.color;
  }, [
    targetMeshInfo,
    meshColorOverrides,
    isGlobalMaterialOverrideActive,
    customization.color,
  ]);

  const capAutoTextColor = useMemo(
    () =>
      getContrastTextColor(
        capEffectiveColor,
        modelNameFallbackTextColor ?? "#ffffff",
      ),
    [capEffectiveColor, modelNameFallbackTextColor],
  );

  const mainAutoTextColor = useMemo(
    () =>
      getContrastTextColor(
        targetEffectiveColor,
        modelNameFallbackTextColor ?? "#000000",
      ),
    [targetEffectiveColor, modelNameFallbackTextColor],
  );

  const mainWatermarkLogo = useMemo(() => "/PackTHC Logo - DARK.png", []);
  const capWatermarkLogo = useMemo(() => "/PackTHC Logo - DARK.png", []);
  const uiLogoSrc = useMemo(() => "/PackTHC Logo - DARK.png", []);

  const textureEditorRef = useRef<any>(null);
  const capTextureEditorRef = useRef<any>(null);
  const lastCapTargetSignatureRef = useRef<string>("");
  const mainImageInputRef = useRef<HTMLInputElement | null>(null);
  const capImageInputRef = useRef<HTMLInputElement | null>(null);
  const [placementPrompt, setPlacementPrompt] = useState<{
    type: "text" | "image";
  } | null>(null);

  // Layer Management for Cap
  const getCapPlacement = useCallback(() => {
    if (capUvBounds) {
      const width = (capUvBounds.max[0] - capUvBounds.min[0]) * 512;
      const height = (capUvBounds.max[1] - capUvBounds.min[1]) * 512;
      const minSize = 256;
      return {
        x: capUvBounds.center[0] * 512,
        y: (1 - capUvBounds.center[1]) * 512,
        width: Math.max(minSize, width),
        height: Math.max(minSize, height),
      };
    }
    return { x: 256, y: 256, width: 512, height: 512 };
  }, [capUvBounds]);

  const addCapTextLayer = useCallback(() => {
    const placement = getCapPlacement();

    // Auto-size font based on available cap space
    const defaultText = "CAP TEXT";
    const charWidth = 0.6;
    const targetWidth = placement.width * 0.6;
    const autoFontSize = Math.min(
      Math.round(targetWidth / (defaultText.length * charWidth)),
      Math.round(placement.height * 0.5),
      150,
    );

    const newLayer: DesignLayer = {
      id: crypto.randomUUID(),
      type: "text",
      content: defaultText,
      x: placement.x,
      y: placement.y,
      rotation: 0,
      scale: 1,
      color: capAutoTextColor,
      fontSize: Math.max(30, autoFontSize),
      fontFamily: "Inter, sans-serif",
      visible: true,
    };
    setCapShowWatermarkOverlay(false);
    setCapLayers((prev) => [...prev, newLayer]);
    setSelectedCapLayerId(newLayer.id);
  }, [getCapPlacement, capAutoTextColor]);

  const createSolidCapDataUrl = useCallback((color: string) => {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);
    return canvas.toDataURL("image/png");
  }, []);

  const createDefaultCapCanvas = useCallback(
    (options: { background: string; text: string; textColor: string }) => {
      const size = 512;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.fillStyle = options.background;
      ctx.fillRect(0, 0, size, size);

      ctx.fillStyle = options.textColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 140px Inter, sans-serif";
      ctx.fillText(options.text, size / 2, size / 2);

      return canvas;
    },
    [],
  );

  const renderCapLayersToCanvas = useCallback(async (layers: DesignLayer[]) => {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.clearRect(0, 0, size, size);

    const loadImage = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    for (const layer of layers) {
      if (layer.visible === false) continue;
      const x = layer.x ?? size / 2;
      const y = layer.y ?? size / 2;
      const rotation = ((layer.rotation ?? 0) * Math.PI) / 180;
      const scale = layer.scale ?? 1;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.scale(scale, scale);

      if (layer.type === "image") {
        const aspect = layer.imageAspect ?? 1;
        const baseW = aspect >= 1 ? size : size * aspect;
        const baseH = aspect >= 1 ? size / aspect : size;
        const img = await loadImage(layer.content);
        if (img) {
          ctx.drawImage(img, -baseW / 2, -baseH / 2, baseW, baseH);
        }
      } else {
        const fontSize = layer.fontSize ?? 100;
        ctx.fillStyle = layer.color ?? "#000000";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold ${fontSize}px ${
          layer.fontFamily ?? "Inter, sans-serif"
        }`;
        ctx.fillText(layer.content ?? "", 0, 0);
      }

      ctx.restore();
    }

    return canvas;
  }, []);

  const handleCapImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const aspect = img.width / img.height;
          const placement = getCapPlacement();
          const baseW = aspect >= 1 ? 512 : 512 * aspect;
          const baseH = aspect >= 1 ? 512 / aspect : 512;
          const coverScale =
            Math.min(placement.width / baseW, placement.height / baseH) * 0.95;
          const scale = Math.max(0.6, Math.min(2.5, coverScale));
          const newLayer: DesignLayer = {
            id: crypto.randomUUID(),
            type: "image",
            content: event.target?.result as string,
            x: placement.x,
            y: placement.y,
            rotation: 0,
            scale,
            imageAspect: aspect,
            visible: true,
          };
          setCapShowWatermarkOverlay(false);
          setCapLayers((prev) => [...prev, newLayer]);
          setSelectedCapLayerId(newLayer.id);
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
    // Reset so the same file can be re-selected
    e.target.value = "";
  };

  const handleCapTargetFound = useCallback(
    (data: {
      uvBounds?: UvBounds;
      size?: THREE.Vector3;
      center?: THREE.Vector3;
      modelUrl?: string;
      meshId?: string;
      meshName?: string;
      meshColor?: string;
    }) => {
      if (data.modelUrl && data.modelUrl !== modelUrl) {
        return;
      }

      const signature = JSON.stringify({
        modelUrl: data.modelUrl ?? modelUrl,
        uvBounds: data.uvBounds,
        size: data.size
          ? { x: data.size.x, y: data.size.y, z: data.size.z }
          : null,
      });

      if (lastCapTargetSignatureRef.current === signature) {
        return;
      }
      lastCapTargetSignatureRef.current = signature;

      console.log("[CAP] Cap target found", {
        modelUrl: data.modelUrl ?? modelUrl,
        uvBounds: data.uvBounds,
        size: data.size,
      });

      setCapUvBounds(data.uvBounds ?? null);
      if (data.size) {
        setCapTargetDims({
          center: data.center ?? new THREE.Vector3(),
          size: data.size,
        });
      } else {
        setCapTargetDims(null);
      }

      setCapMeshInfo({
        id: data.meshId,
        name: data.meshName,
        color: data.meshColor,
      });
    },
    [modelUrl],
  );

  const updateCapLayer = (id: string, updates: Partial<DesignLayer>) => {
    setCapLayers((prev) =>
      prev.map((layer) => (layer.id === id ? { ...layer, ...updates } : layer)),
    );
  };

  const removeCapLayer = (id: string) => {
    setCapLayers((prev) => prev.filter((l) => l.id !== id));
    if (selectedCapLayerId === id) setSelectedCapLayerId(null);
  };

  // Video Export Logic
  const getPresetDuration = (id: string) => {
    const preset = VIDEO_PRESETS.find((p) => p.id === id);
    return (preset?.duration || 4) * 1000;
  };

  const handlePreviewVideo = (presetId: string) => {
    const preset = presetId as AnimationType;
    setActiveAnimation(preset);
    setIsRecording(true); // Triggers animation

    const duration = getPresetDuration(presetId);

    setTimeout(() => {
      setActiveAnimation("none");
      setIsRecording(false);
    }, duration + 100);
  };

  const handleExportVideo = async (presetId: string) => {
    const preset = presetId as AnimationType;
    const canvas = getMainViewerCanvas();
    if (!canvas) {
      toast.error("Could not find canvas to record");
      return;
    }
    if (typeof canvas.captureStream !== "function") {
      toast.error("This browser does not support canvas recording.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      toast.error("This browser does not support video recording.");
      return;
    }

    const duration = getPresetDuration(presetId);

    // Determine MIME type based on selection and browser support
    let mimeType = "video/webm;codecs=vp9";
    let extension = "webm";

    if (videoFormat === "mp4") {
      if (MediaRecorder.isTypeSupported("video/mp4")) {
        mimeType = "video/mp4";
        extension = "mp4";
      } else {
        toast("MP4 not supported by this browser, falling back to WebM", {
          icon: "ℹ️",
        });
      }
    } else if (videoFormat === "gif") {
      toast("GIF export uses WebM capture — convert with an online tool", {
        icon: "ℹ️",
      });
    }

    // Final fallback check
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = "video/webm";
      extension = "webm";
    }

    // Start animation first, then wait a beat for R3F to switch to "always" frameloop
    setActiveAnimation(preset);
    setIsRecording(true);

    // Give the renderer 3 frames to stabilize before capture begins
    await new Promise<void>((resolve) => {
      let frames = 0;
      const tick = () => {
        frames++;
        if (frames >= 3) return resolve();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    toast.loading(
      `Recording ${VIDEO_PRESETS.find((p) => p.id === presetId)?.name || preset}…`,
      { id: "video-export" },
    );

    try {
      const stream = canvas.captureStream(60);
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `packthc-${preset}-${Date.now()}.${extension}`;
        a.click();
        URL.revokeObjectURL(url);

        setActiveAnimation("none");
        setIsRecording(false);
        toast.success("Video exported!", { id: "video-export" });
      };

      mediaRecorder.onerror = () => {
        setActiveAnimation("none");
        setIsRecording(false);
        toast.error("Recording failed.", { id: "video-export" });
      };

      mediaRecorder.start(100); // Collect data every 100ms for smoother capture

      setTimeout(() => {
        if (mediaRecorder.state === "recording") {
          mediaRecorder.stop();
        }
        // Stop the stream tracks
        stream.getTracks().forEach((t) => t.stop());
      }, duration + 200);
    } catch (err) {
      console.error("Video export failed:", err);
      toast.error("Video export failed. Browser may not support it.", {
        id: "video-export",
      });
      setActiveAnimation("none");
      setIsRecording(false);
    }
  };

  const updateCustomization = (
    updater: CustomizationUpdater,
    options: { activateOverride?: boolean } = {},
  ) => {
    if (options.activateOverride === false) {
      setIsGlobalMaterialOverrideActive(false);
    } else {
      setIsGlobalMaterialOverrideActive(true);
    }

    setCustomization((prev) => {
      const updates =
        typeof updater === "function"
          ? (
              updater as (
                prevState: CustomizationState,
              ) => Partial<CustomizationState>
            )(prev)
          : updater;
      const normalizedUpdates = { ...updates };
      if ("material" in normalizedUpdates) {
        normalizedUpdates.material = normalizeMaterialId(
          String(normalizedUpdates.material ?? "standard"),
        );
      }
      return { ...prev, ...normalizedUpdates } as CustomizationState;
    });
  };

  const PRESET_COLORS = COLOR_OPTIONS.map((c) => c.hex);

  const addToPalette = (color: string) => {
    const newPalette = [...customPalette, { name: "Custom", hex: color }];
    setCustomPalette(newPalette);
    localStorage.setItem("customColorPalette", JSON.stringify(newPalette));
  };

  // Layers State
  const [layers, setLayers] = useState<DesignLayer[]>([]);

  // Models State
  const [modelCategories, setModelCategories] = useState<ModelCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [modelCategoryFilter, setModelCategoryFilter] = useState("13 DRAM GLB");
  const [locale, setLocale] = useState("en-US");
  const [autoRotate, setAutoRotate] = useState(false);
  const [activeTool, setActiveTool] = useState<"select" | "hand">("select");
  const [exportFormat, setExportFormat] = useState<"png" | "jpg" | "webp">(
    "png",
  );
  const [exportResolution, setExportResolution] = useState<"1k" | "2k" | "4k">(
    "4k",
  );
  const [videoFormat, setVideoFormat] = useState<"webm" | "mp4" | "gif">(
    "webm",
  );
  const [exportQuality, setExportQuality] = useState(90);
  const [videoPresetTab, setVideoPresetTab] = useState<"basic" | "advanced">(
    "basic",
  );

  // Background State
  const [backgroundSettings, setBackgroundSettings] =
    useState<BackgroundSettings>({
      type: "solid",
      value: "#ffffff",
    });

  const [bgAiPrompt, setBgAiPrompt] = useState("");
  const [isBgAiGenerating, setIsBgAiGenerating] = useState(false);

  const handleBgAiGenerate = async () => {
    if (!bgAiPrompt.trim()) return;
    setIsBgAiGenerating(true);
    // Simulate AI generation for now or use the same endpoint if it supports generic generation
    // Ideally we'd hit a backend, for now let's reuse real generation if possible or mock
    // Reusing the same endpoint as main AI for now:
    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt:
            bgAiPrompt +
            " generic background texture wallpaper, high quality, seamless, soft lighting",
        }), // Append context
      });
      const data = await res.json();
      if (data.success && data.imageData) {
        setBackgroundSettings({ type: "image", value: data.imageData });
        toast.success("Background generated!");
      } else {
        toast.error("Failed to generate background");
      }
    } catch {
      toast.error("Error generating background");
    } finally {
      setIsBgAiGenerating(false);
    }
  };

  const handleBgImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : null;
      if (result) {
        setBackgroundSettings({ type: "image", value: result });
      }
    };
    reader.readAsDataURL(file);
  };

  // AI Image Generation State
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGeneratedImage, setAiGeneratedImage] = useState<string | null>(null);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [savedAiImages, setSavedAiImages] = useState<
    Array<{
      id: string;
      prompt: string;
      imageData: string;
      createdAt: number;
      expiresAt: number;
    }>
  >([]);
  const STEPS = [
    { id: "upload", label: "Upload" },
    { id: "color", label: "Color" },
    { id: "material", label: "Material" },
    { id: "finish", label: "Finish" },
    { id: "models", label: "Models" },
    { id: "background", label: "Background" },
    { id: "export", label: "Export" },
    { id: "ai_design", label: "AI Design" },
  ];

  const currentStep = STEPS[stepIndex];
  const isUploadDielineMode =
    isDielineEditorOpen && currentStep.id === "upload";
  const enableLegacyHiddenPanel = false;
  const [customPalette, setCustomPalette] = useState<
    Array<{ name: string; hex: string; isFavorite?: boolean }>
  >([]);
  const basePrice = 149.99;
  const [liveRates, setLiveRates] = useState<
    Record<string, string | undefined>
  >({});
  const autoSaveTimeoutRef = useRef<number | null>(null);

  // Auto-Save Effect
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (autoSaveTimeoutRef.current !== null) {
      window.clearTimeout(autoSaveTimeoutRef.current);
    }

    autoSaveTimeoutRef.current = window.setTimeout(() => {
      try {
        // Filter out large base64 image data to prevent quota errors
        const lightLayers = layers.map((layer) => ({
          ...layer,
          // Only keep image content if it's a URL (not base64) or small
          content:
            layer.type === "image" &&
            layer.content.startsWith("data:") &&
            layer.content.length > 50000
              ? ""
              : layer.content,
        }));

        const cleanedLayers = lightLayers.filter((layer) =>
          layer.content?.trim?.(),
        );

        const sessionData = {
          customization,
          layers: cleanedLayers,
          modelUrl,
          timestamp: Date.now(),
        };
        localStorage.setItem(
          "productCustomizerSession",
          JSON.stringify(sessionData),
        );
      } catch (e) {
        // Silently fail if quota exceeded - session restore is optional
        console.warn("Session save failed:", e);
      }
      autoSaveTimeoutRef.current = null;
    }, 500);

    return () => {
      if (autoSaveTimeoutRef.current !== null) {
        window.clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [customization, layers, modelUrl]);

  // Restoration & Auto-Detect Currency on Mount
  useEffect(() => {
    // 1. Session Restoration
    if (typeof window !== "undefined") {
      setLocale(navigator.language);

      // Load Palette
      const savedPalette = localStorage.getItem("customColorPalette");
      if (savedPalette) {
        try {
          setCustomPalette(JSON.parse(savedPalette));
        } catch {
          setCustomPalette([]);
        }
      }

      // 0. Check for Shared Link (Priority)
      const shareData = searchParams?.get("share");
      if (shareData) {
        try {
          const decoded = JSON.parse(atob(shareData));
          if (decoded.c)
            updateCustomization(decoded.c, { activateOverride: true });
          if (decoded.l) setLayers(decoded.l);
          if (decoded.m) setModelUrl(normalizeModelUrl(decoded.m) || decoded.m);

          // Clear query param to clean URL
          router.replace("/", { scroll: false });

          toast.success("Design loaded from shared link! 🚀", {
            duration: 5000,
            style: { borderRadius: "10px", background: "#333", color: "#fff" },
          });

          // Trigger currency detection but skip local storage session load
          detectUserCurrency().then((c) => {
            /* ... */
          });
          getModels().then(setModelCategories);
          return;
        } catch (e) {
          console.error("Failed to parse share data", e);
          toast.error("Invalid share link");
        }
      }

      // Load Session (only if no share link AND no Shopify product)
      // Skip session restore if we have a Shopify product - the Shopify matcher handles the model
      const hasShopifyProduct =
        searchParams.get("title") || searchParams.get("product");
      const savedSession = localStorage.getItem("productCustomizerSession");
      if (savedSession && !hasShopifyProduct) {
        try {
          const session = JSON.parse(savedSession);
          // valid if less than 7 days old
          if (Date.now() - session.timestamp < 7 * 24 * 60 * 60 * 1000) {
            if (session.customization)
              updateCustomization(session.customization, {
                activateOverride: true,
              });
            if (session.layers) {
              setLayers(
                session.layers.filter((layer: DesignLayer) => {
                  if (!layer.content) return false;
                  return layer.content.trim().length > 0;
                }),
              );
            }
            if (session.modelUrl) {
              const normalized = normalizeModelUrl(session.modelUrl);
              setModelUrl(normalized || session.modelUrl);
            }

            toast.success("Resumed your previous session", {
              icon: "↩️",
              style: {
                borderRadius: "10px",
                background: "#333",
                color: "#fff",
              },
            });
          }
        } catch (e) {
          console.error("Failed to restore session", e);
        }
      }
    }

    // 2. IP-based Currency Detection
    detectUserCurrency().then((currency) => {
      const currencyLocales: Record<string, string> = {
        EUR: "de-DE",
        GBP: "en-GB",
        JPY: "ja-JP",
        CN: "zh-CN",
        INR: "en-IN",
        CAD: "en-CA",
        AUD: "en-AU",
        CHF: "de-CH",
      };
      if (currencyLocales[currency]) {
        setLocale(currencyLocales[currency]);
        toast.success(`Currency updated to ${currency}`, {
          icon: "🌍",
          duration: 3000,
        });
      }
    });

    // Fetch models on mount
    getModels().then(setModelCategories);
  }, [router, searchParams]);

  // Network Status Listeners
  useEffect(() => {
    const handleOnline = () =>
      toast.success("Back online!", {
        icon: "📶",
        style: { borderRadius: "10px", background: "#333", color: "#fff" },
      });
    const handleOffline = () =>
      toast.error("You are offline. Changes may not save.", {
        icon: "📡",
        style: { borderRadius: "10px", background: "#333", color: "#fff" },
      });

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return modelCategories;

    return modelCategories
      .map((category) => ({
        ...category,
        models: category.models.filter((model) =>
          model.name.toLowerCase().includes(searchQuery.toLowerCase()),
        ),
      }))
      .filter((category) => category.models.length > 0);
  }, [modelCategories, searchQuery]);

  // Current dieline dimensions based on model category
  const currentDielineDims = useMemo(() => {
    return DIELINE_DIMENSIONS[currentCategory] || DIELINE_DIMENSIONS.default;
  }, [currentCategory]);

  const availableCategoryFilters = useMemo(
    () => modelCategories.map((category) => category.name),
    [modelCategories],
  );

  const allModelsWithCategory = useMemo(
    () =>
      filteredCategories.flatMap((category) =>
        category.models.map((model) => ({
          ...model,
          categoryName: category.name,
        })),
      ),
    [filteredCategories],
  );

  const displayModels = useMemo(() => {
    return allModelsWithCategory.filter(
      (model) => model.categoryName === modelCategoryFilter,
    );
  }, [allModelsWithCategory, modelCategoryFilter]);

  const activeModelConfig = useMemo(
    () => allModelsWithCategory.find((model) => model.path === modelUrl),
    [allModelsWithCategory, modelUrl],
  );
  const isCapDisabled = Boolean(activeModelConfig?.disableCap);
  const activePrintAreaMeshName = activeModelConfig?.printAreaMeshName;

  useEffect(() => {
    if (
      availableCategoryFilters.length > 0 &&
      !availableCategoryFilters.includes(modelCategoryFilter)
    ) {
      // Try to find a category with "13" in it, otherwise default to the first one
      const defaultCat =
        availableCategoryFilters.find((c) => c.includes("13")) ||
        availableCategoryFilters[0];
      setModelCategoryFilter(defaultCat);
    }
  }, [availableCategoryFilters, modelCategoryFilter]);

  // Auto-select first model if none selected or current not in list
  // SKIP this when a Shopify product is loaded to prevent overwriting the matched model
  useEffect(() => {
    // Don't auto-select if we have a Shopify product - the Shopify matcher handles this
    if (shopifyProduct.title || shopifyProduct.handle) {
      return;
    }

    if (displayModels.length > 0) {
      const currentModelInList = displayModels.find((m) => m.path === modelUrl);
      if (!currentModelInList) {
        setModelUrl(displayModels[0].path);
        setCurrentCategory(displayModels[0].categoryName);
      }
    }
  }, [displayModels, modelUrl, shopifyProduct.title, shopifyProduct.handle]);

  // Preload models in current category for faster switching
  useEffect(() => {
    if (displayModels.length === 0) return;
    if (modelPreloadCount <= 0) return;
    if (deviceTier === "ultra-low") return;
    const modelsToPreload = displayModels.slice(0, modelPreloadCount);
    let cancelled = false;
    const cancelIdle = scheduleIdleTask(
      () => {
        if (cancelled) return;
        modelsToPreload.forEach((model) => {
          if (preloadedModelUrlsRef.current.has(model.path)) return;
          preloadedModelUrlsRef.current.add(model.path);
          preloadWithRetry(model.path);
        });
      },
      deviceTier === "low" ? 2600 : 1200,
    );

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [displayModels, modelPreloadCount, deviceTier, scheduleIdleTask]);

  // Preload adjacent models when current model changes (smart prefetching)
  useEffect(() => {
    if (deviceTier === "ultra-low" || deviceTier === "low") return;
    const currentIndex = displayModels.findIndex((m) => m.path === modelUrl);
    if (currentIndex === -1) return;

    const radius = modelPreloadCount <= 2 ? 1 : 2;
    const adjacentIndices = Array.from({ length: radius }, (_, i) => [
      currentIndex - (i + 1),
      currentIndex + (i + 1),
    ])
      .flat()
      .filter((i) => i >= 0 && i < displayModels.length);

    let cancelled = false;
    const cancelIdle = scheduleIdleTask(() => {
      if (cancelled) return;
      adjacentIndices.forEach((index) => {
        const model = displayModels[index];
        if (!model) return;
        if (preloadedModelUrlsRef.current.has(model.path)) return;
        preloadedModelUrlsRef.current.add(model.path);
        preloadWithRetry(model.path);
      });
    }, 1800);

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [
    modelUrl,
    displayModels,
    modelPreloadCount,
    deviceTier,
    scheduleIdleTask,
  ]);

  useEffect(() => {
    setMeshList([]);
    setSelectedMeshId(null);
    setMeshColorOverrides({});
    setTargetMeshInfo(null);
    setCapMeshInfo(null);
    setIsGlobalMaterialOverrideActive(false);
    setHasCap(false);
    setCapLayers([]);
    setSelectedCapLayerId(null);
    setCapTextureCanvas(null);
    setPlacementPrompt(null);
  }, [modelUrl]);

  const handleMeshesDetected = useCallback(
    (meshes: MeshInfo[]) => {
      const isCapMeshName = (name?: string) => {
        const n = (name ?? "").toLowerCase().trim();
        return n === "circle001" || n === "circle.001";
      };
      setMeshList(meshes);
      setSelectedMeshId((prev) =>
        prev && meshes.some((mesh) => mesh.id === prev) ? prev : null,
      );
      setHasCap(
        isCapDisabled ? false : meshes.some((mesh) => isCapMeshName(mesh.name)),
      );

      // Mark loading complete
      handleMeshesReadyWithLoading(meshes);

      // Check for default cap color in selected model
      const currentModel = allModelsWithCategory.find(
        (m) => m.path === modelUrl,
      );
      if (!isCapDisabled && currentModel?.defaultCapColor) {
        const capMesh = meshes.find((mesh) => isCapMeshName(mesh.name));
        if (capMesh) {
          setMeshColorOverrides((prev) => ({
            ...prev,
            [capMesh.id]: currentModel.defaultCapColor!,
          }));
        }
      }
    },
    [
      allModelsWithCategory,
      modelUrl,
      isCapDisabled,
      handleMeshesReadyWithLoading,
    ],
  );

  const handleMeshSelection = useCallback((id: string | null) => {
    setSelectedMeshId(id);
  }, []);

  const handleMeshColorChange = (color: string) => {
    if (!selectedMeshId) return;
    setMeshColorOverrides((prev) => ({ ...prev, [selectedMeshId]: color }));
  };

  const resetSelectedMeshColor = () => {
    if (!selectedMeshId) return;
    setMeshColorOverrides((prev) => {
      const next = { ...prev };
      delete next[selectedMeshId];
      return next;
    });
  };

  const selectedMeshColor = selectedMeshId
    ? (meshColorOverrides[selectedMeshId] ?? customization.color)
    : customization.color;

  // Design/Texture Layers State
  // Adaptive texture size based on device capability for better cross-device performance
  const TEXTURE_SIZE = useMemo(
    () => initialRenderProfileRef.current.textureSize,
    [],
  );
  const IMAGE_BASE_SIZE = TEXTURE_SIZE;
  // Layers state moved to top
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [textureCanvas, setTextureCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );

  const [showWatermarkOverlay, setShowWatermarkOverlay] = useState(true);

  // Auto-show watermark when no layers exist
  useEffect(() => {
    setShowWatermarkOverlay(layers.length === 0);
  }, [layers.length]);

  useEffect(() => {
    setCapShowWatermarkOverlay(capLayers.length === 0);
  }, [capLayers.length]);

  useEffect(() => {
    if (!hasCap) return;
    if (capLayers.length > 0) return;

    const placement = getCapPlacement();
    const bg = createSolidCapDataUrl("#ff0000");
    if (!bg) return;

    const backgroundLayer: DesignLayer = {
      id: crypto.randomUUID(),
      type: "image",
      content: bg,
      x: placement.x,
      y: placement.y,
      rotation: 0,
      scale: Math.max(
        1,
        Math.min(3, Math.max(placement.width, placement.height) / 512),
      ),
      imageAspect: 1,
      visible: true,
      locked: true,
      name: "Cap Background",
    };

    const textScale = Math.max(
      0.8,
      Math.min(1.5, Math.min(placement.width, placement.height) / 320),
    );
    const textLayer: DesignLayer = {
      id: crypto.randomUUID(),
      type: "text",
      content: "TEST",
      x: placement.x,
      y: placement.y,
      rotation: 0,
      scale: textScale,
      color: capAutoTextColor,
      fontSize: 100,
      fontFamily: "Inter, sans-serif",
      visible: true,
      name: "Cap Text",
    };

    const fallbackCanvas = createDefaultCapCanvas({
      background: "#ff0000",
      text: "TEST",
      textColor: capAutoTextColor,
    });

    setCapShowWatermarkOverlay(false);
    setCapLayers([backgroundLayer, textLayer]);
    setSelectedCapLayerId(textLayer.id);
    if (fallbackCanvas) {
      setCapTextureCanvas(fallbackCanvas);
    }
  }, [
    hasCap,
    capLayers.length,
    createSolidCapDataUrl,
    createDefaultCapCanvas,
    capAutoTextColor,
    getCapPlacement,
  ]);

  useEffect(() => {
    if (selectedCapLayerId || capLayers.length === 0) return;
    const preferred =
      capLayers.find((layer) => layer.type === "text") ?? capLayers[0];
    if (preferred) {
      setSelectedCapLayerId(preferred.id);
    }
  }, [capLayers, selectedCapLayerId]);

  // Ensure cap canvas stays synced to latest render to avoid missing textures
  useEffect(() => {
    if (!hasCap) return;
    let cancelled = false;

    const render = async () => {
      const canvas = await renderCapLayersToCanvas(capLayers);
      if (cancelled || !canvas) return;
      console.log("[CAP] Rendering cap layers to canvas", {
        w: canvas.width,
        h: canvas.height,
        layers: capLayers.length,
      });
      setCapTextureCanvas(canvas);
    };

    render();

    return () => {
      cancelled = true;
    };
  }, [hasCap, capLayers, renderCapLayersToCanvas]);

  const shouldGenerateCapTexturePreview =
    hasCap && currentStep.id === "upload" && isDielineEditorOpen;

  useEffect(() => {
    if (!shouldGenerateCapTexturePreview || !capTextureCanvas) {
      revokeCapTexturePreviewUrl(capTexturePreviewObjectUrlRef.current);
      capTexturePreviewObjectUrlRef.current = null;
      setCapTexturePreviewUrl((prev) => (prev === null ? prev : null));
      return;
    }

    let cancelled = false;
    const previousUrl = capTexturePreviewObjectUrlRef.current;

    const commitPreviewUrl = (nextUrl: string | null) => {
      if (cancelled) {
        revokeCapTexturePreviewUrl(nextUrl);
        return;
      }
      capTexturePreviewObjectUrlRef.current = nextUrl;
      setCapTexturePreviewUrl(nextUrl);
      if (previousUrl && previousUrl !== nextUrl) {
        revokeCapTexturePreviewUrl(previousUrl);
      }
    };

    if (typeof capTextureCanvas.toBlob === "function") {
      capTextureCanvas.toBlob((blob) => {
        if (!blob) {
          commitPreviewUrl(null);
          return;
        }
        commitPreviewUrl(URL.createObjectURL(blob));
      }, "image/png");
    } else {
      try {
        commitPreviewUrl(capTextureCanvas.toDataURL("image/png"));
      } catch {
        commitPreviewUrl(null);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [
    capTextureCanvas,
    shouldGenerateCapTexturePreview,
    revokeCapTexturePreviewUrl,
  ]);

  useEffect(() => {
    return () => {
      revokeCapTexturePreviewUrl(capTexturePreviewObjectUrlRef.current);
      capTexturePreviewObjectUrlRef.current = null;
    };
  }, [revokeCapTexturePreviewUrl]);

  // Ensure the cap gets a placeholder watermark texture when detected
  useEffect(() => {
    if (!hasCap) return;
    if (!capShowWatermarkOverlay) return;
    if (capLayers.length > 0) return;

    let cancelled = false;
    const pump = () => {
      if (cancelled) return;
      const canvas = capTextureEditorRef.current?.getCanvas?.();
      if (canvas) {
        if (canvas !== capTextureCanvas) {
          setCapTextureCanvas(canvas);
        }
        return;
      }
      requestAnimationFrame(pump);
    };
    pump();

    return () => {
      cancelled = true;
    };
  }, [hasCap, capShowWatermarkOverlay, capLayers, capTextureCanvas]);

  useEffect(() => {
    if (!hasCap && layerPlacementMode !== "main") {
      setLayerPlacementMode("main");
    }
  }, [hasCap, layerPlacementMode]);

  const [targetDims, setTargetDims] = useState<{
    center: THREE.Vector3;
    size: THREE.Vector3;
  } | null>(null);
  const [modelDims, setModelDims] = useState<THREE.Vector3 | null>(null);
  const [uvBounds, setUvBounds] = useState<UvBounds | null>(null);
  const [uvOverlayUrl, setUvOverlayUrl] = useState<string | null>(null);
  const [dielineEdgesUrl, setDielineEdgesUrl] = useState<string | null>(null);
  const lastTargetSignatureRef = useRef<string>("");

  const vectorsEqual = (a?: THREE.Vector3 | null, b?: THREE.Vector3 | null) => {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return a.x === b.x && a.y === b.y && a.z === b.z;
  };

  const uvBoundsEqual = (a?: UvBounds | null, b?: UvBounds | null) => {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return (
      a.min[0] === b.min[0] &&
      a.min[1] === b.min[1] &&
      a.max[0] === b.max[0] &&
      a.max[1] === b.max[1] &&
      a.center[0] === b.center[0] &&
      a.center[1] === b.center[1]
    );
  };

  // Reset UV-related state when swapping models so placeholder size recomputes per model
  useEffect(() => {
    setUvBounds(null);
    setUvOverlayUrl(null);
    setDielineEdgesUrl(null);
    setTargetDims(null);
    setModelDims(null);
    setCapUvBounds(null);
    setCapTargetDims(null);
  }, [modelUrl]);

  // Free large overlay URLs when the user isn't actively editing.
  useEffect(() => {
    if (currentStep.id === "upload") return;
    if (!uvOverlayUrl) return;
    setUvOverlayUrl(null);
  }, [currentStep.id, uvOverlayUrl]);

  // Dieline preview panel (Export step)
  const [isDielinePreviewOpen, setIsDielinePreviewOpen] = useState(false);
  const [dielinePreviewUrl, setDielinePreviewUrl] = useState<string | null>(
    null,
  );
  const dielinePreviewObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const clearOwnedPreviewUrl = () => {
      const prev = dielinePreviewObjectUrlRef.current;
      if (!prev) return;
      dielinePreviewObjectUrlRef.current = null;
      if (prev.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
    };

    if (!isDielinePreviewOpen) {
      clearOwnedPreviewUrl();
      setDielinePreviewUrl(null);
      return;
    }

    if (dielineEdgesUrl) {
      clearOwnedPreviewUrl();
      setDielinePreviewUrl(dielineEdgesUrl);
      return;
    }

    if (!textureCanvas) {
      clearOwnedPreviewUrl();
      setDielinePreviewUrl(null);
      return;
    }

    clearOwnedPreviewUrl();
    const composed = applyDielineOverlay(textureCanvas, uvBounds, undefined, {
      modelSize: modelDims,
      targetSize: targetDims?.size ?? null,
    });

    if (typeof composed.toBlob !== "function") {
      try {
        setDielinePreviewUrl(composed.toDataURL("image/png"));
      } catch {
        setDielinePreviewUrl(null);
      }
      return;
    }

    composed.toBlob((blob) => {
      if (!blob) {
        setDielinePreviewUrl(null);
        return;
      }
      const url = URL.createObjectURL(blob);
      if (cancelled) {
        URL.revokeObjectURL(url);
        return;
      }
      dielinePreviewObjectUrlRef.current = url;
      setDielinePreviewUrl(url);
    }, "image/png");

    return () => {
      cancelled = true;
    };
  }, [
    isDielinePreviewOpen,
    textureCanvas,
    uvBounds,
    modelDims,
    targetDims,
    dielineEdgesUrl,
  ]);

  useEffect(() => {
    return () => {
      const prev = dielinePreviewObjectUrlRef.current;
      if (!prev) return;
      dielinePreviewObjectUrlRef.current = null;
      if (prev.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const getLayerSize = useCallback(
    (layer: DesignLayer) => {
      if (layer.type === "image") {
        const aspect = layer.imageAspect ?? 1;
        const base = IMAGE_BASE_SIZE * layer.scale;
        const width = aspect >= 1 ? base : base * aspect;
        const height = aspect >= 1 ? base / aspect : base;
        return { width, height };
      }
      const width =
        (layer.fontSize || 48) * (layer.content.length * 0.6) * layer.scale;
      const height = (layer.fontSize || 48) * layer.scale;
      return { width, height };
    },
    [IMAGE_BASE_SIZE],
  );

  const clampLayerPosition = useCallback(
    (layer: DesignLayer) => {
      const { width, height } = getLayerSize(layer);
      // Allow very generous movement - layers can extend beyond the UV island edges
      // Only prevent layers from going completely off the texture
      const halfExtent = Math.max(width, height) / 4; // Use 1/4 instead of 1/2 for more freedom
      const padding = TEXTURE_SIZE * 0.1; // 10% padding for extra flexibility

      const bounds = uvBounds
        ? {
            minX: Math.max(0, uvBounds.min[0] * TEXTURE_SIZE - padding),
            maxX: Math.min(
              TEXTURE_SIZE,
              uvBounds.max[0] * TEXTURE_SIZE + padding,
            ),
            minY: Math.max(0, uvBounds.min[1] * TEXTURE_SIZE - padding),
            maxY: Math.min(
              TEXTURE_SIZE,
              uvBounds.max[1] * TEXTURE_SIZE + padding,
            ),
          }
        : {
            minX: halfExtent,
            maxX: TEXTURE_SIZE - halfExtent,
            minY: halfExtent,
            maxY: TEXTURE_SIZE - halfExtent,
          };

      const minX = Math.min(bounds.minX, bounds.maxX);
      const maxX = Math.max(bounds.minX, bounds.maxX);
      const minY = Math.min(bounds.minY, bounds.maxY);
      const maxY = Math.max(bounds.minY, bounds.maxY);

      return {
        ...layer,
        x: Math.min(Math.max(layer.x, minX), maxX),
        y: Math.min(Math.max(layer.y, minY), maxY),
      };
    },
    [getLayerSize, uvBounds, TEXTURE_SIZE],
  );

  // Memoized callback to prevent infinite useEffect loop
  const handleTargetFound = useCallback(
    (data: TargetFoundData) => {
      if (data.modelUrl && data.modelUrl !== modelUrl) {
        return;
      }
      const signature = JSON.stringify({
        modelUrl,
        size: data.size,
        uvBounds: data.uvBounds,
        uvMap: Boolean(data.uvMapUrl),
        dieline: Boolean(data.dielineEdgesUrl),
      });

      if (signature === lastTargetSignatureRef.current) {
        return;
      }
      lastTargetSignatureRef.current = signature;

      if (process.env.NEXT_PUBLIC_DEBUG_UV === "true") {
        console.log("[UV DEBUG] Target found", {
          modelUrl,
          uvMap: Boolean(data.uvMapUrl),
          uvBounds: data.uvBounds,
          size: data.size,
        });
      }

      if (!vectorsEqual(targetDims?.size, data.size)) {
        setTargetDims({ center: data.center, size: data.size });
      }
      if (data.uvMapUrl && uvOverlayUrl !== data.uvMapUrl)
        setUvOverlayUrl(data.uvMapUrl);
      if (data.uvBounds && !uvBoundsEqual(uvBounds, data.uvBounds))
        setUvBounds(data.uvBounds);
      if (data.modelSize && !vectorsEqual(modelDims, data.modelSize))
        setModelDims(data.modelSize);
      if (data.dielineEdgesUrl && dielineEdgesUrl !== data.dielineEdgesUrl)
        setDielineEdgesUrl(data.dielineEdgesUrl);

      setTargetMeshInfo({
        id: data.meshId,
        name: data.meshName,
        color: data.meshColor,
      });
    },
    [modelUrl, targetDims, uvOverlayUrl, uvBounds, modelDims, dielineEdgesUrl],
  );

  const defaultLayerCenter = useMemo(() => {
    // Center layers in the middle of the UV area (label region)
    if (uvBounds) {
      return {
        x: ((uvBounds.min[0] + uvBounds.max[0]) / 2) * TEXTURE_SIZE,
        y: ((uvBounds.min[1] + uvBounds.max[1]) / 2) * TEXTURE_SIZE,
      };
    }
    return { x: TEXTURE_SIZE / 2, y: TEXTURE_SIZE / 2 };
  }, [TEXTURE_SIZE, uvBounds]);

  const defaultImageScale = useMemo(() => {
    if (!uvBounds) return 1;
    const uvW = Math.max(1, (uvBounds.max[0] - uvBounds.min[0]) * TEXTURE_SIZE);
    const uvH = Math.max(1, (uvBounds.max[1] - uvBounds.min[1]) * TEXTURE_SIZE);
    const coverScale =
      Math.max(uvW / IMAGE_BASE_SIZE, uvH / IMAGE_BASE_SIZE) * 1.02;
    return Math.max(0.5, Math.min(4, coverScale));
  }, [uvBounds, IMAGE_BASE_SIZE, TEXTURE_SIZE]);

  useEffect(() => {
    if (!uvBounds) return;
    setLayers((prev) => prev.map((layer) => clampLayerPosition(layer)));
  }, [uvBounds, clampLayerPosition]);

  // Handlers for Layers
  const addTextLayer = useCallback(() => {
    const id = Math.random().toString(36).substr(2, 9);

    // Calculate auto-sizing based on available area
    const availableWidth = uvBounds
      ? (uvBounds.max[0] - uvBounds.min[0]) * TEXTURE_SIZE
      : TEXTURE_SIZE * 0.8;
    const availableHeight = uvBounds
      ? (uvBounds.max[1] - uvBounds.min[1]) * TEXTURE_SIZE
      : TEXTURE_SIZE * 0.3;

    // Auto-size font: fit within ~40% of label height, max 60% of width
    const defaultText = "Your Text";
    const charWidth = 0.6;
    const targetWidth = availableWidth * 0.5;
    const maxFromWidth = Math.round(
      targetWidth / (defaultText.length * charWidth),
    );
    const maxFromHeight = Math.round(availableHeight * 0.35);
    const autoFontSize = Math.min(maxFromWidth, maxFromHeight, 120);

    const newLayer: DesignLayer = {
      id,
      type: "text",
      content: defaultText,
      x: defaultLayerCenter.x,
      y: defaultLayerCenter.y,
      scale: 1,
      rotation: 0,
      fontSize: Math.max(40, autoFontSize),
      color: mainAutoTextColor,
      fontFamily: "Poppins, sans-serif",
      visible: true,
    };
    setLayers((prev) => [...prev, clampLayerPosition(newLayer)]);
    setSelectedLayerId(id);
    setStepIndex(0);
    setIsDielineEditorOpen(true);
  }, [
    defaultLayerCenter,
    clampLayerPosition,
    mainAutoTextColor,
    uvBounds,
    TEXTURE_SIZE,
  ]);

  const handleAddTextRequest = useCallback(() => {
    if (!hasCap && layerPlacementMode === "cap") {
      toast.error("No top cap detected for this model.");
      return;
    }
    if (layerPlacementMode === "ask") {
      // In full-screen upload mode there is no placement modal; default to main.
      addTextLayer();
      return;
    }
    if (!hasCap || layerPlacementMode === "main") {
      addTextLayer();
      return;
    }
    if (layerPlacementMode === "cap") {
      addCapTextLayer();
      return;
    }
    setPlacementPrompt({ type: "text" });
  }, [addTextLayer, addCapTextLayer, hasCap, layerPlacementMode]);

  const duplicateLayer = useCallback((id: string) => {
    setLayers((prev) => {
      const layerToDupe = prev.find((l) => l.id === id);
      if (!layerToDupe) return prev;
      const newLayer = {
        ...layerToDupe,
        id: Math.random().toString(36).substr(2, 9),
        x: layerToDupe.x + 20,
        y: layerToDupe.y + 20,
      };
      return [...prev, newLayer];
    });
  }, []);

  const moveLayer = useCallback((id: string, direction: "up" | "down") => {
    setLayers((prev) => {
      const index = prev.findIndex((l) => l.id === id);
      if (index === -1) return prev;
      const newLayers = [...prev];
      if (direction === "up" && index < newLayers.length - 1) {
        [newLayers[index], newLayers[index + 1]] = [
          newLayers[index + 1],
          newLayers[index],
        ];
      } else if (direction === "down" && index > 0) {
        [newLayers[index], newLayers[index - 1]] = [
          newLayers[index - 1],
          newLayers[index],
        ];
      }
      return newLayers;
    });
  }, []);

  const toggleLayerVisibility = useCallback((id: string) => {
    setLayers((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, visible: l.visible !== false ? false : true } : l,
      ),
    );
  }, []);

  const removeLayer = useCallback(
    (id: string) => {
      setLayers((prev) => prev.filter((l) => l.id !== id));
      if (selectedLayerId === id) setSelectedLayerId(null);
    },
    [selectedLayerId],
  );

  const addImageLayer = (url: string) => {
    const id = Math.random().toString(36).substr(2, 9);
    const uvW = uvBounds
      ? (uvBounds.max[0] - uvBounds.min[0]) * TEXTURE_SIZE
      : TEXTURE_SIZE;
    const uvH = uvBounds
      ? (uvBounds.max[1] - uvBounds.min[1]) * TEXTURE_SIZE
      : TEXTURE_SIZE;
    // Always center at canvas center
    const centerX = defaultLayerCenter.x;
    const centerY = defaultLayerCenter.y;
    const initialScale = Math.max(0.5, Math.min(4, defaultImageScale));
    const newLayer: DesignLayer = {
      id,
      type: "image",
      content: url,
      x: centerX,
      y: centerY,
      scale: initialScale,
      rotation: 0,
      imageAspect: 1,
    };
    setLayers((prev) => [...prev, clampLayerPosition(newLayer)]);
    setSelectedLayerId(id);
    setStepIndex(0);
    setIsDielineEditorOpen(true);

    const img = new Image();
    img.onload = () => {
      const aspect = img.width / Math.max(1, img.height);
      const baseW = aspect >= 1 ? IMAGE_BASE_SIZE : IMAGE_BASE_SIZE * aspect;
      const baseH = aspect >= 1 ? IMAGE_BASE_SIZE / aspect : IMAGE_BASE_SIZE;
      // Scale to fit nicely in the available area (50-70% of UV bounds or canvas)
      const targetFit = 0.6;
      const fitScaleW = (uvW * targetFit) / baseW;
      const fitScaleH = (uvH * targetFit) / baseH;
      const scale = Math.max(0.3, Math.min(3, Math.min(fitScaleW, fitScaleH)));
      setLayers((prev) =>
        prev.map((layer) =>
          layer.id === id
            ? clampLayerPosition({
                ...layer,
                imageAspect: aspect,
                scale,
              })
            : layer,
        ),
      );
    };
    img.src = url;
  };

  const handleRotateLayer = (layerId: string) => {
    const layer = layers.find((l) => l.id === layerId);
    if (!layer) return;

    // Rotate 45 degrees
    const currentRotation = layer.rotation || 0;
    handleLayerUpdate(layerId, { rotation: (currentRotation + 45) % 360 });
  };

  const handleLayerUpdate = useCallback(
    (id: string, updates: Partial<DesignLayer>) => {
      setLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== id) return layer;
          return clampLayerPosition({ ...layer, ...updates });
        }),
      );
    },
    [clampLayerPosition],
  );

  const fitLayerToUv = useCallback(
    (id: string) => {
      setLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== id) return layer;

          const uvW = uvBounds
            ? (uvBounds.max[0] - uvBounds.min[0]) * TEXTURE_SIZE
            : TEXTURE_SIZE;
          const uvH = uvBounds
            ? (uvBounds.max[1] - uvBounds.min[1]) * TEXTURE_SIZE
            : TEXTURE_SIZE;
          const centerX = uvBounds
            ? ((uvBounds.min[0] + uvBounds.max[0]) / 2) * TEXTURE_SIZE
            : TEXTURE_SIZE / 2;
          const centerY = uvBounds
            ? ((uvBounds.min[1] + uvBounds.max[1]) / 2) * TEXTURE_SIZE
            : TEXTURE_SIZE / 2;

          const coverScale =
            Math.max(uvW / IMAGE_BASE_SIZE, uvH / IMAGE_BASE_SIZE) * 1.02;
          const scale = Math.max(0.5, Math.min(4, coverScale));

          return clampLayerPosition({
            ...layer,
            x: centerX,
            y: centerY,
            scale,
          });
        }),
      );
    },
    [uvBounds, TEXTURE_SIZE, IMAGE_BASE_SIZE, clampLayerPosition],
  );

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Use a data URL so the image reliably renders in Konva and survives session restore.
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : null;
      if (!result) return;
      addImageLayer(result);
    };
    reader.readAsDataURL(file);

    // Reset so the same file can be re-selected
    e.target.value = "";
  };

  const handleAddImageFromUrl = useCallback(async () => {
    const value = uploadUrlInput.trim();
    if (!value) return;

    setIsAddingUploadUrl(true);
    try {
      const response = await fetch(value);
      if (!response.ok) throw new Error("Could not fetch image URL.");
      const blob = await response.blob();
      const asDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result;
          if (typeof result === "string") resolve(result);
          else reject(new Error("Invalid file reader result"));
        };
        reader.onerror = () => reject(new Error("Failed to read image"));
        reader.readAsDataURL(blob);
      });
      addImageLayer(asDataUrl);
      setUploadUrlInput("");
      toast.success("Image imported from URL.");
    } catch (error) {
      console.error("[Uploads] URL import failed:", error);
      toast.error("Could not import from URL. Try uploading the file.");
    } finally {
      setIsAddingUploadUrl(false);
    }
  }, [addImageLayer, uploadUrlInput]);

  const handlePasteImageFromClipboard = useCallback(async () => {
    if (!navigator.clipboard?.read) {
      toast.error("Clipboard image paste is not supported in this browser.");
      return;
    }

    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith("image/"));
        if (!imageType) continue;
        const blob = await item.getType(imageType);
        const asDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result;
            if (typeof result === "string") resolve(result);
            else reject(new Error("Invalid file reader result"));
          };
          reader.onerror = () => reject(new Error("Failed to read image"));
          reader.readAsDataURL(blob);
        });
        addImageLayer(asDataUrl);
        toast.success("Image pasted from clipboard.");
        return;
      }
      toast.error("No image found in clipboard.");
    } catch (error) {
      console.error("[Uploads] Clipboard paste failed:", error);
      toast.error(
        "Clipboard paste failed. Grant browser permission and retry.",
      );
    }
  }, [addImageLayer]);

  const clearUploadedImageLayers = useCallback(() => {
    setLayers((prev) => {
      const next = prev.filter((layer) => layer.type !== "image");
      if (
        selectedLayerId &&
        !next.some((layer) => layer.id === selectedLayerId)
      ) {
        setSelectedLayerId(null);
      }
      return next;
    });
  }, [selectedLayerId]);

  const handleAddImageRequest = useCallback(() => {
    // Pacdora-like flow: in Edit step, open Upload & Design workspace first.
    if (currentStep.id === "upload" && !isDielineEditorOpen) {
      setEditorSidebarTab("uploads");
      setIsDielineEditorOpen(true);
      return;
    }

    if (!hasCap && layerPlacementMode === "cap") {
      toast.error("No top cap detected for this model.");
      return;
    }
    if (layerPlacementMode === "ask") {
      // In full-screen upload mode there is no placement modal; default to main.
      mainImageInputRef.current?.click();
      return;
    }
    if (!hasCap || layerPlacementMode === "main") {
      mainImageInputRef.current?.click();
      return;
    }
    if (layerPlacementMode === "cap") {
      capImageInputRef.current?.click();
      return;
    }
    setPlacementPrompt({ type: "image" });
  }, [currentStep.id, hasCap, isDielineEditorOpen, layerPlacementMode]);

  const handleTextureUpdate = useCallback((canvas: HTMLCanvasElement) => {
    setTextureCanvas(canvas);
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.match(/\.(glb|gltf)$/i)) {
      toast.error("Invalid file type: Please upload a GLB or GLTF file");
      return;
    }

    setIsUploading(true);
    const url = URL.createObjectURL(file);
    setModelUrl(url);
    setIsUploading(false);

    toast.success(`${file.name} loaded successfully!`);
  };

  const handleAddToCart = async () => {
    setIsAddingToCart(true);

    // Capture the 3D canvas as an image for the cart
    const threeCanvas = getMainViewerCanvas();
    let canvasImageUrl = "";
    let previewUrl = "";

    if (threeCanvas) {
      try {
        // Capture the 3D scene as a high-quality image
        canvasImageUrl = threeCanvas.toDataURL("image/png", 0.9);

        // Upload the preview image to get a shareable URL
        try {
          const response = await fetch("/api/preview", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              image: canvasImageUrl,
              metadata: {
                color: customization.color,
                material: customization.material,
                model: modelUrl,
              },
            }),
          });

          if (response.ok) {
            const data = await response.json();
            previewUrl = data.previewUrl;
            console.log("Preview uploaded:", previewUrl);
          }
        } catch (uploadErr) {
          console.error("Failed to upload preview:", uploadErr);
        }
      } catch (err) {
        console.error("Failed to capture 3D canvas:", err);
      }
    }

    // Also capture texture canvas for reference
    const textureDataUrl = textureCanvas?.toDataURL();

    // Build customization properties for Shopify cart
    // Note: Each property value must be under 255 characters
    // Note: Property keys starting with underscore are sometimes reserved

    // Format the color nicely - convert hex to a readable name or keep short hex
    const formatColor = (color: string) => {
      if (!color) return "Default";
      // Common color mappings
      const colorNames: Record<string, string> = {
        "#ffffff": "White",
        "#000000": "Black",
        "#ff0000": "Red",
        "#00ff00": "Green",
        "#0000ff": "Blue",
        "#ffff00": "Yellow",
        "#d1d5db": "Stone Gray",
        "#D1D5DB": "Stone Gray",
        "#c0c0c0": "Silver",
        "#808080": "Gray",
        "#ffd700": "Gold",
      };
      const lowerColor = color.toLowerCase();
      return colorNames[lowerColor] || color.toUpperCase();
    };

    // Clean up model name - remove file extension and format nicely
    const formatModelName = (url: string) => {
      const fileName = url.split("/").pop() || "Custom Model";
      return fileName
        .replace(/\.(glb|gltf)$/i, "")
        .replace(/[-_]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    };

    const customizationProperties: Record<string, string> = {
      "Jar Color": formatColor(customization.color),
      Material:
        customization.material === "standard"
          ? "Standard"
          : customization.material === "matte"
            ? "Matte"
            : customization.material === "glossy"
              ? "Glossy"
              : customization.material || "Standard",
      "Model Type": currentCategory || "Custom",
      Model: formatModelName(modelUrl),
    };

    // Add preview image URL if available (key starting with _ is hidden from customer but used by cart template)
    if (previewUrl) {
      customizationProperties["_preview_url"] = previewUrl;
    }

    // Add label finish if selected (keep it short)
    if (customization.labelFinish?.finishes?.length > 0) {
      const finishes = customization.labelFinish.finishes
        .map((f: string) => f.charAt(0).toUpperCase() + f.slice(1))
        .slice(0, 3)
        .join(", ");
      customizationProperties["Label Finish"] = finishes;
    }
    if (customization.labelFinish?.stickerMaterial) {
      const material = customization.labelFinish.stickerMaterial;
      customizationProperties["Sticker Type"] =
        material.charAt(0).toUpperCase() + material.slice(1);
    }

    // Add mesh color overrides summary (keep short)
    const meshColorCount = Object.keys(meshColorOverrides).length;
    if (meshColorCount > 0) {
      customizationProperties["Custom Parts"] =
        meshColorCount === 1
          ? "1 part colored"
          : `${meshColorCount} parts colored`;
    }

    console.log("Sending to Shopify cart:", {
      variantId: shopifyProduct.variantId,
      previewUrl: previewUrl,
      properties: customizationProperties,
    });

    // ==========================================
    // IF EMBEDDED IN SHOPIFY IFRAME - SEND MESSAGE TO PARENT
    // Add to cart WITHOUT redirecting to checkout
    // ==========================================
    if (isEmbeddedInShopify && shopifyProduct.variantId) {
      try {
        // Wait for Shopify parent to confirm cart add (or timeout after 10s)
        const cartResult = await new Promise<{
          success: boolean;
          error?: string;
        }>((resolve) => {
          const timeout = setTimeout(() => {
            window.removeEventListener("message", handler);
            resolve({
              success: false,
              error: "Cart add timed out — please try again",
            });
          }, 10000);

          const handler = (event: MessageEvent) => {
            if (event.data?.type === "cartAddSuccess") {
              clearTimeout(timeout);
              window.removeEventListener("message", handler);
              resolve({ success: true });
            } else if (event.data?.type === "cartAddError") {
              clearTimeout(timeout);
              window.removeEventListener("message", handler);
              resolve({
                success: false,
                error: event.data.error || "Failed to add to cart",
              });
            }
          };
          window.addEventListener("message", handler);

          // Send the add-to-cart message to Shopify parent
          window.parent.postMessage(
            {
              type: "addToCart",
              variantId: shopifyProduct.variantId,
              quantity: 1,
              properties: customizationProperties,
              redirectToCart: false,
            },
            "*",
          );
        });

        setIsAddingToCart(false);
        if (cartResult.success) {
          toast.success("Added to cart! You can continue shopping.");
        } else {
          toast.error(cartResult.error || "Failed to add to cart");
        }
        return;
      } catch (error) {
        console.error("Failed to send message to Shopify parent:", error);
        setIsAddingToCart(false);
        toast.error("Failed to communicate with store — please try again");
        return;
        // Fall through to regular cart handling
      }
    }

    // ==========================================
    // STANDALONE MODE OR FALLBACK - USE LOCAL CART SYSTEM
    // ==========================================
    const result = await addToCart({
      productId: shopifyProduct.productId || "custom-product-001",
      variantId: shopifyProduct.variantId || "custom-variant-001",
      quantity: 1,
      title: shopifyProduct.title || "Custom 3D Model",
      modelCategory: currentCategory,
      modelName: modelUrl,
      basePrice: basePrice,
      currency: getCurrencyData(locale).code,
      customization: {
        modelUrl,
        category: currentCategory,
        color: customization.color,
        material: customization.material as any,
        roughness: customization.roughness,
        metalness: customization.metalness,
        // Convert layers to 'decals' format for shopify storage (re-using structure loosely)
        decals: layers.map((l) => ({
          type: l.type,
          content: l.content,
          position: [l.x, l.y, 0], // Store 2D pos in position
          rotation: [0, 0, l.rotation],
          scale: [l.scale, l.scale, 1],
          color: l.color,
          font: l.fontFamily,
        })),
        meshColorOverrides,
        // meshColors required by interface, map overrides to it
        meshColors: meshColorOverrides,
        labelFinish: customization.labelFinish,
        totalPrice: basePrice,
        currency: getCurrencyData(locale).code,
        exports: {
          imageUrl: canvasImageUrl || textureDataUrl, // Use 3D canvas image first, fallback to texture
          timestamp: Date.now(),
        },
      },
    });

    setIsAddingToCart(false);

    if (result.success) {
      toast.success("Added to cart!");
    } else {
      toast.error(result.error || "Failed to add to cart");
    }
  };

  // UI Rendering helpers

  const loadImage = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });

  const composeTextureWithEdges = async (
    base: HTMLCanvasElement,
    edgesUrl?: string | null,
  ) => {
    if (!edgesUrl) return base;

    const out = document.createElement("canvas");
    out.width = base.width;
    out.height = base.height;
    const ctx = out.getContext("2d");
    if (!ctx) return base;

    ctx.drawImage(base, 0, 0);
    try {
      const img = await loadImage(edgesUrl);
      ctx.drawImage(img, 0, 0, out.width, out.height);
    } catch {
      return base;
    }
    return out;
  };

  const handleExportImage = async () => {
    const canvas = getMainViewerCanvas();
    if (!canvas) {
      toast.error("Could not find the 3D canvas to export.");
      return;
    }

    toast.loading("Preparing export…", { id: "img-export" });

    const nextFrame = () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    // Clear selection for clean export
    const prevSelected = selectedLayerId;
    setSelectedLayerId(null);

    // Temporarily swap in a dieline version of the label texture for exports
    const prevTexture = textureCanvas;
    const dielineTexture = prevTexture
      ? await (dielineEdgesUrl
          ? composeTextureWithEdges(prevTexture, dielineEdgesUrl)
          : applyDielineOverlay(prevTexture, uvBounds, undefined, {
              modelSize: modelDims,
              targetSize: targetDims?.size ?? null,
            }))
      : null;
    if (dielineTexture) setTextureCanvas(dielineTexture);

    // Allow React + R3F a couple frames to render updates
    await nextFrame();
    await nextFrame();
    await nextFrame();

    const mimeType =
      exportFormat === "jpg"
        ? "image/jpeg"
        : exportFormat === "webp"
          ? "image/webp"
          : "image/png";
    const quality = exportFormat === "png" ? undefined : 0.95;

    // Map resolution setting to target pixel width
    const resMap: Record<string, number> = {
      "1k": 1024,
      "2k": 2048,
      "4k": 4096,
    };
    const targetWidth = resMap[exportResolution] || 4096;

    try {
      // Up-scale to target resolution via offscreen canvas
      const offscreen = document.createElement("canvas");
      const aspect = canvas.height / canvas.width;
      offscreen.width = targetWidth;
      offscreen.height = Math.round(targetWidth * aspect);
      const ctx = offscreen.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(canvas, 0, 0, offscreen.width, offscreen.height);
      }

      const link = document.createElement("a");
      link.download = `custom-design-${exportResolution}-${Date.now()}.${exportFormat}`;
      link.href = (ctx ? offscreen : canvas).toDataURL(mimeType, quality);
      link.click();
      toast.success(`${exportResolution.toUpperCase()} image exported!`, {
        id: "img-export",
      });
    } catch (err) {
      console.error("Image export failed:", err);
      toast.error("Image export failed.", { id: "img-export" });
    }

    // Restore
    if (dielineTexture) setTextureCanvas(prevTexture);
    if (prevSelected) setSelectedLayerId(prevSelected);
  };

  // AI Image Generation Handlers
  const loadSavedAiImages = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = localStorage.getItem("ai_generated_images");
      if (stored) {
        const images = JSON.parse(stored);
        const now = Date.now();
        const valid = images.filter(
          (img: { expiresAt: number }) => img.expiresAt > now,
        );
        if (valid.length !== images.length) {
          localStorage.setItem("ai_generated_images", JSON.stringify(valid));
        }
        setSavedAiImages(valid);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    loadSavedAiImages();
  }, [loadSavedAiImages]);

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;

    setIsAiGenerating(true);
    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt }),
      });

      const data = await res.json();

      if (data.success && data.imageData) {
        setAiGeneratedImage(data.imageData);
        toast.success("Image generated!");
      } else {
        toast.error(data.error || "Failed to generate image");
      }
    } catch (err) {
      console.error("[AI] Error:", err);
      toast.error("Failed to generate image");
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleApplyAiImage = () => {
    if (!aiGeneratedImage) return;
    addImageLayer(aiGeneratedImage);
    toast.success("AI image applied to design!");
  };

  const handleSaveAiImage = () => {
    if (!aiGeneratedImage) return;

    const now = Date.now();
    const newImage = {
      id: `ai-${now}-${Math.random().toString(36).slice(2, 9)}`,
      prompt: aiPrompt,
      imageData: aiGeneratedImage,
      createdAt: now,
      expiresAt: now + 3 * 24 * 60 * 60 * 1000, // 3 days
    };

    const updated = [newImage, ...savedAiImages].slice(0, 20);
    localStorage.setItem("ai_generated_images", JSON.stringify(updated));
    setSavedAiImages(updated);
    toast.success("Image saved! Expires in 3 days.");
  };

  const handleDeleteSavedAiImage = (id: string) => {
    const filtered = savedAiImages.filter((img) => img.id !== id);
    localStorage.setItem("ai_generated_images", JSON.stringify(filtered));
    setSavedAiImages(filtered);
    toast.success("Image deleted");
  };

  const handleDownloadAiImage = (imageData: string, prompt: string) => {
    const link = document.createElement("a");
    link.download = `ai-design-${prompt.slice(0, 20).replace(/\s+/g, "-")}-${Date.now()}.png`;
    link.href = imageData;
    link.click();
    toast.success("Image downloaded!");
  };

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const editorTextureHeight = useMemo(() => {
    const aspect = Math.max(
      1,
      currentDielineDims.width / Math.max(currentDielineDims.height, 1),
    );
    return Math.max(384, Math.round(TEXTURE_SIZE / aspect));
  }, [TEXTURE_SIZE, currentDielineDims.height, currentDielineDims.width]);

  const editorYScale = useMemo(
    () => editorTextureHeight / TEXTURE_SIZE,
    [editorTextureHeight, TEXTURE_SIZE],
  );

  const dielineCanvasScale = useMemo(() => {
    const baseScale = Math.min(
      dielineCanvasRect.width / TEXTURE_SIZE,
      dielineCanvasRect.height / editorTextureHeight,
    );
    return Math.max(0.1, baseScale * dielineZoom);
  }, [
    dielineCanvasRect.height,
    dielineCanvasRect.width,
    editorTextureHeight,
    TEXTURE_SIZE,
    dielineZoom,
  ]);

  const visibleDielineWidth = useMemo(
    () => Math.round(TEXTURE_SIZE * dielineCanvasScale),
    [TEXTURE_SIZE, dielineCanvasScale],
  );

  const visibleDielineHeight = useMemo(
    () => Math.round(editorTextureHeight * dielineCanvasScale),
    [editorTextureHeight, dielineCanvasScale],
  );

  const uploadEditorLayers = useMemo(
    () =>
      layers.map((layer) => ({
        ...layer,
        y: (layer.y ?? 0) * editorYScale,
      })),
    [layers, editorYScale],
  );

  const handleUploadEditorLayerUpdate = useCallback(
    (id: string, updates: Partial<DesignLayer>) => {
      const normalizedUpdates = { ...updates };
      if (typeof normalizedUpdates.y === "number") {
        normalizedUpdates.y = normalizedUpdates.y / editorYScale;
      }
      handleLayerUpdate(id, normalizedUpdates);
    },
    [editorYScale, handleLayerUpdate],
  );

  const selectedEditorLayer = useMemo(
    () => layers.find((layer) => layer.id === selectedLayerId) ?? null,
    [layers, selectedLayerId],
  );

  const withSelectedEditorLayer = useCallback(
    (handler: (layer: DesignLayer) => void) => {
      if (!selectedLayerId) return;
      const layer = layers.find((entry) => entry.id === selectedLayerId);
      if (!layer) return;
      handler(layer);
    },
    [layers, selectedLayerId],
  );

  const nudgeSelectedEditorLayer = useCallback(
    (dx: number, dy: number) => {
      withSelectedEditorLayer((layer) => {
        handleLayerUpdate(layer.id, { x: layer.x + dx, y: layer.y + dy });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const rotateSelectedEditorLayer = useCallback(
    (delta: number) => {
      withSelectedEditorLayer((layer) => {
        const currentRotation = layer.rotation ?? 0;
        handleLayerUpdate(layer.id, {
          rotation: (currentRotation + delta + 360) % 360,
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const scaleSelectedEditorLayer = useCallback(
    (multiplier: number) => {
      withSelectedEditorLayer((layer) => {
        const currentScale = layer.scale ?? 1;
        handleLayerUpdate(layer.id, {
          scale: Math.max(0.2, Math.min(6, currentScale * multiplier)),
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const setSelectedEditorLayerOpacity = useCallback(
    (opacity: number) => {
      withSelectedEditorLayer((layer) => {
        handleLayerUpdate(layer.id, {
          opacity: Math.max(0.15, Math.min(1, opacity)),
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const centerSelectedEditorLayer = useCallback(
    (axis: "x" | "y" | "both") => {
      withSelectedEditorLayer((layer) => {
        handleLayerUpdate(layer.id, {
          x: axis === "x" || axis === "both" ? defaultLayerCenter.x : layer.x,
          y: axis === "y" || axis === "both" ? defaultLayerCenter.y : layer.y,
        });
      });
    },
    [
      defaultLayerCenter.x,
      defaultLayerCenter.y,
      handleLayerUpdate,
      withSelectedEditorLayer,
    ],
  );

  const toggleSelectedEditorLayerLock = useCallback(() => {
    withSelectedEditorLayer((layer) => {
      handleLayerUpdate(layer.id, { locked: !(layer.locked ?? false) });
    });
  }, [handleLayerUpdate, withSelectedEditorLayer]);

  const toggleSelectedEditorLayerVisibility = useCallback(() => {
    withSelectedEditorLayer((layer) => {
      handleLayerUpdate(layer.id, { visible: layer.visible === false });
    });
  }, [handleLayerUpdate, withSelectedEditorLayer]);

  const transformSelectedEditorText = useCallback(
    (mode: "upper" | "lower" | "title") => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        const content = layer.content ?? "";
        if (!content.trim()) return;
        const transformed =
          mode === "upper"
            ? content.toUpperCase()
            : mode === "lower"
              ? content.toLowerCase()
              : content.replace(
                  /\w\S*/g,
                  (word) =>
                    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
                );
        handleLayerUpdate(layer.id, { content: transformed });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const adjustSelectedEditorTextSize = useCallback(
    (delta: number) => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        const currentSize = layer.fontSize ?? 48;
        handleLayerUpdate(layer.id, {
          fontSize: Math.max(10, Math.min(260, currentSize + delta)),
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const setSelectedEditorTextFontFamily = useCallback(
    (fontFamily: string) => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        handleLayerUpdate(layer.id, { fontFamily });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const setSelectedEditorTextColor = useCallback(
    (color: string) => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        handleLayerUpdate(layer.id, { color });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const hasSelectedEditorLayer = Boolean(selectedEditorLayer);
  const selectedEditorLayerIsText = selectedEditorLayer?.type === "text";
  const selectedEditorLayerIsImage = selectedEditorLayer?.type === "image";

  const quickLayerActions: DielineFeatureAction[] = [
    {
      id: "duplicate",
      label: "Duplicate",
      icon: Copy,
      onClick: () => selectedLayerId && duplicateLayer(selectedLayerId),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "delete",
      label: "Delete",
      icon: Trash2,
      onClick: () => selectedLayerId && removeLayer(selectedLayerId),
      disabled: !hasSelectedEditorLayer,
      tone: "danger",
    },
    {
      id: "bring-forward",
      label: "Bring Forward",
      icon: ChevronUp,
      onClick: () => selectedLayerId && moveLayer(selectedLayerId, "up"),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "send-backward",
      label: "Send Backward",
      icon: ChevronDown,
      onClick: () => selectedLayerId && moveLayer(selectedLayerId, "down"),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "center-x",
      label: "Center X",
      icon: Move,
      onClick: () => centerSelectedEditorLayer("x"),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "center-y",
      label: "Center Y",
      icon: Move,
      onClick: () => centerSelectedEditorLayer("y"),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "center-both",
      label: "Center Both",
      icon: Move,
      onClick: () => centerSelectedEditorLayer("both"),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "nudge-left",
      label: "Nudge Left",
      icon: ChevronLeft,
      onClick: () => nudgeSelectedEditorLayer(-12, 0),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "nudge-right",
      label: "Nudge Right",
      icon: ChevronRight,
      onClick: () => nudgeSelectedEditorLayer(12, 0),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "nudge-up",
      label: "Nudge Up",
      icon: ChevronUp,
      onClick: () => nudgeSelectedEditorLayer(0, -8),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "nudge-down",
      label: "Nudge Down",
      icon: ChevronDown,
      onClick: () => nudgeSelectedEditorLayer(0, 8),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "rotate-left",
      label: "Rotate -15°",
      icon: Undo2,
      onClick: () => rotateSelectedEditorLayer(-15),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "rotate-right",
      label: "Rotate +15°",
      icon: RotateCw,
      onClick: () => rotateSelectedEditorLayer(15),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "rotate-quarter",
      label: "Rotate 90°",
      icon: RefreshCw,
      onClick: () => rotateSelectedEditorLayer(90),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "scale-up",
      label: "Scale +10%",
      icon: Plus,
      onClick: () => scaleSelectedEditorLayer(1.1),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "scale-down",
      label: "Scale -10%",
      icon: Minus,
      onClick: () => scaleSelectedEditorLayer(0.9),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "fit-label",
      label: "Fit to Label",
      icon: Box,
      onClick: () => selectedLayerId && fitLayerToUv(selectedLayerId),
      disabled: !selectedEditorLayerIsImage,
    },
    {
      id: "opacity-100",
      label: "Opacity 100%",
      icon: SlidersHorizontal,
      onClick: () => setSelectedEditorLayerOpacity(1),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "opacity-80",
      label: "Opacity 80%",
      icon: SlidersHorizontal,
      onClick: () => setSelectedEditorLayerOpacity(0.8),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "opacity-60",
      label: "Opacity 60%",
      icon: SlidersHorizontal,
      onClick: () => setSelectedEditorLayerOpacity(0.6),
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "lock-toggle",
      label: selectedEditorLayer?.locked ? "Unlock Layer" : "Lock Layer",
      icon: selectedEditorLayer?.locked ? LockOpen : Lock,
      onClick: toggleSelectedEditorLayerLock,
      disabled: !hasSelectedEditorLayer,
    },
    {
      id: "visibility-toggle",
      label:
        selectedEditorLayer?.visible === false ? "Show Layer" : "Hide Layer",
      icon: selectedEditorLayer?.visible === false ? Eye : EyeOff,
      onClick: toggleSelectedEditorLayerVisibility,
      disabled: !hasSelectedEditorLayer,
    },
  ];

  const textFeatureActions: DielineFeatureAction[] = [
    {
      id: "text-upper",
      label: "UPPERCASE",
      icon: Type,
      onClick: () => transformSelectedEditorText("upper"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "text-lower",
      label: "lowercase",
      icon: Type,
      onClick: () => transformSelectedEditorText("lower"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "text-title",
      label: "Title Case",
      icon: Type,
      onClick: () => transformSelectedEditorText("title"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "font-plus",
      label: "Font +2",
      icon: Plus,
      onClick: () => adjustSelectedEditorTextSize(2),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "font-minus",
      label: "Font -2",
      icon: Minus,
      onClick: () => adjustSelectedEditorTextSize(-2),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "font-bold",
      label: "Bold",
      icon: Type,
      onClick: () => setSelectedEditorTextFontFamily("Arial Black, sans-serif"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "font-serif",
      label: "Serif",
      icon: Type,
      onClick: () => setSelectedEditorTextFontFamily("Georgia, serif"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "font-mono",
      label: "Mono",
      icon: Type,
      onClick: () =>
        setSelectedEditorTextFontFamily(
          "SFMono-Regular, Menlo, Monaco, monospace",
        ),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "font-script",
      label: "Script",
      icon: Type,
      onClick: () => setSelectedEditorTextFontFamily("cursive"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "color-black",
      label: "Text Black",
      icon: Palette,
      onClick: () => setSelectedEditorTextColor("#111827"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "color-white",
      label: "Text White",
      icon: Palette,
      onClick: () => setSelectedEditorTextColor("#ffffff"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "color-gold",
      label: "Text Gold",
      icon: Palette,
      onClick: () => setSelectedEditorTextColor("#d4a017"),
      disabled: !selectedEditorLayerIsText,
    },
    {
      id: "color-navy",
      label: "Text Navy",
      icon: Palette,
      onClick: () => setSelectedEditorTextColor("#0f172a"),
      disabled: !selectedEditorLayerIsText,
    },
  ];

  const handleDownloadDielinePreview = () => {
    const url = dielineEdgesUrl || dielinePreviewUrl;
    if (!url) return;
    const link = document.createElement("a");
    link.download = `label-dieline-preview-${Date.now()}.png`;
    link.href = url;
    link.click();
  };

  const handleShare = () => {
    const payload = {
      c: customization,
      l: layers,
      m: modelUrl,
    };
    const encoded = btoa(JSON.stringify(payload));
    const shareUrl = `${window.location.origin}?share=${encoded}`;

    navigator.clipboard.writeText(shareUrl);
    toast.success("Shareable link copied! 🔗", {
      style: { borderRadius: "10px", background: "#333", color: "#fff" },
    });
  };

  // Shopify Product Info Banner Component
  const ShopifyProductBanner = () => {
    if (!shopifyProduct.title && !shopifyProduct.handle) return null;

    return (
      <motion.div
        initial={{ y: -60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{
          type: "spring",
          stiffness: 300,
          damping: 28,
          delay: 0.05,
        }}
        className="relative z-[55] border-b border-emerald-200/60 bg-gradient-to-r from-emerald-50 via-green-50 to-emerald-50 px-2 py-2 shadow-sm sm:px-4 sm:py-2.5"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-2 sm:gap-3">
          {shopifyProduct.image && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{
                type: "spring",
                stiffness: 400,
                damping: 20,
                delay: 0.2,
              }}
            >
              <NextImage
                src={shopifyProduct.image}
                alt={shopifyProduct.title || "Product"}
                width={40}
                height={40}
                unoptimized
                className="h-9 w-9 flex-shrink-0 rounded-xl border border-emerald-200 bg-white object-contain p-0.5 shadow-sm sm:h-11 sm:w-11 sm:p-1"
              />
            </motion.div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-emerald-900 sm:text-sm">
              {shopifyProduct.title || shopifyProduct.handle}
            </p>
            <div className="flex items-center gap-2 text-[10px] text-emerald-700 sm:gap-3 sm:text-xs">
              {shopifyProduct.price && (
                <span className="font-bold text-emerald-800">
                  ${shopifyProduct.price}
                </span>
              )}
              {shopifyProduct.vendor && (
                <span className="hidden text-emerald-600 sm:inline">
                  {shopifyProduct.vendor}
                </span>
              )}
            </div>
          </div>

          {/* Desktop Add to Cart in banner */}
          <motion.button
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              type: "spring",
              stiffness: 400,
              damping: 25,
              delay: 0.3,
            }}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleAddToCart}
            disabled={isAddingToCart}
            className="hidden items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-md transition-colors hover:bg-emerald-800 disabled:opacity-60 sm:flex"
          >
            {isAddingToCart ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShoppingCart className="h-3.5 w-3.5" />
            )}
            Add to Cart
          </motion.button>

          <div className="flex flex-shrink-0 items-center gap-1.5">
            {shopifyProduct.handle && (
              <a
                href={
                  isEmbeddedInShopify
                    ? "#"
                    : `/products/${shopifyProduct.handle}`
                }
                onClick={(e) => {
                  if (isEmbeddedInShopify) {
                    e.preventDefault();
                    window.parent.postMessage({ type: "goBack" }, "*");
                  }
                }}
                className="flex items-center gap-1 rounded-lg border border-emerald-300/70 bg-white/80 px-2 py-1.5 text-[10px] font-medium text-emerald-700 transition-colors hover:bg-emerald-50 sm:gap-2 sm:px-3 sm:text-xs"
              >
                <ChevronLeft className="h-3 w-3" />
                <span className="hidden sm:inline">Back</span>
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  };

  // Floating Add to Cart Button - always visible when coming from Shopify
  const FloatingCartButton = () => {
    if (!shopifyProduct.title && !shopifyProduct.handle) return null;

    return (
      <motion.div
        initial={{ y: 80, opacity: 0, scale: 0.8 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.5 }}
        className="fixed right-3 bottom-20 z-[60] md:right-6 md:bottom-6"
      >
        <motion.button
          onClick={handleAddToCart}
          disabled={isAddingToCart}
          whileHover={{ scale: 1.07, y: -2 }}
          whileTap={{ scale: 0.93 }}
          className="group relative flex items-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-gray-900 via-black to-gray-900 px-5 py-3 text-sm font-bold text-white shadow-2xl shadow-black/40 transition-shadow hover:shadow-black/50 disabled:opacity-60 md:px-6 md:py-3.5 md:text-base"
        >
          {/* Shimmer effect */}
          <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />

          <AnimatePresence mode="wait">
            {isAddingToCart ? (
              <motion.div
                key="spin"
                initial={{ rotate: 0 }}
                animate={{ rotate: 360 }}
                transition={{ duration: 0.6, repeat: Infinity, ease: "linear" }}
              >
                <Loader2 className="h-5 w-5" />
              </motion.div>
            ) : (
              <motion.div
                key="icon"
                initial={{ scale: 0.5 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
              >
                <ShoppingCart className="h-5 w-5" />
              </motion.div>
            )}
          </AnimatePresence>

          <span className="relative hidden sm:inline">
            {isAddingToCart ? "Adding..." : "Add to Cart"}
          </span>
          {shopifyProduct.price && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
              className="relative rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-sm"
            >
              ${shopifyProduct.price}
            </motion.span>
          )}
        </motion.button>
      </motion.div>
    );
  };

  return (
    <>
      {/* Banner removed – cart button kept for Shopify integration */}
      <FloatingCartButton />

      {/* ── Global hidden file inputs (single instance for reliable ref) ── */}
      <input
        id="global-image-upload-main"
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        ref={mainImageInputRef}
        onChange={handleImageUpload}
      />
      <input
        id="global-image-upload-cap"
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        ref={capImageInputRef}
        onChange={handleCapImageUpload}
      />

      <MockupLayout
        activeStep={currentStep.id}
        backgroundSettings={backgroundSettings}
        logoSrc={uiLogoSrc}
        hideChrome={isUploadDielineMode}
        showCart={Boolean(shopifyProduct.title || shopifyProduct.handle)}
        onAddToCart={handleAddToCart}
        isAddingToCart={isAddingToCart}
        cartPrice={shopifyProduct.price}
        onStepChange={(id) => {
          const idx = STEPS.findIndex((s) => s.id === id);
          if (idx !== -1) {
            setStepIndex(idx);
          }
          if (id !== "upload") {
            setIsDielineEditorOpen(false);
          }
        }}
        leftPanel={
          <div className="space-y-4 md:space-y-6">
            <div className="hidden items-center justify-between pb-2 md:flex">
              <h2 className="text-sm font-semibold tracking-tight text-gray-900">
                {currentStep.id === "upload"
                  ? "Upload images"
                  : currentStep.label}
              </h2>
            </div>

            {/* COLOR STEP */}
            {currentStep.id === "color" && (
              <div className="space-y-6">
                <AdvancedColorPicker
                  value={customization.color}
                  onChange={(color) => updateCustomization({ color })}
                />
              </div>
            )}

            {/* MATERIAL STEP */}
            {currentStep.id === "material" && (
              <div className="grid grid-cols-2 gap-2.5">
                {MATERIALS.map((mat) => {
                  const isActive = customization.material === mat.id;
                  // Material-specific swatch styles
                  const swatchStyle: React.CSSProperties = (() => {
                    switch (mat.id) {
                      case "glossy":
                        return {
                          background:
                            "linear-gradient(135deg, #ffffff 0%, #e8e8e8 35%, #ffffff 50%, #d4d4d4 75%, #ffffff 100%)",
                          boxShadow: "inset 0 1px 2px rgba(255,255,255,0.8)",
                        };
                      case "matte":
                        return { background: "#d4d4d4" };
                      case "satin":
                        return {
                          background:
                            "linear-gradient(135deg, #e8e8e8 0%, #d9d9d9 50%, #e4e4e4 100%)",
                        };
                      case "frosted":
                        return {
                          background:
                            "linear-gradient(135deg, #e8ecf0 0%, #d1d8e0 50%, #e4eaf0 100%)",
                          opacity: 0.85,
                        };
                      case "translucent":
                        return {
                          background:
                            "linear-gradient(135deg, rgba(200,220,240,0.4) 0%, rgba(180,200,220,0.3) 50%, rgba(200,220,240,0.4) 100%)",
                          border: "1px solid rgba(200,210,230,0.5)",
                        };
                      case "soft_touch":
                        return { background: "#c8c8c8" };
                      case "hard_plastic":
                        return {
                          background:
                            "linear-gradient(135deg, #f5f5f5 0%, #ddd 40%, #f0f0f0 100%)",
                          boxShadow: "inset 0 1px 3px rgba(255,255,255,0.6)",
                        };
                      case "ceramic":
                        return {
                          background:
                            "linear-gradient(135deg, #fafafa 0%, #e8e4e0 40%, #f5f2ef 100%)",
                          boxShadow: "inset 0 1px 2px rgba(255,255,255,0.9)",
                        };
                      case "rubber":
                        return { background: "#3a3a3a" };
                      default:
                        return {
                          background:
                            "linear-gradient(135deg, #f0f0f0 0%, #e0e0e0 100%)",
                        };
                    }
                  })();
                  return (
                    <button
                      key={mat.id}
                      onClick={() =>
                        updateCustomization({
                          material: mat.id,
                          roughness: mat.roughness,
                          metalness: mat.metalness,
                        })
                      }
                      className={`group relative flex flex-col items-center gap-2.5 rounded-xl border p-3 transition-all duration-200 ${
                        isActive
                          ? "border-gray-900 bg-gray-50 ring-1 ring-gray-900/10"
                          : "border-gray-100 bg-white hover:border-gray-200 hover:shadow-sm"
                      }`}
                    >
                      <div
                        className="h-11 w-11 rounded-full ring-1 ring-black/[0.06]"
                        style={swatchStyle}
                      />
                      <span
                        className={`text-[10px] font-semibold tracking-wide ${
                          isActive
                            ? "text-gray-900"
                            : "text-gray-500 group-hover:text-gray-700"
                        }`}
                      >
                        {mat.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* FINISH STEP */}
            {currentStep.id === "finish" && (
              <div className="space-y-4">
                {/* Compact Selects */}
                {/* Label Finishes */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
                    Label Finishes
                  </h4>
                  <div className="rounded-lg border border-gray-100 bg-white p-2">
                    <div className="grid grid-cols-2 gap-2">
                      {LABEL_FINISH_OPTIONS.map((finish) => (
                        <label
                          key={finish}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={customization.labelFinish.finishes.includes(
                              finish,
                            )}
                            onChange={(e) => {
                              const newFinishes = applyExclusiveFinishSelection(
                                customization.labelFinish.finishes,
                                finish,
                                e.target.checked,
                              );
                              updateCustomization(
                                {
                                  labelFinish: {
                                    ...customization.labelFinish,
                                    finishes: newFinishes,
                                  },
                                },
                                {
                                  activateOverride:
                                    isGlobalMaterialOverrideActive,
                                },
                              );
                            }}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                          />
                          <span className="text-[11px] text-gray-700">
                            {finish}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Extra Finishes */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
                    Extra Finishes
                  </h4>
                  <div className="rounded-lg border border-gray-100 bg-white p-2">
                    <div className="grid grid-cols-2 gap-2">
                      {["3D Raised UV", "Spot Foil"].map((finish) => (
                        <label
                          key={finish}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={customization.labelFinish.extraFinishes.includes(
                              finish,
                            )}
                            onChange={(e) => {
                              const newExtras = e.target.checked
                                ? [
                                    ...customization.labelFinish.extraFinishes,
                                    finish,
                                  ]
                                : customization.labelFinish.extraFinishes.filter(
                                    (f) => f !== finish,
                                  );
                              updateCustomization(
                                {
                                  labelFinish: {
                                    ...customization.labelFinish,
                                    extraFinishes: newExtras,
                                  },
                                },
                                {
                                  activateOverride:
                                    isGlobalMaterialOverrideActive,
                                },
                              );
                            }}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                          />
                          <span className="text-[11px] text-gray-700">
                            {finish}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sticker Material */}
                <div className="space-y-2 pb-2">
                  <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
                    Sticker Material
                  </h4>
                  <div className="rounded-lg border border-gray-100 bg-white p-2">
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        "Holographic",
                        "Silver",
                        "White",
                        "Vinyl",
                        "Clear",
                        "Paper",
                        "Matte",
                      ].map((material) => (
                        <label
                          key={material}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={
                              customization.labelFinish.stickerMaterial ===
                              material
                            }
                            onChange={(e) => {
                              // Allow unchecking to clear selection, or behave like radio
                              if (e.target.checked) {
                                updateCustomization(
                                  {
                                    labelFinish: {
                                      ...customization.labelFinish,
                                      stickerMaterial: material,
                                    },
                                  },
                                  {
                                    activateOverride:
                                      isGlobalMaterialOverrideActive,
                                  },
                                );
                              } else {
                                updateCustomization(
                                  {
                                    labelFinish: {
                                      ...customization.labelFinish,
                                      stickerMaterial: "", // Or default?
                                    },
                                  },
                                  {
                                    activateOverride:
                                      isGlobalMaterialOverrideActive,
                                  },
                                );
                              }
                            }}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                          />
                          <span className="text-[11px] text-gray-700">
                            {material}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Summary */}
                <details className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <summary className="cursor-pointer text-[11px] font-semibold tracking-wide text-gray-900 uppercase">
                    Configuration Summary
                  </summary>
                  <div className="mt-2 space-y-2">
                    {customization.labelFinish.finishes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        <span className="text-[9px] font-medium text-gray-500">
                          Label Finishes:
                        </span>
                        {customization.labelFinish.finishes.map((f) => (
                          <span
                            key={f}
                            className="inline-flex items-center rounded-sm bg-gray-200 px-1 py-0.5 text-[9px] font-medium text-gray-700"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                    {customization.labelFinish.extraFinishes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        <span className="text-[9px] font-medium text-gray-600">
                          Text & Image Effects:
                        </span>
                        {customization.labelFinish.extraFinishes.map((f) => (
                          <span
                            key={f}
                            className="inline-flex items-center rounded-sm bg-gray-100 px-1 py-0.5 text-[9px] font-medium text-gray-700"
                          >
                            {f
                              .replace(/_/g, " ")
                              .replace(/\b\w/g, (c) => c.toUpperCase())}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2 border-t border-gray-100 pt-2">
                      <span className="text-[9px] font-medium text-gray-500">
                        Material:
                      </span>
                      <span className="inline-flex items-center rounded-sm bg-green-50 px-1 py-0.5 text-[9px] font-medium text-green-700">
                        {customization.labelFinish.stickerMaterial}
                      </span>
                    </div>
                  </div>
                </details>
              </div>
            )}
            {/* MODELS STEP */}
            {currentStep.id === "models" && (
              <div className="flex h-full flex-col">
                <div className="mb-3">
                  <h3 className="text-sm font-bold">Select Model</h3>
                  <p className="text-muted-foreground text-[10px]">
                    Choose a base model for your design.
                  </p>
                </div>

                <div className="flex h-full flex-col gap-3 overflow-hidden">
                  {/* Category Dropdown */}
                  <div className="px-1">
                    <Select
                      value={modelCategoryFilter}
                      onValueChange={setModelCategoryFilter}
                    >
                      <SelectTrigger className="h-8 w-full text-xs">
                        <SelectValue placeholder="Select Category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectLabel className="text-xs">
                            Categories
                          </SelectLabel>
                          {availableCategoryFilters.map((category) => (
                            <SelectItem
                              key={category}
                              value={category}
                              className="text-xs"
                            >
                              {category}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Models Grid - Full Width */}
                  <div className="flex-1 overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 gap-2 pb-4 sm:grid-cols-3">
                      {displayModels.map((m) => (
                        <button
                          key={m.path}
                          onClick={() => {
                            setModelUrl(m.path);
                            setCurrentCategory(m.categoryName);
                          }}
                          className={`group relative flex flex-col items-center rounded-xl border p-2 transition-all ${
                            modelUrl === m.path
                              ? "border-primary bg-primary/5 ring-primary/20 ring-1"
                              : "border-border/60 hover:border-primary/30 bg-white hover:shadow-sm"
                          }`}
                        >
                          <div
                            className={`mb-1.5 rounded-full p-1.5 transition-colors ${modelUrl === m.path ? "text-primary bg-white shadow-sm" : "bg-muted/50 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"}`}
                          >
                            <Box className="h-3.5 w-3.5" />
                          </div>
                          <span
                            className={`line-clamp-2 text-center text-[8px] leading-tight font-medium ${modelUrl === m.path ? "text-primary" : "text-muted-foreground group-hover:text-foreground"}`}
                          >
                            {m.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* BACKGROUND STEP */}
            {currentStep.id === "background" && (
              <div className="space-y-4">
                <Tabs defaultValue="color" className="w-full">
                  <TabsList className="bg-muted/50 grid w-full grid-cols-3 rounded-xl p-1">
                    <TabsTrigger value="color" className="text-xs">
                      Color
                    </TabsTrigger>
                    <TabsTrigger value="ai" className="text-xs">
                      AI
                    </TabsTrigger>
                    <TabsTrigger value="image" className="text-xs">
                      Image
                    </TabsTrigger>
                  </TabsList>

                  {/* COLOR TAB */}
                  <TabsContent value="color" className="mt-4 space-y-4">
                    <div className="space-y-3">
                      {/* Solid Color Label Removed as it is redundant with picker header */}
                      <AdvancedColorPicker
                        label="Solid Color"
                        value={
                          backgroundSettings.type === "solid"
                            ? backgroundSettings.value
                            : "#ffffff"
                        }
                        onChange={(c) =>
                          setBackgroundSettings({ type: "solid", value: c })
                        }
                      />
                    </div>
                    <div className="space-y-3 pt-2">
                      <Label className="text-xs font-semibold">
                        Preset Gradients
                      </Label>
                      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                        {[
                          "radial-gradient(circle at center, #ffffff 0%, #f3f4f6 100%)",
                          "linear-gradient(to top, #e6b980 0%, #eacda3 100%)",
                          "linear-gradient(120deg, #fdfbfb 0%, #ebedee 100%)",
                          "linear-gradient(to top, #cfd9df 0%, #e2ebf0 100%)",
                          "linear-gradient(120deg, #a1c4fd 0%, #c2e9fb 100%)",
                          "linear-gradient(120deg, #d4fc79 0%, #96e6a1 100%)",
                          "linear-gradient(to top, #30cfd0 0%, #330867 100%)",
                          "linear-gradient(to right, #434343 0%, black 100%)",
                        ].map((grad, i) => (
                          <button
                            key={i}
                            className="aspect-square w-full rounded-full border border-black/5 shadow-sm transition-transform hover:scale-110 hover:shadow-md"
                            style={{ background: grad }}
                            onClick={() =>
                              setBackgroundSettings({
                                type: "gradient",
                                value: grad,
                              })
                            }
                          />
                        ))}
                      </div>
                    </div>
                  </TabsContent>

                  {/* AI TAB */}
                  <TabsContent value="ai" className="mt-4 space-y-4">
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <div className="mb-2 flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-black" />
                        <span className="text-xs font-bold text-black">
                          AI Background
                        </span>
                      </div>
                      <p className="text-muted-foreground text-[10px]">
                        Describe a background texture or environment.
                      </p>
                    </div>
                    <textarea
                      className="border-input placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[80px] w-full resize-none rounded-xl border bg-transparent px-3 py-2 text-xs shadow-sm focus-visible:ring-1 focus-visible:outline-none"
                      placeholder="e.g. Marble counter top with soft lighting..."
                      value={bgAiPrompt}
                      onChange={(e) => setBgAiPrompt(e.target.value)}
                    />
                    <Button
                      className="w-full bg-black text-white hover:bg-gray-800"
                      onClick={handleBgAiGenerate}
                      disabled={isBgAiGenerating || !bgAiPrompt}
                    >
                      {isBgAiGenerating ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Wand2 className="mr-2 h-4 w-4" />
                      )}
                      Generate Background
                    </Button>
                  </TabsContent>

                  {/* IMAGE TAB */}
                  <TabsContent value="image" className="mt-4 space-y-4">
                    <div className="group relative overflow-hidden rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 p-8 text-center transition-all hover:border-black hover:bg-gray-100">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleBgImageUpload}
                        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      />
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-full bg-white p-3 shadow-sm ring-1 ring-gray-100">
                          <ImageIcon className="h-6 w-6 text-black" />
                        </div>
                        <p className="text-sm font-semibold text-gray-900">
                          Upload Background
                        </p>
                      </div>
                    </div>
                    {backgroundSettings.type === "image" && (
                      <div className="relative mt-2 aspect-video overflow-hidden rounded-lg border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={backgroundSettings.value}
                          className="h-full w-full object-cover"
                          alt="bg preview"
                        />
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </div>
            )}

            {/* AI DESIGN STEP */}
            {currentStep.id === "ai_design" && (
              <div className="space-y-4">
                {/* AI Header */}
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <div className="rounded-md bg-black p-1 text-white">
                      <Sparkles className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-xs font-bold text-black">
                      AI Design Studio
                    </span>
                  </div>
                  <p className="text-muted-foreground text-[10px] leading-relaxed">
                    Generate unique textures and patterns powered by Gemini.
                    Describe what you want to see.
                  </p>
                </div>

                {/* Prompt Input */}
                <div className="space-y-2">
                  <Label className="text-xs font-medium">Prompt</Label>
                  <textarea
                    className="border-input placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[80px] w-full resize-none rounded-xl border bg-transparent px-3 py-2 text-xs shadow-sm focus-visible:ring-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    placeholder="e.g. A futuristic geometric pattern with neon blue lines on a dark matte background..."
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                  />
                </div>

                {/* Generate Button */}
                <Button
                  className="w-full bg-black text-white shadow-lg shadow-gray-200 hover:bg-gray-800"
                  onClick={handleAiGenerate}
                  disabled={isAiGenerating || !aiPrompt}
                >
                  {isAiGenerating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Wand2 className="mr-2 h-4 w-4" />
                      Generate with Gemini
                    </>
                  )}
                </Button>

                {/* Generated Image Preview */}
                {aiGeneratedImage && (
                  <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-700">
                        Generated Image
                      </span>
                      <button
                        onClick={() => setAiGeneratedImage(null)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="aspect-square overflow-hidden rounded-lg border border-gray-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={aiGeneratedImage}
                        alt="AI Generated"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        onClick={handleApplyAiImage}
                        className="h-8 bg-black text-xs text-white hover:bg-gray-900"
                      >
                        <Sparkles className="mr-1.5 h-3 w-3" />
                        Apply
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleSaveAiImage}
                        className="h-8 text-xs"
                      >
                        <Plus className="mr-1.5 h-3 w-3" />
                        Save
                      </Button>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleDownloadAiImage(aiGeneratedImage, aiPrompt)
                      }
                      className="h-8 w-full text-xs"
                    >
                      <Download className="mr-1.5 h-3 w-3" />
                      Download PNG
                    </Button>
                  </div>
                )}

                {/* Saved Images Gallery */}
                {savedAiImages.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-gray-700">
                        Saved Designs ({savedAiImages.length})
                      </h4>
                      <span className="text-[10px] text-gray-400">
                        Auto-expires in 3 days
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {savedAiImages.map((img) => (
                        <div
                          key={img.id}
                          className="group relative overflow-hidden rounded-lg border border-gray-100 bg-white"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.imageData}
                            alt={img.prompt}
                            className="aspect-square w-full object-cover"
                          />
                          <div className="absolute inset-0 flex items-center justify-center gap-1 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                            <button
                              onClick={() => {
                                setAiGeneratedImage(img.imageData);
                                setAiPrompt(img.prompt);
                              }}
                              className="rounded-full bg-white p-1.5 text-gray-700 hover:bg-gray-100"
                              title="Use this image"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                handleDownloadAiImage(img.imageData, img.prompt)
                              }
                              className="rounded-full bg-white p-1.5 text-gray-700 hover:bg-gray-100"
                              title="Download"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(img.id)}
                              className="rounded-full bg-white p-1.5 text-red-500 hover:bg-red-50"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                            <p className="truncate text-[10px] text-white">
                              {img.prompt}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Delete Confirmation Dialog */}
                {deleteConfirmId && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
                      <h3 className="mb-2 text-sm font-semibold text-gray-900">
                        Delete Image?
                      </h3>
                      <p className="mb-4 text-xs text-gray-500">
                        This action cannot be undone. The saved image will be
                        permanently removed.
                      </p>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDeleteConfirmId(null)}
                          className="flex-1"
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            handleDeleteSavedAiImage(deleteConfirmId);
                            setDeleteConfirmId(null);
                          }}
                          className="flex-1 bg-red-600 text-white hover:bg-red-700"
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* UPLOAD STEP */}
            {currentStep.id === "upload" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-semibold text-slate-700">
                      Placement Target
                    </Label>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {layerPlacementMode === "ask"
                        ? "Ask each time"
                        : layerPlacementMode === "main"
                          ? "Main Label"
                          : "Top Cap"}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "ask", label: "Ask" },
                        { id: "main", label: "Main" },
                        { id: "cap", label: "Top" },
                      ] as const
                    ).map((option) => (
                      <Button
                        key={option.id}
                        type="button"
                        size="sm"
                        variant={
                          layerPlacementMode === option.id
                            ? "secondary"
                            : "outline"
                        }
                        className="h-8 text-xs"
                        disabled={option.id === "cap" && !hasCap}
                        onClick={() => setLayerPlacementMode(option.id)}
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>
                  {!hasCap && (
                    <p className="mt-1 text-[10px] text-slate-500">
                      Top cap not detected for this model.
                    </p>
                  )}
                </div>

                {/* Cap Rotation Control */}
                {hasCap && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] font-semibold text-slate-700">
                        Cap Open / Rotation
                      </Label>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {capRotationAngle}°
                      </span>
                    </div>
                    <div className="mt-2">
                      <Slider
                        value={[capRotationAngle]}
                        min={0}
                        max={120}
                        step={1}
                        onValueChange={([val]) => setCapRotationAngle(val)}
                      />
                    </div>
                    <div className="mt-1.5 flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 flex-1 text-[10px]"
                        onClick={() => setCapRotationAngle(0)}
                      >
                        Closed
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 flex-1 text-[10px]"
                        onClick={() => setCapRotationAngle(45)}
                      >
                        Half Open
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 flex-1 text-[10px]"
                        onClick={() => setCapRotationAngle(90)}
                      >
                        Full Open
                      </Button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddImageRequest}
                  className="group relative w-full overflow-hidden rounded-xl border border-dashed border-slate-300/80 bg-white p-8 text-center transition-all hover:border-slate-400 hover:bg-slate-50"
                >
                  <div className="flex flex-col items-center gap-2">
                    <div className="rounded-full bg-slate-100 p-3 text-slate-700 shadow-sm transition-transform group-hover:scale-110">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                    <div className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors group-hover:bg-slate-800">
                      <span className="inline-flex items-center gap-2">
                        <Upload className="h-4 w-4" />
                        Upload
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-slate-700">
                        1020 x 265 px
                      </p>
                    </div>
                  </div>
                </button>

                {/* Open 2D Dieline Editor */}
                <Button
                  variant={isDielineEditorOpen ? "default" : "outline"}
                  onClick={() => {
                    setEditorSidebarTab("uploads");
                    setIsDielineEditorOpen((prev) => !prev);
                  }}
                  className={`h-10 w-full text-xs font-semibold ${isDielineEditorOpen ? "bg-slate-900 text-white hover:bg-slate-800" : ""}`}
                >
                  <PencilLine className="mr-2 h-4 w-4" />
                  {isDielineEditorOpen
                    ? "Close Upload & Design"
                    : "Open Upload & Design"}
                </Button>

                {/* Dieline Info */}
                <div className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-blue-700">
                      Canvas Size
                    </span>
                    <span className="text-[10px] font-bold text-blue-900">
                      {currentDielineDims.width}mm × {currentDielineDims.height}
                      mm
                    </span>
                  </div>
                  <p className="mt-0.5 text-[9px] text-blue-600">
                    {currentDielineDims.label} label dieline
                  </p>
                </div>

                {/* Upload Actions */}
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    onClick={handleAddTextRequest}
                    className="h-10 text-xs font-semibold"
                  >
                    <Type className="mr-2 h-4 w-4" />
                    Add Text
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setLayers([])}
                    className="h-10 text-xs font-semibold text-red-500 hover:bg-red-50 hover:text-red-600"
                    disabled={layers.length === 0}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Clear All
                  </Button>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold tracking-wider text-gray-400 uppercase">
                    Layers
                  </h3>
                  {layers.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
                      No layers added yet
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {layers.map((layer, i) => (
                        <div
                          key={layer.id}
                          className={`group flex items-center gap-2 rounded-lg border p-2 text-sm shadow-sm transition-colors ${
                            selectedLayerId === layer.id
                              ? "border-gray-300 bg-gray-50"
                              : "border-gray-100 bg-white hover:border-gray-200"
                          }`}
                          onClick={() =>
                            !layer.locked && setSelectedLayerId(layer.id)
                          }
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-gray-100 text-xs">
                            {layer.type === "image" && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={layer.content}
                                alt="Layer preview"
                                className="h-full w-full object-cover"
                              />
                            )}
                            {layer.type === "text" && "Aa"}
                          </div>

                          {/* Layer Name / Content */}
                          <div className="min-w-0 flex-1">
                            {selectedLayerId === layer.id ? (
                              <input
                                type="text"
                                value={layer.name || layer.id}
                                onChange={(e) =>
                                  handleLayerUpdate(layer.id, {
                                    name: e.target.value,
                                  })
                                }
                                onClick={(e) => e.stopPropagation()}
                                className="w-full rounded border-none bg-transparent p-0 text-xs font-medium focus:ring-0"
                                placeholder="Layer Name"
                              />
                            ) : (
                              <span
                                className={`block truncate text-xs font-medium ${
                                  layer.visible === false ? "opacity-50" : ""
                                }`}
                              >
                                {layer.name ||
                                  (layer.type === "text"
                                    ? layer.content
                                    : `Image ${i + 1}`)}
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            {/* Lock Toggle */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleLayerUpdate(layer.id, {
                                  locked: !layer.locked,
                                });
                              }}
                              className={`p-1 transition-colors ${
                                layer.locked
                                  ? "text-orange-500"
                                  : "text-gray-300 hover:text-gray-500"
                              }`}
                              title={layer.locked ? "Unlock" : "Lock"}
                            >
                              {layer.locked ? (
                                <Lock className="h-3 w-3" />
                              ) : (
                                <LockOpen className="h-3 w-3" />
                              )}
                            </button>

                            {/* Toggle Visibility */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleLayerVisibility(layer.id);
                              }}
                              className="p-1 text-gray-400 hover:text-blue-500"
                              title={layer.visible === false ? "Show" : "Hide"}
                            >
                              {layer.visible === false ? (
                                <EyeOff className="h-3 w-3" />
                              ) : (
                                <Eye className="h-3 w-3" />
                              )}
                            </button>

                            {/* Move Up */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayer(layer.id, "up");
                              }}
                              className="p-1 text-gray-400 hover:text-blue-500"
                              disabled={i === 0}
                              title="Move Up"
                            >
                              <ChevronUp className="h-3 w-3" />
                            </button>

                            {/* Move Down */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayer(layer.id, "down");
                              }}
                              className="p-1 text-gray-400 hover:text-blue-500"
                              disabled={i === layers.length - 1}
                              title="Move Down"
                            >
                              <ChevronDown className="h-3 w-3" />
                            </button>

                            {/* Duplicate */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateLayer(layer.id);
                              }}
                              className="p-1 text-gray-400 hover:text-blue-500"
                              title="Duplicate"
                            >
                              <Copy className="h-3 w-3" />
                            </button>

                            {/* Delete */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeLayer(layer.id);
                              }}
                              className="ml-0.5 p-1 text-gray-400 hover:text-red-500"
                              title="Remove"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {hasCap && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold tracking-wider text-gray-400 uppercase">
                      Top Cap Layers
                    </h3>
                    {capLayers.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
                        No top cap layers yet
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {capLayers.map((layer, i) => (
                          <div
                            key={layer.id}
                            className={`group flex items-center gap-2 rounded-lg border p-2 text-sm shadow-sm transition-colors ${
                              selectedCapLayerId === layer.id
                                ? "border-indigo-300 bg-indigo-50"
                                : "border-gray-100 bg-white hover:border-gray-200"
                            }`}
                            onClick={() =>
                              !layer.locked && setSelectedCapLayerId(layer.id)
                            }
                          >
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-indigo-50 text-xs text-indigo-700">
                              {layer.type === "image" && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={layer.content}
                                  alt="Cap layer preview"
                                  className="h-full w-full object-cover"
                                />
                              )}
                              {layer.type === "text" && "Aa"}
                            </div>

                            <div className="min-w-0 flex-1">
                              <span
                                className={`block truncate text-xs font-medium ${
                                  layer.visible === false ? "opacity-50" : ""
                                }`}
                              >
                                {layer.name ||
                                  (layer.type === "text"
                                    ? layer.content
                                    : `Cap Image ${i + 1}`)}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateCapLayer(layer.id, {
                                    locked: !layer.locked,
                                  });
                                }}
                                className={`p-1 transition-colors ${
                                  layer.locked
                                    ? "text-orange-500"
                                    : "text-gray-300 hover:text-gray-500"
                                }`}
                                title={layer.locked ? "Unlock" : "Lock"}
                              >
                                {layer.locked ? (
                                  <Lock className="h-3 w-3" />
                                ) : (
                                  <LockOpen className="h-3 w-3" />
                                )}
                              </button>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateCapLayer(layer.id, {
                                    visible: layer.visible === false,
                                  });
                                }}
                                className="p-1 text-gray-400 hover:text-blue-500"
                                title={
                                  layer.visible === false ? "Show" : "Hide"
                                }
                              >
                                {layer.visible === false ? (
                                  <EyeOff className="h-3 w-3" />
                                ) : (
                                  <Eye className="h-3 w-3" />
                                )}
                              </button>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const dupe = {
                                    ...layer,
                                    id: crypto.randomUUID(),
                                    x: layer.x + 20,
                                    y: layer.y + 20,
                                  };
                                  setCapLayers((prev) => [...prev, dupe]);
                                  setSelectedCapLayerId(dupe.id);
                                }}
                                className="p-1 text-gray-400 hover:text-blue-500"
                                title="Duplicate"
                              >
                                <Copy className="h-3 w-3" />
                              </button>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeCapLayer(layer.id);
                                }}
                                className="ml-0.5 p-1 text-gray-400 hover:text-red-500"
                                title="Remove"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Layer Properties Panel */}
                {selectedLayerId &&
                  layers.find((l) => l.id === selectedLayerId) && (
                    <div className="border-border bg-secondary/10 mt-4 space-y-4 rounded-xl border p-4 shadow-sm">
                      <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                        <h3 className="flex items-center gap-2 text-sm font-semibold">
                          <SlidersHorizontal className="text-primary h-4 w-4" />
                          Layer Properties
                        </h3>
                        <button
                          onClick={() => setSelectedLayerId(null)}
                          className="text-muted-foreground hover:text-foreground p-1"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      {(() => {
                        const layer = layers.find(
                          (l) => l.id === selectedLayerId,
                        )!;
                        return (
                          <div className="space-y-4">
                            {/* Common Transform Controls */}
                            <div className="space-y-3">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <Label className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                                    Opacity (
                                    {Math.round((layer.opacity ?? 1) * 100)}%)
                                  </Label>
                                  <button
                                    onClick={() =>
                                      handleLayerUpdate(layer.id, {
                                        opacity: 1,
                                      })
                                    }
                                    className="text-primary text-[10px] font-medium hover:underline"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <Slider
                                  value={[layer.opacity ?? 1]}
                                  min={0}
                                  max={1}
                                  step={0.01}
                                  onValueChange={([val]) =>
                                    handleLayerUpdate(layer.id, {
                                      opacity: val,
                                    })
                                  }
                                />
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <Label className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                                    Scale ({layer.scale?.toFixed(2)}x)
                                  </Label>
                                  <button
                                    onClick={() =>
                                      handleLayerUpdate(layer.id, { scale: 1 })
                                    }
                                    className="text-primary text-[10px] font-medium hover:underline"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <Slider
                                  value={[layer.scale || 1]}
                                  min={0.1}
                                  max={5}
                                  step={0.01}
                                  onValueChange={([val]) =>
                                    handleLayerUpdate(layer.id, { scale: val })
                                  }
                                />
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <Label className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                                    Rotation ({layer.rotation || 0}°)
                                  </Label>
                                  <button
                                    onClick={() =>
                                      handleLayerUpdate(layer.id, {
                                        rotation: 0,
                                      })
                                    }
                                    className="text-primary text-[10px] font-medium hover:underline"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <Slider
                                  value={[layer.rotation || 0]}
                                  min={0}
                                  max={360}
                                  step={1}
                                  onValueChange={([val]) =>
                                    handleLayerUpdate(layer.id, {
                                      rotation: val,
                                    })
                                  }
                                />
                              </div>
                            </div>

                            {/* Text Specific Controls */}
                            {layer.type === "text" && (
                              <div className="space-y-3 border-t border-gray-100 pt-3">
                                <div className="space-y-1.5">
                                  <Label className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                                    Text Content
                                  </Label>
                                  <Input
                                    value={layer.content}
                                    onChange={(e) =>
                                      handleLayerUpdate(layer.id, {
                                        content: e.target.value,
                                      })
                                    }
                                    className="h-8 text-xs"
                                  />
                                </div>

                                <div className="space-y-1.5">
                                  <Label className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                                    Font Size ({layer.fontSize || 24}px)
                                  </Label>
                                  <Slider
                                    value={[layer.fontSize || 24]}
                                    min={8}
                                    max={120}
                                    step={1}
                                    onValueChange={([val]) =>
                                      handleLayerUpdate(layer.id, {
                                        fontSize: val,
                                      })
                                    }
                                  />
                                </div>

                                <div className="space-y-1.5">
                                  <Label className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                                    Font Family
                                  </Label>
                                  <Select
                                    value={
                                      layer.fontFamily || "Poppins, sans-serif"
                                    }
                                    onValueChange={(val) =>
                                      handleLayerUpdate(layer.id, {
                                        fontFamily: val,
                                      })
                                    }
                                  >
                                    <SelectTrigger className="h-8 w-full text-xs">
                                      <SelectValue placeholder="Select Font" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectGroup>
                                        {FONT_FAMILIES.map((font) => (
                                          <SelectItem
                                            key={font}
                                            value={font}
                                            style={{ fontFamily: font }}
                                          >
                                            {font.split(",")[0]}
                                          </SelectItem>
                                        ))}
                                      </SelectGroup>
                                    </SelectContent>
                                  </Select>
                                </div>

                                <div className="space-y-1.5">
                                  <Label className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                                    Text Color
                                  </Label>
                                  <AdvancedColorPicker
                                    value={layer.color || "#000000"}
                                    onChange={(c) =>
                                      handleLayerUpdate(layer.id, { color: c })
                                    }
                                  />
                                </div>
                              </div>
                            )}

                            {/* Fit to Model action */}
                            <div className="border-t border-gray-100 pt-3">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 w-full text-[10px] font-semibold tracking-wider uppercase"
                                onClick={() => fitLayerToUv(layer.id)}
                              >
                                <Move className="mr-2 h-3 w-3" />
                                Center on Model
                              </Button>
                            </div>

                            {/* Layer Order & Actions */}
                            <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => moveLayer(layer.id, "up")}
                                  title="Move Up"
                                >
                                  <ChevronUp className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => moveLayer(layer.id, "down")}
                                  title="Move Down"
                                >
                                  <ChevronDown className="h-4 w-4" />
                                </Button>
                              </div>

                              <div className="flex items-center gap-1">
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => duplicateLayer(layer.id)}
                                  title="Duplicate"
                                >
                                  <Copy className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8 text-red-500 hover:bg-red-50 hover:text-red-600"
                                  onClick={() => removeLayer(layer.id)}
                                  title="Delete"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                {hasCap &&
                  selectedCapLayerId &&
                  capLayers.find((l) => l.id === selectedCapLayerId) && (
                    <div className="border-border mt-4 space-y-4 rounded-xl border bg-indigo-50/40 p-4 shadow-sm">
                      <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-indigo-900">
                          <SlidersHorizontal className="h-4 w-4" />
                          Top Cap Properties
                        </h3>
                        <button
                          onClick={() => setSelectedCapLayerId(null)}
                          className="text-muted-foreground hover:text-foreground p-1"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      {(() => {
                        const layer = capLayers.find(
                          (l) => l.id === selectedCapLayerId,
                        )!;
                        return (
                          <div className="space-y-4">
                            <div className="space-y-3">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <Label className="text-[10px] font-semibold tracking-wider text-indigo-700 uppercase">
                                    Opacity (
                                    {Math.round((layer.opacity ?? 1) * 100)}%)
                                  </Label>
                                  <button
                                    onClick={() =>
                                      updateCapLayer(layer.id, { opacity: 1 })
                                    }
                                    className="text-[10px] font-medium text-indigo-600 hover:underline"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <Slider
                                  value={[layer.opacity ?? 1]}
                                  min={0}
                                  max={1}
                                  step={0.01}
                                  onValueChange={([val]) =>
                                    updateCapLayer(layer.id, { opacity: val })
                                  }
                                />
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <Label className="text-[10px] font-semibold tracking-wider text-indigo-700 uppercase">
                                    Scale ({layer.scale?.toFixed(2)}x)
                                  </Label>
                                  <button
                                    onClick={() =>
                                      updateCapLayer(layer.id, { scale: 1 })
                                    }
                                    className="text-[10px] font-medium text-indigo-600 hover:underline"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <Slider
                                  value={[layer.scale || 1]}
                                  min={0.1}
                                  max={5}
                                  step={0.01}
                                  onValueChange={([val]) =>
                                    updateCapLayer(layer.id, { scale: val })
                                  }
                                />
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <Label className="text-[10px] font-semibold tracking-wider text-indigo-700 uppercase">
                                    Rotation ({layer.rotation || 0}°)
                                  </Label>
                                  <button
                                    onClick={() =>
                                      updateCapLayer(layer.id, { rotation: 0 })
                                    }
                                    className="text-[10px] font-medium text-indigo-600 hover:underline"
                                  >
                                    Reset
                                  </button>
                                </div>
                                <Slider
                                  value={[layer.rotation || 0]}
                                  min={0}
                                  max={360}
                                  step={1}
                                  onValueChange={([val]) =>
                                    updateCapLayer(layer.id, { rotation: val })
                                  }
                                />
                              </div>
                            </div>

                            {layer.type === "text" && (
                              <div className="space-y-3 border-t border-indigo-100 pt-3">
                                <div className="space-y-1.5">
                                  <Label className="text-[10px] font-semibold tracking-wider text-indigo-700 uppercase">
                                    Text Content
                                  </Label>
                                  <Input
                                    value={layer.content}
                                    onChange={(e) =>
                                      updateCapLayer(layer.id, {
                                        content: e.target.value,
                                      })
                                    }
                                    className="h-8 text-xs"
                                  />
                                </div>

                                <div className="space-y-1.5">
                                  <Label className="text-[10px] font-semibold tracking-wider text-indigo-700 uppercase">
                                    Font Size ({layer.fontSize || 24}px)
                                  </Label>
                                  <Slider
                                    value={[layer.fontSize || 24]}
                                    min={8}
                                    max={120}
                                    step={1}
                                    onValueChange={([val]) =>
                                      updateCapLayer(layer.id, {
                                        fontSize: val,
                                      })
                                    }
                                  />
                                </div>

                                <div className="space-y-1.5">
                                  <Label className="text-[10px] font-semibold tracking-wider text-indigo-700 uppercase">
                                    Text Color
                                  </Label>
                                  <AdvancedColorPicker
                                    value={layer.color || "#000000"}
                                    onChange={(c) =>
                                      updateCapLayer(layer.id, { color: c })
                                    }
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
              </div>
            )}

            {/* EXPORT STEP */}
            {currentStep.id === "export" && (
              <div className="space-y-4">
                {/* Recording indicator */}
                {isRecording && (
                  <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                    <span className="text-xs font-semibold text-red-700">
                      Recording in progress…
                    </span>
                  </div>
                )}

                {/* ── Image Export ── */}
                <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
                    <ImageIcon className="h-4 w-4 text-gray-700" />
                    <span className="text-xs font-semibold text-gray-900">
                      Static Image
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-medium text-gray-500">
                        Format
                      </label>
                      <Select
                        value={exportFormat}
                        onValueChange={(v) =>
                          setExportFormat(v as "png" | "jpg" | "webp")
                        }
                      >
                        <SelectTrigger className="h-8 w-full text-xs">
                          <SelectValue placeholder="Format" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="png">PNG (Lossless)</SelectItem>
                          <SelectItem value="jpg">JPG (Small)</SelectItem>
                          <SelectItem value="webp">WebP (Modern)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-medium text-gray-500">
                        Resolution
                      </label>
                      <Select
                        value={exportResolution}
                        onValueChange={(v) =>
                          setExportResolution(v as "1k" | "2k" | "4k")
                        }
                      >
                        <SelectTrigger className="h-8 w-full text-xs">
                          <SelectValue placeholder="Resolution" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1k">1K (1024px)</SelectItem>
                          <SelectItem value="2k">2K (2048px)</SelectItem>
                          <SelectItem value="4k">4K (4096px)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <Button
                    onClick={handleExportImage}
                    disabled={isRecording}
                    className="w-full rounded-lg bg-gray-900 text-xs font-medium text-white hover:bg-gray-800"
                  >
                    <Download className="mr-2 h-3.5 w-3.5" />
                    Download Image
                  </Button>
                </div>

                {/* ── Video / Animations ── */}
                <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                    <div className="flex items-center gap-2">
                      <Video className="h-4 w-4 text-gray-700" />
                      <span className="text-xs font-semibold text-gray-900">
                        Animations
                      </span>
                    </div>
                    <div className="w-[90px]">
                      <Select
                        value={videoFormat}
                        onValueChange={(v) =>
                          setVideoFormat(v as "webm" | "mp4" | "gif")
                        }
                      >
                        <SelectTrigger className="h-7 px-2 text-[10px]">
                          <SelectValue placeholder="Format" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="webm">WebM</SelectItem>
                          <SelectItem value="mp4">MP4</SelectItem>
                          <SelectItem value="gif">GIF</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1">
                    {VIDEO_PRESETS.map((preset) => (
                      <div
                        key={preset.id}
                        className="group flex items-center justify-between rounded-lg border border-transparent bg-gray-50 px-3 py-2 transition-all hover:border-gray-200 hover:bg-gray-100 hover:shadow-sm"
                      >
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handlePreviewVideo(preset.id)}
                            disabled={isRecording}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-gray-400 shadow-sm transition-all hover:scale-110 hover:bg-gray-900 hover:text-white disabled:opacity-40 disabled:hover:scale-100 disabled:hover:bg-white disabled:hover:text-gray-400"
                            title="Preview animation"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                          </button>
                          <div>
                            <p className="text-xs font-medium text-gray-700 group-hover:text-gray-900">
                              {preset.name}
                            </p>
                            <p className="text-[10px] text-gray-400">
                              {preset.duration}s
                            </p>
                          </div>
                        </div>

                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 rounded-full p-0 text-gray-400 hover:bg-white hover:text-gray-700 hover:shadow-sm disabled:opacity-40"
                          onClick={() => handleExportVideo(preset.id)}
                          disabled={isRecording}
                          title={`Download as ${videoFormat.toUpperCase()}`}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* ── Add to Cart ── */}
                <Button
                  onClick={handleAddToCart}
                  disabled={isAddingToCart || isRecording}
                  className="h-12 w-full rounded-xl bg-black text-sm font-semibold text-white shadow-lg shadow-gray-200 transition-all hover:scale-[1.02] hover:bg-gray-900"
                >
                  {isAddingToCart ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <ShoppingCart className="mr-2 h-4 w-4" />
                  )}
                  Add to Cart
                </Button>

                {/* ── Dieline Preview ── */}
                <button
                  type="button"
                  onClick={() => setIsDielinePreviewOpen(!isDielinePreviewOpen)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 transition-all ${isDielinePreviewOpen ? "border-gray-300 bg-gray-50 ring-1 ring-gray-200" : "border-gray-200 bg-white hover:bg-gray-50"}`}
                >
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${isDielinePreviewOpen ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500"}`}
                  >
                    <Layers className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 text-left">
                    <p className="text-xs font-semibold text-gray-800">
                      Dieline Preview
                    </p>
                    <p className="truncate text-[10px] text-gray-400">
                      View trim / bleed lines
                    </p>
                  </div>
                  <ChevronRight
                    className={`h-4 w-4 text-gray-400 transition-transform ${isDielinePreviewOpen ? "rotate-90" : ""}`}
                  />
                </button>

                {isDielinePreviewOpen && (
                  <div className="mt-1 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                        Preview
                      </p>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-medium text-gray-500">
                        {modelDims
                          ? `${modelDims.x.toFixed(1)} × ${modelDims.y.toFixed(1)}`
                          : "—"}
                      </span>
                    </div>

                    <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-gray-200 bg-white">
                      {dielinePreviewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={dielinePreviewUrl}
                          alt="Dieline preview"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                          <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                          <p className="text-[10px] text-gray-400">
                            Generating…
                          </p>
                        </div>
                      )}
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleDownloadDielinePreview}
                      disabled={!dielinePreviewUrl}
                      className="h-8 w-full text-xs"
                    >
                      <Download className="mr-2 h-3 w-3" />
                      Download PNG
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        }
      >
        {/* 2D Dieline Editor — Full-Screen Dialog */}
        {isUploadDielineMode && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 99999,
            }}
            className="flex flex-col bg-[#e8edf3]"
          >
            {/* ─── Top Header Bar ─── */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-4">
              <button
                type="button"
                onClick={() => setIsDielineEditorOpen(false)}
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100"
              >
                <ChevronLeft className="h-4 w-4" />
                Back to 3D
              </button>
              <span className="hidden text-xs font-semibold text-slate-500 sm:block">
                Dieline Editor
              </span>
              <button
                type="button"
                onClick={handleAddImageRequest}
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:hidden"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload
              </button>
              {/* Desktop placeholder for layout balance */}
              <div className="hidden w-[88px] sm:block" />
            </div>
            {/* ─── Body: sidebar + canvas ─── */}
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-1.5 sm:gap-3 sm:p-3 md:flex-row lg:p-4">
              {/* ─── Editor Left Sidebar ─── */}
              <div className="flex h-auto max-h-[48vh] min-h-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_6px_18px_rgba(15,23,42,0.08)] md:h-full md:max-h-full md:w-[clamp(236px,24vw,320px)] md:flex-row">
                {/* Icon rail */}
                <div className="flex w-full shrink-0 flex-row items-center gap-1 border-b border-slate-200 bg-white p-1.5 md:w-[58px] md:flex-col md:items-center md:border-r md:border-b-0 md:p-0 md:pt-2">
                  {[
                    { id: "uploads" as const, icon: Upload, label: "Uploads" },
                    { id: "elements" as const, icon: Type, label: "Elements" },
                    {
                      id: "inspirations" as const,
                      icon: Sparkles,
                      label: "Inspirations",
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setEditorSidebarTab(tab.id)}
                      className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors md:w-[50px] md:flex-none md:flex-col md:gap-0.5 md:px-1 ${
                        editorSidebarTab === tab.id
                          ? "bg-slate-900 text-white"
                          : "text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                      }`}
                    >
                      <tab.icon className="h-4 w-4 md:h-[18px] md:w-[18px]" />
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Content panel */}
                <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white md:w-[clamp(184px,20vw,262px)] md:flex-none">
                  {/* ── Uploads Tab ── */}
                  {editorSidebarTab === "uploads" && (
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                      <div className="space-y-2 p-2.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={handleAddImageRequest}
                            className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Upload
                          </button>
                          <button
                            type="button"
                            onClick={handlePasteImageFromClipboard}
                            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Paste
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={uploadUrlInput}
                            onChange={(event) =>
                              setUploadUrlInput(event.target.value)
                            }
                            placeholder="Paste image URL"
                            className="h-8 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={handleAddImageFromUrl}
                            disabled={
                              isAddingUploadUrl || !uploadUrlInput.trim()
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                            title="Add image URL"
                          >
                            {isAddingUploadUrl ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2 py-1">
                          <span className="text-[10px] font-medium text-slate-500">
                            Uploaded images
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {layers.filter((l) => l.type === "image").length}
                            </span>
                            <button
                              type="button"
                              onClick={clearUploadedImageLayers}
                              disabled={
                                layers.filter((l) => l.type === "image")
                                  .length === 0
                              }
                              className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      </div>
                      {/* Layer thumbnails */}
                      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-2.5">
                        {layers.filter((l) => l.type === "image").length ===
                        0 ? (
                          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 p-4 text-center">
                            <ImageIcon className="h-7 w-7 text-slate-300" />
                            <p className="text-[10px] text-slate-400">
                              Upload, paste, or import by URL
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-1.5 md:grid-cols-2">
                            {layers
                              .filter((l) => l.type === "image")
                              .map((layer) => (
                                <button
                                  key={layer.id}
                                  onClick={() => setSelectedLayerId(layer.id)}
                                  className={`group relative aspect-square overflow-hidden rounded-lg border-2 transition-all ${
                                    selectedLayerId === layer.id
                                      ? "border-slate-900 ring-2 ring-slate-200"
                                      : "border-slate-200 hover:border-slate-300"
                                  }`}
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={layer.content}
                                    alt={layer.name || "Layer"}
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ── Elements Tab ── */}
                  {editorSidebarTab === "elements" && (
                    <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleAddTextRequest}
                          className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
                        >
                          <Type className="h-3.5 w-3.5" />
                          Add Text
                        </button>
                        <button
                          type="button"
                          onClick={handleAddImageRequest}
                          className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          Add Image
                        </button>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                            Active Layer
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            {hasSelectedEditorLayer ? "Selected" : "None"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] font-medium text-slate-700">
                          {selectedEditorLayer
                            ? selectedEditorLayer.name ||
                              selectedEditorLayer.content ||
                              selectedEditorLayer.type
                            : "Select a layer to unlock all features"}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-2">
                        <button
                          type="button"
                          onClick={() => setShowQuickActions((prev) => !prev)}
                          className="mb-1 flex w-full items-center justify-between"
                        >
                          <span className="text-[11px] font-semibold text-slate-700">
                            Quick Features
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {quickLayerActions.length}
                            </span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-slate-500 transition-transform ${showQuickActions ? "rotate-180" : ""}`}
                            />
                          </div>
                        </button>
                        {showQuickActions && (
                          <div className="grid grid-cols-2 gap-1">
                            {quickLayerActions.map((action) => (
                              <button
                                key={action.id}
                                type="button"
                                onClick={action.onClick}
                                disabled={action.disabled}
                                className={`flex items-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-medium transition ${
                                  action.tone === "danger"
                                    ? "border-red-200 text-red-600 hover:bg-red-50"
                                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                                } disabled:cursor-not-allowed disabled:opacity-45`}
                              >
                                <action.icon className="h-3 w-3" />
                                <span className="truncate">{action.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-2">
                        <button
                          type="button"
                          onClick={() => setShowTextActions((prev) => !prev)}
                          className="mb-1 flex w-full items-center justify-between"
                        >
                          <span className="text-[11px] font-semibold text-slate-700">
                            Text Features
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {textFeatureActions.length}
                            </span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-slate-500 transition-transform ${showTextActions ? "rotate-180" : ""}`}
                            />
                          </div>
                        </button>
                        {showTextActions && (
                          <div className="grid grid-cols-2 gap-1">
                            {textFeatureActions.map((action) => (
                              <button
                                key={action.id}
                                type="button"
                                onClick={action.onClick}
                                disabled={action.disabled}
                                className="flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-1 text-[10px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <action.icon className="h-3 w-3" />
                                <span className="truncate">{action.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-2">
                        <button
                          type="button"
                          onClick={() => setShowTextLayers((prev) => !prev)}
                          className="mb-1 flex w-full items-center justify-between"
                        >
                          <span className="text-[11px] font-semibold text-slate-700">
                            Text Layers
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {layers.filter((l) => l.type === "text").length}
                            </span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-slate-500 transition-transform ${showTextLayers ? "rotate-180" : ""}`}
                            />
                          </div>
                        </button>
                        {showTextLayers && (
                          <div className="max-h-44 space-y-1 overflow-y-auto">
                            {layers.filter((l) => l.type === "text").length ===
                            0 ? (
                              <p className="rounded-md border border-dashed border-slate-200 p-2 text-center text-[10px] text-slate-400">
                                No text layers yet
                              </p>
                            ) : (
                              layers
                                .filter((l) => l.type === "text")
                                .map((layer) => (
                                  <button
                                    key={layer.id}
                                    onClick={() => setSelectedLayerId(layer.id)}
                                    className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] transition-all ${
                                      selectedLayerId === layer.id
                                        ? "border-slate-300 bg-slate-50"
                                        : "border-slate-200 hover:border-slate-300"
                                    }`}
                                  >
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-100 text-[9px] font-bold text-slate-500">
                                      Aa
                                    </span>
                                    <span className="truncate text-slate-700">
                                      {layer.name || layer.content || "Text"}
                                    </span>
                                  </button>
                                ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ── Inspirations Tab ── */}
                  {editorSidebarTab === "inspirations" && (
                    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                        <p className="mb-1 text-[11px] font-semibold text-slate-700">
                          AI Inspiration Generator
                        </p>
                        <textarea
                          value={aiPrompt}
                          onChange={(event) => setAiPrompt(event.target.value)}
                          placeholder="Example: luxury minimal black and gold cannabis label"
                          className="h-20 w-full resize-none rounded-md border border-slate-200 bg-white p-2 text-[11px] text-slate-700 ring-slate-200 transition outline-none focus:ring-1"
                        />
                        <div className="mt-2 flex items-center gap-1.5">
                          {["Luxury", "Vintage", "Bold Neon", "Minimal"].map(
                            (preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  setAiPrompt(`${preset} product label design`)
                                }
                                className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 transition-colors hover:bg-slate-50"
                              >
                                {preset}
                              </button>
                            ),
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleAiGenerate}
                          disabled={!aiPrompt.trim() || isAiGenerating}
                          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          {isAiGenerating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Wand2 className="h-3.5 w-3.5" />
                          )}
                          {isAiGenerating
                            ? "Generating..."
                            : "Generate AI Image"}
                        </button>
                      </div>

                      {aiGeneratedImage && (
                        <div className="rounded-xl border border-slate-200 bg-white p-2">
                          <p className="mb-2 text-[11px] font-semibold text-slate-700">
                            Latest AI Result
                          </p>
                          <div className="overflow-hidden rounded-lg border border-slate-200">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={aiGeneratedImage}
                              alt="AI inspiration"
                              className="h-28 w-full object-cover"
                            />
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={handleApplyAiImage}
                              className="rounded-md bg-slate-900 px-2 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
                            >
                              Apply to Dieline
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveAiImage}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}

                      {savedAiImages.length > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-white p-2">
                          <div className="mb-1 flex items-center justify-between">
                            <p className="text-[11px] font-semibold text-slate-700">
                              Saved Inspirations
                            </p>
                            <span className="text-[10px] font-medium text-slate-400">
                              {savedAiImages.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {savedAiImages.slice(0, 9).map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => addImageLayer(item.imageData)}
                                className="overflow-hidden rounded-md border border-slate-200 transition hover:scale-[1.02] hover:border-slate-300"
                                title={item.prompt}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.imageData}
                                  alt={item.prompt}
                                  className="h-16 w-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* ─── Canvas Area + PiP Preview ─── */}
              <div
                ref={dielineCanvasContainerRef}
                onWheel={handleDielineCanvasWheel}
                className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 p-2 pt-7 sm:pt-9 md:min-h-0 lg:px-4"
                style={{
                  backgroundColor: "#f1f5f9",
                  backgroundImage:
                    "radial-gradient(circle, #cbd5e1 0.75px, transparent 0.75px)",
                  backgroundSize: "20px 20px",
                }}
              >
                {/* Dieline dimension labels */}
                <div className="relative mt-4 flex items-center justify-center sm:mt-5">
                  {/* Width label (top) */}
                  <div className="absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap">
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-600 shadow-sm">
                      ← {currentDielineDims.width}mm →
                    </span>
                  </div>
                  {/* Height label (right) */}
                  <div className="absolute top-1/2 -right-14 z-10 -translate-y-1/2 rotate-90 whitespace-nowrap">
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-600 shadow-sm">
                      ← {currentDielineDims.height}mm →
                    </span>
                  </div>
                  {/* Main Canvas Container */}
                  <div
                    style={{
                      width: dielineCanvasRect.width,
                      height: dielineCanvasRect.height,
                      overflow: "hidden",
                      position: "relative",
                      border: "1px solid #e2e8f0",
                      borderRadius: "0.75rem",
                      backgroundColor: "white",
                      boxShadow:
                        "0 4px 6px -1px rgb(0 0 0 / 0.05), 0 20px 40px -12px rgb(15 23 42 / 0.15)",
                    }}
                  >
                    <TextureEditor
                      ref={dielineEditorRef}
                      width={TEXTURE_SIZE}
                      height={editorTextureHeight}
                      matchContainerSize
                      layers={uploadEditorLayers}
                      selectedLayerId={selectedLayerId}
                      onLayerSelect={setSelectedLayerId}
                      onLayerUpdate={handleUploadEditorLayerUpdate}
                      onLayerDelete={removeLayer}
                      onLayerDuplicate={duplicateLayer}
                      onTextureUpdate={handleTextureUpdate}
                      uvOverlayUrl={uvOverlayUrl || undefined}
                      uvBounds={uvBounds}
                      targetSize={(() => {
                        const size = targetDims?.size ?? modelDims;
                        return size
                          ? { x: size.x, y: size.y, z: size.z }
                          : null;
                      })()}
                      showWatermarkOverlay={false}
                      placeholderTextColor={mainAutoTextColor}
                      watermarkUrl={mainWatermarkLogo}
                      watermarkOpacity={0.25}
                      stickerMaterial={
                        customization.labelFinish.stickerMaterial
                      }
                      labelFinishes={customization.labelFinish.finishes}
                      extraFinishes={customization.labelFinish.extraFinishes}
                    />
                  </div>
                </div>

                {/* Floating Bottom Toolbar */}
                <div className="absolute bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-2 py-1.5 shadow-lg backdrop-blur-sm sm:bottom-4">
                  {/* Tool Select */}
                  <button
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white transition-colors"
                    title="Select tool"
                  >
                    <MousePointer2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    title="Hand tool"
                    onClick={() => toast("Pan mode coming soon")}
                  >
                    <Hand className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-1 h-5 w-px bg-slate-200 sm:mx-1.5" />

                  {/* Undo / Redo */}
                  <button
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    title="Duplicate selected layer"
                    onClick={() =>
                      selectedLayerId && duplicateLayer(selectedLayerId)
                    }
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    title="Delete selected layer"
                    onClick={() =>
                      selectedLayerId && removeLayer(selectedLayerId)
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:mx-1.5 sm:block" />

                  {/* Zoom Controls - hidden on mobile */}
                  <button
                    className="hidden h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:flex"
                    title="Zoom out"
                    onClick={() => adjustDielineZoom(-0.1)}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="hidden min-w-[3rem] text-center text-[11px] font-semibold text-slate-600 sm:block">
                    {Math.round(dielineZoom * 100)}%
                  </span>
                  <button
                    className="hidden h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:flex"
                    title="Zoom in"
                    onClick={() => adjustDielineZoom(0.1)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    className="hidden rounded-full px-2 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:block"
                    title="Reset zoom"
                    onClick={() => setDielineZoom(1)}
                  >
                    Fit
                  </button>
                </div>

                {/* ─── Right Panel: 3D Preview + Package Color ─── */}
                <div className="absolute top-2 right-2 z-40 flex max-w-[min(250px,80vw)] flex-col gap-2 sm:top-3 sm:right-3 lg:top-4 lg:right-4">
                  <button
                    type="button"
                    onClick={() => setShowDielinePreview3D((prev) => !prev)}
                    className="self-end rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-md backdrop-blur-sm transition-colors hover:bg-white"
                  >
                    {showDielinePreview3D
                      ? "Hide 3D Preview"
                      : "Show 3D Preview"}
                  </button>
                  {/* 3D Preview Panel */}
                  {showDielinePreview3D && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-sm">
                      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-1.5">
                        <span className="text-[11px] font-semibold text-slate-700">
                          3D Preview
                        </span>
                        <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-600">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                          Live
                        </span>
                      </div>
                      <div className="relative aspect-[4/3] w-[min(210px,72vw)] sm:w-[min(232px,calc(100vw-7rem))]">
                        <Canvas
                          className="absolute inset-0"
                          flat
                          gl={{
                            powerPreference:
                              deviceTier === "ultra-low"
                                ? "low-power"
                                : "high-performance",
                            antialias: false,
                            precision: mainPrecision,
                            stencil: false,
                            depth: true,
                            alpha: true,
                          }}
                          dpr={pipPreviewDpr}
                          frameloop="demand"
                          performance={{
                            min: deviceTier === "ultra-low" ? 0.3 : 0.4,
                            max: 1,
                            debounce: deviceTier === "ultra-low" ? 200 : 120,
                          }}
                          onCreated={({ gl }) => {
                            gl.domElement.dataset.viewerRole = "pip";
                          }}
                        >
                          <AutoResize dpr={pipPreviewDpr} />
                          <ThemeBackground
                            backgroundSettings={backgroundSettings}
                            isRecording={false}
                          />
                          <Scene
                            modelUrl={modelUrl}
                            printAreaMeshName={activePrintAreaMeshName}
                            disableCap={isCapDisabled}
                            customization={customization}
                            textureCanvas={textureCanvas}
                            capTextureCanvas={capTextureCanvas}
                            onCapPresenceChange={() => {}}
                            onCapTargetFound={() => {}}
                            onTargetFound={() => {}}
                            requestUvOverlay={false}
                            meshColorOverrides={meshColorOverrides}
                            onMeshSelect={() => {}}
                            onMeshesReady={() => {}}
                            currentCategory={currentCategory}
                            autoRotate={false}
                            layers={layers}
                            selectedLayerId={null}
                            onLayerUpdate={() => {}}
                            onLayerDelete={() => {}}
                            onLayerDuplicate={() => {}}
                            onLayerSelect={() => {}}
                            onLayerRotate={() => {}}
                            globalMaterialOverride={
                              isGlobalMaterialOverrideActive
                            }
                            activeTool="select"
                            activeAnimation="none"
                            isRecording={false}
                            zoomAction={null}
                            cameraViewAction={null}
                            onCameraPoseChange={undefined}
                            capRotationAngle={capRotationAngle}
                            renderQuality="preview"
                            lowPerformanceMode={useReducedEffects}
                          />
                        </Canvas>
                      </div>
                    </div>
                  )}

                  {/* Package Color Selector */}
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-sm">
                    <p className="mb-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      Package Color
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        customization.color,
                        ...(targetMeshInfo?.color &&
                        targetMeshInfo.color !== customization.color
                          ? [targetMeshInfo.color]
                          : []),
                        ...(capMeshInfo?.color &&
                        capMeshInfo.color !== customization.color &&
                        capMeshInfo.color !== targetMeshInfo?.color
                          ? [capMeshInfo.color]
                          : []),
                        "#ffffff",
                        "#1e293b",
                        "#0f766e",
                        "#b91c1c",
                        "#c2410c",
                        "#a16207",
                        "#4338ca",
                      ].map((color, idx) => {
                        const isActive =
                          Object.keys(meshColorOverrides).length === 0
                            ? color === customization.color && idx === 0
                            : Object.values(meshColorOverrides).every(
                                (v) => v === color,
                              );
                        return (
                          <button
                            key={`${color}-${idx}`}
                            onClick={() => {
                              // In Upload & Design mode, mesh IDs may be unavailable,
                              // so apply color as a global material override.
                              setMeshColorOverrides({});
                              updateCustomization(
                                { color },
                                { activateOverride: true },
                              );
                            }}
                            className={`h-7 w-7 rounded-full border-2 transition-all hover:scale-110 ${
                              isActive
                                ? "border-slate-900 ring-2 ring-slate-200"
                                : "border-slate-200 hover:border-slate-300"
                            }`}
                            style={{ backgroundColor: color }}
                            title={color}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3D Viewer Area with Floating Controls */}
        {!isUploadDielineMode && (
          <div className="relative h-full w-full">
            <ModelErrorBoundary
              onRetry={() => {
                // Force re-render by updating model URL
                const currentUrl = modelUrl;
                setModelUrl("");
                setTimeout(() => setModelUrl(currentUrl), 100);
              }}
              onError={(error) => {
                console.error("[3D Viewer] Error:", error);
                toast.error("Failed to load 3D model. Retrying...", {
                  duration: 3000,
                });
              }}
            >
              <Canvas
                className="absolute inset-0 h-full w-full"
                shadows={
                  enableShadows || isRecording
                    ? deviceTier === "high"
                      ? "soft"
                      : "basic"
                    : false
                }
                flat
                gl={{
                  preserveDrawingBuffer: true,
                  powerPreference:
                    deviceTier === "ultra-low" || deviceTier === "low"
                      ? "low-power"
                      : "high-performance",
                  antialias: mainAntialias,
                  precision: mainPrecision,
                  stencil: false,
                  depth: true,
                  alpha: true,
                  failIfMajorPerformanceCaveat: false,
                  // Limit max texture size on low-end to prevent OOM
                  ...(deviceTier === "ultra-low" && {
                    logarithmicDepthBuffer: false,
                  }),
                }}
                dpr={renderDpr}
                frameloop={isRecording || autoRotate ? "always" : "demand"}
                performance={{
                  min:
                    deviceTier === "ultra-low"
                      ? 0.2
                      : deviceTier === "low"
                        ? 0.3
                        : 0.4,
                  max: 1,
                  debounce:
                    deviceTier === "ultra-low"
                      ? 400
                      : deviceTier === "low"
                        ? 300
                        : 200,
                }}
                onCreated={({ gl }) => {
                  mainViewerCanvasRef.current = gl.domElement;
                  gl.domElement.dataset.viewerRole = "main";

                  // Keep physically based rendering consistent for product materials
                  (
                    gl as THREE.WebGLRenderer & {
                      physicallyCorrectLights?: boolean;
                    }
                  ).physicallyCorrectLights = !useReducedEffects;
                  gl.toneMapping = useReducedEffects
                    ? THREE.NoToneMapping
                    : THREE.ACESFilmicToneMapping;
                  gl.toneMappingExposure = useReducedEffects ? 1 : 0.9;
                  gl.outputColorSpace = THREE.SRGBColorSpace;

                  // Allow CSS background to show through when using gradients/images
                  gl.setClearColor(0x000000, 0);

                  gl.shadowMap.enabled = enableShadows || isRecording;
                  gl.shadowMap.type =
                    deviceTier === "high"
                      ? THREE.PCFSoftShadowMap
                      : THREE.BasicShadowMap;
                  gl.shadowMap.autoUpdate = enableShadows || isRecording;
                  gl.info.autoReset = true;

                  // Mobile-specific: limit texture units and reduce overhead
                  if (deviceTier === "ultra-low" || deviceTier === "low") {
                    // Disable features that consume GPU memory on weak devices
                    gl.debug.checkShaderErrors = false;
                  }

                  // Handle context loss gracefully
                  gl.domElement.addEventListener("webglcontextlost", (e) => {
                    e.preventDefault();
                    console.warn(
                      "[WebGL] Context lost, attempting recovery...",
                    );
                    toast.error(
                      "Graphics reset. Please refresh if issues persist.",
                      {
                        duration: 5000,
                      },
                    );
                  });
                  gl.domElement.addEventListener("webglcontextrestored", () => {
                    toast.success("Graphics restored!");
                  });
                }}
              >
                <PerformanceMonitor
                  ms={
                    deviceTier === "ultra-low"
                      ? 400
                      : deviceTier === "low"
                        ? 300
                        : 200
                  }
                  iterations={
                    deviceTier === "ultra-low"
                      ? 2
                      : deviceTier === "low"
                        ? 3
                        : 5
                  }
                  threshold={deviceTier === "ultra-low" ? 0.4 : 0.65}
                  onDecline={() =>
                    setRenderDpr((prev) =>
                      Math.max(
                        minRenderDpr,
                        Number(
                          (
                            prev -
                            (deviceTier === "ultra-low"
                              ? 0.15
                              : deviceTier === "low"
                                ? 0.12
                                : 0.08)
                          ).toFixed(2),
                        ),
                      ),
                    )
                  }
                  onIncline={() =>
                    setRenderDpr((prev) =>
                      Math.min(maxRenderDpr, Number((prev + 0.1).toFixed(2))),
                    )
                  }
                  onFallback={() =>
                    setRenderDpr((prev) =>
                      Math.max(
                        minRenderDpr,
                        Math.min(prev, Number((minRenderDpr + 0.1).toFixed(2))),
                      ),
                    )
                  }
                />
                <AutoResize dpr={renderDpr} />
                <ThemeBackground
                  backgroundSettings={backgroundSettings}
                  isRecording={isRecording}
                />
                {enableBvh ? (
                  <Bvh firstHitOnly>
                    <Scene
                      modelUrl={modelUrl}
                      printAreaMeshName={activePrintAreaMeshName}
                      disableCap={isCapDisabled}
                      customization={customization}
                      textureCanvas={textureCanvas}
                      capTextureCanvas={capTextureCanvas}
                      onCapPresenceChange={setHasCap}
                      onCapTargetFound={handleCapTargetFound}
                      onTargetFound={handleTargetFound}
                      requestUvOverlay={currentStep.id === "upload"}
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
                      onLayerRotate={handleRotateLayer}
                      globalMaterialOverride={isGlobalMaterialOverrideActive}
                      activeTool={activeTool}
                      activeAnimation={activeAnimation}
                      isRecording={isRecording}
                      zoomAction={zoomAction}
                      cameraViewAction={cameraViewAction}
                      onCameraPoseChange={handleCameraPoseChange}
                      capRotationAngle={capRotationAngle}
                      renderQuality="full"
                      lowPerformanceMode={useReducedEffects}
                    />
                  </Bvh>
                ) : (
                  <Scene
                    modelUrl={modelUrl}
                    printAreaMeshName={activePrintAreaMeshName}
                    disableCap={isCapDisabled}
                    customization={customization}
                    textureCanvas={textureCanvas}
                    capTextureCanvas={capTextureCanvas}
                    onCapPresenceChange={setHasCap}
                    onCapTargetFound={handleCapTargetFound}
                    onTargetFound={handleTargetFound}
                    requestUvOverlay={currentStep.id === "upload"}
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
                    onLayerRotate={handleRotateLayer}
                    globalMaterialOverride={isGlobalMaterialOverrideActive}
                    activeTool={activeTool}
                    activeAnimation={activeAnimation}
                    isRecording={isRecording}
                    zoomAction={zoomAction}
                    cameraViewAction={cameraViewAction}
                    onCameraPoseChange={handleCameraPoseChange}
                    capRotationAngle={capRotationAngle}
                    renderQuality="full"
                    lowPerformanceMode={useReducedEffects}
                  />
                )}
              </Canvas>
            </ModelErrorBoundary>

            {/* Model Loading Overlay */}
            {isModelLoading && (
              <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm transition-opacity duration-300">
                <div className="flex flex-col items-center gap-3">
                  <div className="relative">
                    <div className="h-12 w-12 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-sm font-medium text-gray-700">
                      Loading Model
                    </span>
                    <div className="h-1.5 w-32 overflow-hidden rounded-full bg-gray-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-200"
                        style={{ width: `${modelLoadProgress}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-500">
                      {modelLoadProgress}%
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Camera Views FAB + Popup */}
            <div className="pointer-events-none absolute right-4 bottom-4 z-[61] hidden xl:block">
              <div className="pointer-events-auto relative">
                {isCameraDockOpen && (
                  <div className="border-border/80 bg-background/95 absolute right-0 bottom-16 w-[280px] overflow-hidden rounded-2xl border shadow-[0_16px_34px_rgba(15,23,42,0.2)] backdrop-blur-sm">
                    <div className="border-border/70 flex items-center justify-between border-b px-3 py-2.5">
                      <span className="text-foreground text-xs font-semibold tracking-wide">
                        Camera Views
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsCameraDockOpen(false)}
                        className="text-muted-foreground hover:text-foreground rounded-md p-1 transition-colors"
                        title="Close views"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="max-h-[46vh] overflow-y-auto p-3">
                      <div className="grid grid-cols-2 gap-2">
                        {CAMERA_VIEW_PRESETS.map((preset) => {
                          const active =
                            activeCameraViewKey === `preset:${preset.id}`;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyCameraPreset(preset.id)}
                              className={`flex h-10 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold transition-all ${
                                active
                                  ? "border-foreground/15 bg-foreground text-background shadow-sm"
                                  : "border-border bg-muted/20 text-foreground/80 hover:bg-muted/35 hover:text-foreground"
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      {savedCameraViews.length > 0 && (
                        <>
                          <div className="border-border/70 my-3 border-t" />
                          <p className="text-muted-foreground mb-2 text-[10px] font-semibold tracking-wider uppercase">
                            Saved
                          </p>
                          <div className="space-y-1.5">
                            {savedCameraViews.map((view) => {
                              const active =
                                activeCameraViewKey === `saved:${view.id}`;
                              return (
                                <button
                                  key={view.id}
                                  type="button"
                                  onClick={() => applySavedCameraView(view.id)}
                                  className={`flex h-9 w-full items-center justify-between rounded-lg border px-2.5 text-xs transition-colors ${
                                    active
                                      ? "border-foreground/20 bg-foreground text-background"
                                      : "border-border bg-muted/15 text-foreground/80 hover:bg-muted/35 hover:text-foreground"
                                  }`}
                                >
                                  <span className="truncate font-medium">
                                    {view.label}
                                  </span>
                                  <Box className="h-3.5 w-3.5 shrink-0 opacity-70" />
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={handleSaveCameraView}
                        className="bg-foreground text-background hover:bg-foreground/90 mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Save Current View
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsCameraDockOpen((prev) => !prev)}
                  className={`group relative flex h-14 w-14 items-center justify-center rounded-full border shadow-[0_12px_24px_rgba(15,23,42,0.25)] transition-all ${
                    isCameraDockOpen
                      ? "border-foreground/20 bg-foreground text-background"
                      : "border-border bg-background/95 text-foreground hover:bg-muted/50"
                  }`}
                  title={isCameraDockOpen ? "Hide views" : "Show views"}
                >
                  <Box className="h-5 w-5 transition-transform group-hover:scale-110" />
                  {savedCameraViews.length > 0 && (
                    <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-[10px] font-bold">
                      {savedCameraViews.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {isUploading && (
              <div className="bg-background/80 absolute inset-0 flex items-center justify-center">
                <Loader2 className="text-primary h-8 w-8 animate-spin" />
              </div>
            )}

            {/* Floating Tool Panel - Top Right - Desktop Only */}
            <div className="absolute top-20 right-4 z-20 hidden flex-col rounded-2xl bg-white p-2 shadow-lg md:flex">
              {/* Select Tool */}
              <button
                onClick={() => setActiveTool("select")}
                className={`rounded-xl p-3 transition-colors ${
                  activeTool === "select"
                    ? "bg-gray-100 text-gray-900"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                }`}
                title="Select Tool (V)"
              >
                <MousePointer2 className="h-5 w-5" />
              </button>

              {/* Hand Tool */}
              <button
                onClick={() => setActiveTool("hand")}
                className={`rounded-xl p-3 transition-colors ${
                  activeTool === "hand"
                    ? "bg-gray-100 text-gray-900"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                }`}
                title="Hand Tool (H)"
              >
                <Hand className="h-5 w-5" />
              </button>

              {/* Divider */}
              <div className="mx-2 my-1 border-t border-gray-200" />

              {/* Undo */}
              <button
                onClick={() => toast("Undo coming soon!")}
                className="rounded-xl p-3 text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-600"
                title="Undo (Cmd+Z)"
              >
                <Undo2 className="h-5 w-5" />
              </button>

              {/* Redo */}
              <button
                onClick={() => toast("Redo coming soon!")}
                className="rounded-xl p-3 text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-600"
                title="Redo (Cmd+Shift+Z)"
              >
                <Redo2 className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}

        {/* Legacy Control Panel (kept disabled to avoid duplicate heavy render trees) */}
        {enableLegacyHiddenPanel && (
          <div className="bg-card/80 border-border/50 z-10 max-h-screen w-[420px] overflow-y-auto border-l shadow-2xl backdrop-blur-md">
            <div className="space-y-6 p-6 pb-24 lg:pb-6">
              {/* Header */}
              <div>
                <h1 className="text-foreground text-2xl font-bold">
                  Customize Your Product
                </h1>
                <p className="text-muted-foreground mt-1 text-sm">
                  Configure materials, colors, and textures in real-time
                </p>
              </div>

              {/* Upload Model */}
              <Card className="border-border hover:border-primary border-2 border-dashed p-4 transition-colors">
                <Label htmlFor="model-upload" className="cursor-pointer">
                  <div className="flex items-center gap-3">
                    <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-lg">
                      <Upload className="text-primary h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <p className="text-foreground text-sm font-medium">
                        Upload 3D Model
                      </p>
                      <p className="text-muted-foreground text-xs">
                        GLB or GLTF format
                      </p>
                    </div>
                  </div>
                </Label>
                <input
                  id="model-upload"
                  type="file"
                  accept=".glb,.gltf"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </Card>

              {/* Customization Controls */}
              <div className="mt-8">
                <Tabs defaultValue="decorations" className="w-full">
                  <TabsList className="bg-muted/50 grid w-full grid-cols-6 rounded-xl p-1">
                    <TabsTrigger
                      value="decorations"
                      className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
                    >
                      Upload
                    </TabsTrigger>
                    <TabsTrigger
                      value="models"
                      className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
                    >
                      Models
                    </TabsTrigger>
                    <TabsTrigger
                      value="color"
                      className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
                    >
                      Color
                    </TabsTrigger>
                    <TabsTrigger
                      value="material"
                      className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
                    >
                      Material
                    </TabsTrigger>
                    <TabsTrigger
                      value="export"
                      className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
                    >
                      Export
                    </TabsTrigger>
                    <TabsTrigger
                      value="ai"
                      className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
                    >
                      AI
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="export" className="mt-4 space-y-4">
                    {/* Image Export Section */}
                    <div className="border-border bg-secondary/20 rounded-xl border p-3">
                      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <ImageIcon className="text-primary h-4 w-4" />
                        Image Export
                      </h3>

                      <div className="mb-3 grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-muted-foreground mb-1 block text-xs">
                            Format
                          </label>
                          <Select
                            value={exportFormat}
                            onValueChange={(v) =>
                              setExportFormat(v as "png" | "jpg" | "webp")
                            }
                          >
                            <SelectTrigger className="bg-background h-8 w-full text-xs">
                              <SelectValue placeholder="Format" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="png">
                                PNG (Lossless)
                              </SelectItem>
                              <SelectItem value="jpg">JPG (Small)</SelectItem>
                              <SelectItem value="webp">
                                WebP (Modern)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <label className="text-muted-foreground mb-1 block text-xs">
                            Resolution
                          </label>
                          <Select
                            value={exportResolution}
                            onValueChange={(v) =>
                              setExportResolution(v as "1k" | "2k" | "4k")
                            }
                          >
                            <SelectTrigger className="bg-background h-8 w-full text-xs">
                              <SelectValue placeholder="Resolution" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1k">1K (1024px)</SelectItem>
                              <SelectItem value="2k">2K (2048px)</SelectItem>
                              <SelectItem value="4k">4K (4096px)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <Button
                        onClick={handleExportImage}
                        className="w-full"
                        variant="outline"
                        size="sm"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Download Image
                      </Button>
                    </div>

                    {/* Video Export Section */}
                    <div className="border-border bg-secondary/20 rounded-xl border p-3">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-sm font-semibold">
                          <Video className="text-primary h-4 w-4" />
                          Video Export
                        </h3>
                        <div className="w-[90px]">
                          <Select
                            value={videoFormat}
                            onValueChange={(v) =>
                              setVideoFormat(v as "webm" | "mp4" | "gif")
                            }
                          >
                            <SelectTrigger className="bg-background h-7 px-2 text-[10px]">
                              <SelectValue placeholder="Format" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="webm">WebM</SelectItem>
                              <SelectItem value="mp4">MP4</SelectItem>
                              <SelectItem value="gif">GIF</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1">
                        {VIDEO_PRESETS.map((preset) => (
                          <div
                            key={preset.id}
                            className="group flex items-center justify-between rounded-lg border border-transparent bg-white/50 px-3 py-2 transition-all hover:bg-white hover:shadow-sm"
                          >
                            <div className="flex items-center gap-3">
                              <button
                                onClick={() => handlePreviewVideo(preset.id)}
                                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-gray-400 shadow-sm transition-colors hover:bg-gray-900 hover:text-white"
                                title="Preview"
                              >
                                <Play className="h-3.5 w-3.5 fill-current" />
                              </button>
                              <div>
                                <p className="text-xs font-medium text-gray-700">
                                  {preset.name}
                                </p>
                                <p className="text-muted-foreground text-[10px]">
                                  {preset.duration}s
                                </p>
                              </div>
                            </div>

                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 rounded-full p-0 text-gray-400 hover:bg-white hover:text-gray-700 hover:shadow-sm"
                              onClick={() => handleExportVideo(preset.id)}
                              title="Download"
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </TabsContent>

                  {/* AI Image Generation Tab */}
                  <TabsContent value="ai" className="mt-4 space-y-4">
                    {/* Prompt Input */}
                    <div className="border-border bg-secondary/20 rounded-xl border p-3">
                      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <Sparkles className="text-primary h-4 w-4" />
                        AI Image Generator
                      </h3>
                      <textarea
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        placeholder="Describe the design you want to generate...

  Example: A modern minimalist pattern with geometric shapes in gold and navy blue"
                        className="bg-background border-border mb-3 min-h-[80px] w-full resize-none rounded-md border p-2 text-sm"
                      />
                      <Button
                        onClick={handleAiGenerate}
                        disabled={isAiGenerating || !aiPrompt.trim()}
                        className="w-full"
                        size="sm"
                      >
                        {isAiGenerating ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Generating...
                          </>
                        ) : (
                          <>
                            <Sparkles className="mr-2 h-4 w-4" />
                            Generate Design
                          </>
                        )}
                      </Button>
                    </div>

                    {/* Generated Image Preview */}
                    {aiGeneratedImage && (
                      <div className="border-border bg-secondary/20 rounded-xl border p-3">
                        <h3 className="mb-2 text-sm font-semibold">Preview</h3>
                        <div className="mb-3 aspect-square overflow-hidden rounded-lg">
                          <NextImage
                            src={aiGeneratedImage}
                            alt="AI Generated"
                            width={300}
                            height={300}
                            className="h-full w-full object-cover"
                            unoptimized
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Button
                            onClick={handleApplyAiImage}
                            size="sm"
                            variant="default"
                          >
                            Apply
                          </Button>
                          <Button
                            onClick={handleSaveAiImage}
                            size="sm"
                            variant="outline"
                          >
                            Save
                          </Button>
                          <Button
                            onClick={() => setAiGeneratedImage(null)}
                            size="sm"
                            variant="destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Saved Images Gallery */}
                    {savedAiImages.length > 0 && (
                      <div className="border-border bg-secondary/20 rounded-xl border p-3">
                        <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
                          <span>Saved Designs</span>
                          <span className="text-muted-foreground text-xs font-normal">
                            Expires in 3 days
                          </span>
                        </h3>
                        <div className="grid grid-cols-3 gap-2">
                          {savedAiImages.map((img) => (
                            <div
                              key={img.id}
                              className="group relative aspect-square cursor-pointer overflow-hidden rounded-lg"
                              onClick={() => setAiGeneratedImage(img.imageData)}
                              title={img.prompt}
                            >
                              <NextImage
                                src={img.imageData}
                                alt={img.prompt}
                                width={100}
                                height={100}
                                className="h-full w-full object-cover transition-transform hover:scale-105"
                                unoptimized
                              />
                              <button
                                onClick={() => handleDeleteSavedAiImage(img.id)}
                                className="absolute top-1 right-1 rounded-full bg-red-500 p-1 opacity-0 transition-opacity group-hover:opacity-100"
                              >
                                <X className="h-3 w-3 text-white" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="models" className="mt-4 space-y-4">
                    <div className="relative">
                      <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                      <Input
                        placeholder="Search models..."
                        className="bg-secondary/50 border-0 pl-9 focus-visible:ring-1"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>

                    <div className="max-h-[60vh] space-y-6 overflow-y-auto pr-2 pb-4">
                      {modelCategories.length === 0 ? (
                        <div className="animate-pulse space-y-6">
                          {/* Skeleton Loading State */}
                          {[1, 2].map((i) => (
                            <div key={i} className="space-y-3">
                              <div className="bg-muted/50 h-6 w-24 rounded-md" />
                              <div className="grid grid-cols-2 gap-3">
                                {[1, 2, 3, 4].map((j) => (
                                  <div
                                    key={j}
                                    className="bg-muted/30 aspect-square rounded-xl"
                                  />
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : filteredCategories.length === 0 ? (
                        <div className="text-muted-foreground py-12 text-center">
                          <p>
                            No models found matching &quot;{searchQuery}&quot;
                          </p>
                        </div>
                      ) : (
                        filteredCategories.map((category) => (
                          <div key={category.name} className="space-y-3">
                            <div className="bg-card border-border/50 sticky top-0 z-10 flex items-center gap-2 border-b py-2 backdrop-blur-sm">
                              <div className="bg-primary h-1 w-1 rounded-full" />
                              <h3 className="text-foreground/90 text-sm font-semibold">
                                {category.name}
                              </h3>
                              <span className="text-muted-foreground bg-secondary ml-auto rounded-full px-2 py-0.5 text-xs">
                                {category.models.length}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              {category.models.map((model) => (
                                <button
                                  key={model.path}
                                  onClick={() => {
                                    setModelUrl(model.path);
                                    setCurrentCategory(category.name);
                                  }}
                                  className={`group hover:shadow-primary/5 relative flex aspect-square flex-col justify-end overflow-hidden rounded-xl text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg ${
                                    modelUrl === model.path
                                      ? "ring-primary ring-offset-card bg-primary/5 ring-2 ring-offset-2"
                                      : "border-border/50 bg-secondary/30 hover:border-primary/30 hover:bg-secondary/50 border"
                                  } `}
                                >
                                  {/* Abstract Pattern Background since no thumbnails */}
                                  <div
                                    className={`absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] opacity-10 transition-transform duration-500 group-hover:scale-110 ${modelUrl === model.path ? "from-primary via-primary/50 to-transparent" : "from-foreground via-foreground/50 to-transparent"} `}
                                  />

                                  <div className="absolute inset-0 flex items-center justify-center">
                                    <Box
                                      className={`h-8 w-8 transition-all duration-300 ${modelUrl === model.path ? "text-primary scale-110" : "text-muted-foreground/40 group-hover:text-primary/60 group-hover:scale-110"} `}
                                    />
                                  </div>

                                  <div className="from-background/90 via-background/60 relative z-10 w-full bg-gradient-to-t to-transparent p-3 pt-6">
                                    <span
                                      className={`block truncate text-xs font-medium transition-colors ${modelUrl === model.path ? "text-primary" : "text-card-foreground/80 group-hover:text-card-foreground"} `}
                                    >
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

                  <TabsContent
                    value="color"
                    className="mt-4 max-h-screen space-y-4 overflow-y-auto"
                  >
                    {/* Advanced Color Picker */}
                    <AdvancedColorPicker
                      value={customization.color}
                      onChange={(color) => {
                        updateCustomization(
                          (prev) => ({
                            ...prev,
                            color,
                            useGradient: false,
                          }),
                          { activateOverride: true },
                        );
                        window.dispatchEvent(
                          new CustomEvent("colorSelected", { detail: color }),
                        );
                      }}
                      label="Advanced Color Picker"
                    />

                    {/* Color History */}
                    <ColorHistory
                      onColorSelect={(color) => {
                        updateCustomization(
                          (prev) => ({
                            ...prev,
                            color,
                            useGradient: false,
                          }),
                          { activateOverride: true },
                        );
                      }}
                    />

                    {/* Color Harmony Analyzer */}
                    <ColorHarmonyAnalyzer
                      baseColor={customization.color}
                      onColorSelect={(color) => {
                        updateCustomization(
                          (prev) => ({
                            ...prev,
                            color,
                            useGradient: false,
                          }),
                          { activateOverride: true },
                        );
                        window.dispatchEvent(
                          new CustomEvent("colorSelected", { detail: color }),
                        );
                      }}
                    />

                    {/* Quick Presets */}
                    <div>
                      <Label className="mb-3 block text-sm font-medium">
                        Quick Color Presets
                      </Label>
                      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                        {COLOR_OPTIONS.map((color) => (
                          <button
                            key={color.hex}
                            onClick={() => {
                              updateCustomization(
                                (prev) => ({
                                  ...prev,
                                  color: color.hex,
                                  useGradient: false,
                                }),
                                { activateOverride: true },
                              );
                              window.dispatchEvent(
                                new CustomEvent("colorSelected", {
                                  detail: color.hex,
                                }),
                              );
                            }}
                            className={`h-10 rounded-lg border-2 text-xs transition-all ${
                              customization.color === color.hex &&
                              !customization.useGradient
                                ? "border-primary scale-105 shadow-lg"
                                : "border-border hover:border-primary/50"
                            } `}
                            style={{ backgroundColor: color.hex }}
                            title={color.name}
                          />
                        ))}
                      </div>
                      <p className="text-muted-foreground mt-2 text-xs">
                        {COLOR_OPTIONS.find(
                          (c) => c.hex === customization.color,
                        )?.name || "Custom"}
                      </p>
                    </div>

                    {/* Custom Palette Manager */}
                    <ColorPaletteManager
                      colors={customPalette}
                      onAddColor={(color) => {
                        const updated = [
                          ...customPalette,
                          { ...color, isFavorite: false },
                        ];
                        setCustomPalette(updated);
                        localStorage.setItem(
                          "customColorPalette",
                          JSON.stringify(updated),
                        );
                      }}
                      onRemoveColor={(hex) => {
                        const updated = customPalette.filter(
                          (c) => c.hex !== hex,
                        );
                        setCustomPalette(updated);
                        localStorage.setItem(
                          "customColorPalette",
                          JSON.stringify(updated),
                        );
                      }}
                      onToggleFavorite={(hex) => {
                        const updated = customPalette.map((c) =>
                          c.hex === hex
                            ? { ...c, isFavorite: !c.isFavorite }
                            : c,
                        );
                        setCustomPalette(updated);
                        localStorage.setItem(
                          "customColorPalette",
                          JSON.stringify(updated),
                        );
                      }}
                      onSelectColor={(color) => {
                        updateCustomization(
                          (prev) => ({
                            ...prev,
                            color,
                            useGradient: false,
                          }),
                          { activateOverride: true },
                        );
                        window.dispatchEvent(
                          new CustomEvent("colorSelected", { detail: color }),
                        );
                      }}
                      title="My Color Palette"
                      showFavorites={true}
                    />

                    {/* Gradient Option */}
                    <div className="border-t pt-4">
                      <div className="mb-4 flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="use-gradient"
                          checked={customization.useGradient}
                          onChange={(e) =>
                            updateCustomization(
                              (prev) => ({
                                ...prev,
                                useGradient: e.target.checked,
                              }),
                              { activateOverride: true },
                            )
                          }
                          className="h-4 w-4 rounded"
                        />
                        <Label
                          htmlFor="use-gradient"
                          className="cursor-pointer text-sm font-medium"
                        >
                          Use Gradient Color
                        </Label>
                      </div>

                      {customization.useGradient && customization.gradient && (
                        <GradientPicker
                          value={customization.gradient}
                          onChange={(gradient) =>
                            updateCustomization(
                              (prev) => ({ ...prev, gradient }),
                              {
                                activateOverride: true,
                              },
                            )
                          }
                        />
                      )}
                    </div>

                    {/* Per-Mesh Color Customization */}
                    <div className="border-border space-y-3 border-t pt-4">
                      <div className="flex items-center gap-3">
                        <Label className="text-sm font-medium">
                          Mesh-Specific Colors
                        </Label>
                        <p className="text-muted-foreground flex-1 text-xs">
                          Click a mesh in the viewport or pick a name to color
                          it individually.
                        </p>
                      </div>
                      <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                        {meshList.length === 0 ? (
                          <p className="text-muted-foreground text-xs">
                            Upload a model to reveal its meshes.
                          </p>
                        ) : (
                          meshList.map((mesh) => {
                            const isActive = mesh.id === selectedMeshId;
                            const indicatorColor =
                              meshColorOverrides[mesh.id] ??
                              customization.color;
                            return (
                              <button
                                key={mesh.id}
                                type="button"
                                onClick={() => handleMeshSelection(mesh.id)}
                                className={`flex w-full items-center justify-between rounded-lg border p-3 text-sm transition-colors ${isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                              >
                                <span className="truncate">{mesh.name}</span>
                                <span
                                  className="border-border h-4 w-4 rounded-full border"
                                  style={{ backgroundColor: indicatorColor }}
                                />
                              </button>
                            );
                          })
                        )}
                      </div>
                      {selectedMeshId && (
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">
                            Color for selected mesh
                          </Label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={selectedMeshColor}
                              onChange={(e) =>
                                handleMeshColorChange(e.target.value)
                              }
                              className="border-border h-10 w-14 cursor-pointer rounded border"
                            />
                            <Input
                              value={selectedMeshColor}
                              onChange={(e) =>
                                handleMeshColorChange(e.target.value)
                              }
                              className="h-10 flex-1 text-sm"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={resetSelectedMeshColor}
                            >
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
                          updateCustomization(
                            (prev) => ({
                              ...prev,
                              color,
                              useGradient: false,
                            }),
                            { activateOverride: true },
                          );
                          window.dispatchEvent(
                            new CustomEvent("colorSelected", { detail: color }),
                          );
                        }}
                        material={customization.material as any}
                      />
                    </div>
                  </TabsContent>

                  <TabsContent value="material" className="mt-4 space-y-4">
                    <div>
                      <Label className="mb-3 block text-sm font-medium">
                        Material Type
                      </Label>
                      <div className="grid gap-2">
                        {MATERIAL_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            onClick={() =>
                              updateCustomization(
                                (prev) => ({
                                  ...prev,
                                  material: preset.id as any,
                                  roughness: preset.roughness,
                                  metalness: preset.metalness,
                                }),
                                { activateOverride: true },
                              )
                            }
                            className={`rounded-lg border-2 p-4 text-left transition-all ${
                              customization.material === preset.id
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-primary/50"
                            } `}
                          >
                            <p className="text-sm font-medium">{preset.name}</p>
                            <p className="text-muted-foreground mt-1 text-xs">
                              Roughness: {preset.roughness} • Metalness:{" "}
                              {preset.metalness}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <Label className="mb-2 block text-sm font-medium">
                          Roughness: {customization.roughness.toFixed(2)}
                        </Label>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.01"
                          value={customization.roughness}
                          onChange={(e) =>
                            updateCustomization(
                              (prev) => ({
                                ...prev,
                                roughness: Number.parseFloat(e.target.value),
                                material: "standard",
                              }),
                              { activateOverride: true },
                            )
                          }
                          className="bg-muted h-2 w-full cursor-pointer appearance-none rounded-lg"
                        />
                      </div>

                      <div>
                        <Label className="mb-2 block text-sm font-medium">
                          Metalness: {customization.metalness.toFixed(2)}
                        </Label>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.01"
                          value={customization.metalness}
                          onChange={(e) =>
                            updateCustomization(
                              (prev) => ({
                                ...prev,
                                metalness: Number.parseFloat(e.target.value),
                                material: "standard",
                              }),
                              { activateOverride: true },
                            )
                          }
                          className="bg-muted h-2 w-full cursor-pointer appearance-none rounded-lg"
                        />
                      </div>

                      <div className="border-border/50 flex items-center gap-2 border-t pt-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="flex-1 text-xs"
                          onClick={() => {
                            updateCustomization(
                              {
                                color: "#d1d5db",
                                material: "matte",
                                roughness: 1.0,
                                metalness: 0.0,
                                useGradient: false,
                              },
                              { activateOverride: false },
                            );
                            setMeshColorOverrides({});
                            setSelectedMeshId(null);
                          }}
                        >
                          Reset Design
                        </Button>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="decorations" className="mt-4 space-y-6">
                    <div className="space-y-4">
                      <div className="bg-secondary/30 border-border/50 rounded-xl border p-4">
                        <h3 className="mb-2 text-sm font-medium">
                          Design Editor
                        </h3>
                        <div
                          className="border-border/50 relative flex justify-center overflow-hidden rounded-lg border bg-white"
                          style={{ width: 300, height: 300 }}
                        >
                          <div
                            style={{
                              transform: `scale(${300 / TEXTURE_SIZE})`,
                              transformOrigin: "top left",
                              width: TEXTURE_SIZE,
                              height: TEXTURE_SIZE,
                              position: "relative",
                              zIndex: 5,
                            }}
                          >
                            <TextureEditor
                              ref={textureEditorRef}
                              width={TEXTURE_SIZE} // Texture generation size
                              height={TEXTURE_SIZE}
                              layers={layers}
                              selectedLayerId={selectedLayerId}
                              onLayerSelect={setSelectedLayerId}
                              onLayerUpdate={handleLayerUpdate}
                              onTextureUpdate={handleTextureUpdate}
                              uvOverlayUrl={uvOverlayUrl || undefined}
                              uvBounds={uvBounds}
                              targetSize={(() => {
                                const size = targetDims?.size ?? modelDims;
                                return size
                                  ? { x: size.x, y: size.y, z: size.z }
                                  : null;
                              })()}
                              showWatermarkOverlay={showWatermarkOverlay}
                              placeholderTextColor={mainAutoTextColor}
                              watermarkUrl={mainWatermarkLogo}
                              watermarkOpacity={0.25}
                              stickerMaterial={
                                customization.labelFinish.stickerMaterial
                              }
                              labelFinishes={customization.labelFinish.finishes}
                              extraFinishes={
                                customization.labelFinish.extraFinishes
                              }
                            />
                          </div>
                        </div>
                        <p className="text-muted-foreground mt-2 text-center text-xs">
                          Drag, resize and rotate elements on the canvas
                        </p>
                        {selectedLayerId && (
                          <div className="bg-primary/10 border-primary/20 mt-3 rounded-lg border p-2">
                            <p className="text-primary text-center text-xs">
                              💡 Click and drag on the 3D model to reposition
                              this element
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Controls */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="col-span-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-[11px] font-semibold text-slate-700">
                              Placement Target
                            </Label>
                            <span className="text-[10px] font-semibold text-slate-500">
                              {layerPlacementMode === "ask"
                                ? "Ask each time"
                                : layerPlacementMode === "main"
                                  ? "Main Label"
                                  : "Top Cap"}
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-3 gap-1">
                            {(
                              [
                                { id: "ask", label: "Ask" },
                                { id: "main", label: "Main" },
                                { id: "cap", label: "Top" },
                              ] as const
                            ).map((option) => (
                              <Button
                                key={option.id}
                                type="button"
                                size="sm"
                                variant={
                                  layerPlacementMode === option.id
                                    ? "secondary"
                                    : "outline"
                                }
                                className="h-8 text-xs"
                                disabled={option.id === "cap" && !hasCap}
                                onClick={() => setLayerPlacementMode(option.id)}
                              >
                                {option.label}
                              </Button>
                            ))}
                          </div>
                          {!hasCap && (
                            <p className="mt-1 text-[10px] text-slate-500">
                              Top cap not detected for this model.
                            </p>
                          )}
                        </div>
                        <Button
                          onClick={handleAddTextRequest}
                          variant="outline"
                          className="flex items-center gap-2"
                        >
                          <Type className="h-4 w-4" /> Add Text
                        </Button>
                        <Button
                          onClick={handleAddImageRequest}
                          variant="outline"
                          className="flex items-center gap-2"
                        >
                          <ImageIcon className="h-4 w-4" /> Add Image
                        </Button>
                      </div>

                      {placementPrompt && hasCap && (
                        <div className="border-border/60 bg-muted/40 mt-3 rounded-lg border p-3">
                          <p className="text-xs font-medium text-gray-700">
                            Place this {placementPrompt.type} on:
                          </p>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <Button
                              variant="secondary"
                              className="text-xs"
                              onClick={() => {
                                setPlacementPrompt(null);
                                if (placementPrompt.type === "text") {
                                  addTextLayer();
                                } else {
                                  setShowWatermarkOverlay(true);
                                  mainImageInputRef.current?.click();
                                }
                              }}
                            >
                              Main Label
                            </Button>
                            <Button
                              variant="secondary"
                              className="text-xs"
                              onClick={() => {
                                setPlacementPrompt(null);
                                if (placementPrompt.type === "text") {
                                  addCapTextLayer();
                                } else {
                                  setCapShowWatermarkOverlay(true);
                                  capImageInputRef.current?.click();
                                }
                              }}
                            >
                              Top Cap
                            </Button>
                          </div>
                          <div className="mt-2 flex justify-end">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setPlacementPrompt(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Properties Panel for Selected Layer */}
                      {selectedLayerId && (
                        <div className="bg-secondary/30 border-border/50 space-y-3 rounded-xl border p-4">
                          {/* ... existing layer properties ... */}
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-semibold">
                              Layer Properties
                            </h4>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive h-6 w-6"
                              onClick={() => removeLayer(selectedLayerId)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          {layers.find((l) => l.id === selectedLayerId)
                            ?.type === "text" && (
                            <div className="space-y-2">
                              <Label className="text-xs">Text Content</Label>
                              <Input
                                value={
                                  layers.find((l) => l.id === selectedLayerId)
                                    ?.content
                                }
                                onChange={(e) =>
                                  handleLayerUpdate(selectedLayerId, {
                                    content: e.target.value,
                                  })
                                }
                              />
                              <div className="flex gap-2">
                                <input
                                  type="color"
                                  value={
                                    layers.find((l) => l.id === selectedLayerId)
                                      ?.color
                                  }
                                  onChange={(e) =>
                                    handleLayerUpdate(selectedLayerId, {
                                      color: e.target.value,
                                    })
                                  }
                                  className="h-8 w-8 cursor-pointer rounded border"
                                />
                                <Input
                                  type="number"
                                  placeholder="Size"
                                  value={
                                    layers.find((l) => l.id === selectedLayerId)
                                      ?.fontSize
                                  }
                                  onChange={(e) =>
                                    handleLayerUpdate(selectedLayerId, {
                                      fontSize: Number(e.target.value),
                                    })
                                  }
                                  className="h-8 flex-1"
                                />
                              </div>
                            </div>
                          )}

                          {layers.find((l) => l.id === selectedLayerId)
                            ?.type === "image" && (
                            <div className="space-y-2">
                              <Label className="text-xs">Image Actions</Label>
                              {/* FIT TO UV removed as it's specific to main label */}
                            </div>
                          )}
                        </div>
                      )}

                      {/* CAP CUSTOMIZATION SECTION */}
                      {hasCap && (
                        <div className="mt-6 border-t pt-6">
                          <div className="mb-4 flex items-center gap-2">
                            <div className="h-6 w-1 rounded-full bg-indigo-500" />
                            <h3 className="text-sm font-semibold">
                              Top Cap Design
                            </h3>
                          </div>

                          <div className="relative rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                            {/* Hidden Cap Editor */}
                            <div className="pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0">
                              <TextureEditor
                                ref={capTextureEditorRef}
                                width={512}
                                height={512}
                                layers={capLayers}
                                selectedLayerId={selectedCapLayerId}
                                onLayerSelect={setSelectedCapLayerId}
                                onLayerUpdate={updateCapLayer}
                                onTextureUpdate={setCapTextureCanvas}
                                uvBounds={capUvBounds}
                                targetSize={
                                  capTargetDims?.size
                                    ? {
                                        x: capTargetDims.size.x,
                                        y: capTargetDims.size.y,
                                        z: capTargetDims.size.z,
                                      }
                                    : null
                                }
                                showWatermarkOverlay={capShowWatermarkOverlay}
                                placeholderTextColor={capAutoTextColor}
                                watermarkUrl={capWatermarkLogo}
                                watermarkOpacity={0.25}
                                stickerMaterial={
                                  customization.labelFinish.stickerMaterial
                                }
                                labelFinishes={
                                  customization.labelFinish.finishes
                                }
                                extraFinishes={
                                  customization.labelFinish.extraFinishes
                                }
                              />
                            </div>

                            <div className="mb-4 grid grid-cols-2 gap-2">
                              <Button
                                onClick={addCapTextLayer}
                                variant="outline"
                                className="border-indigo-200 bg-white text-indigo-700 hover:bg-white/80"
                              >
                                <Type className="mr-2 h-4 w-4" /> Add Text
                              </Button>
                              <Label
                                htmlFor="global-image-upload-cap"
                                className="cursor-pointer"
                              >
                                <div className="flex h-10 items-center justify-center gap-2 rounded-md border border-indigo-200 bg-white px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-white/80">
                                  <ImageIcon className="h-4 w-4" /> Add Image
                                </div>
                              </Label>
                            </div>

                            {/* Cap Layers List */}
                            {capLayers.length > 0 && (
                              <div className="space-y-2">
                                <Label className="text-xs font-medium text-indigo-900">
                                  Cap Layers
                                </Label>
                                <div className="space-y-1">
                                  {capLayers.map((layer, i) => (
                                    <div
                                      key={layer.id}
                                      onClick={() =>
                                        setSelectedCapLayerId(layer.id)
                                      }
                                      className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm ${selectedCapLayerId === layer.id ? "border-indigo-500 bg-indigo-100" : "border-indigo-100 bg-white"}`}
                                    >
                                      {layer.type === "text" ? (
                                        <Type className="h-3 w-3" />
                                      ) : (
                                        <ImageIcon className="h-3 w-3" />
                                      )}
                                      <span className="flex-1 truncate">
                                        {layer.type === "text"
                                          ? layer.content
                                          : `Cap Image ${i + 1}`}
                                      </span>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 text-indigo-400 hover:text-red-500"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          removeCapLayer(layer.id);
                                        }}
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Cap Layer Props */}
                            {selectedCapLayerId && (
                              <div className="mt-3 rounded-lg border border-indigo-100 bg-white/50 p-2">
                                {capLayers.find(
                                  (l) => l.id === selectedCapLayerId,
                                )?.type === "text" && (
                                  <div className="space-y-2">
                                    <Input
                                      value={
                                        capLayers.find(
                                          (l) => l.id === selectedCapLayerId,
                                        )?.content
                                      }
                                      onChange={(e) =>
                                        updateCapLayer(selectedCapLayerId, {
                                          content: e.target.value,
                                        })
                                      }
                                      className="h-8 text-xs"
                                    />
                                    <div className="flex gap-2">
                                      <input
                                        type="color"
                                        value={
                                          capLayers.find(
                                            (l) => l.id === selectedCapLayerId,
                                          )?.color
                                        }
                                        onChange={(e) =>
                                          updateCapLayer(selectedCapLayerId, {
                                            color: e.target.value,
                                          })
                                        }
                                        className="h-6 w-6 rounded border"
                                      />
                                      <Input
                                        type="number"
                                        value={
                                          capLayers.find(
                                            (l) => l.id === selectedCapLayerId,
                                          )?.fontSize
                                        }
                                        onChange={(e) =>
                                          updateCapLayer(selectedCapLayerId, {
                                            fontSize: Number(e.target.value),
                                          })
                                        }
                                        className="h-6 flex-1 text-xs"
                                      />
                                    </div>
                                  </div>
                                )}

                                {/* Hint for positioning */}
                                <p className="mt-2 text-center text-[10px] text-indigo-500">
                                  Select &apos;Top&apos; view to position cap
                                  elements easily.
                                </p>
                              </div>
                            )}

                            <div className="mt-3 rounded-lg border border-indigo-100 bg-white/70 p-2">
                              <p className="text-[10px] font-semibold text-indigo-600">
                                Cap Texture Preview
                              </p>
                              {capTexturePreviewUrl ? (
                                <NextImage
                                  src={capTexturePreviewUrl}
                                  alt="Cap texture preview"
                                  width={96}
                                  height={96}
                                  className="mt-2 h-24 w-24 rounded border border-indigo-100 object-contain"
                                  unoptimized
                                />
                              ) : (
                                <p className="mt-2 text-[10px] text-indigo-400">
                                  No cap texture yet.
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Layer List */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">
                          Main Label Layers
                        </Label>
                        <div className="space-y-1">
                          {layers.map((layer, i) => (
                            <div
                              key={layer.id}
                              onClick={() => setSelectedLayerId(layer.id)}
                              className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm ${selectedLayerId === layer.id ? "border-primary bg-primary/10" : "border-border bg-background"} `}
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
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              </div>

              {/* Checkout Finish Menu */}
              <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                {/* Label Finishes */}
                <div className="space-y-2 pt-2">
                  <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
                    Label Finishes
                  </h4>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-gray-100 bg-white p-2">
                    <div className="space-y-1">
                      {LABEL_FINISH_OPTIONS.map((finish) => (
                        <label
                          key={finish}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={customization.labelFinish.finishes.includes(
                              finish,
                            )}
                            onChange={(e) => {
                              const newFinishes = applyExclusiveFinishSelection(
                                customization.labelFinish.finishes,
                                finish,
                                e.target.checked,
                              );
                              updateCustomization({
                                labelFinish: {
                                  ...customization.labelFinish,
                                  finishes: newFinishes,
                                },
                              });
                            }}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                          />
                          <span className="text-[11px] text-gray-700">
                            {finish}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Extra Finishes */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
                    Extra Finishes
                  </h4>
                  <div className="rounded-lg border border-gray-100 bg-white p-2">
                    <div className="space-y-1">
                      {["3D Raised UV", "Spot Foil"].map((finish) => (
                        <label
                          key={finish}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={customization.labelFinish.extraFinishes.includes(
                              finish,
                            )}
                            onChange={(e) => {
                              const newExtras = e.target.checked
                                ? [
                                    ...customization.labelFinish.extraFinishes,
                                    finish,
                                  ]
                                : customization.labelFinish.extraFinishes.filter(
                                    (f) => f !== finish,
                                  );
                              updateCustomization({
                                labelFinish: {
                                  ...customization.labelFinish,
                                  extraFinishes: newExtras,
                                },
                              });
                            }}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                          />
                          <span className="text-[11px] text-gray-700">
                            {finish}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sticker Material */}
                <div className="space-y-2 pb-2">
                  <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
                    Sticker Material
                  </h4>
                  <div className="rounded-lg border border-gray-100 bg-white p-2">
                    <div className="grid grid-cols-2 gap-1">
                      {[
                        "Holographic",
                        "Silver",
                        "White",
                        "Vinyl",
                        "Clear",
                        "Paper",
                        "Matte",
                      ].map((material) => (
                        <label
                          key={material}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={
                              customization.labelFinish.stickerMaterial ===
                              material
                            }
                            onChange={(e) => {
                              // Allow unchecking to clear selection, or behave like radio
                              if (e.target.checked) {
                                updateCustomization({
                                  labelFinish: {
                                    ...customization.labelFinish,
                                    stickerMaterial: material,
                                  },
                                });
                              } else {
                                updateCustomization({
                                  labelFinish: {
                                    ...customization.labelFinish,
                                    stickerMaterial: "", // Or default?
                                  },
                                });
                              }
                            }}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                          />
                          <span className="text-[11px] text-gray-700">
                            {material}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Add to Cart */}
              <div className="border-border space-y-4 border-t pt-4">
                <Button
                  onClick={handleAddToCart}
                  disabled={isAddingToCart}
                  className="shadow-primary/20 hover:shadow-primary/30 h-14 w-full text-base font-semibold shadow-lg transition-all duration-300 active:scale-[0.98]"
                  size="lg"
                >
                  {isAddingToCart ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="mr-2 h-5 w-5" />
                      Secure Checkout
                    </>
                  )}
                </Button>
              </div>

              {/* Summary */}
              <Card className="bg-muted/50 border-none p-4 shadow-inner">
                <h3 className="text-muted-foreground mb-3 text-xs font-bold tracking-widest uppercase">
                  Enterprise Configuration
                </h3>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Base Model</span>
                    <span className="font-medium">{currentCategory}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      Primary Finish
                    </span>
                    <span className="font-medium capitalize">
                      {customization.material}
                    </span>
                  </div>
                  {customization.labelFinish.finishes.length > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground">
                        Label Finishes
                      </span>
                      <div className="flex flex-wrap justify-end gap-1">
                        {customization.labelFinish.finishes.map((finish) => (
                          <span
                            key={finish}
                            className="rounded-sm bg-gray-200 px-1.5 py-0.5 text-[10px] font-medium text-gray-700"
                          >
                            {finish}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      Active Decorations
                    </span>
                    <span className="font-medium">{layers.length}</span>
                  </div>
                  <div className="border-border/50 flex items-center justify-between border-t pt-2">
                    <span className="text-muted-foreground">
                      Precision Controls
                    </span>
                    <span className="text-[10px] font-bold tracking-tighter text-emerald-500 uppercase">
                      Active
                    </span>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* Hidden Texture Editor for generating canvas */}
        {!isUploadDielineMode && (
          <div className="pointer-events-none absolute top-0 left-0 h-0 w-0 overflow-hidden opacity-0">
            <TextureEditor
              width={TEXTURE_SIZE}
              height={TEXTURE_SIZE}
              layers={layers}
              selectedLayerId={selectedLayerId}
              onLayerSelect={setSelectedLayerId}
              onLayerUpdate={handleLayerUpdate}
              onTextureUpdate={handleTextureUpdate}
              uvOverlayUrl={undefined}
              showWatermarkOverlay={showWatermarkOverlay}
              placeholderTextColor={mainAutoTextColor}
              watermarkUrl={mainWatermarkLogo}
              uvBounds={uvBounds}
              targetSize={(() => {
                const size = targetDims?.size ?? modelDims;
                return size
                  ? {
                      x: size.x,
                      y: size.y,
                      z: size.z,
                    }
                  : null;
              })()}
              stickerMaterial={customization.labelFinish.stickerMaterial}
              labelFinishes={customization.labelFinish.finishes}
              extraFinishes={customization.labelFinish.extraFinishes}
              interactive={false}
            />
          </div>
        )}

        {/* Floating Zoom Controls removed */}
      </MockupLayout>
    </>
  );
}

/* Temporarily commented out useGLTF.preload
  useGLTF.preload(
    "/models/30 DRAM GLB/30 DRAM CLEAR.glb",
    true,
    true,
    (loader) => {
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(
        "https://www.gstatic.com/draco/versioned/decoders/1.5.7/",
      );
      (loader as any).setDRACOLoader(dracoLoader);
    },
  );
  */
