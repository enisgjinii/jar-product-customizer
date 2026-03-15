"use client";

import type React from "react";
import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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
  useOwnedModelObjectUrls,
  useProductCustomizerPerfDebug,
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
import { TextureEditor } from "@/components/texture-editor";
import type { BabylonViewerHandle } from "@/components/three/babylon-viewer";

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
import { uvBoundsEqual, vectorsEqual } from "@/lib/customizer-utils";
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
import { toast } from "@/lib/texture-utils";

import { type BackgroundSettings } from "../mockup-layout";

const MAX_LAYER_IMAGE_DIMENSION = 2048;
const MAX_CAP_IMAGE_DIMENSION = 1024;
const MAX_SAVED_AI_IMAGES = 12;
const MAX_SAVED_AI_IMAGE_DATA_URL_LENGTH = 1_800_000;
const NOOP = () => {};
const TOP_SURFACE_UNAVAILABLE_MESSAGE =
  "Top print area is not available for this model.";

const ColorStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.ColorStepSection }),
  ),
);
const MaterialStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.MaterialStepSection }),
  ),
);
const LayoutStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.LayoutStepSection }),
  ),
);
const FinishStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.FinishStepSection }),
  ),
);
const ModelsStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.ModelsStepSection }),
  ),
);
const BackgroundStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.BackgroundStepSection }),
  ),
);
const AiDesignStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.AiDesignStepSection }),
  ),
);
const ExportStepSection = lazy(() =>
  import("@/components/product-customizer/left-panel-sections").then(
    (module) => ({ default: module.ExportStepSection }),
  ),
);
const ProductCustomizerMainViewerArea = lazy(() =>
  import("@/components/product-customizer/main-viewer-area").then((module) => ({
    default: module.ProductCustomizerMainViewerArea,
  })),
);
const MobileDielineEditor = lazy(() =>
  import("@/components/product-customizer/mobile-dieline-editor").then(
    (module) => ({ default: module.MobileDielineEditor }),
  ),
);
const BabylonViewer = lazy(() =>
  import("@/components/three/babylon-viewer").then((module) => ({
    default: module.BabylonViewer,
  })),
);

type LayerPlacementSurface = "main" | "cap";
type LayerPlacementMode = "ask" | LayerPlacementSurface;

function StepSectionFallback() {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white/70 p-4">
      <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
      <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
      <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
      <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
    </div>
  );
}

function ViewerFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-white/70 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-2.5">
        <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-neutral-200 border-t-neutral-600" />
        <span className="text-xs font-medium tracking-wide text-neutral-500">
          Loading workspace...
        </span>
      </div>
    </div>
  );
}

function MiniViewerFallback() {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-100">
      <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
    </div>
  );
}

function resolveModelPlaceholderTextColor(modelUrl?: string | null) {
  const tokens = decodeURIComponent(String(modelUrl || ""))
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  const firstColorWord = tokens.find(
    (token) => token === "black" || token === "white",
  );

  if (firstColorWord === "black") return "#ffffff";
  if (firstColorWord === "white") return "#000000";
  return "#000000";
}

function getImageLayerBaseDimensions(aspect: number, baseSize: number) {
  const safeAspect = aspect > 0 ? aspect : 1;
  return safeAspect >= 1
    ? { width: baseSize, height: baseSize / safeAspect }
    : { width: baseSize * safeAspect, height: baseSize };
}

function getImagePlacementScale(options: {
  aspect: number;
  areaWidth: number;
  areaHeight: number;
  baseSize: number;
  mode: "contain" | "cover";
  fitRatio: number;
  minScale?: number;
  maxScale?: number;
}) {
  const {
    aspect,
    areaWidth,
    areaHeight,
    baseSize,
    mode,
    fitRatio,
    minScale = 0.05,
    maxScale = 3,
  } = options;
  const base = getImageLayerBaseDimensions(aspect, baseSize);
  const rawScale =
    mode === "cover"
      ? Math.max(areaWidth / base.width, areaHeight / base.height)
      : Math.min(areaWidth / base.width, areaHeight / base.height);

  return Math.max(minScale, Math.min(maxScale, rawScale * fitRatio));
}

function getSurfacePixelSize(textureSize: number, uvBounds?: UvBounds | null) {
  return {
    width: uvBounds
      ? (uvBounds.max[0] - uvBounds.min[0]) * textureSize
      : textureSize,
    height: uvBounds
      ? (uvBounds.max[1] - uvBounds.min[1]) * textureSize
      : textureSize,
  };
}

function getLayerSizeForSurface(layer: DesignLayer, imageBaseSize: number) {
  const scaleX = Math.abs(layer.scaleX ?? layer.scale ?? 1);
  const scaleY = Math.abs(layer.scaleY ?? layer.scale ?? 1);

  if (layer.type === "image") {
    const aspect = layer.imageAspect ?? 1;
    return aspect >= 1
      ? {
          width: imageBaseSize * scaleX,
          height: (imageBaseSize / aspect) * scaleY,
        }
      : {
          width: imageBaseSize * aspect * scaleX,
          height: imageBaseSize * scaleY,
        };
  }

  return {
    width: (layer.fontSize || 48) * (layer.content.length * 0.6) * scaleX,
    height: (layer.fontSize || 48) * scaleY,
  };
}

function normalizeImageLayerScaleUpdate(
  layer: DesignLayer,
  updates: Partial<DesignLayer>,
) {
  if (
    layer.type !== "image" ||
    typeof updates.scale !== "number" ||
    !Number.isFinite(updates.scale) ||
    typeof updates.scaleX === "number" ||
    typeof updates.scaleY === "number"
  ) {
    return updates;
  }

  const currentScale = Math.max(layer.scale ?? 1, 1e-6);
  const ratio = updates.scale / currentScale;
  const currentScaleX = layer.scaleX ?? currentScale;
  const currentScaleY = layer.scaleY ?? currentScale;

  return {
    ...updates,
    scaleX: currentScaleX * ratio,
    scaleY: currentScaleY * ratio,
  };
}

function clampLayerPositionWithinSurface(
  layer: DesignLayer,
  options: {
    imageBaseSize: number;
    textureSize: number;
    uvBounds?: UvBounds | null;
  },
) {
  const { imageBaseSize, textureSize, uvBounds } = options;
  const { width: layerWidth, height: layerHeight } = getLayerSizeForSurface(
    layer,
    imageBaseSize,
  );

  const rotationRadians = ((layer.rotation ?? 0) * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rotationRadians));
  const absSin = Math.abs(Math.sin(rotationRadians));
  const halfWidth = (layerWidth * absCos + layerHeight * absSin) / 2;
  const halfHeight = (layerWidth * absSin + layerHeight * absCos) / 2;

  const bounds = uvBounds
    ? {
        minX: Math.max(0, uvBounds.min[0] * textureSize),
        maxX: Math.min(textureSize, uvBounds.max[0] * textureSize),
        minY: Math.max(0, uvBounds.min[1] * textureSize),
        maxY: Math.min(textureSize, uvBounds.max[1] * textureSize),
      }
    : {
        minX: 0,
        maxX: textureSize,
        minY: 0,
        maxY: textureSize,
      };

  const minX = Math.min(
    bounds.minX + halfWidth,
    (bounds.minX + bounds.maxX) / 2,
  );
  const maxX = Math.max(
    bounds.maxX - halfWidth,
    (bounds.minX + bounds.maxX) / 2,
  );
  const minY = Math.min(
    bounds.minY + halfHeight,
    (bounds.minY + bounds.maxY) / 2,
  );
  const maxY = Math.max(
    bounds.maxY - halfHeight,
    (bounds.minY + bounds.maxY) / 2,
  );

  return {
    ...layer,
    x: Math.min(Math.max(layer.x, minX), maxX),
    y: Math.min(Math.max(layer.y, minY), maxY),
  };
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
    const defaultModel = "/models/13-dram/13 DRAM BLUE.glb";
    // Defer Shopify product matching until the validated model catalog is loaded.
    // This avoids attempting to load stale paths from legacy catalog entries.
    if (shopifyTitle || shopifyHandle || shopifySku) {
      return defaultModel;
    }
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
    return defaultModel;
  };

  const [modelUrl, setModelUrl] = useState(getInitialModelUrl);
  const [currentCategory, setCurrentCategory] = useState<string>("default");
  const [isUploading, setIsUploading] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);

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
  const { revokeBlobUrl, trackOwnedModelObjectUrl } =
    useOwnedModelObjectUrls(modelUrl);
  const { debugClientInfo, perfStats, showPerfHud } =
    useProductCustomizerPerfDebug({
      searchParams,
      mainViewerRef,
      getMainViewerCanvas,
    });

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
    ALL_CATEGORIES_FILTER,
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

  const resolveModelPathFromCatalog = useCallback(
    (
      requestedPath: string | null | undefined,
      options?: { preferredCategory?: string | null },
    ) => {
      if (!requestedPath || allModelsWithCategory.length === 0) return null;

      const normalizedRequested =
        normalizeModelUrl(requestedPath) ?? requestedPath;

      const exact = allModelsWithCategory.find(
        (model) =>
          model.path === normalizedRequested || model.path === requestedPath,
      );
      if (exact) return exact;

      const targetFile = (
        requestedPath.split("/").pop() ??
        normalizedRequested.split("/").pop() ??
        ""
      ).toLowerCase();

      const preferredPool = options?.preferredCategory
        ? allModelsWithCategory.filter(
            (model) => model.categoryName === options.preferredCategory,
          )
        : allModelsWithCategory;
      const pool =
        preferredPool.length > 0 ? preferredPool : allModelsWithCategory;

      const normalizeName = (value: string) =>
        value
          .toLowerCase()
          .replace(/\.glb$/i, "")
          .replace(/[()_]/g, " ")
          .replace(/-/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      const targetNorm = normalizeName(targetFile);
      const targetTokens = new Set(targetNorm.split(" ").filter(Boolean));
      const sizeTokens =
        targetNorm.match(/\d+(?:\.\d+)?\s*(?:oz|ml|mm|cc|dram)/g) ?? [];

      let best: (typeof allModelsWithCategory)[number] | null = null;
      let bestScore = -1;
      for (const model of pool) {
        const fileName = (
          model.path.split("/").pop() ?? model.name
        ).toLowerCase();
        const candidateNorm = normalizeName(fileName);
        const candidateTokens = new Set(
          candidateNorm.split(" ").filter(Boolean),
        );

        let score = 0;
        for (const token of targetTokens) {
          if (candidateTokens.has(token)) score += 2;
        }
        for (const size of sizeTokens) {
          if (candidateNorm.includes(size)) score += 10;
        }
        if (
          targetNorm.includes("with black lid") &&
          candidateNorm.includes("with black lid")
        )
          score += 6;
        if (
          targetNorm.includes("with white lid") &&
          candidateNorm.includes("with white lid")
        )
          score += 6;
        if (targetNorm.includes("black") && candidateNorm.includes("black"))
          score += 3;
        if (targetNorm.includes("white") && candidateNorm.includes("white"))
          score += 3;
        if (targetNorm.includes("clear") && candidateNorm.includes("clear"))
          score += 3;

        if (score > bestScore) {
          bestScore = score;
          best = model;
        }
      }

      return best && bestScore >= 10 ? best : null;
    },
    [allModelsWithCategory],
  );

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

    if (allModelsWithCategory.length === 0) {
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

      const resolvedMatch =
        resolveModelPathFromCatalog(match.modelPath, {
          preferredCategory: match.categoryName,
        }) ?? resolveModelPathFromCatalog(match.modelPath);

      if (resolvedMatch) {
        setModelUrl(resolvedMatch.path);
        setCurrentCategory(resolvedMatch.categoryName);
      } else {
        console.warn(
          "[Shopify Match] Matched model is unavailable in catalog",
          {
            requestedPath: match.modelPath,
            category: match.categoryName,
          },
        );
      }

      const matchLabel =
        match.score > 0
          ? `Loaded ${resolvedMatch?.name ?? match.modelName} model!`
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
    allModelsWithCategory.length,
    resolveModelPathFromCatalog,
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

  useEffect(() => {
    if (!modelUrl || allModelsWithCategory.length === 0) return;
    const exists = allModelsWithCategory.some(
      (model) => model.path === modelUrl,
    );
    if (exists) return;

    const repaired =
      resolveModelPathFromCatalog(modelUrl, {
        preferredCategory: shopifyDebug.matchedFolder ?? currentCategory,
      }) ?? resolveModelPathFromCatalog(modelUrl);

    if (!repaired) return;

    console.warn("[Models] Repaired unavailable model path", {
      requested: modelUrl,
      resolved: repaired.path,
      category: repaired.categoryName,
    });
    setModelUrl(repaired.path);
    setCurrentCategory(repaired.categoryName);
    toast("Repaired missing model path and loaded closest available model.", {
      icon: "🛠️",
      duration: 2600,
    });
  }, [
    allModelsWithCategory,
    currentCategory,
    modelUrl,
    resolveModelPathFromCatalog,
    shopifyDebug.matchedFolder,
  ]);

  const [customization, setCustomization] = useState<CustomizationState>({
    color: "#d1d5db",
    material: "standard",
    roughness: 0.5,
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
  const modelLoadTimeoutRef = useRef<number | null>(null);

  const clearModelLoadingState = useCallback(() => {
    setIsModelLoading(false);
    if (modelLoadTimeoutRef.current !== null) {
      window.clearTimeout(modelLoadTimeoutRef.current);
      modelLoadTimeoutRef.current = null;
    }
  }, []);

  // Mark loading complete when meshes are ready
  const handleMeshesReadyWithLoading = useCallback(
    (_meshes: MeshInfo[]) => {
      clearModelLoadingState();
    },
    [clearModelLoadingState],
  );

  // When modelUrl changes, mark as loading until meshes arrive
  useEffect(() => {
    if (!modelUrl) {
      clearModelLoadingState();
      return;
    }

    setIsModelLoading(true);
    if (modelLoadTimeoutRef.current !== null) {
      window.clearTimeout(modelLoadTimeoutRef.current);
    }
    modelLoadTimeoutRef.current = window.setTimeout(() => {
      setIsModelLoading(false);
      modelLoadTimeoutRef.current = null;
    }, 15000);

    return () => {
      if (modelLoadTimeoutRef.current !== null) {
        window.clearTimeout(modelLoadTimeoutRef.current);
        modelLoadTimeoutRef.current = null;
      }
    };
  }, [clearModelLoadingState, modelUrl]);

  const [isGlobalMaterialOverrideActive, setIsGlobalMaterialOverrideActive] =
    useState(false);
  const [zoomAction, setZoomAction] = useState<{
    type: "in" | "out" | "reset";
    timestamp: number;
  } | null>(null);
  const triggerViewerZoom = useCallback((type: "in" | "out" | "reset") => {
    setZoomAction({ type, timestamp: Date.now() });
  }, []);

  // 2D Dieline Editor Mode
  const [isDielineEditorOpen, setIsDielineEditorOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0); // Current step index
  const [editorSidebarTab, setEditorSidebarTab] = useState<
    "uploads" | "elements" | "inspirations"
  >("uploads");
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [showDielinePreview3D, setShowDielinePreview3D] = useState(true);
  const [dielinePreviewAutoRotate, setDielinePreviewAutoRotate] =
    useState(false);
  const [dielinePreviewHdMode, setDielinePreviewHdMode] = useState(true);
  const [dielineZoom, setDielineZoom] = useState(1);
  const [dielineEditorTool, setDielineEditorTool] = useState<"select" | "hand">(
    "select",
  );
  const [isDielineCanvasPanning, setIsDielineCanvasPanning] = useState(false);
  const [dielinePreviewZoomAction, setDielinePreviewZoomAction] = useState<{
    type: "in" | "out" | "reset";
    timestamp: number;
  } | null>(null);
  const [mobileEditorPanelOpen, setMobileEditorPanelOpen] = useState(false);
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

  useEffect(() => {
    const canRunHdPreview = deviceTier === "mid" || deviceTier === "high";
    if (!canRunHdPreview) setDielinePreviewHdMode(false);
  }, [deviceTier]);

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
      const reservedRight = isDesktop
        ? 40
        : showDielinePreview3D
          ? isMobile
            ? 0
            : 320
          : isMobile
            ? 0
            : 56;
      const minMobileWidth = 220;
      const minDesktopWidth = 280;
      const minMobileHeight = 200;
      const minDesktopHeight = 180;
      const availableW = Math.max(
        isMobile ? minMobileWidth : minDesktopWidth,
        rect.width - reservedRight,
      );
      const availableH = Math.max(
        isMobile ? minMobileHeight : minDesktopHeight,
        rect.height - (isMobile ? 16 : 64),
      );

      const maxEditorWidth = isMobile ? Math.max(180, rect.width - 4) : 1040;

      // For very wide dielines (aspect > 3) the natural height becomes a
      // tiny strip.  Enforce a usable minimum visible height so the user
      // can actually see and interact with the label area, then derive
      // the width from that.
      const MIN_USABLE_HEIGHT = isMobile ? 180 : 260;

      let nextWidth = Math.min(maxEditorWidth, availableW, availableH * aspect);
      nextWidth = Math.max(isMobile ? 170 : 200, nextWidth);
      let nextHeight = nextWidth / aspect;

      // If the calculated height is too tiny, enlarge it.
      if (nextHeight < MIN_USABLE_HEIGHT) {
        nextHeight = Math.min(MIN_USABLE_HEIGHT, availableH);
        nextWidth = Math.min(maxEditorWidth, availableW, nextHeight * aspect);
      }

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
  }, [stepIndex, currentCategory, showDielinePreview3D]);

  const adjustDielineZoom = useCallback((delta: number) => {
    setDielineZoom((prev) => {
      const next = Math.max(
        0.5,
        Math.min(2, Number((prev + delta).toFixed(2))),
      );
      return next;
    });
  }, []);

  const applyDielineWheelZoom = useCallback((rawDeltaY: number) => {
    // Clamp raw delta to prevent overshooting on high-resolution trackpads
    const clamped = Math.max(-300, Math.min(300, rawDeltaY));
    const zoomFactor = Math.exp(-clamped * 0.003);
    setDielineZoom((prev) => {
      const next = Math.max(0.3, Math.min(3, prev * zoomFactor));
      return Number(next.toFixed(3));
    });
  }, []);

  const handleDielineCanvasWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      // Normalize across deltaMode: 0 = pixels, 1 = lines, 2 = pages
      const modeMultiplier =
        event.deltaMode === 1 ? 20 : event.deltaMode === 2 ? 400 : 1;
      const normalizedDelta = event.deltaY * modeMultiplier;
      applyDielineWheelZoom(normalizedDelta);
    },
    [applyDielineWheelZoom],
  );

  const handleDielinePanPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dielineEditorTool !== "hand") return;
      const viewport = dielineCanvasScrollRef.current;
      if (!viewport) return;
      dielinePanStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startScrollLeft: viewport.scrollLeft,
        startScrollTop: viewport.scrollTop,
      };
      setIsDielineCanvasPanning(true);
      event.currentTarget.setPointerCapture(event.pointerId);
      event.preventDefault();
    },
    [dielineEditorTool],
  );

  const handleDielinePanPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = dielinePanStateRef.current;
      const viewport = dielineCanvasScrollRef.current;
      if (!state || !viewport || state.pointerId !== event.pointerId) return;
      viewport.scrollLeft =
        state.startScrollLeft - (event.clientX - state.startX);
      viewport.scrollTop =
        state.startScrollTop - (event.clientY - state.startY);
      event.preventDefault();
    },
    [],
  );

  const endDielinePanPointer = useCallback((pointerId: number) => {
    if (dielinePanStateRef.current?.pointerId !== pointerId) return;
    dielinePanStateRef.current = null;
    setIsDielineCanvasPanning(false);
  }, []);

  const handleDielinePanPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      endDielinePanPointer(event.pointerId);
    },
    [endDielinePanPointer],
  );

  const handleDielinePanPointerCancel = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      endDielinePanPointer(event.pointerId);
    },
    [endDielinePanPointer],
  );

  // Cap Rotation State
  const [capRotationAngle, setCapRotationAngle] = useState(0);

  // Top print-surface customization state
  const [hasCap, setHasCap] = useState(false);
  const [hasCapMesh, setHasCapMesh] = useState(false);
  const [capLayers, setCapLayers] = useState<DesignLayer[]>([]);
  const [selectedCapLayerId, setSelectedCapLayerId] = useState<string | null>(
    null,
  );
  const [capTextureCanvas, setCapTextureCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [capShowWatermarkOverlay, setCapShowWatermarkOverlay] = useState(true);
  const [layerPlacementMode, setLayerPlacementMode] =
    useState<LayerPlacementMode>("ask");
  const [capUvBounds, setCapUvBounds] = useState<UvBounds | null>(null);
  const [capTargetDims, setCapTargetDims] = useState<{
    center: Vec3;
    size: Vec3;
  } | null>(null);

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

  const capAutoTextColor = "#000000";
  const mainDefaultTextColor = "#000000";
  const mainAutoTextColor = useMemo(
    () => resolveModelPlaceholderTextColor(modelUrl),
    [modelUrl],
  );

  const mainWatermarkLogo = useMemo(() => "/PackTHC Logo - DARK.png", []);
  const capWatermarkLogo = useMemo(() => "/PackTHC Logo - DARK.png", []);
  const IMAGE_BASE_SIZE = TEXTURE_SIZE;
  const CAP_TEXTURE_SIZE = 512;
  const AUTO_IMAGE_INITIAL_FIT_RATIO = 0.68;
  const FIT_TO_LABEL_FILL_RATIO = 1.02;

  const textureEditorRef = useRef<any>(null);
  const capTextureEditorRef = useRef<any>(null);
  const lastCapTargetSignatureRef = useRef<string>("");
  const mainImageInputRef = useRef<HTMLInputElement | null>(null);
  const capImageInputRef = useRef<HTMLInputElement | null>(null);

  // Layer Management for Cap
  const getCapPlacement = useCallback(() => {
    if (capUvBounds) {
      const width =
        (capUvBounds.max[0] - capUvBounds.min[0]) * CAP_TEXTURE_SIZE;
      const height =
        (capUvBounds.max[1] - capUvBounds.min[1]) * CAP_TEXTURE_SIZE;
      const minSize = CAP_TEXTURE_SIZE * 0.44;
      return {
        x: capUvBounds.center[0] * CAP_TEXTURE_SIZE,
        y: (1 - capUvBounds.center[1]) * CAP_TEXTURE_SIZE,
        width: Math.max(minSize, width),
        height: Math.max(minSize, height),
      };
    }
    return {
      x: CAP_TEXTURE_SIZE / 2,
      y: CAP_TEXTURE_SIZE / 2,
      width: CAP_TEXTURE_SIZE,
      height: CAP_TEXTURE_SIZE,
    };
  }, [CAP_TEXTURE_SIZE, capUvBounds]);

  const clampCapLayerPosition = useCallback(
    (layer: DesignLayer) =>
      clampLayerPositionWithinSurface(layer, {
        imageBaseSize: CAP_TEXTURE_SIZE,
        textureSize: CAP_TEXTURE_SIZE,
        uvBounds: capUvBounds,
      }),
    [CAP_TEXTURE_SIZE, capUvBounds],
  );

  const normalizeCapLayerUpdates = useCallback(
    (layer: DesignLayer, updates: Partial<DesignLayer>) =>
      normalizeImageLayerScaleUpdate(layer, updates),
    [],
  );

  const addCapTextLayer = useCallback(() => {
    const placement = getCapPlacement();

    // Auto-size font based on available cap space
    const defaultText = "Your Text";
    const charWidth = 0.6;
    const targetWidth = placement.width * 0.52;
    const autoFontSize = Math.min(
      Math.round(targetWidth / (defaultText.length * charWidth)),
      Math.round(placement.height * 0.32),
      120,
    );

    const newLayer: DesignLayer = clampCapLayerPosition({
      id: crypto.randomUUID(),
      type: "text",
      content: defaultText,
      x: placement.x,
      y: placement.y,
      rotation: 0,
      scale: 1,
      color: capAutoTextColor,
      fontSize: Math.max(30, autoFontSize),
      fontFamily: "Poppins, sans-serif",
      visible: true,
    });
    setCapShowWatermarkOverlay(false);
    setCapLayers((prev) => [...prev, newLayer]);
    setSelectedCapLayerId(newLayer.id);
  }, [capAutoTextColor, clampCapLayerPosition, getCapPlacement]);

  const addCapImageLayer = useCallback(
    async (source: string) => {
      const img = await loadImageFromSource(source);
      const aspect = img.width / Math.max(1, img.height);
      const placement = getCapPlacement();
      const scale = getImagePlacementScale({
        aspect,
        areaWidth: placement.width,
        areaHeight: placement.height,
        baseSize: CAP_TEXTURE_SIZE,
        mode: "contain",
        fitRatio: AUTO_IMAGE_INITIAL_FIT_RATIO,
        maxScale: 2.5,
      });
      const newLayer: DesignLayer = clampCapLayerPosition({
        id: crypto.randomUUID(),
        type: "image",
        content: source,
        x: placement.x,
        y: placement.y,
        rotation: 0,
        scale,
        scaleX: scale,
        scaleY: scale,
        imageAspect: aspect,
        visible: true,
      });
      setCapShowWatermarkOverlay(false);
      setCapLayers((prev) => [...prev, newLayer]);
      setSelectedCapLayerId(newLayer.id);
    },
    [
      AUTO_IMAGE_INITIAL_FIT_RATIO,
      CAP_TEXTURE_SIZE,
      clampCapLayerPosition,
      getCapPlacement,
      loadImageFromSource,
      setCapLayers,
    ],
  );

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
      await addCapImageLayer(source);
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

      if (data.meshId) {
        const currentModel = allModelsWithCategory.find(
          (m) => m.path === modelUrl,
        );
        const defaultCapColor = currentModel?.defaultCapColor;
        if (defaultCapColor) {
          setMeshColorOverrides((prev) =>
            prev[data.meshId!] === defaultCapColor
              ? prev
              : {
                  ...prev,
                  [data.meshId!]: prev[data.meshId!] ?? defaultCapColor,
                },
          );
        }
      }
    },
    [allModelsWithCategory, modelUrl],
  );

  const updateCapLayer = useCallback(
    (id: string, updates: Partial<DesignLayer>) => {
      setCapLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== id) return layer;
          const normalizedUpdates = normalizeCapLayerUpdates(layer, updates);
          return clampCapLayerPosition({ ...layer, ...normalizedUpdates });
        }),
      );
    },
    [clampCapLayerPosition, normalizeCapLayerUpdates],
  );

  const removeCapLayer = useCallback(
    (id: string) => {
      setCapLayers((prev) => prev.filter((l) => l.id !== id));
      if (selectedCapLayerId === id) setSelectedCapLayerId(null);
    },
    [selectedCapLayerId],
  );

  const duplicateCapLayer = useCallback(
    (id: string) => {
      let duplicatedId: string | null = null;
      setCapLayers((prev) => {
        const source = prev.find((layer) => layer.id === id);
        if (!source) return prev;
        duplicatedId = crypto.randomUUID();
        const duplicate = clampCapLayerPosition({
          ...source,
          id: duplicatedId,
          x: (source.x ?? CAP_TEXTURE_SIZE / 2) + 20,
          y: (source.y ?? CAP_TEXTURE_SIZE / 2) + 20,
        });
        return [...prev, duplicate];
      });
      if (duplicatedId) {
        setSelectedCapLayerId(duplicatedId);
      }
    },
    [CAP_TEXTURE_SIZE, clampCapLayerPosition],
  );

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
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);

  const [locale, setLocale] = useState("en-US");
  const [autoRotate, setAutoRotate] = useState(false);
  const [activeTool, setActiveTool] = useState<"select" | "hand">("select");
  const [, setLayerHistoryVersion] = useState(0);
  const [exportFormat, setExportFormat] = useState<"png" | "jpg" | "webp">(
    "png",
  );
  const [exportResolution, setExportResolution] = useState<"1k" | "2k" | "4k">(
    "4k",
  );
  const [exportQuality, setExportQuality] = useState(90);

  const currentStep = STEPS[stepIndex];
  const isUploadDielineMode =
    isDielineEditorOpen && currentStep.id === "upload";
  useEffect(() => {
    if (!isUploadDielineMode || !isMobileViewport) return;
    // Mobile starts from a fitted view
    setDielineZoom(1);
    setMobileEditorPanelOpen(false);
    setDielineEditorTool("select");
  }, [currentCategory, isMobileViewport, isUploadDielineMode]);
  const [customPalette, setCustomPalette] = useState<
    Array<{ name: string; hex: string; isFavorite?: boolean }>
  >([]);
  const basePrice = 149.99;
  const [liveRates, setLiveRates] = useState<
    Record<string, string | undefined>
  >({});
  const autoSaveTimeoutRef = useRef<number | null>(null);
  const pendingTextureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const textureUpdateRafRef = useRef<number | null>(null);
  const pendingCapTextureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const capTextureUpdateRafRef = useRef<number | null>(null);
  const layerHistoryPastRef = useRef<DesignLayer[][]>([]);
  const layerHistoryFutureRef = useRef<DesignLayer[][]>([]);
  const layerHistoryLastPushAtRef = useRef(0);
  const dielineCanvasScrollRef = useRef<HTMLDivElement | null>(null);
  const dielinePanStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
  } | null>(null);

  const cloneLayerSnapshot = useCallback(
    (snapshot: DesignLayer[]) => snapshot.map((layer) => ({ ...layer })),
    [],
  );

  const resetLayerHistory = useCallback(() => {
    layerHistoryPastRef.current = [];
    layerHistoryFutureRef.current = [];
    layerHistoryLastPushAtRef.current = 0;
    setLayerHistoryVersion((v) => v + 1);
  }, []);

  const pushLayerHistorySnapshot = useCallback(
    (snapshot: DesignLayer[], options?: { coalesce?: boolean }) => {
      const coalesce = options?.coalesce ?? false;
      const now = Date.now();
      const futureHadItems = layerHistoryFutureRef.current.length > 0;
      if (
        coalesce &&
        layerHistoryPastRef.current.length > 0 &&
        now - layerHistoryLastPushAtRef.current < 220
      ) {
        if (futureHadItems) {
          layerHistoryFutureRef.current = [];
          setLayerHistoryVersion((v) => v + 1);
        }
        layerHistoryLastPushAtRef.current = now;
        return;
      }

      layerHistoryPastRef.current = [
        ...layerHistoryPastRef.current,
        cloneLayerSnapshot(snapshot),
      ];
      if (layerHistoryPastRef.current.length > 60) {
        layerHistoryPastRef.current = layerHistoryPastRef.current.slice(-60);
      }
      layerHistoryFutureRef.current = [];
      layerHistoryLastPushAtRef.current = now;
      setLayerHistoryVersion((v) => v + 1);
    },
    [cloneLayerSnapshot],
  );

  const applyLayersChange = useCallback(
    (
      updater: (prev: DesignLayer[]) => DesignLayer[],
      options?: { trackHistory?: boolean; coalesceHistory?: boolean },
    ) => {
      const trackHistory = options?.trackHistory ?? true;
      const coalesceHistory = options?.coalesceHistory ?? false;
      setLayers((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (trackHistory) {
          pushLayerHistorySnapshot(prev, { coalesce: coalesceHistory });
        }
        return next;
      });
    },
    [pushLayerHistorySnapshot],
  );

  const canUndoLayerHistory = layerHistoryPastRef.current.length > 0;
  const canRedoLayerHistory = layerHistoryFutureRef.current.length > 0;

  const handleUndoLayerHistory = useCallback(() => {
    let shouldClearSelection = false;
    setLayers((prev) => {
      const past = layerHistoryPastRef.current;
      if (past.length === 0) return prev;
      const target = past[past.length - 1];
      if (!target) return prev;
      layerHistoryPastRef.current = past.slice(0, -1);
      layerHistoryFutureRef.current = [
        ...layerHistoryFutureRef.current,
        cloneLayerSnapshot(prev),
      ];
      layerHistoryLastPushAtRef.current = Date.now();
      const nextSnapshot = cloneLayerSnapshot(target);
      if (
        selectedLayerId &&
        !nextSnapshot.some((layer) => layer.id === selectedLayerId)
      ) {
        shouldClearSelection = true;
      }
      return nextSnapshot;
    });
    if (shouldClearSelection) {
      setSelectedLayerId(null);
    }
    setLayerHistoryVersion((v) => v + 1);
  }, [cloneLayerSnapshot, selectedLayerId]);

  const handleRedoLayerHistory = useCallback(() => {
    let shouldClearSelection = false;
    setLayers((prev) => {
      const future = layerHistoryFutureRef.current;
      if (future.length === 0) return prev;
      const target = future[future.length - 1];
      if (!target) return prev;
      layerHistoryFutureRef.current = future.slice(0, -1);
      layerHistoryPastRef.current = [
        ...layerHistoryPastRef.current,
        cloneLayerSnapshot(prev),
      ];
      if (layerHistoryPastRef.current.length > 60) {
        layerHistoryPastRef.current = layerHistoryPastRef.current.slice(-60);
      }
      layerHistoryLastPushAtRef.current = Date.now();
      const nextSnapshot = cloneLayerSnapshot(target);
      if (
        selectedLayerId &&
        !nextSnapshot.some((layer) => layer.id === selectedLayerId)
      ) {
        shouldClearSelection = true;
      }
      return nextSnapshot;
    });
    if (shouldClearSelection) {
      setSelectedLayerId(null);
    }
    setLayerHistoryVersion((v) => v + 1);
  }, [cloneLayerSnapshot, selectedLayerId]);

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
          if (decoded.l) {
            setLayers(decoded.l);
            resetLayerHistory();
          }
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
              resetLayerHistory();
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
  }, [fetchModels, resetLayerHistory, router, searchParams]);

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
    setHasCapMesh(false);
    setCapLayers([]);
    setSelectedCapLayerId(null);
    setCapTextureCanvas(null);
    resetLayerHistory();
  }, [modelUrl, resetLayerHistory]);

  const handleMeshesDetected = useCallback(
    (meshes: MeshInfo[]) => {
      setMeshList(meshes);
      setSelectedMeshId((prev) =>
        prev && meshes.some((mesh) => mesh.id === prev) ? prev : null,
      );

      // Mark loading complete
      handleMeshesReadyWithLoading(meshes);
    },
    [handleMeshesReadyWithLoading],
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
    if (selectedCapLayerId || capLayers.length === 0) return;
    const preferred =
      capLayers.find((layer) => layer.type === "text") ?? capLayers[0];
    if (preferred) {
      setSelectedCapLayerId(preferred.id);
    }
  }, [capLayers, selectedCapLayerId]);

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

  // vectorsEqual and uvBoundsEqual imported from customizer-utils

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

  const normalizeLayerUpdates = useCallback(
    (layer: DesignLayer, updates: Partial<DesignLayer>) => {
      return normalizeImageLayerScaleUpdate(layer, updates);
    },
    [],
  );

  const clampLayerPosition = useCallback(
    (layer: DesignLayer) =>
      clampLayerPositionWithinSurface(layer, {
        imageBaseSize: IMAGE_BASE_SIZE,
        textureSize: TEXTURE_SIZE,
        uvBounds,
      }),
    [IMAGE_BASE_SIZE, TEXTURE_SIZE, uvBounds],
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

  const getMainLabelCenter = useCallback(() => {
    if (!uvBounds) {
      return { x: TEXTURE_SIZE / 2, y: TEXTURE_SIZE / 2 };
    }

    const uvCenterX = ((uvBounds.min[0] + uvBounds.max[0]) / 2) * TEXTURE_SIZE;
    const uvCenterY = ((uvBounds.min[1] + uvBounds.max[1]) / 2) * TEXTURE_SIZE;
    const uvWidthNorm = Math.max(0, uvBounds.max[0] - uvBounds.min[0]);
    const seamShiftedCenter =
      uvWidthNorm >= 0.72 &&
      (uvCenterX < TEXTURE_SIZE * 0.28 || uvCenterX > TEXTURE_SIZE * 0.72);

    return {
      x: seamShiftedCenter ? TEXTURE_SIZE / 2 : uvCenterX,
      y: uvCenterY,
    };
  }, [TEXTURE_SIZE, uvBounds]);

  const defaultLayerCenter = useMemo(
    () => getMainLabelCenter(),
    [getMainLabelCenter],
  );

  const getMainImageAutoPlacement = useCallback(
    (aspect: number) => {
      const surfaceSize = getSurfacePixelSize(TEXTURE_SIZE, uvBounds);
      const center = getMainLabelCenter();
      const visiblePadding = Math.max(18, Math.round(TEXTURE_SIZE * 0.018));
      const safeAreaWidth = Math.max(1, surfaceSize.width - visiblePadding * 2);
      const safeAreaHeight = Math.max(
        1,
        surfaceSize.height - visiblePadding * 2,
      );
      const scale = getImagePlacementScale({
        aspect,
        areaWidth: safeAreaWidth,
        areaHeight: safeAreaHeight,
        baseSize: IMAGE_BASE_SIZE,
        mode: "contain",
        fitRatio: 0.96,
        maxScale: 4,
      });

      return {
        x: center.x,
        y: center.y,
        scale,
      };
    },
    [IMAGE_BASE_SIZE, TEXTURE_SIZE, getMainLabelCenter, uvBounds],
  );

  useEffect(() => {
    if (!uvBounds) return;
    applyLayersChange(
      (prev) => prev.map((layer) => clampLayerPosition(layer)),
      { trackHistory: false },
    );
  }, [uvBounds, clampLayerPosition, applyLayersChange]);

  useEffect(() => {
    if (!capUvBounds) return;
    setCapLayers((prev) => prev.map((layer) => clampCapLayerPosition(layer)));
  }, [capUvBounds, clampCapLayerPosition]);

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
      color: mainDefaultTextColor,
      fontFamily: "Poppins, sans-serif",
      visible: true,
    };
    applyLayersChange((prev) => [...prev, clampLayerPosition(newLayer)]);
    setSelectedLayerId(id);
    setStepIndex(0);
    setIsDielineEditorOpen(true);
  }, [
    applyLayersChange,
    defaultLayerCenter,
    clampLayerPosition,
    mainDefaultTextColor,
    uvBounds,
    TEXTURE_SIZE,
  ]);

  const getResolvedPlacementSurface = useCallback(
    (mode: LayerPlacementMode = layerPlacementMode) => {
      if (mode === "cap") {
        if (!hasCap) {
          toast.error(TOP_SURFACE_UNAVAILABLE_MESSAGE);
          return null;
        }
        return "cap" as LayerPlacementSurface;
      }
      return "main" as LayerPlacementSurface;
    },
    [hasCap, layerPlacementMode],
  );

  const addTextLayerToSurface = useCallback(
    (surface: LayerPlacementSurface) => {
      if (surface === "cap") {
        addCapTextLayer();
        return;
      }
      addTextLayer();
    },
    [addCapTextLayer, addTextLayer],
  );

  const handleAddTextRequest = useCallback(() => {
    const surface = getResolvedPlacementSurface();
    if (!surface) return;
    addTextLayerToSurface(surface);
  }, [addTextLayerToSurface, getResolvedPlacementSurface]);

  const duplicateLayer = useCallback(
    (id: string) => {
      applyLayersChange((prev) => {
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
    },
    [applyLayersChange],
  );

  const moveLayer = useCallback(
    (id: string, direction: "up" | "down") => {
      applyLayersChange((prev) => {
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
    },
    [applyLayersChange],
  );

  const toggleLayerVisibility = useCallback(
    (id: string) => {
      applyLayersChange((prev) =>
        prev.map((l) =>
          l.id === id
            ? { ...l, visible: l.visible !== false ? false : true }
            : l,
        ),
      );
    },
    [applyLayersChange],
  );

  const removeLayer = useCallback(
    (id: string) => {
      applyLayersChange((prev) => prev.filter((l) => l.id !== id));
      if (selectedLayerId === id) setSelectedLayerId(null);
    },
    [applyLayersChange, selectedLayerId],
  );

  const addImageLayer = useCallback(
    (url: string) => {
      const id = Math.random().toString(36).substr(2, 9);
      // Open the dieline editor immediately, but only add the image layer
      // after its real dimensions are known (prevents aspect-jump/downward shift).
      setStepIndex(0);
      setIsDielineEditorOpen(true);
      setSelectedLayerId(id);

      loadImageFromSource(url)
        .then((img) => {
          const aspect = img.width / Math.max(1, img.height);
          const placement = getMainImageAutoPlacement(aspect);
          const newLayer: DesignLayer = clampLayerPosition({
            id,
            type: "image",
            content: url,
            x: placement.x,
            y: placement.y,
            scale: placement.scale,
            scaleX: placement.scale,
            scaleY: placement.scale,
            rotation: 0,
            imageAspect: aspect,
            visible: true,
          });

          applyLayersChange((prev) => {
            const existingIndex = prev.findIndex((layer) => layer.id === id);
            if (existingIndex === -1) return [...prev, newLayer];
            const next = [...prev];
            next[existingIndex] = { ...next[existingIndex], ...newLayer };
            return next;
          });
        })
        .catch(() => {
          toast.error("Could not load that image.");
          setSelectedLayerId((prev) => (prev === id ? null : prev));
        });
    },
    [
      applyLayersChange,
      clampLayerPosition,
      getMainImageAutoPlacement,
      loadImageFromSource,
    ],
  );

  const addImageLayerToSurface = useCallback(
    async (source: string, surface: LayerPlacementSurface) => {
      if (surface === "cap") {
        await addCapImageLayer(source);
        return;
      }
      addImageLayer(source);
    },
    [addCapImageLayer, addImageLayer],
  );

  const triggerPlacementImagePicker = useCallback(
    (surface: LayerPlacementSurface) => {
      if (surface === "cap") {
        capImageInputRef.current?.click();
        return;
      }
      mainImageInputRef.current?.click();
    },
    [],
  );

  const getPlacementImageMaxDimension = useCallback(
    (surface: LayerPlacementSurface) =>
      surface === "cap" ? MAX_CAP_IMAGE_DIMENSION : MAX_LAYER_IMAGE_DIMENSION,
    [],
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
      applyLayersChange(
        (prev) =>
          prev.map((layer) => {
            if (layer.id !== id) return layer;
            const normalizedUpdates = normalizeLayerUpdates(layer, updates);
            return clampLayerPosition({ ...layer, ...normalizedUpdates });
          }),
        { coalesceHistory: true },
      );
    },
    [applyLayersChange, clampLayerPosition, normalizeLayerUpdates],
  );

  const fitLayerToUv = useCallback(
    (id: string) => {
      applyLayersChange((prev) =>
        prev.map((layer) => {
          if (layer.id !== id) return layer;
          const surfaceSize = getSurfacePixelSize(TEXTURE_SIZE, uvBounds);
          const imagePlacement = getMainImageAutoPlacement(
            layer.imageAspect ?? 1,
          );

          let baseW = IMAGE_BASE_SIZE;
          let baseH = IMAGE_BASE_SIZE;
          if (layer.type === "image") {
            const base = getImageLayerBaseDimensions(
              layer.imageAspect ?? 1,
              IMAGE_BASE_SIZE,
            );
            baseW = base.width;
            baseH = base.height;
          }

          // Fill the printable area and center the image automatically.
          const scale =
            layer.type === "image"
              ? imagePlacement.scale
              : Math.max(
                  0.05,
                  Math.min(
                    4,
                    Math.max(
                      surfaceSize.width / baseW,
                      surfaceSize.height / baseH,
                    ) * FIT_TO_LABEL_FILL_RATIO,
                  ),
                );
          const { x: centerX, y: centerY } =
            layer.type === "image" ? imagePlacement : getMainLabelCenter();

          return clampLayerPosition({
            ...layer,
            x: centerX,
            y: centerY,
            scale,
            scaleX: layer.type === "image" ? scale : layer.scaleX,
            scaleY: layer.type === "image" ? scale : layer.scaleY,
          });
        }),
      );
    },
    [
      applyLayersChange,
      TEXTURE_SIZE,
      IMAGE_BASE_SIZE,
      FIT_TO_LABEL_FILL_RATIO,
      getMainLabelCenter,
      getMainImageAutoPlacement,
      clampLayerPosition,
      uvBounds,
    ],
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

    const surface = getResolvedPlacementSurface();
    if (!surface) return;

    setIsAddingUploadUrl(true);
    try {
      const response = await fetch(value);
      if (!response.ok) throw new Error("Could not fetch image URL.");
      const blob = await response.blob();
      const normalized = await optimizeImageSource(blob, {
        maxDimension: getPlacementImageMaxDimension(surface),
        quality: 0.9,
      });
      await addImageLayerToSurface(normalized, surface);
      setUploadUrlInput("");
      toast.success("Image imported from URL.");
    } catch (error) {
      console.error("[Uploads] URL import failed:", error);
      toast.error("Could not import from URL. Try uploading the file.");
    } finally {
      setIsAddingUploadUrl(false);
    }
  }, [
    addImageLayerToSurface,
    getPlacementImageMaxDimension,
    getResolvedPlacementSurface,
    optimizeImageSource,
    uploadUrlInput,
  ]);

  const handlePasteImageFromClipboard = useCallback(async () => {
    if (!navigator.clipboard?.read) {
      toast.error("Clipboard image paste is not supported in this browser.");
      return;
    }

    const surface = getResolvedPlacementSurface();
    if (!surface) return;

    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith("image/"));
        if (!imageType) continue;
        const blob = await item.getType(imageType);
        const normalized = await optimizeImageSource(blob, {
          maxDimension: getPlacementImageMaxDimension(surface),
          quality: 0.9,
        });
        await addImageLayerToSurface(normalized, surface);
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
  }, [
    addImageLayerToSurface,
    getPlacementImageMaxDimension,
    getResolvedPlacementSurface,
    optimizeImageSource,
  ]);

  const clearUploadedImageLayers = useCallback(() => {
    applyLayersChange((prev) => {
      const next = prev.filter((layer) => layer.type !== "image");
      if (
        selectedLayerId &&
        !next.some((layer) => layer.id === selectedLayerId)
      ) {
        setSelectedLayerId(null);
      }
      return next;
    });
  }, [applyLayersChange, selectedLayerId]);

  const removeUploadedImageLayer = useCallback(
    (id: string) => {
      removeLayer(id);
    },
    [removeLayer],
  );

  const handleLayerPlacementModeChange = useCallback(
    (mode: LayerPlacementMode) => {
      if (mode === "cap" && !hasCap) {
        toast.error(TOP_SURFACE_UNAVAILABLE_MESSAGE);
        return;
      }
      setLayerPlacementMode(mode);
    },
    [hasCap],
  );

  const handleAddImageRequest = useCallback(() => {
    // Pacdora-like flow: in Edit step, open Upload & Design workspace first.
    if (currentStep.id === "upload" && !isDielineEditorOpen) {
      setEditorSidebarTab("uploads");
      setIsDielineEditorOpen(true);
      return;
    }

    const surface = getResolvedPlacementSurface();
    if (!surface) return;
    triggerPlacementImagePicker(surface);
  }, [
    currentStep.id,
    getResolvedPlacementSurface,
    isDielineEditorOpen,
    triggerPlacementImagePicker,
  ]);

  const handleTextureUpdate = useCallback((canvas: HTMLCanvasElement) => {
    pendingTextureCanvasRef.current = canvas;

    if (typeof window === "undefined") {
      setTextureCanvas(canvas);
      return;
    }

    if (textureUpdateRafRef.current !== null) return;

    textureUpdateRafRef.current = window.requestAnimationFrame(() => {
      textureUpdateRafRef.current = null;
      const nextCanvas = pendingTextureCanvasRef.current;
      if (nextCanvas) {
        setTextureCanvas(nextCanvas);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (
        typeof window !== "undefined" &&
        textureUpdateRafRef.current !== null
      ) {
        window.cancelAnimationFrame(textureUpdateRafRef.current);
      }
      textureUpdateRafRef.current = null;
    };
  }, []);

  const handleCapLayerUpdate = useCallback(
    (id: string, updates: Partial<DesignLayer>) => {
      updateCapLayer(id, updates);
    },
    [updateCapLayer],
  );

  const handleCapTextureUpdate = useCallback((canvas: HTMLCanvasElement) => {
    pendingCapTextureCanvasRef.current = canvas;

    if (typeof window === "undefined") {
      setCapTextureCanvas(canvas);
      return;
    }

    if (capTextureUpdateRafRef.current !== null) return;

    capTextureUpdateRafRef.current = window.requestAnimationFrame(() => {
      capTextureUpdateRafRef.current = null;
      const nextCanvas = pendingCapTextureCanvasRef.current;
      if (nextCanvas) {
        setCapTextureCanvas(nextCanvas);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (
        typeof window !== "undefined" &&
        capTextureUpdateRafRef.current !== null
      ) {
        window.cancelAnimationFrame(capTextureUpdateRafRef.current);
      }
      capTextureUpdateRafRef.current = null;
    };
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
      trackOwnedModelObjectUrl(url);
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
    const viewer = mainViewerRef.current;
    let canvasImageUrl = "";
    let previewUrl = "";

    try {
      // Use captureScreenshot for a reliable capture with white background
      if (viewer?.captureScreenshot) {
        canvasImageUrl =
          viewer.captureScreenshot("#ffffff", "image/png", 0.9) ?? "";
      }

      // Fallback: direct canvas grab
      if (!canvasImageUrl) {
        const threeCanvas = viewer?.getCanvas() ?? getMainViewerCanvas();
        if (threeCanvas) {
          canvasImageUrl = threeCanvas.toDataURL("image/png", 0.9);
        }
      }

      // Upload the preview image to get a shareable URL
      if (canvasImageUrl) {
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
      }
    } catch (err) {
      console.error("Failed to capture 3D canvas:", err);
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

  const handleExportImage = async () => {
    const viewer = mainViewerRef.current;
    const canvas = viewer?.getCanvas() ?? getMainViewerCanvas();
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

    // Allow React + Babylon a couple frames to render the texture update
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

    // Determine background colour for the export
    // Use the current background setting so the export isn't transparent
    let exportBgHex: string | null = "#ffffff";
    if (backgroundSettings.type === "solid") {
      exportBgHex = backgroundSettings.value;
    } else if (backgroundSettings.type === "gradient") {
      const m = backgroundSettings.value.match(/#[a-fA-F0-9]{3,8}/g);
      exportBgHex = m?.[0] ?? "#ffffff";
    }

    try {
      // Use the viewer's captureScreenshot for a reliable, synchronous grab
      // that hides helper overlays and forces a fresh render
      let sourceDataUrl: string | null = null;
      if (viewer?.captureScreenshot) {
        sourceDataUrl = viewer.captureScreenshot(
          exportBgHex,
          mimeType,
          quality,
        );
      }

      // Fallback: direct canvas grab (works when preserveDrawingBuffer=true)
      if (!sourceDataUrl) {
        sourceDataUrl = canvas.toDataURL(mimeType, quality);
      }

      // Up-scale to target resolution via offscreen canvas
      const srcImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = sourceDataUrl!;
      });

      const offscreen = document.createElement("canvas");
      const aspect = srcImg.height / srcImg.width;
      offscreen.width = targetWidth;
      offscreen.height = Math.round(targetWidth * aspect);
      const ctx = offscreen.getContext("2d");
      if (ctx) {
        // Fill with background first (for transparent PNG sources)
        if (exportBgHex && exportFormat !== "png") {
          ctx.fillStyle = exportBgHex;
          ctx.fillRect(0, 0, offscreen.width, offscreen.height);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(srcImg, 0, 0, offscreen.width, offscreen.height);
      }

      const link = document.createElement("a");
      link.download = `custom-design-${exportResolution}-${Date.now()}.${exportFormat}`;
      link.href = offscreen.toDataURL(mimeType, quality);
      link.click();
      toast.success(`${exportResolution.toUpperCase()} image exported!`, {
        id: "img-export",
      });
    } catch (err) {
      console.error("Image export failed:", err);
      toast.error("Image export failed.", { id: "img-export" });
    }

    if (prevSelected) setSelectedLayerId(prevSelected);
  };

  const {
    aiPrompt,
    setAiPrompt,
    aiGeneratedImage,
    setAiGeneratedImage,
    isAiGenerating,
    savedAiImages,
    deleteConfirmId,
    setDeleteConfirmId,
    handleAiGenerate,
    handleApplyAiImage,
    handleSaveAiImage,
    handleDeleteSavedAiImage,
    handleDownloadAiImage,
  } = useAiGeneration({
    addImageLayer,
    optimizeImageSource,
    maxLayerImageDimension: MAX_LAYER_IMAGE_DIMENSION,
    maxSavedImages: MAX_SAVED_AI_IMAGES,
    maxSavedImageDataUrlLength: MAX_SAVED_AI_IMAGE_DATA_URL_LENGTH,
  });

  const editorTextureHeight = useMemo(() => {
    const aspect = Math.max(
      1,
      currentDielineDims.width / Math.max(currentDielineDims.height, 1),
    );
    return Math.max(96, Math.round(TEXTURE_SIZE / aspect));
  }, [TEXTURE_SIZE, currentDielineDims.height, currentDielineDims.width]);

  const dielineCanvasScale = useMemo(() => {
    const widthScale = dielineCanvasRect.width / TEXTURE_SIZE;
    const heightScale = dielineCanvasRect.height / editorTextureHeight;
    // Standard fit: use the smaller scale so everything fits.
    let baseScale = Math.min(widthScale, heightScale);
    // For very wide dielines the width-constrained scale can produce a
    // canvas that is too thin to work with.  Boost the scale so the
    // visible height reaches a comfortable minimum.
    const MIN_VISIBLE_H = isMobileViewport ? 160 : 200;
    if (
      editorTextureHeight > 0 &&
      editorTextureHeight * baseScale < MIN_VISIBLE_H
    ) {
      baseScale = MIN_VISIBLE_H / editorTextureHeight;
    }
    return Math.max(0.1, baseScale * dielineZoom);
  }, [
    dielineCanvasRect.height,
    dielineCanvasRect.width,
    editorTextureHeight,
    TEXTURE_SIZE,
    dielineZoom,
    isMobileViewport,
  ]);

  const visibleDielineWidth = useMemo(
    () => Math.round(TEXTURE_SIZE * dielineCanvasScale),
    [TEXTURE_SIZE, dielineCanvasScale],
  );

  const visibleDielineHeight = useMemo(
    () => Math.round(editorTextureHeight * dielineCanvasScale),
    [editorTextureHeight, dielineCanvasScale],
  );

  // When the boosted scale makes the canvas wider than the container,
  // clamp the outer wrapper so it fits on-screen and let the scroll
  // container handle the overflow.
  const displayContainerWidth = useMemo(
    () => Math.min(visibleDielineWidth, dielineCanvasRect.width),
    [visibleDielineWidth, dielineCanvasRect.width],
  );
  const displayContainerHeight = useMemo(
    () => Math.min(visibleDielineHeight, dielineCanvasRect.height),
    [visibleDielineHeight, dielineCanvasRect.height],
  );

  const mobileDielineAspect = useMemo(
    () => TEXTURE_SIZE / Math.max(editorTextureHeight, 1),
    [TEXTURE_SIZE, editorTextureHeight],
  );

  const mobileDielineDrawHeight = useMemo(() => {
    if (!isMobileViewport) return visibleDielineHeight;
    // "Contain-fit" — compute width first, derive height from aspect ratio
    const availableW = Math.max(1, dielineCanvasRect.width - 24); // subtract canvas padding
    const availableH = Math.max(1, dielineCanvasRect.height - 24);
    // Try width-first: fill available width, derive height
    const heightFromWidth = Math.round(availableW / mobileDielineAspect);
    if (heightFromWidth <= availableH) {
      // Height fits — use it (but enforce a minimum so tiny labels are still usable)
      return Math.max(120, heightFromWidth);
    }
    // Height overflows — switch to height-first fit
    return Math.max(120, Math.round(availableH * 0.92));
  }, [
    dielineCanvasRect.width,
    dielineCanvasRect.height,
    isMobileViewport,
    mobileDielineAspect,
    visibleDielineHeight,
  ]);

  const mobileDielineDrawWidth = useMemo(() => {
    if (!isMobileViewport) return visibleDielineWidth;
    // Derive width from the height to keep the correct aspect ratio
    const availableW = Math.max(1, dielineCanvasRect.width - 24);
    const widthFromHeight = Math.round(
      mobileDielineDrawHeight * mobileDielineAspect,
    );
    // Never exceed the available container width on mobile
    return Math.min(availableW, widthFromHeight);
  }, [
    dielineCanvasRect.width,
    isMobileViewport,
    mobileDielineAspect,
    mobileDielineDrawHeight,
    visibleDielineWidth,
  ]);

  const recenterDielineViewport = useCallback(() => {
    if (!isUploadDielineMode) return;
    const viewport = dielineCanvasScrollRef.current;
    if (!viewport) return;
    const maxLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const maxTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    viewport.scrollLeft = Math.round(maxLeft / 2);
    viewport.scrollTop = Math.round(maxTop / 2);
  }, [isUploadDielineMode]);

  useEffect(() => {
    if (!isUploadDielineMode) return;
    const viewport = dielineCanvasScrollRef.current;
    if (!viewport) return;

    let raf = window.requestAnimationFrame(recenterDielineViewport);
    const resizeObserver = new ResizeObserver(() => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(recenterDielineViewport);
    });
    resizeObserver.observe(viewport);

    return () => {
      window.cancelAnimationFrame(raf);
      resizeObserver.disconnect();
    };
  }, [
    isUploadDielineMode,
    visibleDielineWidth,
    visibleDielineHeight,
    mobileDielineDrawWidth,
    mobileDielineDrawHeight,
    mobileEditorPanelOpen,
    showDielinePreview3D,
    recenterDielineViewport,
  ]);

  // Auto-center the dieline scroll container when the boosted scale
  // makes the canvas wider than the visible display container.
  useEffect(() => {
    if (isUploadDielineMode) return; // handled by recenterDielineViewport above
    const viewport = dielineCanvasScrollRef.current;
    if (!viewport) return;
    const raf = window.requestAnimationFrame(() => {
      const maxLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      viewport.scrollLeft = Math.round(maxLeft / 2);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isUploadDielineMode, visibleDielineWidth, displayContainerWidth]);

  const dielineEditorTargetSize = useMemo(() => {
    const size = targetDims?.size ?? modelDims;
    return size ? { x: size.x, y: size.y, z: size.z } : null;
  }, [modelDims, targetDims]);

  const uploadEditorLayers = useMemo(
    () => layers.map((layer) => ({ ...layer })),
    [layers],
  );

  const handleUploadEditorLayerUpdate = useCallback(
    (id: string, updates: Partial<DesignLayer>) => {
      handleLayerUpdate(id, updates);
    },
    [handleLayerUpdate],
  );

  const selectedEditorLayer = useMemo(
    () => layers.find((layer) => layer.id === selectedLayerId) ?? null,
    [layers, selectedLayerId],
  );
  const dielineEditorImageLayers = useMemo(
    () => layers.filter((layer) => layer.type === "image"),
    [layers],
  );
  const dielineEditorTextLayers = useMemo(
    () => layers.filter((layer) => layer.type === "text"),
    [layers],
  );

  // ── Cap upload-editor derived data ──
  const capUploadEditorLayers = useMemo(
    () => capLayers.map((layer) => ({ ...layer })),
    [capLayers],
  );

  const handleCapUploadEditorLayerUpdate = useCallback(
    (id: string, updates: Partial<DesignLayer>) => {
      handleCapLayerUpdate(id, updates);
    },
    [handleCapLayerUpdate],
  );

  const capDielineEditorTargetSize = useMemo(() => {
    const size = capTargetDims?.size;
    return size ? { x: size.x, y: size.y, z: size.z } : null;
  }, [capTargetDims]);

  const capVisibleDielineSize = useMemo(() => {
    // Cap is typically square; scale it to fit nicely alongside
    const scale = Math.min(
      dielineCanvasRect.width / CAP_TEXTURE_SIZE,
      dielineCanvasRect.height / CAP_TEXTURE_SIZE,
    );
    const s = Math.max(0.1, scale * dielineZoom);
    return Math.round(CAP_TEXTURE_SIZE * s);
  }, [dielineCanvasRect.width, dielineCanvasRect.height, dielineZoom]);

  const hasPlacedDesignContent = useMemo(() => {
    const hasVisibleLayer = (layer: DesignLayer) => {
      if (layer.visible === false || (layer.opacity ?? 1) <= 0) return false;
      if (layer.type === "text") return layer.content.trim().length > 0;
      if (layer.type === "image") return Boolean(layer.content);
      return false;
    };
    return layers.some(hasVisibleLayer) || capLayers.some(hasVisibleLayer);
  }, [layers, capLayers]);

  useEffect(() => {
    if (!isUploadDielineMode || !hasPlacedDesignContent) return;
    if (!showDielinePreview3D) {
      setShowDielinePreview3D(true);
    }
  }, [isUploadDielineMode, hasPlacedDesignContent, showDielinePreview3D]);

  useEffect(() => {
    if (!isMobileViewport || !dielinePreviewAutoRotate) return;
    setDielinePreviewAutoRotate(false);
  }, [isMobileViewport, dielinePreviewAutoRotate]);

  const dielinePreviewCanUseHd = deviceTier === "mid" || deviceTier === "high";
  const dielinePreviewUseHd =
    showDielinePreview3D &&
    dielinePreviewHdMode &&
    dielinePreviewCanUseHd &&
    !useReducedEffects;
  const dielinePreviewEffectiveDpr = useMemo(() => {
    if (!dielinePreviewUseHd) return pipPreviewDpr;

    const minimumHdDpr = isMobileViewport ? 0.95 : 1.08;
    const hdCapByTier =
      deviceTier === "high" ? 1.25 : deviceTier === "mid" ? 1.1 : 0.95;
    return Math.min(hdCapByTier, Math.max(pipPreviewDpr, minimumHdDpr));
  }, [dielinePreviewUseHd, pipPreviewDpr, isMobileViewport, deviceTier]);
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

  const renderSelectedLayerInspector = (variant: "uploads" | "elements") => {
    const sectionClass =
      variant === "uploads"
        ? "mt-3 border-t border-slate-200/80 pt-3"
        : "border-t border-slate-200/80 pt-3";

    if (!selectedEditorLayer) {
      return (
        <div className={sectionClass}>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
            Selected Layer
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {selectedLayerId
              ? "Your image is loading. Controls will appear here as soon as it is ready."
              : "Select any uploaded image or text layer to reveal position, scale, rotation, and fit controls here."}
          </p>
        </div>
      );
    }

    const primaryActionIds = new Set([
      "fit-label",
      "center-both",
      "scale-down",
      "scale-up",
      "rotate-left",
      "rotate-right",
      "bring-forward",
      "send-backward",
      "lock-toggle",
      "visibility-toggle",
      "duplicate",
      "delete",
    ]);
    const compactActions = quickLayerActions.filter(
      (action) =>
        primaryActionIds.has(action.id) &&
        (selectedEditorLayer.type === "image" || action.id !== "fit-label"),
    );
    const compactTextActions = textFeatureActions.filter((action) =>
      [
        "text-upper",
        "text-lower",
        "text-title",
        "font-plus",
        "font-minus",
        "color-black",
        "color-white",
        "color-gold",
        "color-navy",
      ].includes(action.id),
    );
    const selectedLayerName =
      selectedEditorLayer.name ||
      (selectedEditorLayer.type === "text"
        ? selectedEditorLayer.content || "Text layer"
        : "Image layer");

    return (
      <div className={`${sectionClass} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
              Selected Layer
            </p>
            <p className="truncate text-[12px] font-semibold text-slate-800">
              {selectedLayerName}
            </p>
            <p className="text-[11px] text-slate-500">
              {selectedEditorLayer.type === "image"
                ? "Image controls are live here."
                : "Text controls are live here."}
            </p>
          </div>
          {variant === "uploads" && (
            <button
              type="button"
              onClick={() => setEditorSidebarTab("elements")}
              className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
            >
              Open Layers
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {compactActions.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={action.onClick}
              disabled={action.disabled}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[10px] font-medium transition-colors ${
                action.tone === "danger"
                  ? "border-red-200 text-red-600 hover:bg-red-50"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
              } disabled:cursor-not-allowed disabled:opacity-45`}
            >
              <action.icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{action.label}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2 border-t border-slate-200/70 pt-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                Scale
              </Label>
              <span className="text-[10px] font-semibold text-slate-500">
                {(selectedEditorLayer.scale ?? 1).toFixed(2)}x
              </span>
            </div>
            <Slider
              value={[selectedEditorLayer.scale ?? 1]}
              min={0.1}
              max={5}
              step={0.01}
              onValueChange={([value]) =>
                handleLayerUpdate(selectedEditorLayer.id, { scale: value })
              }
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                Rotation
              </Label>
              <span className="text-[10px] font-semibold text-slate-500">
                {selectedEditorLayer.rotation ?? 0}deg
              </span>
            </div>
            <Slider
              value={[selectedEditorLayer.rotation ?? 0]}
              min={0}
              max={360}
              step={1}
              onValueChange={([value]) =>
                handleLayerUpdate(selectedEditorLayer.id, { rotation: value })
              }
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                Opacity
              </Label>
              <span className="text-[10px] font-semibold text-slate-500">
                {Math.round((selectedEditorLayer.opacity ?? 1) * 100)}%
              </span>
            </div>
            <Slider
              value={[selectedEditorLayer.opacity ?? 1]}
              min={0.1}
              max={1}
              step={0.01}
              onValueChange={([value]) =>
                handleLayerUpdate(selectedEditorLayer.id, { opacity: value })
              }
            />
          </div>
        </div>

        {selectedEditorLayer.type === "text" && (
          <div className="space-y-2 border-t border-slate-200/70 pt-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                Text Shortcuts
              </p>
              <span className="text-[10px] text-slate-400">
                {compactTextActions.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {compactTextActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onClick}
                  disabled={action.disabled}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-left text-[10px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <action.icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{action.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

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

  const renderDielineRightDock = (layout: "overlay" | "panel" | "mobile") => (
    <div
      className={
        layout === "overlay"
          ? "absolute top-3 right-3 z-30 flex max-h-[calc(100%-1.5rem)] w-[min(280px,28vw)] min-w-[220px] flex-col gap-2 overflow-y-auto"
          : layout === "mobile"
            ? "order-1 flex h-full min-h-0 w-full flex-col gap-2 overflow-y-auto"
            : "z-20 hidden w-[min(320px,30vw)] max-w-[340px] shrink-0 flex-col gap-2 overflow-y-auto lg:flex"
      }
    >
      <div
        className={`overflow-hidden rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md ${
          layout === "mobile" ? "rounded-xl" : "rounded-2xl"
        }`}
      >
        <div
          className={`flex items-center justify-between gap-2 bg-white/70 ${
            layout === "mobile" ? "px-2.5 py-1.5" : "px-3 py-2"
          }`}
        >
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-700">
              3D Preview
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDielinePreviewHdMode((prev) => !prev)}
              disabled={!dielinePreviewCanUseHd || useReducedEffects}
              className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                dielinePreviewUseHd
                  ? "bg-sky-50 text-sky-700"
                  : "text-slate-500 hover:bg-slate-100"
              } disabled:cursor-not-allowed disabled:opacity-45`}
              title={
                dielinePreviewCanUseHd
                  ? "Toggle HD preview quality"
                  : "HD preview is disabled on low-power devices"
              }
            >
              HD
            </button>
            <button
              type="button"
              onClick={() => setDielinePreviewAutoRotate((prev) => !prev)}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                dielinePreviewAutoRotate
                  ? "bg-slate-900 text-white"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
              title={
                dielinePreviewAutoRotate ? "Stop rotation" : "Rotate preview"
              }
            >
              <RotateCw
                className={`h-3.5 w-3.5 ${
                  dielinePreviewAutoRotate
                    ? "animate-spin [animation-duration:2.4s]"
                    : ""
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => {
                if (hasPlacedDesignContent) {
                  setShowDielinePreview3D(true);
                  return;
                }
                setShowDielinePreview3D((prev) => !prev);
              }}
              disabled={hasPlacedDesignContent}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              title={
                hasPlacedDesignContent
                  ? "3D preview stays visible while reviewing placed designs"
                  : showDielinePreview3D
                    ? "Hide 3D preview"
                    : "Show 3D preview"
              }
            >
              {showDielinePreview3D ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {showDielinePreview3D && (
          <div
            className={`relative w-full overflow-hidden bg-gradient-to-b from-slate-50 via-white to-slate-100 ${
              layout === "mobile" ? "h-32" : "aspect-[5/4]"
            }`}
          >
            <BabylonViewer
              className="absolute inset-0"
              modelUrl={modelUrl}
              printAreaMeshName={activePrintAreaMeshName}
              disableCap={isCapDisabled}
              customization={customization}
              textureCanvas={textureCanvas}
              capTextureCanvas={capTextureCanvas}
              capLayers={capUploadEditorLayers}
              onCapPresenceChange={NOOP}
              onCapTargetFound={NOOP}
              onTargetFound={NOOP}
              requestUvOverlay={false}
              meshColorOverrides={meshColorOverrides}
              onMeshSelect={NOOP}
              onMeshesReady={NOOP}
              currentCategory={currentCategory}
              autoRotate={dielinePreviewAutoRotate}
              layers={uploadEditorLayers}
              selectedLayerId={null}
              onLayerUpdate={NOOP}
              onLayerDelete={NOOP}
              onLayerDuplicate={NOOP}
              onLayerSelect={NOOP}
              onLayerRotate={NOOP}
              globalMaterialOverride={isGlobalMaterialOverrideActive}
              activeTool={dielineEditorTool}
              activeAnimation="none"
              isRecording={false}
              zoomAction={dielinePreviewZoomAction}
              cameraViewAction={null}
              onCameraPoseChange={undefined}
              capRotationAngle={capRotationAngle}
              renderQuality={dielinePreviewUseHd ? "full" : "preview"}
              lowPerformanceMode={useReducedEffects}
              backgroundSettings={backgroundSettings}
              deviceTier={deviceTier}
              dpr={dielinePreviewEffectiveDpr}
              viewerRole="pip"
            />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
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
        hideChrome={isDielineEditorOpen}
        showCart={false}
        onAddToCart={handleAddToCart}
        isAddingToCart={isAddingToCart}
        cartPrice={shopifyProduct.price}
        onStepChange={(id) => {
          const idx = STEPS.findIndex((s) => s.id === id);
          if (idx !== -1) {
            startTransition(() => {
              setStepIndex(idx);
            });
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
              <Suspense fallback={<StepSectionFallback />}>
                <ColorStepSection
                  customization={customization}
                  updateCustomization={updateCustomization}
                />
              </Suspense>
            )}

            {/* MATERIAL STEP */}
            {currentStep.id === "material" && (
              <Suspense fallback={<StepSectionFallback />}>
                <MaterialStepSection
                  customization={customization}
                  updateCustomization={updateCustomization}
                />
              </Suspense>
            )}

            {currentStep.id === "layout" && (
              <Suspense fallback={<StepSectionFallback />}>
                <LayoutStepSection
                  activeTool={activeTool}
                  setActiveTool={setActiveTool}
                  autoRotate={autoRotate}
                  setAutoRotate={setAutoRotate}
                  triggerZoom={triggerViewerZoom}
                  applyCameraPreset={applyCameraPreset}
                  activeCameraViewKey={activeCameraViewKey}
                  savedCameraViews={savedCameraViews}
                  applySavedCameraView={applySavedCameraView}
                  handleSaveCameraView={handleSaveCameraView}
                />
              </Suspense>
            )}

            {/* FINISH STEP */}
            {currentStep.id === "finish" && (
              <Suspense fallback={<StepSectionFallback />}>
                <FinishStepSection
                  customization={customization}
                  updateCustomization={updateCustomization}
                  isGlobalMaterialOverrideActive={
                    isGlobalMaterialOverrideActive
                  }
                />
              </Suspense>
            )}
            {/* MODELS STEP */}
            {currentStep.id === "models" && (
              <Suspense fallback={<StepSectionFallback />}>
                <ModelsStepSection
                  modelCategories={modelCategories}
                  ALL_CATEGORIES_FILTER={ALL_CATEGORIES_FILTER}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  modelCategoryFilter={modelCategoryFilter}
                  setModelCategoryFilter={setModelCategoryFilter}
                  groupedCategories={groupedCategories}
                  displayModels={displayModels}
                  modelUrl={modelUrl}
                  setModelUrl={setModelUrl}
                  setCurrentCategory={setCurrentCategory}
                  activeModelConfig={activeModelConfig}
                />
              </Suspense>
            )}

            {/* BACKGROUND STEP */}
            {currentStep.id === "background" && (
              <Suspense fallback={<StepSectionFallback />}>
                <BackgroundStepSection
                  backgroundSettings={backgroundSettings}
                  setBackgroundSettings={setBackgroundSettings}
                  bgAiPrompt={bgAiPrompt}
                  setBgAiPrompt={setBgAiPrompt}
                  isBgAiGenerating={isBgAiGenerating}
                  handleBgAiGenerate={handleBgAiGenerate}
                  handleBgImageUpload={handleBgImageUpload}
                />
              </Suspense>
            )}

            {/* AI DESIGN STEP */}
            {currentStep.id === "ai_design" && (
              <Suspense fallback={<StepSectionFallback />}>
                <AiDesignStepSection
                  aiPrompt={aiPrompt}
                  setAiPrompt={setAiPrompt}
                  isAiGenerating={isAiGenerating}
                  handleAiGenerate={handleAiGenerate}
                  aiGeneratedImage={aiGeneratedImage}
                  setAiGeneratedImage={setAiGeneratedImage}
                  handleApplyAiImage={handleApplyAiImage}
                  handleSaveAiImage={handleSaveAiImage}
                  handleDownloadAiImage={handleDownloadAiImage}
                  savedAiImages={savedAiImages}
                  setDeleteConfirmId={setDeleteConfirmId}
                  deleteConfirmId={deleteConfirmId}
                  handleDeleteSavedAiImage={handleDeleteSavedAiImage}
                />
              </Suspense>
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
                          : "Top Print"}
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
                        aria-pressed={layerPlacementMode === option.id}
                        className={`h-8 text-xs ${
                          layerPlacementMode === option.id
                            ? "ring-1 ring-slate-300"
                            : ""
                        } ${
                          option.id === "cap" && !hasCap
                            ? "opacity-55 hover:bg-transparent"
                            : ""
                        }`}
                        onClick={() =>
                          handleLayerPlacementModeChange(option.id)
                        }
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>
                  {!hasCap && (
                    <p className="mt-1 text-[10px] text-slate-500">
                      Top print area not detected for this model.
                    </p>
                  )}
                </div>

                {/* Cap Rotation Control */}
                {hasCapMesh && (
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
                    <div className="rounded-full bg-slate-100 p-3 text-slate-700 transition-transform group-hover:scale-110">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                    <div className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition-colors group-hover:bg-slate-800">
                      <span className="inline-flex items-center gap-2">
                        <Upload className="h-4 w-4" />
                        Upload
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-slate-700">
                        {TEXTURE_SIZE} x {editorTextureHeight} px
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
                    onClick={() => applyLayersChange(() => [])}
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
                          className={`group flex items-center gap-2 rounded-lg border p-2 text-sm transition-colors ${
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
                            className={`group flex items-center gap-2 rounded-lg border p-2 text-sm transition-colors ${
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
                                  duplicateCapLayer(layer.id);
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
                    <div className="border-border bg-secondary/10 mt-4 space-y-4 rounded-xl border p-4">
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
                    <div className="border-border mt-4 space-y-4 rounded-xl border bg-indigo-50/40 p-4">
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
              <Suspense fallback={<StepSectionFallback />}>
                <ExportStepSection
                  isRecording={isRecording}
                  exportFormat={exportFormat}
                  setExportFormat={setExportFormat}
                  exportResolution={exportResolution}
                  setExportResolution={setExportResolution}
                  handleExportImage={handleExportImage}
                  videoFormat={videoFormat}
                  setVideoFormat={setVideoFormat}
                  handlePreviewVideo={handlePreviewVideo}
                  handleExportVideo={handleExportVideo}
                  handleAddToCart={handleAddToCart}
                  isAddingToCart={isAddingToCart}
                  isDielinePreviewOpen={isDielinePreviewOpen}
                  setIsDielinePreviewOpen={setIsDielinePreviewOpen}
                  modelDims={modelDims}
                  dielinePreviewUrl={dielinePreviewUrl}
                  handleDownloadDielinePreview={handleDownloadDielinePreview}
                />
              </Suspense>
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
            className={`flex flex-col ${isMobileViewport ? "bg-[#f0f4f8]" : "bg-[#e8edf3]"}`}
          >
            {/* ─── Top Header Bar (desktop only) ─── */}
            {!isMobileViewport && (
              <div className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur-sm sm:px-4">
                <button
                  type="button"
                  onClick={() => setIsDielineEditorOpen(false)}
                  className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Back
                </button>
              </div>
            )}
            {/* ─── Body: sidebar + canvas ─── */}
            <div
              className={`min-h-0 flex-1 gap-2 overflow-x-hidden sm:gap-2 sm:p-2 md:gap-3 md:p-3 lg:p-4 ${
                isMobileViewport
                  ? "flex flex-col overflow-hidden p-0"
                  : "flex flex-col overflow-y-auto p-1 pb-[calc(env(safe-area-inset-bottom,0px)+0.25rem)] md:flex-row md:overflow-hidden"
              }`}
            >
              {/* ─── Editor Left Sidebar (desktop only — mobile uses bottom sheet) ─── */}
              {!isMobileViewport && (
                <div className="order-3 flex h-full min-h-0 shrink-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white md:order-none md:h-full md:max-h-full md:w-[clamp(280px,26vw,380px)] md:flex-row md:rounded-2xl">
                  {/* Icon rail / Tab bar */}
                  <div className="flex w-full shrink-0 flex-row items-center gap-1 border-b border-slate-200 bg-white p-1 md:w-[62px] md:flex-col md:items-center md:border-r md:border-b-0 md:p-1 md:pt-2">
                    {[
                      { id: "uploads" as const, icon: Upload, label: "Media" },
                      { id: "elements" as const, icon: Type, label: "Layers" },
                      {
                        id: "inspirations" as const,
                        icon: Sparkles,
                        label: "Concepts",
                      },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setEditorSidebarTab(tab.id)}
                        className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium whitespace-nowrap transition-colors md:w-full md:flex-none md:flex-col md:gap-1 md:px-1 md:py-2 md:text-[11px] ${
                          editorSidebarTab === tab.id
                            ? "bg-slate-900 text-white"
                            : "text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                        }`}
                      >
                        <tab.icon className="h-3.5 w-3.5 md:h-4 md:w-4 lg:h-[18px] lg:w-[18px]" />
                        <span>{tab.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Content panel */}
                  <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white md:min-w-0">
                    {/* ── Uploads Tab ── */}
                    {editorSidebarTab === "uploads" && (
                      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                        <div className="space-y-2 border-b border-slate-200/80 p-2.5">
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
                                {dielineEditorImageLayers.length}
                              </span>
                              <button
                                type="button"
                                onClick={clearUploadedImageLayers}
                                disabled={dielineEditorImageLayers.length === 0}
                                className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                Clear
                              </button>
                            </div>
                          </div>
                        </div>
                        {/* Layer thumbnails */}
                        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
                          <div className="space-y-3">
                            {dielineEditorImageLayers.length === 0 ? (
                              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 p-4 text-center">
                                <ImageIcon className="h-7 w-7 text-slate-300" />
                                <p className="text-[10px] text-slate-400">
                                  Upload, paste, or import by URL
                                </p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-1.5 xl:grid-cols-3">
                                {dielineEditorImageLayers.map((layer) => (
                                  <div
                                    key={layer.id}
                                    className="group relative"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedLayerId(layer.id)
                                      }
                                      className={`group relative aspect-square w-full overflow-hidden rounded-lg border-2 transition-all ${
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
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        removeUploadedImageLayer(layer.id);
                                      }}
                                      className="absolute top-1 right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-white/70 bg-black/65 text-white opacity-100 transition-opacity hover:bg-black/80 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                                      title="Remove image"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {renderSelectedLayerInspector("uploads")}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ── Elements Tab ── */}
                    {editorSidebarTab === "elements" && (
                      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2.5">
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

                        {renderSelectedLayerInspector("elements")}

                        <div className="border-t border-slate-200/80 pt-3">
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
                            <div className="mt-2 grid grid-cols-2 gap-1">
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
                                  <span className="truncate">
                                    {action.label}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="border-t border-slate-200/80 pt-3">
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
                            <div className="mt-2 grid grid-cols-2 gap-1">
                              {textFeatureActions.map((action) => (
                                <button
                                  key={action.id}
                                  type="button"
                                  onClick={action.onClick}
                                  disabled={action.disabled}
                                  className="flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-1 text-[10px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <action.icon className="h-3 w-3" />
                                  <span className="truncate">
                                    {action.label}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="border-t border-slate-200/80 pt-3">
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
                                {dielineEditorTextLayers.length}
                              </span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 text-slate-500 transition-transform ${showTextLayers ? "rotate-180" : ""}`}
                              />
                            </div>
                          </button>
                          {showTextLayers && (
                            <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                              {dielineEditorTextLayers.length === 0 ? (
                                <p className="rounded-md border border-dashed border-slate-200 p-2 text-center text-[10px] text-slate-400">
                                  No text layers yet
                                </p>
                              ) : (
                                dielineEditorTextLayers.map((layer) => (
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

                    {/* ── Concepts Tab ── */}
                    {editorSidebarTab === "inspirations" && (
                      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                          <p className="mb-1 text-[11px] font-semibold text-slate-700">
                            AI Concept Studio
                          </p>
                          <textarea
                            value={aiPrompt}
                            onChange={(event) =>
                              setAiPrompt(event.target.value)
                            }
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
                                    setAiPrompt(
                                      `${preset} product label design`,
                                    )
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
                                Saved Concepts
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
              )}

              {/* ─── Canvas Area + PiP Preview ─── */}
              {isMobileViewport ? (
                <Suspense fallback={<ViewerFallback />}>
                  <MobileDielineEditor
                    dielineCanvasContainerRef={dielineCanvasContainerRef}
                    dielineCanvasScrollRef={dielineCanvasScrollRef}
                    dielineEditorRef={dielineEditorRef}
                    handleDielineCanvasWheel={handleDielineCanvasWheel}
                    TEXTURE_SIZE={TEXTURE_SIZE}
                    uploadEditorLayers={uploadEditorLayers}
                    selectedLayerId={selectedLayerId}
                    setSelectedLayerId={setSelectedLayerId}
                    handleUploadEditorLayerUpdate={
                      handleUploadEditorLayerUpdate
                    }
                    removeLayer={removeLayer}
                    duplicateLayer={duplicateLayer}
                    handleTextureUpdate={handleTextureUpdate}
                    uvOverlayUrl={uvOverlayUrl || undefined}
                    uvBounds={uvBounds}
                    dielineEditorTargetSize={dielineEditorTargetSize}
                    mainAutoTextColor={mainAutoTextColor}
                    mainWatermarkLogo={mainWatermarkLogo}
                    customization={customization}
                    mobileDielineDrawWidth={mobileDielineDrawWidth}
                    mobileDielineDrawHeight={mobileDielineDrawHeight}
                    dielineEditorTool={dielineEditorTool}
                    setDielineEditorTool={setDielineEditorTool}
                    isDielineCanvasPanning={isDielineCanvasPanning}
                    handleDielinePanPointerDown={handleDielinePanPointerDown}
                    handleDielinePanPointerMove={handleDielinePanPointerMove}
                    handleDielinePanPointerUp={handleDielinePanPointerUp}
                    handleDielinePanPointerCancel={
                      handleDielinePanPointerCancel
                    }
                    dielineZoom={dielineZoom}
                    setDielineZoom={setDielineZoom}
                    adjustDielineZoom={adjustDielineZoom}
                    canUndoLayerHistory={canUndoLayerHistory}
                    canRedoLayerHistory={canRedoLayerHistory}
                    handleUndoLayerHistory={handleUndoLayerHistory}
                    handleRedoLayerHistory={handleRedoLayerHistory}
                    showDielinePreview3D={showDielinePreview3D}
                    setShowDielinePreview3D={setShowDielinePreview3D}
                    modelUrl={modelUrl}
                    activePrintAreaMeshName={activePrintAreaMeshName}
                    isCapDisabled={isCapDisabled}
                    textureCanvas={textureCanvas}
                    capTextureCanvas={capTextureCanvas}
                    meshColorOverrides={meshColorOverrides}
                    currentCategory={currentCategory}
                    dielinePreviewAutoRotate={dielinePreviewAutoRotate}
                    isGlobalMaterialOverrideActive={
                      isGlobalMaterialOverrideActive
                    }
                    dielinePreviewEffectiveDpr={dielinePreviewEffectiveDpr}
                    dielinePreviewUseHd={dielinePreviewUseHd}
                    useReducedEffects={useReducedEffects}
                    backgroundSettings={backgroundSettings}
                    deviceTier={deviceTier}
                    capRotationAngle={capRotationAngle}
                    currentDielineDims={currentDielineDims}
                    setIsDielineEditorOpen={setIsDielineEditorOpen}
                    editorSidebarTab={editorSidebarTab}
                    setEditorSidebarTab={setEditorSidebarTab}
                    mobileEditorPanelOpen={mobileEditorPanelOpen}
                    setMobileEditorPanelOpen={setMobileEditorPanelOpen}
                    handleAddImageRequest={handleAddImageRequest}
                    handlePasteImageFromClipboard={
                      handlePasteImageFromClipboard
                    }
                    uploadUrlInput={uploadUrlInput}
                    setUploadUrlInput={setUploadUrlInput}
                    handleAddImageFromUrl={handleAddImageFromUrl}
                    isAddingUploadUrl={isAddingUploadUrl}
                    dielineEditorImageLayers={dielineEditorImageLayers}
                    clearUploadedImageLayers={clearUploadedImageLayers}
                    removeUploadedImageLayer={removeUploadedImageLayer}
                    handleAddTextRequest={handleAddTextRequest}
                    selectedEditorLayer={selectedEditorLayer}
                    hasSelectedEditorLayer={hasSelectedEditorLayer}
                    selectedEditorLayerIsText={selectedEditorLayerIsText}
                    selectedEditorLayerIsImage={selectedEditorLayerIsImage}
                    quickLayerActions={quickLayerActions}
                    textFeatureActions={textFeatureActions}
                    dielineEditorTextLayers={dielineEditorTextLayers}
                    aiPrompt={aiPrompt}
                    setAiPrompt={setAiPrompt}
                    handleAiGenerate={handleAiGenerate}
                    isAiGenerating={isAiGenerating}
                    aiGeneratedImage={aiGeneratedImage}
                    handleApplyAiImage={handleApplyAiImage}
                    handleSaveAiImage={handleSaveAiImage}
                    savedAiImages={savedAiImages}
                    addImageLayer={addImageLayer}
                  />
                </Suspense>
              ) : (
                <div
                  ref={dielineCanvasContainerRef}
                  className={`relative flex justify-center overflow-hidden md:order-none md:min-h-0 md:flex-1 md:items-center md:self-stretch lg:px-4 ${
                    isMobileViewport
                      ? "min-h-0 flex-1 items-center px-1 pt-2 pb-14"
                      : "order-2 items-center rounded-2xl border border-slate-200 p-2 pt-4 pb-14"
                  }`}
                  style={{
                    backgroundColor: "#eef4fb",
                    backgroundImage: `
                      linear-gradient(rgba(148,163,184,0.18) 1px, transparent 1px),
                      linear-gradient(90deg, rgba(148,163,184,0.18) 1px, transparent 1px),
                      linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px),
                      linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px),
                      radial-gradient(circle at top, rgba(255,255,255,0.92), rgba(255,255,255,0) 58%)
                    `,
                    backgroundSize: isMobileViewport
                      ? "72px 72px, 72px 72px, 18px 18px, 18px 18px, 100% 100%"
                      : "96px 96px, 96px 96px, 24px 24px, 24px 24px, 100% 100%",
                    backgroundPosition:
                      "-1px -1px, -1px -1px, -1px -1px, -1px -1px, 0 0",
                  }}
                >
                  {!isMobileViewport && renderDielineRightDock("overlay")}

                  {/* Floating 3D PiP Preview (mobile only) */}
                  {isMobileViewport && showDielinePreview3D && (
                    <div className="absolute top-2 right-2 z-50 flex w-[min(272px,calc(100vw-1rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-[var(--surface-shadow-md)] backdrop-blur-md">
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="text-[11px] font-semibold text-slate-700">
                          3D Preview
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setDielinePreviewHdMode((prev) => !prev)
                            }
                            disabled={
                              !dielinePreviewCanUseHd || useReducedEffects
                            }
                            className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                              dielinePreviewUseHd
                                ? "bg-sky-50 text-sky-700"
                                : "text-slate-500 hover:bg-slate-100"
                            } disabled:cursor-not-allowed disabled:opacity-45`}
                            title={
                              dielinePreviewCanUseHd
                                ? "Toggle HD preview quality"
                                : "HD preview is disabled on low-power devices"
                            }
                          >
                            HD
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDielinePreviewAutoRotate((prev) => !prev)
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100"
                            title={
                              dielinePreviewAutoRotate
                                ? "Stop rotation"
                                : "Rotate preview"
                            }
                          >
                            <RotateCw
                              className={`h-3.5 w-3.5 ${
                                dielinePreviewAutoRotate
                                  ? "animate-spin [animation-duration:2.4s]"
                                  : ""
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (hasPlacedDesignContent) {
                                setShowDielinePreview3D(true);
                                return;
                              }
                              setShowDielinePreview3D(false);
                            }}
                            disabled={hasPlacedDesignContent}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                            title={
                              hasPlacedDesignContent
                                ? "3D preview stays visible while reviewing placed designs"
                                : "Hide 3D preview"
                            }
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="relative aspect-[5/4] w-full overflow-hidden bg-gradient-to-b from-slate-50 via-white to-slate-100">
                        <Suspense fallback={<MiniViewerFallback />}>
                          <BabylonViewer
                            className="absolute inset-0"
                            modelUrl={modelUrl}
                            printAreaMeshName={activePrintAreaMeshName}
                            disableCap={isCapDisabled}
                            customization={customization}
                            textureCanvas={textureCanvas}
                            capTextureCanvas={capTextureCanvas}
                            capLayers={capUploadEditorLayers}
                            onCapPresenceChange={NOOP}
                            onCapTargetFound={NOOP}
                            onTargetFound={NOOP}
                            requestUvOverlay={false}
                            meshColorOverrides={meshColorOverrides}
                            onMeshSelect={NOOP}
                            onMeshesReady={NOOP}
                            currentCategory={currentCategory}
                            autoRotate={dielinePreviewAutoRotate}
                            layers={uploadEditorLayers}
                            selectedLayerId={null}
                            onLayerUpdate={NOOP}
                            onLayerDelete={NOOP}
                            onLayerDuplicate={NOOP}
                            onLayerSelect={NOOP}
                            onLayerRotate={NOOP}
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
                            renderQuality={
                              dielinePreviewUseHd ? "full" : "preview"
                            }
                            lowPerformanceMode={useReducedEffects}
                            backgroundSettings={backgroundSettings}
                            deviceTier={deviceTier}
                            dpr={dielinePreviewEffectiveDpr}
                            viewerRole="pip"
                          />
                        </Suspense>
                      </div>
                    </div>
                  )}

                  {/* Dieline dimension labels */}
                  <div
                    className={`relative flex w-full justify-center ${
                      isMobileViewport
                        ? "mt-0 items-center"
                        : "mt-1 items-start sm:mt-5 md:mt-4 md:items-center"
                    }`}
                  >
                    {/* Width label (top) — hidden on mobile since it's in the header */}
                    {!isMobileViewport && (
                      <div className="absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap">
                        <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-600">
                          ← {currentDielineDims.width}mm →
                        </span>
                      </div>
                    )}
                    {/* Height label (right) */}
                    <div className="absolute top-1/2 -right-14 z-10 hidden -translate-y-1/2 rotate-90 whitespace-nowrap sm:block">
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-600">
                        ← {currentDielineDims.height}mm →
                      </span>
                    </div>
                    {/* Main Canvas Container — clamped to available space;
                        inner scroll container handles overflow when the
                        boosted scale makes the canvas wider. */}
                    <div
                      style={{
                        width: displayContainerWidth,
                        height: displayContainerHeight,
                        overflow: "hidden",
                        position: "relative",
                        border: "1px solid #e2e8f0",
                        borderRadius: "0.75rem",
                        backgroundColor: "white",
                        boxShadow: "none",
                      }}
                    >
                      <div
                        ref={dielineCanvasScrollRef}
                        className={`no-scrollbar relative h-full w-full overflow-auto ${
                          dielineEditorTool === "hand"
                            ? isDielineCanvasPanning
                              ? "cursor-grabbing"
                              : "cursor-grab"
                            : "cursor-default"
                        }`}
                      >
                        <div
                          className="relative"
                          style={{
                            minWidth: visibleDielineWidth,
                            minHeight: visibleDielineHeight,
                          }}
                        >
                          <div
                            className="relative shrink-0"
                            style={{
                              width: visibleDielineWidth,
                              height: visibleDielineHeight,
                            }}
                          >
                            <TextureEditor
                              ref={dielineEditorRef}
                              width={TEXTURE_SIZE}
                              height={TEXTURE_SIZE}
                              matchContainerSize
                              fitMode="fit-width"
                              layers={uploadEditorLayers}
                              selectedLayerId={selectedLayerId}
                              onLayerSelect={setSelectedLayerId}
                              onLayerUpdate={handleUploadEditorLayerUpdate}
                              onLayerDelete={removeLayer}
                              onLayerDuplicate={duplicateLayer}
                              onTextureUpdate={handleTextureUpdate}
                              uvOverlayUrl={uvOverlayUrl || undefined}
                              uvBounds={uvBounds}
                              targetSize={dielineEditorTargetSize}
                              showWatermarkOverlay
                              placeholderTextColor={mainAutoTextColor}
                              watermarkUrl={mainWatermarkLogo}
                              watermarkOpacity={0.14}
                              stickerMaterial={
                                customization.labelFinish.stickerMaterial
                              }
                              labelFinishes={customization.labelFinish.finishes}
                              extraFinishes={
                                customization.labelFinish.extraFinishes
                              }
                            />
                            {dielineEditorTool === "hand" && (
                              <div
                                className={`absolute inset-0 z-20 touch-none ${
                                  isDielineCanvasPanning
                                    ? "cursor-grabbing"
                                    : "cursor-grab"
                                }`}
                                onPointerDown={handleDielinePanPointerDown}
                                onPointerMove={handleDielinePanPointerMove}
                                onPointerUp={handleDielinePanPointerUp}
                                onPointerCancel={handleDielinePanPointerCancel}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ── Cap / Top UV Map ── */}
                  {hasCap && (
                    <div
                      className={`relative flex w-full flex-col items-center ${
                        isMobileViewport ? "mt-3" : "mt-6"
                      }`}
                    >
                      <div className="mb-2 flex items-center gap-2">
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Cap / Top
                        </span>
                      </div>
                      <div
                        style={{
                          width: capVisibleDielineSize,
                          height: capVisibleDielineSize,
                          overflow: "hidden",
                          position: "relative",
                          border: "1px solid #d1fae5",
                          borderRadius: "0.75rem",
                          backgroundColor: "white",
                          boxShadow: "none",
                        }}
                      >
                        <div className="grid h-full w-full place-items-center">
                          <div
                            className="relative shrink-0"
                            style={{
                              width: capVisibleDielineSize,
                              height: capVisibleDielineSize,
                            }}
                          >
                            <TextureEditor
                              width={CAP_TEXTURE_SIZE}
                              height={CAP_TEXTURE_SIZE}
                              matchContainerSize
                              layers={capUploadEditorLayers}
                              selectedLayerId={selectedCapLayerId}
                              onLayerSelect={setSelectedCapLayerId}
                              onLayerUpdate={handleCapUploadEditorLayerUpdate}
                              onLayerDelete={removeCapLayer}
                              onLayerDuplicate={duplicateCapLayer}
                              onTextureUpdate={handleCapTextureUpdate}
                              uvBounds={capUvBounds ?? undefined}
                              targetSize={capDielineEditorTargetSize}
                              showWatermarkOverlay={capShowWatermarkOverlay}
                              placeholderTextColor={capAutoTextColor}
                              watermarkUrl={capWatermarkLogo}
                              watermarkOpacity={0.14}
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
                      </div>
                    </div>
                  )}

                  {/* Floating Bottom Toolbar */}
                  <div
                    className={`no-scrollbar absolute left-1/2 z-40 flex -translate-x-1/2 touch-pan-x flex-nowrap items-center justify-center gap-0.5 overflow-x-auto border border-slate-200 bg-white/95 backdrop-blur-sm ${isMobileViewport ? "bottom-1.5 w-auto max-w-[calc(100%-1rem)] rounded-full px-2 py-1" : "bottom-[max(0.5rem,env(safe-area-inset-bottom,0px))] w-[calc(100%-0.75rem)] max-w-[calc(100%-0.75rem)] gap-1 rounded-2xl px-1.5 py-1 sm:bottom-4 sm:w-auto sm:max-w-none sm:justify-center sm:overflow-visible sm:rounded-full sm:px-2 sm:py-1.5"}`}
                  >
                    {/* Rotate (orbit) */}
                    <button
                      type="button"
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors sm:h-8 sm:w-8 ${
                        dielineEditorTool === "select"
                          ? "bg-slate-900 text-white"
                          : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      }`}
                      title="Rotate / Orbit"
                      onClick={() => setDielineEditorTool("select")}
                    >
                      <MousePointer2 className="h-3.5 w-3.5 sm:h-3.5 sm:w-3.5" />
                    </button>
                    {/* Pan (move camera) */}
                    <button
                      type="button"
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors sm:h-8 sm:w-8 ${
                        dielineEditorTool === "hand"
                          ? "bg-slate-900 text-white"
                          : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      }`}
                      title="Pan / Move camera"
                      onClick={() => setDielineEditorTool("hand")}
                    >
                      <Hand className="h-3.5 w-3.5" />
                    </button>

                    <div className="mx-1 h-5 w-px bg-slate-200 sm:mx-1.5" />

                    {/* Undo / Redo */}
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
                      title="Undo"
                      disabled={!canUndoLayerHistory}
                      onClick={handleUndoLayerHistory}
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
                      title="Redo"
                      disabled={!canRedoLayerHistory}
                      onClick={handleRedoLayerHistory}
                    >
                      <Redo2 className="h-3.5 w-3.5" />
                    </button>

                    <div className="mx-1 h-5 w-px bg-slate-200 sm:mx-1.5" />

                    {/* Reset Camera */}
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8"
                      title="Reset camera"
                      onClick={() =>
                        setDielinePreviewZoomAction({
                          type: "reset",
                          timestamp: Date.now(),
                        })
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>

                    <div className="mx-1 h-5 w-px bg-slate-200 sm:mx-1.5" />

                    {/* Zoom Controls */}
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8"
                      title="Zoom out"
                      onClick={() => adjustDielineZoom(-0.1)}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="hidden min-w-[3rem] text-center text-[10px] font-semibold text-slate-600 sm:block sm:text-[11px]">
                      {Math.round(dielineZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:hidden"
                      title="Reset zoom"
                      onClick={() => setDielineZoom(1)}
                    >
                      <Box className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8"
                      title="Zoom in"
                      onClick={() => adjustDielineZoom(0.1)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="hidden rounded-full px-2 text-[10px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:block sm:text-[11px]"
                      title="Reset zoom"
                      onClick={() => setDielineZoom(1)}
                    >
                      Fit
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3D Viewer Area with Floating Controls */}
        {!isUploadDielineMode && (
          <Suspense fallback={<ViewerFallback />}>
            <ProductCustomizerMainViewerArea
              modelUrl={modelUrl}
              setModelUrl={setModelUrl}
              mainViewerRef={mainViewerRef}
              activePrintAreaMeshName={activePrintAreaMeshName}
              isCapDisabled={isCapDisabled}
              customization={customization}
              textureCanvas={textureCanvas}
              capTextureCanvas={capTextureCanvas}
              setHasCap={setHasCap}
              setHasCapMesh={setHasCapMesh}
              handleCapTargetFound={handleCapTargetFound}
              handleTargetFound={handleTargetFound}
              currentStep={currentStep}
              meshColorOverrides={meshColorOverrides}
              handleMeshSelection={handleMeshSelection}
              handleMeshesDetected={handleMeshesDetected}
              currentCategory={currentCategory}
              autoRotate={autoRotate}
              layers={layers}
              selectedLayerId={selectedLayerId}
              handleLayerUpdate={handleLayerUpdate}
              removeLayer={removeLayer}
              duplicateLayer={duplicateLayer}
              setSelectedLayerId={setSelectedLayerId}
              handleRotateLayer={handleRotateLayer}
              canUndoLayerHistory={canUndoLayerHistory}
              canRedoLayerHistory={canRedoLayerHistory}
              handleUndoLayerHistory={handleUndoLayerHistory}
              handleRedoLayerHistory={handleRedoLayerHistory}
              isGlobalMaterialOverrideActive={isGlobalMaterialOverrideActive}
              activeTool={activeTool}
              setActiveTool={setActiveTool}
              activeAnimation={activeAnimation}
              isRecording={isRecording}
              zoomAction={zoomAction}
              cameraViewAction={cameraViewAction}
              handleCameraPoseChange={handleCameraPoseChange}
              capRotationAngle={capRotationAngle}
              useReducedEffects={useReducedEffects}
              backgroundSettings={backgroundSettings}
              enableShadows={enableShadows}
              deviceTier={deviceTier}
              renderDpr={renderDpr}
              isModelLoading={isModelLoading}
              clearModelLoadingState={clearModelLoadingState}
              showPerfHud={showPerfHud}
              perfStats={perfStats}
              debugClientInfo={debugClientInfo}
              isCameraDockOpen={isCameraDockOpen}
              setIsCameraDockOpen={setIsCameraDockOpen}
              activeCameraViewKey={activeCameraViewKey}
              savedCameraViews={savedCameraViews}
              applyCameraPreset={applyCameraPreset}
              applySavedCameraView={applySavedCameraView}
              handleSaveCameraView={handleSaveCameraView}
              isUploading={isUploading}
              TEXTURE_SIZE={TEXTURE_SIZE}
              handleTextureUpdate={handleTextureUpdate}
              showWatermarkOverlay={showWatermarkOverlay}
              mainAutoTextColor={mainAutoTextColor}
              mainWatermarkLogo={mainWatermarkLogo}
              uvBounds={uvBounds}
              targetDims={targetDims}
              modelDims={modelDims}
              hasCap={hasCap}
              capLayers={capLayers}
              selectedCapLayerId={selectedCapLayerId}
              setSelectedCapLayerId={setSelectedCapLayerId}
              handleCapLayerUpdate={handleCapLayerUpdate}
              handleCapTextureUpdate={handleCapTextureUpdate}
              capTextureEditorRef={capTextureEditorRef}
              capShowWatermarkOverlay={capShowWatermarkOverlay}
              capUvBounds={capUvBounds}
              capTargetDims={capTargetDims}
              capEffectiveColor={capEffectiveColor}
            />
          </Suspense>
        )}

        {/* Floating Zoom Controls removed */}
      </MockupLayout>
    </>
  );
}
