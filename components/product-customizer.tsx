"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import NextImage from "next/image";
import { useRouter, useSearchParams } from "next/navigation";

import { addToCart } from "@/app/actions/cart";
import { detectUserCurrency } from "@/app/actions/location";
// ─── Custom hooks ───────────────────────────────────────────────────
import {
  useAiGeneration,
  useBackgroundSettings,
  useCameraViews,
  useDeviceProfile,
  useModelCategories,
  useVideoExport,
} from "@/hooks";
// ─── Extracted modules ──────────────────────────────────────────────
import type {
  CustomizationState,
  CustomizationUpdater,
  DesignLayer,
  DielineFeatureAction,
  MeshInfo,
  TargetFoundData,
  UvBounds,
} from "@/types/customizer";
import type { Vec3 } from "@/types/customizer";
import { AnimatePresence, motion } from "framer-motion";
import {
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Hand,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LockOpen,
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

import { AdvancedColorPicker } from "@/components/ui/advanced-color-picker";
import { Button } from "@/components/ui/button";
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
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { MockupLayout } from "@/components/mockup-layout";
import { ModelErrorBoundary } from "@/components/model-error-boundary";
import { TextureEditor } from "@/components/texture-editor";
import {
  BabylonViewer,
  type BabylonViewerHandle,
} from "@/components/three/babylon-viewer";

import {
  CAMERA_VIEW_PRESETS,
  COLOR_OPTIONS,
  DIELINE_DIMENSIONS,
  FONT_FAMILIES,
  MATERIALS,
  MATERIAL_PRESETS,
  MODEL_PRESETS,
  STEPS,
  VIDEO_PRESETS,
  normalizeMaterialId,
  normalizeModelUrl,
} from "@/lib/constants";
import { getCurrencyData } from "@/lib/currency";
import { applyDielineOverlay } from "@/lib/dieline";
import {
  LABEL_FINISH_OPTIONS,
  applyExclusiveExtraFinishSelection,
  applyExclusiveFinishSelection,
  getLabelFinishMaterialProps,
} from "@/lib/label-finish";
import { cleanCategoryName } from "@/lib/model-categories";
import {
  getCategoryDisplayName,
  matchShopifyProductToModel,
} from "@/lib/shopify-model-matcher";
import { getContrastTextColor, toast } from "@/lib/texture-utils";

import { type BackgroundSettings } from "./mockup-layout";

const MAX_LAYER_IMAGE_DIMENSION = 2048;
const MAX_CAP_IMAGE_DIMENSION = 1024;
const MAX_SAVED_AI_IMAGES = 12;
const MAX_SAVED_AI_IMAGE_DATA_URL_LENGTH = 1_800_000;

interface PerfDebugStats {
  uiFps: number | null;
  engineFps: number | null;
  liveRenderDpr: number | null;
  cssWidth: number | null;
  cssHeight: number | null;
  bufferWidth: number | null;
  bufferHeight: number | null;
  meshes: number | null;
  visibleMeshes: number | null;
  materials: number | null;
  textures: number | null;
  heapUsedMb: number | null;
  heapLimitMb: number | null;
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  networkType: string | null;
  timestamp: number;
}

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
  const ownedModelObjectUrlsRef = useRef<Set<string>>(new Set());
  const modelBlobCleanupTimeoutRef = useRef<number | null>(null);

  const revokeBlobUrl = useCallback((url: string | null) => {
    if (!url || !url.startsWith("blob:")) return;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, []);

  const releaseOwnedModelObjectUrls = useCallback(
    (activeUrl?: string | null) => {
      for (const url of ownedModelObjectUrlsRef.current) {
        if (activeUrl && url === activeUrl) continue;
        revokeBlobUrl(url);
        ownedModelObjectUrlsRef.current.delete(url);
      }
    },
    [revokeBlobUrl],
  );

  useEffect(() => {
    if (modelBlobCleanupTimeoutRef.current !== null) {
      window.clearTimeout(modelBlobCleanupTimeoutRef.current);
      modelBlobCleanupTimeoutRef.current = null;
    }

    // Delay cleanup so transient model URL resets (retry flow) don't revoke
    // the same blob URL before it's re-applied.
    modelBlobCleanupTimeoutRef.current = window.setTimeout(() => {
      releaseOwnedModelObjectUrls(modelUrl);
      modelBlobCleanupTimeoutRef.current = null;
    }, 1500);

    return () => {
      if (modelBlobCleanupTimeoutRef.current !== null) {
        window.clearTimeout(modelBlobCleanupTimeoutRef.current);
        modelBlobCleanupTimeoutRef.current = null;
      }
    };
  }, [modelUrl, releaseOwnedModelObjectUrls]);

  useEffect(() => {
    return () => {
      if (modelBlobCleanupTimeoutRef.current !== null) {
        window.clearTimeout(modelBlobCleanupTimeoutRef.current);
        modelBlobCleanupTimeoutRef.current = null;
      }
      releaseOwnedModelObjectUrls(null);
    };
  }, [releaseOwnedModelObjectUrls]);

  // ─── Custom hooks ─────────────────────────────────────────────────
  const {
    deviceTier,
    enableBvh,
    enableShadows,
    renderDpr,
    setRenderDpr,
    minRenderDpr,
    maxRenderDpr,
    previewDpr,
    mainAntialias,
    mainPrecision,
    useReducedEffects,
    pipPreviewDpr,
    TEXTURE_SIZE,
    getMainViewerCanvas,
    scheduleIdleTask,
  } = useDeviceProfile();
  const mainViewerRef = useRef<BabylonViewerHandle | null>(null);
  const [showPerfHud, setShowPerfHud] = useState(false);
  const [debugClientInfo, setDebugClientInfo] = useState("Unavailable");
  const [perfStats, setPerfStats] = useState<PerfDebugStats>({
    uiFps: null,
    engineFps: null,
    liveRenderDpr: null,
    cssWidth: null,
    cssHeight: null,
    bufferWidth: null,
    bufferHeight: null,
    meshes: null,
    visibleMeshes: null,
    materials: null,
    textures: null,
    heapUsedMb: null,
    heapLimitMb: null,
    hardwareConcurrency: null,
    deviceMemoryGb: null,
    networkType: null,
    timestamp: Date.now(),
  });

  useEffect(() => {
    const platform = navigator.platform || "unknown-platform";
    const ua = navigator.userAgent || "unknown-user-agent";
    setDebugClientInfo(`${platform} | ${ua}`);
  }, []);

  useEffect(() => {
    const query = searchParams?.get("debugPerf");
    const fromQuery = query === "1" || query?.toLowerCase() === "true";
    const fromStorage =
      typeof window !== "undefined" &&
      window.localStorage.getItem("debugPerfHud") === "1";
    const enabled = fromQuery || fromStorage;
    setShowPerfHud(enabled);
    if (fromQuery && typeof window !== "undefined") {
      window.localStorage.setItem("debugPerfHud", "1");
    }
  }, [searchParams]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.key.toLowerCase() !== "d") return;
      event.preventDefault();
      setShowPerfHud((prev) => {
        const next = !prev;
        if (typeof window !== "undefined") {
          window.localStorage.setItem("debugPerfHud", next ? "1" : "0");
        }
        return next;
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!showPerfHud) return;

    let rafId = 0;
    let frameCount = 0;
    let lastFpsAt = performance.now();

    const updateUiFps = (now: number) => {
      frameCount++;
      const elapsed = now - lastFpsAt;
      if (elapsed >= 500) {
        const nextUiFps = Number(((frameCount * 1000) / elapsed).toFixed(1));
        setPerfStats((prev) => ({
          ...prev,
          uiFps: nextUiFps,
          timestamp: Date.now(),
        }));
        frameCount = 0;
        lastFpsAt = now;
      }
      rafId = requestAnimationFrame(updateUiFps);
    };
    rafId = requestAnimationFrame(updateUiFps);

    const sample = () => {
      const viewer = mainViewerRef.current;
      const canvas = viewer?.getCanvas() ?? getMainViewerCanvas();
      const engine = viewer?.getEngine();
      const scene = viewer?.getScene();
      const perf = performance as Performance & {
        memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
      };
      const nav = navigator as Navigator & {
        deviceMemory?: number;
        connection?: { effectiveType?: string };
      };

      const heapUsedMb = perf.memory
        ? Number((perf.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1))
        : null;
      const heapLimitMb = perf.memory
        ? Number((perf.memory.jsHeapSizeLimit / (1024 * 1024)).toFixed(1))
        : null;

      const visibleMeshes = scene
        ? scene.meshes.reduce(
            (count, mesh) => (mesh.isVisible ? count + 1 : count),
            0,
          )
        : null;

      setPerfStats((prev) => ({
        ...prev,
        engineFps: engine ? Number(engine.getFps().toFixed(1)) : null,
        liveRenderDpr: engine
          ? Number((1 / engine.getHardwareScalingLevel()).toFixed(2))
          : null,
        cssWidth: canvas ? Math.round(canvas.clientWidth) : null,
        cssHeight: canvas ? Math.round(canvas.clientHeight) : null,
        bufferWidth: canvas ? canvas.width : null,
        bufferHeight: canvas ? canvas.height : null,
        meshes: scene?.meshes.length ?? null,
        visibleMeshes,
        materials: scene?.materials.length ?? null,
        textures: scene?.textures.length ?? null,
        heapUsedMb,
        heapLimitMb,
        hardwareConcurrency: navigator.hardwareConcurrency ?? null,
        deviceMemoryGb:
          typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
        networkType: nav.connection?.effectiveType ?? null,
        timestamp: Date.now(),
      }));
    };

    sample();
    const intervalId = window.setInterval(sample, 1000);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(intervalId);
    };
  }, [getMainViewerCanvas, showPerfHud]);

  const {
    isCameraDockOpen,
    setIsCameraDockOpen,
    cameraViewAction,
    setCameraViewAction,
    activeCameraViewKey,
    setActiveCameraViewKey,
    savedCameraViews,
    handleCameraPoseChange,
    applyCameraPreset,
    applySavedCameraView,
    handleSaveCameraView,
  } = useCameraViews();

  const {
    backgroundSettings,
    setBackgroundSettings,
    bgAiPrompt,
    setBgAiPrompt,
    isBgAiGenerating,
    handleBgAiGenerate,
    handleBgImageUpload,
  } = useBackgroundSettings();

  const {
    activeAnimation,
    isRecording,
    videoFormat,
    setVideoFormat,
    videoPresetTab,
    setVideoPresetTab,
    handlePreviewVideo,
    handleExportVideo,
  } = useVideoExport(getMainViewerCanvas);

  const {
    modelCategories,
    setModelCategories,
    searchQuery,
    setSearchQuery,
    modelCategoryFilter,
    setModelCategoryFilter,
    filteredCategories,
    groupedCategories,
    availableCategoryFilters,
    allModelsWithCategory,
    displayModels,
    activeModelConfig,
    isCapDisabled,
    activePrintAreaMeshName,
    fetchModels,
  } = useModelCategories({
    modelUrl,
    setModelUrl,
    setCurrentCategory,
    deviceTier,
    scheduleIdleTask,
    shopifyTitle,
    shopifyHandle,
  });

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

  // Model loading state — driven by BabylonViewer's onMeshesReady callback
  const [isModelLoading, setIsModelLoading] = useState(false);

  // Mark loading complete when meshes are ready
  const handleMeshesReadyWithLoading = useCallback((_meshes: MeshInfo[]) => {
    setIsModelLoading(false);
  }, []);

  // When modelUrl changes, mark as loading until meshes arrive
  useEffect(() => {
    if (modelUrl) setIsModelLoading(true);
  }, [modelUrl]);

  const [isGlobalMaterialOverrideActive, setIsGlobalMaterialOverrideActive] =
    useState(false);
  const [zoomAction, setZoomAction] = useState<{
    type: "in" | "out" | "reset";
    timestamp: number;
  } | null>(null);

  // 2D Dieline Editor Mode
  const [isDielineEditorOpen, setIsDielineEditorOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0); // Current step index
  const [editorSidebarTab, setEditorSidebarTab] = useState<
    "uploads" | "elements" | "inspirations"
  >("uploads");
  const [isMobileViewport, setIsMobileViewport] = useState(false);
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
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobileViewport(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // Removed automatic hiding of 3D preview on mobile
  // The 3D preview should remain visible at all times after placing design
  // useEffect(() => {
  //   if (isMobileViewport && showDielinePreview3D) {
  //     setShowDielinePreview3D(false);
  //   }
  // }, [isMobileViewport, showDielinePreview3D]);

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
    center: Vec3;
    size: Vec3;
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

  const loadImageFromSource = useCallback(
    (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Failed to decode image."));
        img.src = src;
      }),
    [],
  );

  const optimizeImageSource = useCallback(
    async (
      source: Blob | string,
      options: { maxDimension?: number; quality?: number } = {},
    ): Promise<string> => {
      const { maxDimension = MAX_LAYER_IMAGE_DIMENSION, quality = 0.9 } =
        options;

      if (
        typeof source === "string" &&
        source.startsWith("data:") &&
        source.length <= 220_000
      ) {
        return source;
      }

      const tempObjectUrl =
        typeof source === "string" ? null : URL.createObjectURL(source);
      const sourceUrl =
        tempObjectUrl ?? (typeof source === "string" ? source : null);
      if (!sourceUrl) {
        throw new Error("Invalid image source.");
      }

      try {
        const image = await loadImageFromSource(sourceUrl);
        const sourceWidth = Math.max(1, image.naturalWidth || image.width || 1);
        const sourceHeight = Math.max(
          1,
          image.naturalHeight || image.height || 1,
        );

        const dimensionCap = Math.max(256, Math.floor(maxDimension));
        const scale = Math.min(
          1,
          dimensionCap / Math.max(sourceWidth, sourceHeight),
        );
        const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
        const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext("2d", { alpha: true });
        if (!ctx) {
          throw new Error("Failed to initialize image processing canvas.");
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

        const webpDataUrl = canvas.toDataURL("image/webp", quality);
        const pngDataUrl = canvas.toDataURL("image/png");
        if (!webpDataUrl.startsWith("data:image/webp")) {
          return pngDataUrl;
        }
        return webpDataUrl.length < pngDataUrl.length
          ? webpDataUrl
          : pngDataUrl;
      } catch (error) {
        if (typeof source === "string") {
          return source;
        }
        throw error instanceof Error
          ? error
          : new Error("Failed to normalize image.");
      } finally {
        if (tempObjectUrl) {
          revokeBlobUrl(tempObjectUrl);
        }
      }
    },
    [loadImageFromSource, revokeBlobUrl],
  );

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

  const handleCapImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) {
      e.target.value = "";
      return;
    }

    try {
      const source = await optimizeImageSource(file, {
        maxDimension: MAX_CAP_IMAGE_DIMENSION,
        quality: 0.9,
      });
      const img = await loadImageFromSource(source);
      const aspect = img.width / Math.max(1, img.height);
      const placement = getCapPlacement();
      const baseW = aspect >= 1 ? 512 : 512 * aspect;
      const baseH = aspect >= 1 ? 512 / aspect : 512;
      const coverScale =
        Math.min(placement.width / baseW, placement.height / baseH) * 0.95;
      const scale = Math.max(0.6, Math.min(2.5, coverScale));
      const newLayer: DesignLayer = {
        id: crypto.randomUUID(),
        type: "image",
        content: source,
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
    } catch (error) {
      console.error("[Uploads] Cap image upload failed:", error);
      toast.error("Could not process the cap image.");
    } finally {
      // Reset so the same file can be re-selected
      e.target.value = "";
    }
  };

  const handleCapTargetFound = useCallback(
    (data: {
      uvBounds?: UvBounds;
      size?: Vec3;
      center?: Vec3;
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
          center: data.center ?? { x: 0, y: 0, z: 0 },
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

  const [locale, setLocale] = useState("en-US");
  const [autoRotate, setAutoRotate] = useState(false);
  const [activeTool, setActiveTool] = useState<"select" | "hand">("select");
  const [exportFormat, setExportFormat] = useState<"png" | "jpg" | "webp">(
    "png",
  );
  const [exportResolution, setExportResolution] = useState<"1k" | "2k" | "4k">(
    "4k",
  );
  const [exportQuality, setExportQuality] = useState(90);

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
  const currentStep = STEPS[stepIndex];
  const isUploadDielineMode =
    isDielineEditorOpen && currentStep.id === "upload";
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
          fetchModels();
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
    fetchModels();
  }, [fetchModels, router, searchParams]);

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

  // Current dieline dimensions based on model category
  const currentDielineDims = useMemo(() => {
    return DIELINE_DIMENSIONS[currentCategory] || DIELINE_DIMENSIONS.default;
  }, [currentCategory]);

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
    center: Vec3;
    size: Vec3;
  } | null>(null);
  const [modelDims, setModelDims] = useState<Vec3 | null>(null);
  const [uvBounds, setUvBounds] = useState<UvBounds | null>(null);
  const [uvOverlayUrl, setUvOverlayUrl] = useState<string | null>(null);
  const [dielineEdgesUrl, setDielineEdgesUrl] = useState<string | null>(null);
  const lastTargetSignatureRef = useRef<string>("");

  const vectorsEqual = (a?: Vec3 | null, b?: Vec3 | null) => {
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

  const addImageLayer = useCallback(
    (url: string) => {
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
        const scale = Math.max(
          0.3,
          Math.min(3, Math.min(fitScaleW, fitScaleH)),
        );
        setLayers((prev) =>
          prev.map((layer) =>
            layer.id === id
              ? clampLayerPosition({
                  ...layer,
                  imageAspect: aspect,
                  scale,
                  // Keep the layer centered in the UV area after scaling
                  x: defaultLayerCenter.x,
                  y: defaultLayerCenter.y,
                })
              : layer,
          ),
        );
      };
      img.src = url;
    },
    [
      IMAGE_BASE_SIZE,
      TEXTURE_SIZE,
      clampLayerPosition,
      defaultImageScale,
      defaultLayerCenter,
      uvBounds,
    ],
  );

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

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      e.target.value = "";
      return;
    }

    try {
      const source = await optimizeImageSource(file, {
        maxDimension: MAX_LAYER_IMAGE_DIMENSION,
        quality: 0.9,
      });
      addImageLayer(source);
    } catch (error) {
      console.error("[Uploads] File upload failed:", error);
      toast.error("Could not process the uploaded image.");
    } finally {
      // Reset so the same file can be re-selected
      e.target.value = "";
    }
  };

  const handleAddImageFromUrl = useCallback(async () => {
    const value = uploadUrlInput.trim();
    if (!value) return;

    setIsAddingUploadUrl(true);
    try {
      const response = await fetch(value);
      if (!response.ok) throw new Error("Could not fetch image URL.");
      const blob = await response.blob();
      const normalized = await optimizeImageSource(blob, {
        maxDimension: MAX_LAYER_IMAGE_DIMENSION,
        quality: 0.9,
      });
      addImageLayer(normalized);
      setUploadUrlInput("");
      toast.success("Image imported from URL.");
    } catch (error) {
      console.error("[Uploads] URL import failed:", error);
      toast.error("Could not import from URL. Try uploading the file.");
    } finally {
      setIsAddingUploadUrl(false);
    }
  }, [addImageLayer, optimizeImageSource, uploadUrlInput]);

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
        const normalized = await optimizeImageSource(blob, {
          maxDimension: MAX_LAYER_IMAGE_DIMENSION,
          quality: 0.9,
        });
        addImageLayer(normalized);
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
  }, [addImageLayer, optimizeImageSource]);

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
    if (!file) {
      e.target.value = "";
      return;
    }

    if (!file.name.match(/\.(glb|gltf)$/i)) {
      toast.error("Invalid file type: Please upload a GLB or GLTF file");
      e.target.value = "";
      return;
    }

    setIsUploading(true);
    try {
      const url = URL.createObjectURL(file);
      ownedModelObjectUrlsRef.current.add(url);
      setModelUrl(url);
      toast.success(`${file.name} loaded successfully!`);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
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
        const images = JSON.parse(stored) as Array<{
          id: string;
          prompt: string;
          imageData: string;
          createdAt: number;
          expiresAt: number;
        }>;
        const now = Date.now();
        const valid = images
          .filter(
            (img) =>
              img.expiresAt > now &&
              typeof img.imageData === "string" &&
              img.imageData.length > 0 &&
              img.imageData.length <= MAX_SAVED_AI_IMAGE_DATA_URL_LENGTH,
          )
          .slice(0, MAX_SAVED_AI_IMAGES);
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

  const handleApplyAiImage = async () => {
    if (!aiGeneratedImage) return;
    try {
      const normalized = await optimizeImageSource(aiGeneratedImage, {
        maxDimension: MAX_LAYER_IMAGE_DIMENSION,
        quality: 0.9,
      });
      addImageLayer(normalized);
      toast.success("AI image applied to design!");
    } catch (error) {
      console.error("[AI] Failed to apply generated image:", error);
      toast.error("Could not apply generated image.");
    }
  };

  const handleSaveAiImage = async () => {
    if (!aiGeneratedImage) return;

    let optimizedImageData = aiGeneratedImage;
    try {
      optimizedImageData = await optimizeImageSource(aiGeneratedImage, {
        maxDimension: MAX_LAYER_IMAGE_DIMENSION,
        quality: 0.86,
      });
    } catch (error) {
      console.warn(
        "[AI] Saving original image because optimization failed:",
        error,
      );
    }

    if (optimizedImageData.length > MAX_SAVED_AI_IMAGE_DATA_URL_LENGTH) {
      toast.error(
        "Image is too large to save. Try generating a simpler design.",
      );
      return;
    }

    const now = Date.now();
    const newImage = {
      id: `ai-${now}-${Math.random().toString(36).slice(2, 9)}`,
      prompt: aiPrompt,
      imageData: optimizedImageData,
      createdAt: now,
      expiresAt: now + 3 * 24 * 60 * 60 * 1000, // 3 days
    };

    const updated = [newImage, ...savedAiImages]
      .filter(
        (img) =>
          typeof img.imageData === "string" &&
          img.imageData.length > 0 &&
          img.imageData.length <= MAX_SAVED_AI_IMAGE_DATA_URL_LENGTH,
      )
      .slice(0, MAX_SAVED_AI_IMAGES);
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
                              const newExtras =
                                applyExclusiveExtraFinishSelection(
                                  customization.labelFinish.extraFinishes,
                                  finish,
                                  e.target.checked,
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
                  <h3 className="text-sm font-bold">Select 3D Model</h3>
                  <p className="text-muted-foreground text-[10px]">
                    {modelCategories.length} categories &middot;{" "}
                    {modelCategories.reduce((s, c) => s + c.models.length, 0)}{" "}
                    models
                  </p>
                </div>

                <div className="flex h-full flex-col gap-2 overflow-hidden">
                  {/* Search */}
                  <div className="relative px-1">
                    <Search className="text-muted-foreground absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search models…"
                      className="h-8 pl-8 text-xs"
                    />
                  </div>

                  {/* Grouped Category Dropdown */}
                  <div className="px-1">
                    <Select
                      value={modelCategoryFilter}
                      onValueChange={(val) => {
                        setModelCategoryFilter(val);
                        setSearchQuery("");
                      }}
                    >
                      <SelectTrigger className="h-8 w-full text-xs">
                        <SelectValue placeholder="Select Category">
                          {cleanCategoryName(modelCategoryFilter)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-h-80">
                        {groupedCategories.map((g) => (
                          <SelectGroup key={g.group.id}>
                            <SelectLabel className="text-[10px] font-semibold tracking-wider text-gray-500 uppercase">
                              {g.group.icon} {g.group.label} ({g.totalModels})
                            </SelectLabel>
                            {g.categories.map((cat) => (
                              <SelectItem
                                key={cat.raw}
                                value={cat.raw}
                                className="text-xs"
                              >
                                <span className="flex items-center justify-between gap-2">
                                  <span>{cat.display}</span>
                                  <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] text-gray-500">
                                    {cat.modelCount}
                                  </span>
                                </span>
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Models Grid */}
                  <div className="flex-1 overflow-y-auto pr-1">
                    {displayModels.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 text-center">
                        <Box className="text-muted-foreground mb-2 h-8 w-8 opacity-40" />
                        <p className="text-muted-foreground text-xs">
                          No models found
                        </p>
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery("")}
                            className="text-primary mt-1 text-[10px] underline"
                          >
                            Clear search
                          </button>
                        )}
                      </div>
                    ) : (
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
                    )}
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
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-1 sm:gap-2 sm:p-2 md:flex-row md:gap-3 md:p-3 lg:p-4">
              {/* ─── Editor Left Sidebar ─── */}
              <div className="flex h-auto max-h-[45vh] min-h-0 shrink-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:h-full md:max-h-full md:w-[clamp(220px,22vw,300px)] md:flex-row md:rounded-2xl md:shadow-[0_6px_18px_rgba(15,23,42,0.08)]">
                {/* Icon rail */}
                <div className="flex w-full shrink-0 flex-row items-center gap-0.5 border-b border-slate-200 bg-white p-1 md:w-[54px] md:flex-col md:items-center md:border-r md:border-b-0 md:p-0 md:pt-2">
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
                      className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-medium transition-colors md:w-[48px] md:flex-none md:flex-col md:gap-0.5 md:px-1 md:py-1.5 md:text-[11px] ${
                        editorSidebarTab === tab.id
                          ? "bg-slate-900 text-white"
                          : "text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                      }`}
                    >
                      <tab.icon className="h-3.5 w-3.5 md:h-4 md:w-4 lg:h-[18px] lg:w-[18px]" />
                      <span className="hidden md:inline">{tab.label}</span>
                    </button>
                  ))}
                </div>

                {/* Content panel */}
                <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white md:w-[clamp(170px,18vw,240px)] md:flex-none">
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

                {/* Right Panel: 3D Preview + Package Color */}
                <div className="absolute top-2 right-2 z-40 flex max-w-[min(250px,80vw)] flex-col gap-2 sm:top-3 sm:right-3 lg:top-4 lg:right-4">
                  {/* 3D Preview Toggle - visible on all devices */}
                  <>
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
                          <BabylonViewer
                            className="absolute inset-0"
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
                            backgroundSettings={backgroundSettings}
                            deviceTier={deviceTier}
                            dpr={pipPreviewDpr}
                            viewerRole="pip"
                          />
                        </div>
                      </div>
                    )}
                  </>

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
              <BabylonViewer
                ref={mainViewerRef}
                className="absolute inset-0 h-full w-full"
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
                backgroundSettings={backgroundSettings}
                enableShadows={enableShadows || isRecording}
                deviceTier={deviceTier}
                dpr={renderDpr}
                preserveDrawingBuffer={false}
                viewerRole="main"
                onCanvasReady={(canvas) => {
                  canvas.dataset.viewerRole = "main";
                }}
                onError={(error) => {
                  console.error("[3D Viewer] Error:", error);
                  toast.error("Failed to load 3D model. Retrying...", {
                    duration: 3000,
                  });
                }}
              />
            </ModelErrorBoundary>

            {/* Model Loading Overlay */}
            {isModelLoading && (
              <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm transition-opacity duration-300">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
                  <span className="text-sm font-medium text-gray-600">
                    Loading Model…
                  </span>
                </div>
              </div>
            )}

            {showPerfHud && (
              <div className="pointer-events-none absolute top-3 left-3 z-[70] max-w-[min(92vw,360px)] rounded-lg border border-black/15 bg-black/80 p-3 text-[11px] leading-tight text-white backdrop-blur-sm">
                <div className="mb-1 font-semibold">
                  Performance Debug (Shift + D to toggle)
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono">
                  <span>UI FPS</span>
                  <span>{perfStats.uiFps ?? "-"}</span>
                  <span>Engine FPS</span>
                  <span>{perfStats.engineFps ?? "-"}</span>
                  <span>Device Tier</span>
                  <span>{deviceTier}</span>
                  <span>Target DPR</span>
                  <span>{renderDpr.toFixed(2)}</span>
                  <span>Live DPR</span>
                  <span>{perfStats.liveRenderDpr ?? "-"}</span>
                  <span>Canvas CSS</span>
                  <span>
                    {perfStats.cssWidth ?? "-"}x{perfStats.cssHeight ?? "-"}
                  </span>
                  <span>Canvas Buffer</span>
                  <span>
                    {perfStats.bufferWidth ?? "-"}x
                    {perfStats.bufferHeight ?? "-"}
                  </span>
                  <span>Meshes</span>
                  <span>
                    {perfStats.visibleMeshes ?? "-"} / {perfStats.meshes ?? "-"}
                  </span>
                  <span>Materials</span>
                  <span>{perfStats.materials ?? "-"}</span>
                  <span>Textures</span>
                  <span>{perfStats.textures ?? "-"}</span>
                  <span>Heap MB</span>
                  <span>
                    {perfStats.heapUsedMb ?? "-"} /{" "}
                    {perfStats.heapLimitMb ?? "-"}
                  </span>
                  <span>CPU Threads</span>
                  <span>{perfStats.hardwareConcurrency ?? "-"}</span>
                  <span>RAM (GB)</span>
                  <span>{perfStats.deviceMemoryGb ?? "-"}</span>
                  <span>Network</span>
                  <span>{perfStats.networkType ?? "-"}</span>
                </div>
                <div className="mt-2 text-[10px] break-all text-white/70">
                  {debugClientInfo}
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
