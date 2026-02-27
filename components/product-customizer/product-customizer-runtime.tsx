"use client";

import type React from "react";
import {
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
import { ModelErrorBoundary } from "@/components/model-error-boundary";
import {
  AiDesignStepSection,
  BackgroundStepSection,
  ColorStepSection,
  ExportStepSection,
  FinishStepSection,
  MaterialStepSection,
  ModelsStepSection,
} from "@/components/product-customizer/left-panel-sections";
import { ProductCustomizerMainViewerArea } from "@/components/product-customizer/main-viewer-area";
import { PerfDebugHud } from "@/components/product-customizer/perf-debug-hud";
import { ShopifyFloatingCartButton } from "@/components/product-customizer/shopify-floating-cart-button";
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
import {
  isCapMeshName,
  uvBoundsEqual,
  vectorsEqual,
} from "@/lib/customizer-utils";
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
const EMPTY_DESIGN_LAYERS: DesignLayer[] = [];
const NOOP = () => {};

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
  const [dielinePreviewAutoRotate, setDielinePreviewAutoRotate] =
    useState(false);
  const [dielinePreviewHdMode, setDielinePreviewHdMode] = useState(true);
  const [showDielineColorPanel, setShowDielineColorPanel] = useState(true);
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

  useEffect(() => {
    if (isMobileViewport) {
      setShowDielineColorPanel(false);
    }
  }, [isMobileViewport]);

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
      let nextWidth = Math.min(maxEditorWidth, availableW, availableH * aspect);
      nextWidth = Math.max(isMobile ? 170 : 200, nextWidth);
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
  }, [stepIndex, currentCategory, showDielinePreview3D]);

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
      adjustDielineZoom(event.deltaY > 0 ? -0.05 : 0.05);
    },
    [adjustDielineZoom],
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

  const capAutoTextColor = "#000000";
  const mainAutoTextColor = "#000000";

  const mainWatermarkLogo = useMemo(() => "/PackTHC Logo - DARK.png", []);
  const capWatermarkLogo = useMemo(() => "/PackTHC Logo - DARK.png", []);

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
      const fitScale =
        Math.min(placement.width / baseW, placement.height / baseH) *
        AUTO_IMAGE_CONTAIN_RATIO;
      const scale = Math.max(0.05, Math.min(2.5, fitScale));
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
    setCapLayers([]);
    setSelectedCapLayerId(null);
    setCapTextureCanvas(null);
    setPlacementPrompt(null);
    resetLayerHistory();
  }, [modelUrl, resetLayerHistory]);

  const handleMeshesDetected = useCallback(
    (meshes: MeshInfo[]) => {
      // isCapMeshName imported from customizer-utils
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
  const AUTO_IMAGE_CONTAIN_RATIO = 0.82;
  const FIT_TO_LABEL_CONTAIN_RATIO = 0.9;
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

  useEffect(() => {
    if (!uvBounds) return;
    applyLayersChange(
      (prev) => prev.map((layer) => clampLayerPosition(layer)),
      { trackHistory: false },
    );
  }, [uvBounds, clampLayerPosition, applyLayersChange]);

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
    applyLayersChange((prev) => [...prev, clampLayerPosition(newLayer)]);
    setSelectedLayerId(id);
    setStepIndex(0);
    setIsDielineEditorOpen(true);
  }, [
    applyLayersChange,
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
      const uvW = uvBounds
        ? (uvBounds.max[0] - uvBounds.min[0]) * TEXTURE_SIZE
        : TEXTURE_SIZE;
      const uvH = uvBounds
        ? (uvBounds.max[1] - uvBounds.min[1]) * TEXTURE_SIZE
        : TEXTURE_SIZE;
      // Open the dieline editor immediately, but only add the image layer
      // after its real dimensions are known (prevents aspect-jump/downward shift).
      setStepIndex(0);
      setIsDielineEditorOpen(true);
      setSelectedLayerId(id);

      const img = new Image();
      img.onload = () => {
        const aspect = img.width / Math.max(1, img.height);
        const baseW = aspect >= 1 ? IMAGE_BASE_SIZE : IMAGE_BASE_SIZE * aspect;
        const baseH = aspect >= 1 ? IMAGE_BASE_SIZE / aspect : IMAGE_BASE_SIZE;
        // Auto-fit the uploaded image to the label area while preserving aspect ratio.
        const targetFit = AUTO_IMAGE_CONTAIN_RATIO;
        const fitScaleW = (uvW * targetFit) / baseW;
        const fitScaleH = (uvH * targetFit) / baseH;
        const scale = Math.max(
          0.05,
          Math.min(3, Math.min(fitScaleW, fitScaleH)),
        );
        const newLayer: DesignLayer = clampLayerPosition({
          id,
          type: "image",
          content: url,
          x: defaultLayerCenter.x,
          y: defaultLayerCenter.y,
          scale,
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
      };
      img.onerror = () => {
        toast.error("Could not load that image.");
        setSelectedLayerId((prev) => (prev === id ? null : prev));
      };
      img.src = url;
    },
    [
      AUTO_IMAGE_CONTAIN_RATIO,
      IMAGE_BASE_SIZE,
      TEXTURE_SIZE,
      applyLayersChange,
      clampLayerPosition,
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
      applyLayersChange(
        (prev) =>
          prev.map((layer) => {
            if (layer.id !== id) return layer;
            return clampLayerPosition({ ...layer, ...updates });
          }),
        { coalesceHistory: true },
      );
    },
    [applyLayersChange, clampLayerPosition],
  );

  const fitLayerToUv = useCallback(
    (id: string) => {
      applyLayersChange((prev) =>
        prev.map((layer) => {
          if (layer.id !== id) return layer;

          const uvW = uvBounds
            ? (uvBounds.max[0] - uvBounds.min[0]) * TEXTURE_SIZE
            : TEXTURE_SIZE;
          const uvH = uvBounds
            ? (uvBounds.max[1] - uvBounds.min[1]) * TEXTURE_SIZE
            : TEXTURE_SIZE;
          const { x: centerX, y: centerY } = getMainLabelCenter();

          let baseW = IMAGE_BASE_SIZE;
          let baseH = IMAGE_BASE_SIZE;
          if (layer.type === "image") {
            const aspect = layer.imageAspect ?? 1;
            baseW = aspect >= 1 ? IMAGE_BASE_SIZE : IMAGE_BASE_SIZE * aspect;
            baseH = aspect >= 1 ? IMAGE_BASE_SIZE / aspect : IMAGE_BASE_SIZE;
          }

          // Fit inside the label area while preserving aspect ratio.
          const containScale =
            Math.min(uvW / baseW, uvH / baseH) * FIT_TO_LABEL_CONTAIN_RATIO;
          const scale = Math.max(0.05, Math.min(4, containScale));

          return clampLayerPosition({
            ...layer,
            x: centerX,
            y: centerY,
            scale,
          });
        }),
      );
    },
    [
      applyLayersChange,
      uvBounds,
      TEXTURE_SIZE,
      IMAGE_BASE_SIZE,
      FIT_TO_LABEL_CONTAIN_RATIO,
      getMainLabelCenter,
      clampLayerPosition,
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
    (mode: "ask" | "main" | "cap") => {
      if (mode === "cap" && !hasCap) {
        toast.error("Top cap is not available for the current model.");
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
      setCapLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== id) return layer;
          return { ...layer, ...updates };
        }),
      );
    },
    [],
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

  const mobileDielineAspect = useMemo(
    () => TEXTURE_SIZE / Math.max(editorTextureHeight, 1),
    [TEXTURE_SIZE, editorTextureHeight],
  );

  const mobileDielineDrawHeight = useMemo(() => {
    if (!isMobileViewport) return visibleDielineHeight;
    const preferred = Math.round(dielineCanvasRect.height * 0.72);
    return Math.max(220, Math.min(420, preferred));
  }, [dielineCanvasRect.height, isMobileViewport, visibleDielineHeight]);

  const mobileDielineDrawWidth = useMemo(() => {
    if (!isMobileViewport) return visibleDielineWidth;
    const fromHeight = Math.round(
      mobileDielineDrawHeight * mobileDielineAspect,
    );
    const minInteractiveWidth = Math.round(dielineCanvasRect.width * 0.96);
    const maxInteractiveWidth = Math.round(dielineCanvasRect.width * 1.08);
    return Math.max(
      minInteractiveWidth,
      Math.min(maxInteractiveWidth, fromHeight),
    );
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

  const dielineEditorTargetSize = useMemo(() => {
    const size = targetDims?.size ?? modelDims;
    return size ? { x: size.x, y: size.y, z: size.z } : null;
  }, [modelDims, targetDims]);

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
  const dielineEditorImageLayers = useMemo(
    () => layers.filter((layer) => layer.type === "image"),
    [layers],
  );
  const dielineEditorTextLayers = useMemo(
    () => layers.filter((layer) => layer.type === "text"),
    [layers],
  );

  // ── Cap upload-editor derived data ──
  const CAP_TEXTURE_SIZE = 512;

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
  const dielinePreviewPaletteColors = useMemo(() => {
    const raw = [
      customization.color,
      targetMeshInfo?.color,
      capMeshInfo?.color,
      "#ffffff",
      "#1e293b",
      "#0f766e",
      "#b91c1c",
      "#c2410c",
      "#a16207",
      "#4338ca",
    ].filter(Boolean) as string[];

    const seen = new Set<string>();
    const unique: string[] = [];
    for (const color of raw) {
      const key = color.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(color);
    }
    return unique;
  }, [customization.color, targetMeshInfo?.color, capMeshInfo?.color]);
  const activePackagePreviewColor = useMemo(() => {
    const overrideValues = Object.values(meshColorOverrides).filter(Boolean);
    return overrideValues[0] ?? customization.color;
  }, [meshColorOverrides, customization.color]);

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

  const renderDielineRightDock = (layout: "overlay" | "panel" | "mobile") => (
    <div
      className={
        layout === "overlay"
          ? "absolute top-2 right-2 z-40 flex max-h-[calc(100%-5.5rem)] w-[min(92vw,360px)] flex-col gap-2 overflow-y-auto"
          : layout === "mobile"
            ? "order-1 flex h-full min-h-0 w-full flex-col gap-2 overflow-y-auto"
            : "z-20 hidden w-[min(320px,30vw)] max-w-[340px] shrink-0 flex-col gap-2 overflow-y-auto lg:flex"
      }
    >
      <div
        className={`overflow-hidden border border-slate-200 bg-white/95 backdrop-blur-md ${
          layout === "mobile"
            ? "rounded-xl shadow-[0_6px_18px_rgba(15,23,42,0.08)]"
            : "rounded-2xl shadow-xl"
        }`}
      >
        <div
          className={`flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/70 ${
            layout === "mobile" ? "px-2 py-1.5" : "px-2.5 py-2"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-700">
                3D Preview
              </span>
              <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-600">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live
              </span>
            </div>
            <p className="truncate text-[10px] text-slate-500">
              {cleanCategoryName(currentCategory) || "Package model"} ·{" "}
              {dielinePreviewUseHd ? "HD" : "Balanced"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDielinePreviewHdMode((prev) => !prev)}
              disabled={!dielinePreviewCanUseHd || useReducedEffects}
              className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
                dielinePreviewUseHd
                  ? "border-sky-200 bg-sky-50 text-sky-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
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
              className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                dielinePreviewAutoRotate
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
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
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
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

        <div
          className={`${layout === "mobile" ? "space-y-1.5 p-1.5" : "space-y-2 p-2"}`}
        >
          {showDielinePreview3D && (
            <div
              className={`border border-slate-200 bg-white/80 ${
                layout === "mobile" ? "rounded-lg p-1" : "rounded-xl p-1.5"
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-2 px-1">
                <span className="text-[10px] font-semibold text-slate-600">
                  Material Preview
                </span>
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">
                  {dielineEditorTool === "hand"
                    ? "Drag to pan"
                    : "Drag to orbit"}
                </span>
              </div>
              <div
                className={`relative w-full overflow-hidden rounded-lg border border-slate-200 bg-gradient-to-b from-slate-50 via-white to-slate-100 ${
                  layout === "mobile" ? "h-28" : "aspect-[5/4]"
                }`}
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-white/85 to-transparent" />
                <div className="pointer-events-none absolute inset-x-6 bottom-3 h-6 rounded-full bg-slate-300/30 blur-xl" />
                <BabylonViewer
                  className="absolute inset-0"
                  modelUrl={modelUrl}
                  printAreaMeshName={activePrintAreaMeshName}
                  disableCap={isCapDisabled}
                  customization={customization}
                  textureCanvas={textureCanvas}
                  capTextureCanvas={capTextureCanvas}
                  onCapPresenceChange={NOOP}
                  onCapTargetFound={NOOP}
                  onTargetFound={NOOP}
                  requestUvOverlay={false}
                  meshColorOverrides={meshColorOverrides}
                  onMeshSelect={NOOP}
                  onMeshesReady={NOOP}
                  currentCategory={currentCategory}
                  autoRotate={dielinePreviewAutoRotate}
                  layers={EMPTY_DESIGN_LAYERS}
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
            </div>
          )}

          <div
            className={`overflow-hidden border border-slate-200 bg-white/80 ${
              layout === "mobile" ? "rounded-lg" : "rounded-xl"
            }`}
          >
            <button
              type="button"
              onClick={() => setShowDielineColorPanel((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Palette className="h-3.5 w-3.5 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    Package Color
                  </p>
                  <p className="truncate text-[10px] font-medium text-slate-600">
                    Active: {activePackagePreviewColor}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="h-4 w-4 rounded-full border border-slate-200"
                  style={{ backgroundColor: activePackagePreviewColor }}
                />
                {showDielineColorPanel ? (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                )}
              </div>
            </button>
            {showDielineColorPanel && (
              <div
                className={`border-t border-slate-100 ${
                  layout === "mobile" ? "px-2 py-1.5" : "px-2.5 py-2"
                }`}
              >
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">
                  {dielinePreviewPaletteColors.map((color) => {
                    const colorKey = color.toLowerCase();
                    const overrideValues = Object.values(meshColorOverrides);
                    const isActive =
                      overrideValues.length === 0
                        ? customization.color.toLowerCase() === colorKey
                        : overrideValues.every(
                            (value) => value.toLowerCase() === colorKey,
                          );

                    return (
                      <button
                        key={color}
                        onClick={() => {
                          // In Upload & Design mode, mesh IDs may be unavailable,
                          // so apply color as a global material override.
                          setMeshColorOverrides({});
                          updateCustomization(
                            { color },
                            { activateOverride: true },
                          );
                        }}
                        className={`h-7 w-7 rounded-full border-2 transition-all hover:scale-105 sm:h-8 sm:w-8 ${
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
                <p className="mt-1.5 text-[9px] text-slate-400">
                  Applies a global package color for the 3D preview while you
                  design the label.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Banner removed – cart button kept for Shopify integration */}
      <ShopifyFloatingCartButton
        shopifyProduct={shopifyProduct}
        isAddingToCart={isAddingToCart}
        onAddToCart={handleAddToCart}
      />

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
        hideChrome={isUploadDielineMode}
        showCart={Boolean(shopifyProduct.title || shopifyProduct.handle)}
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
              <ColorStepSection
                customization={customization}
                updateCustomization={updateCustomization}
              />
            )}

            {/* MATERIAL STEP */}
            {currentStep.id === "material" && (
              <MaterialStepSection
                customization={customization}
                updateCustomization={updateCustomization}
              />
            )}

            {/* FINISH STEP */}
            {currentStep.id === "finish" && (
              <FinishStepSection
                customization={customization}
                updateCustomization={updateCustomization}
                isGlobalMaterialOverrideActive={isGlobalMaterialOverrideActive}
              />
            )}
            {/* MODELS STEP */}
            {currentStep.id === "models" && (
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
            )}

            {/* BACKGROUND STEP */}
            {currentStep.id === "background" && (
              <BackgroundStepSection
                backgroundSettings={backgroundSettings}
                setBackgroundSettings={setBackgroundSettings}
                bgAiPrompt={bgAiPrompt}
                setBgAiPrompt={setBgAiPrompt}
                isBgAiGenerating={isBgAiGenerating}
                handleBgAiGenerate={handleBgAiGenerate}
                handleBgImageUpload={handleBgImageUpload}
              />
            )}

            {/* AI DESIGN STEP */}
            {currentStep.id === "ai_design" && (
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
            {/* ─── Top Header Bar ─── */}
            <div
              className={`sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 backdrop-blur-sm ${isMobileViewport ? "px-2 py-1.5" : "px-3 py-2 sm:px-4"}`}
            >
              <button
                type="button"
                onClick={() => setIsDielineEditorOpen(false)}
                className={`flex items-center gap-1 rounded-lg font-semibold text-slate-600 transition-colors hover:bg-slate-100 ${isMobileViewport ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs"}`}
              >
                <ChevronLeft
                  className={isMobileViewport ? "h-3.5 w-3.5" : "h-4 w-4"}
                />
                Back
              </button>
              {isMobileViewport && (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[9px] font-semibold text-blue-600">
                  {currentDielineDims.width}×{currentDielineDims.height}mm
                </span>
              )}
            </div>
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
                <div className="order-3 flex h-full min-h-0 shrink-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:order-none md:h-full md:max-h-full md:w-[clamp(248px,24vw,340px)] md:flex-row md:rounded-2xl md:shadow-[0_6px_18px_rgba(15,23,42,0.08)]">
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
                  <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white md:w-[clamp(186px,19vw,278px)] md:flex-none">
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
                        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-2.5">
                          {dielineEditorImageLayers.length === 0 ? (
                            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 p-4 text-center">
                              <ImageIcon className="h-7 w-7 text-slate-300" />
                              <p className="text-[10px] text-slate-400">
                                Upload, paste, or import by URL
                              </p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-3 gap-1.5 md:grid-cols-2">
                              {dielineEditorImageLayers.map((layer) => (
                                <div key={layer.id} className="group relative">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedLayerId(layer.id)}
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
                                    className="absolute top-1 right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-white/70 bg-black/65 text-white opacity-100 shadow-sm transition-opacity hover:bg-black/80 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                                    title="Remove image"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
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
                                  <span className="truncate">
                                    {action.label}
                                  </span>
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
                                  <span className="truncate">
                                    {action.label}
                                  </span>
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
                                {dielineEditorTextLayers.length}
                              </span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 text-slate-500 transition-transform ${showTextLayers ? "rotate-180" : ""}`}
                              />
                            </div>
                          </button>
                          {showTextLayers && (
                            <div className="max-h-44 space-y-1 overflow-y-auto">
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
                <div
                  ref={dielineCanvasContainerRef}
                  onWheel={handleDielineCanvasWheel}
                  className="relative min-h-0 flex-1 overflow-hidden px-1.5 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+4.1rem)]"
                  style={{
                    backgroundColor: "#f0f4f8",
                    backgroundImage:
                      "radial-gradient(circle, #cbd5e1 0.5px, transparent 0.5px)",
                    backgroundSize: "14px 14px",
                  }}
                >
                  {showDielinePreview3D && (
                    <div className="absolute top-2 right-2 z-50 w-[112px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                      <div className="relative aspect-[4/5] w-full">
                        <BabylonViewer
                          className="absolute inset-0"
                          modelUrl={modelUrl}
                          printAreaMeshName={activePrintAreaMeshName}
                          disableCap={isCapDisabled}
                          customization={customization}
                          textureCanvas={textureCanvas}
                          capTextureCanvas={capTextureCanvas}
                          onCapPresenceChange={NOOP}
                          onCapTargetFound={NOOP}
                          onTargetFound={NOOP}
                          requestUvOverlay={false}
                          meshColorOverrides={meshColorOverrides}
                          onMeshSelect={NOOP}
                          onMeshesReady={NOOP}
                          currentCategory={currentCategory}
                          autoRotate={dielinePreviewAutoRotate}
                          layers={EMPTY_DESIGN_LAYERS}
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
                        <button
                          type="button"
                          onClick={() => setShowDielinePreview3D(false)}
                          className="absolute top-1 right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="relative h-full w-full rounded-2xl border border-slate-200/80 bg-white/70 p-1.5 shadow-[0_6px_18px_rgba(15,23,42,0.08)]">
                    <div className="absolute top-2 left-2 z-20 flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-1.5 py-1 shadow-sm">
                      <button
                        type="button"
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                          dielineEditorTool === "select"
                            ? "bg-slate-900 text-white"
                            : "text-slate-500 hover:bg-slate-100"
                        }`}
                        title="Select"
                        onClick={() => setDielineEditorTool("select")}
                      >
                        <MousePointer2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                          dielineEditorTool === "hand"
                            ? "bg-slate-900 text-white"
                            : "text-slate-500 hover:bg-slate-100"
                        }`}
                        title="Pan"
                        onClick={() => setDielineEditorTool("hand")}
                      >
                        <Hand className="h-3.5 w-3.5" />
                      </button>
                      <div className="mx-0.5 h-4 w-px bg-slate-200" />
                      <button
                        type="button"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100"
                        title="Zoom out"
                        onClick={() => adjustDielineZoom(-0.1)}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="rounded-full px-2 py-1 text-[10px] font-semibold text-slate-600 transition-colors hover:bg-slate-100"
                        title="Reset zoom"
                        onClick={() => setDielineZoom(1)}
                      >
                        Fit
                      </button>
                      <button
                        type="button"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100"
                        title="Zoom in"
                        onClick={() => adjustDielineZoom(0.1)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div
                      ref={dielineCanvasScrollRef}
                      className={`no-scrollbar h-full w-full overflow-x-auto overflow-y-hidden rounded-xl bg-white ${
                        dielineEditorTool === "hand"
                          ? isDielineCanvasPanning
                            ? "cursor-grabbing"
                            : "cursor-grab"
                          : "cursor-default"
                      }`}
                    >
                      <div className="flex h-full min-w-full items-center justify-center px-2">
                        <div
                          className="relative shrink-0"
                          style={{
                            width: mobileDielineDrawWidth,
                            height: mobileDielineDrawHeight,
                          }}
                        >
                          <TextureEditor
                            ref={dielineEditorRef}
                            width={TEXTURE_SIZE}
                            height={editorTextureHeight}
                            matchContainerSize
                            fitMode="fill"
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
              ) : (
                <div
                  ref={dielineCanvasContainerRef}
                  onWheel={handleDielineCanvasWheel}
                  className={`relative flex justify-center overflow-hidden sm:min-h-[280px] sm:pt-9 sm:pb-2 md:order-none md:min-h-0 md:flex-1 md:items-center md:pb-2 lg:px-4 ${
                    isMobileViewport
                      ? "min-h-0 flex-1 items-center px-1 pt-2 pb-14"
                      : "order-2 min-h-[50svh] items-start rounded-2xl border border-slate-200 p-2 pt-7 pb-[4.5rem]"
                  }`}
                  style={{
                    backgroundColor: "#f0f4f8",
                    backgroundImage:
                      "radial-gradient(circle, #cbd5e1 0.5px, transparent 0.5px)",
                    backgroundSize: isMobileViewport
                      ? "16px 16px"
                      : "20px 20px",
                  }}
                >
                  {/* Floating 3D PiP Preview (mobile only) */}
                  {isMobileViewport && showDielinePreview3D && (
                    <div className="absolute top-2 right-2 z-50 w-[120px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                      <div className="relative aspect-[4/5] w-full">
                        <BabylonViewer
                          className="absolute inset-0"
                          modelUrl={modelUrl}
                          printAreaMeshName={activePrintAreaMeshName}
                          disableCap={isCapDisabled}
                          customization={customization}
                          textureCanvas={textureCanvas}
                          capTextureCanvas={capTextureCanvas}
                          onCapPresenceChange={NOOP}
                          onCapTargetFound={NOOP}
                          onTargetFound={NOOP}
                          requestUvOverlay={false}
                          meshColorOverrides={meshColorOverrides}
                          onMeshSelect={NOOP}
                          onMeshesReady={NOOP}
                          currentCategory={currentCategory}
                          autoRotate={dielinePreviewAutoRotate}
                          layers={EMPTY_DESIGN_LAYERS}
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
                        {/* Toggle PiP visibility */}
                        <button
                          type="button"
                          onClick={() => setShowDielinePreview3D(false)}
                          className="absolute top-1 right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between px-1.5 py-1">
                        <span className="text-[8px] font-semibold text-slate-500">
                          Live 3D
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDielinePreviewAutoRotate((prev) => !prev)
                          }
                          className={`flex h-4 w-4 items-center justify-center rounded-full transition-colors ${
                            dielinePreviewAutoRotate
                              ? "bg-slate-800 text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <RotateCw
                            className={`h-2.5 w-2.5 ${dielinePreviewAutoRotate ? "animate-spin [animation-duration:2.4s]" : ""}`}
                          />
                        </button>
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
                        <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-600 shadow-sm">
                          ← {currentDielineDims.width}mm →
                        </span>
                      </div>
                    )}
                    {/* Height label (right) */}
                    <div className="absolute top-1/2 -right-14 z-10 hidden -translate-y-1/2 rotate-90 whitespace-nowrap sm:block">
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
                        <div className="grid min-h-full min-w-full place-items-center p-0.5 sm:p-1.5">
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
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-[11px] font-semibold text-emerald-700 shadow-sm">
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
                          boxShadow:
                            "0 4px 6px -1px rgb(0 0 0 / 0.05), 0 20px 40px -12px rgb(15 23 42 / 0.15)",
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
                              onLayerDelete={(id) =>
                                setCapLayers((prev) =>
                                  prev.filter((l) => l.id !== id),
                                )
                              }
                              onLayerDuplicate={(id) => {
                                setCapLayers((prev) => {
                                  const src = prev.find((l) => l.id === id);
                                  if (!src) return prev;
                                  return [
                                    ...prev,
                                    {
                                      ...src,
                                      id: `cap-${Date.now()}`,
                                      x: (src.x ?? 0) + 20,
                                      y: (src.y ?? 0) + 20,
                                    },
                                  ];
                                });
                              }}
                              onTextureUpdate={handleCapTextureUpdate}
                              uvBounds={capUvBounds ?? undefined}
                              targetSize={capDielineEditorTargetSize}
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
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Floating Bottom Toolbar */}
                  <div
                    className={`no-scrollbar absolute left-1/2 z-40 flex -translate-x-1/2 touch-pan-x flex-nowrap items-center justify-center gap-0.5 overflow-x-auto border border-slate-200 bg-white/95 shadow-lg backdrop-blur-sm ${isMobileViewport ? "bottom-1.5 w-auto max-w-[calc(100%-1rem)] rounded-full px-2 py-1" : "bottom-[max(0.5rem,env(safe-area-inset-bottom,0px))] w-[calc(100%-0.75rem)] max-w-[calc(100%-0.75rem)] gap-1 rounded-2xl px-1.5 py-1 sm:bottom-4 sm:w-auto sm:max-w-none sm:justify-center sm:overflow-visible sm:rounded-full sm:px-2 sm:py-1.5"}`}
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

              {/* ─── Mobile Floating Tab Bar + Bottom Sheet ─── */}
              {isMobileViewport && (
                <>
                  {/* Floating tab bar at the bottom */}
                  <div
                    className="fixed inset-x-0 bottom-0 z-[100001] flex items-center justify-around border-t border-slate-200/80 bg-white px-1 py-1"
                    style={{
                      paddingBottom: "env(safe-area-inset-bottom, 0px)",
                    }}
                  >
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
                        onClick={() => {
                          setEditorSidebarTab(tab.id);
                          setMobileEditorPanelOpen(true);
                        }}
                        className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold transition-colors ${
                          mobileEditorPanelOpen && editorSidebarTab === tab.id
                            ? "bg-slate-900 text-white"
                            : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                        }`}
                      >
                        <tab.icon className="h-4 w-4" />
                        <span>{tab.label}</span>
                      </button>
                    ))}
                    {/* 3D PiP toggle */}
                    <button
                      type="button"
                      onClick={() => setShowDielinePreview3D((prev) => !prev)}
                      className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold transition-colors ${
                        showDielinePreview3D
                          ? "bg-slate-900 text-white"
                          : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                      }`}
                    >
                      <Eye className="h-4 w-4" />
                      <span>3D</span>
                    </button>
                  </div>

                  {/* Bottom sheet panel */}
                  <AnimatePresence>
                    {mobileEditorPanelOpen && (
                      <>
                        <motion.button
                          type="button"
                          aria-label="Close panel"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.16 }}
                          onClick={() => setMobileEditorPanelOpen(false)}
                          className="fixed inset-0 z-[100000] bg-black/20"
                        />
                        <motion.div
                          initial={{ y: "100%" }}
                          animate={{ y: 0 }}
                          exit={{ y: "100%" }}
                          transition={{
                            type: "spring",
                            stiffness: 350,
                            damping: 32,
                          }}
                          className="fixed inset-x-0 bottom-0 z-[100001] flex flex-col"
                          style={{ maxHeight: "60svh" }}
                        >
                          {/* Handle bar */}
                          <div className="flex items-center justify-center rounded-t-2xl bg-white pt-2 pb-1 shadow-[0_-8px_30px_rgba(0,0,0,0.08)]">
                            <div className="h-1 w-10 rounded-full bg-slate-300" />
                          </div>
                          {/* Sheet header */}
                          <div className="flex items-center justify-between border-b border-slate-100 bg-white px-3 py-2">
                            <div className="flex items-center gap-2">
                              {[
                                {
                                  id: "uploads" as const,
                                  icon: Upload,
                                  label: "Media",
                                },
                                {
                                  id: "elements" as const,
                                  icon: Type,
                                  label: "Layers",
                                },
                                {
                                  id: "inspirations" as const,
                                  icon: Sparkles,
                                  label: "Concepts",
                                },
                              ].map((tab) => (
                                <button
                                  key={tab.id}
                                  onClick={() => setEditorSidebarTab(tab.id)}
                                  className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                                    editorSidebarTab === tab.id
                                      ? "bg-slate-900 text-white"
                                      : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                  }`}
                                >
                                  <tab.icon className="h-3 w-3" />
                                  {tab.label}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setMobileEditorPanelOpen(false)}
                              className="rounded-full p-1 hover:bg-slate-100"
                            >
                              <X className="h-4 w-4 text-slate-500" />
                            </button>
                          </div>
                          {/* Sheet content */}
                          <div
                            className="flex-1 overflow-y-auto bg-white px-3 pb-4"
                            style={{
                              paddingBottom:
                                "calc(env(safe-area-inset-bottom, 0px) + 4rem)",
                            }}
                          >
                            {/* ── Uploads Tab ── */}
                            {editorSidebarTab === "uploads" && (
                              <div className="flex min-h-0 flex-1 flex-col overflow-hidden pt-2">
                                <div className="space-y-2">
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={handleAddImageRequest}
                                      className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2 py-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
                                    >
                                      <Upload className="h-3.5 w-3.5" />
                                      Upload
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handlePasteImageFromClipboard}
                                      className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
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
                                      className="h-9 text-[11px]"
                                    />
                                    <button
                                      type="button"
                                      onClick={handleAddImageFromUrl}
                                      disabled={
                                        isAddingUploadUrl ||
                                        !uploadUrlInput.trim()
                                      }
                                      className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                                      title="Add image URL"
                                    >
                                      {isAddingUploadUrl ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Plus className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5">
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
                                        disabled={
                                          dielineEditorImageLayers.length === 0
                                        }
                                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
                                      >
                                        Clear
                                      </button>
                                    </div>
                                  </div>
                                </div>
                                {/* Layer thumbnails */}
                                <div className="mt-2 pb-2">
                                  {dielineEditorImageLayers.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 p-6 text-center">
                                      <ImageIcon className="h-7 w-7 text-slate-300" />
                                      <p className="text-[11px] text-slate-400">
                                        Upload, paste, or import by URL
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-4 gap-1.5">
                                      {dielineEditorImageLayers.map((layer) => (
                                        <div
                                          key={layer.id}
                                          className="group relative"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedLayerId(layer.id);
                                              setMobileEditorPanelOpen(false);
                                            }}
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
                                              removeUploadedImageLayer(
                                                layer.id,
                                              );
                                            }}
                                            className="absolute top-0.5 right-0.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-white/70 bg-black/65 text-white shadow-sm"
                                            title="Remove image"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* ── Elements Tab ── */}
                            {editorSidebarTab === "elements" && (
                              <div className="flex flex-col gap-2 pt-2">
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleAddTextRequest();
                                      setMobileEditorPanelOpen(false);
                                    }}
                                    className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2 py-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
                                  >
                                    <Type className="h-3.5 w-3.5" />
                                    Add Text
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleAddImageRequest();
                                      setMobileEditorPanelOpen(false);
                                    }}
                                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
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
                                      {hasSelectedEditorLayer
                                        ? "Selected"
                                        : "None"}
                                    </span>
                                  </div>
                                  <p className="mt-1 truncate text-[11px] font-medium text-slate-700">
                                    {selectedEditorLayer
                                      ? selectedEditorLayer.name ||
                                        selectedEditorLayer.content ||
                                        selectedEditorLayer.type
                                      : "Select a layer on the canvas"}
                                  </p>
                                </div>
                                {/* Quick Features */}
                                <div className="rounded-xl border border-slate-200 bg-white p-2">
                                  <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">
                                    Quick Features
                                  </span>
                                  <div className="grid grid-cols-3 gap-1">
                                    {quickLayerActions.map((action) => (
                                      <button
                                        key={action.id}
                                        type="button"
                                        onClick={action.onClick}
                                        disabled={action.disabled}
                                        className={`flex items-center gap-1 rounded-md border px-1.5 py-1.5 text-[10px] font-medium transition ${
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
                                </div>
                                {/* Text Layers */}
                                {dielineEditorTextLayers.length > 0 && (
                                  <div className="rounded-xl border border-slate-200 bg-white p-2">
                                    <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">
                                      Text Layers (
                                      {dielineEditorTextLayers.length})
                                    </span>
                                    <div className="space-y-1">
                                      {dielineEditorTextLayers.map((layer) => (
                                        <button
                                          key={layer.id}
                                          onClick={() => {
                                            setSelectedLayerId(layer.id);
                                            setMobileEditorPanelOpen(false);
                                          }}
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
                                            {layer.name ||
                                              layer.content ||
                                              "Text"}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* ── Concepts Tab ── */}
                            {editorSidebarTab === "inspirations" && (
                              <div className="flex flex-col gap-2 pt-2">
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
                                    className="h-16 w-full resize-none rounded-md border border-slate-200 bg-white p-2 text-[11px] text-slate-700 ring-slate-200 transition outline-none focus:ring-1"
                                  />
                                  <div className="mt-2 flex flex-wrap items-center gap-1">
                                    {[
                                      "Luxury",
                                      "Vintage",
                                      "Bold Neon",
                                      "Minimal",
                                    ].map((preset) => (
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
                                    ))}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={handleAiGenerate}
                                    disabled={
                                      !aiPrompt.trim() || isAiGenerating
                                    }
                                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-55"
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
                                        onClick={() => {
                                          handleApplyAiImage();
                                          setMobileEditorPanelOpen(false);
                                        }}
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
                                          onClick={() => {
                                            addImageLayer(item.imageData);
                                            setMobileEditorPanelOpen(false);
                                          }}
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
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </>
              )}
              {!isMobileViewport && renderDielineRightDock("panel")}
            </div>
          </div>
        )}

        {/* 3D Viewer Area with Floating Controls */}
        {!isUploadDielineMode && (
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
            capShowWatermarkOverlay={capShowWatermarkOverlay}
            capUvBounds={capUvBounds}
            capTargetDims={capTargetDims}
            capEffectiveColor={capEffectiveColor}
          />
        )}

        {/* Floating Zoom Controls removed */}
      </MockupLayout>
    </>
  );
}
