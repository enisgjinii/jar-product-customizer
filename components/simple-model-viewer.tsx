"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { TargetFoundData, UvBounds } from "@/types/customizer";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import "@babylonjs/loaders/glTF";
import {
  Box,
  Circle,
  Copy,
  Download,
  Eye,
  EyeOff,
  Hand,
  Image as ImageIcon,
  Layers,
  type LucideIcon,
  Minus,
  MousePointer2,
  MoveVertical,
  Paintbrush,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  Video,
  Wallpaper,
  Wand2,
  X,
  ZoomIn,
} from "lucide-react";

import { AdvancedColorPicker } from "@/components/ui/advanced-color-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { TextureEditor } from "@/components/texture-editor";

import { cachedDeviceProfile } from "@/lib/device-profile";
import modelsData from "@/lib/models-data.json";

type ModelEntry = {
  name: string;
  path: string;
};

type ModelCategory = {
  name: string;
  displayName: string;
  models: ModelEntry[];
};

type DesignLayer = {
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
};

const TEXTURE_SIZE = 1024;

type ModelBounds = {
  min: Vector3;
  max: Vector3;
  size: Vector3;
  center: Vector3;
  radius: number;
};

type PerfStats = {
  uiFps: number;
  engineFps: number;
  meshCount: number;
  materialCount: number;
  textureCount: number;
  heapMb: number | null;
  heapLimitMb: number | null;
};

type ExtendedPerformance = Performance & {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
};

type ExtendedNavigator = Navigator & {
  deviceMemory?: number;
  connection?: {
    effectiveType?: string;
    saveData?: boolean;
  };
};

type CameraPose = {
  alpha: number;
  beta: number;
  radius: number;
};

type ViewerSection =
  | "edit"
  | "models"
  | "layout"
  | "background"
  | "videos"
  | "export";

type AnimationPreset = {
  id: string;
  name: string;
  icon: LucideIcon;
  duration: number;
  description: string;
  animate: (opts: {
    camera: ArcRotateCamera;
    root: TransformNode;
    t: number;
    startAlpha: number;
    startBeta: number;
    startRadius: number;
  }) => void;
};

const ANIMATION_PRESETS: AnimationPreset[] = [
  {
    id: "rotation",
    name: "Rotation",
    icon: RotateCw,
    duration: 4,
    description: "Smooth 360° horizontal turntable",
    animate: ({ camera, t, startAlpha }) => {
      camera.alpha = startAlpha + t * Math.PI * 2;
    },
  },
  {
    id: "rotation2",
    name: "Orbit",
    icon: RotateCcw,
    duration: 4,
    description: "Diagonal orbit around the model",
    animate: ({ camera, t, startAlpha, startBeta }) => {
      camera.alpha = startAlpha + t * Math.PI * 2;
      camera.beta = startBeta + Math.sin(t * Math.PI * 2) * 0.3;
    },
  },
  {
    id: "drop",
    name: "Drop",
    icon: MoveVertical,
    duration: 3,
    description: "Drop-in bounce entrance",
    animate: ({ root, t }) => {
      if (t < 0.4) {
        const p = t / 0.4;
        root.position.y = (1 - p) * 3;
      } else if (t < 0.55) {
        const p = (t - 0.4) / 0.15;
        root.position.y = p * -0.3;
      } else if (t < 0.7) {
        const p = (t - 0.55) / 0.15;
        root.position.y = -0.3 + p * 0.3;
      } else {
        root.position.y = 0;
      }
    },
  },
  {
    id: "zoom",
    name: "Zoom In",
    icon: ZoomIn,
    duration: 3,
    description: "Cinematic zoom towards model",
    animate: ({ camera, t, startRadius }) => {
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      camera.radius = startRadius * (1.5 - ease * 0.6);
    },
  },
  {
    id: "swing",
    name: "Swing",
    icon: Circle,
    duration: 4,
    description: "Gentle pendulum swing",
    animate: ({ camera, t, startAlpha, startBeta }) => {
      camera.alpha = startAlpha + Math.sin(t * Math.PI * 2) * 0.6;
      camera.beta = startBeta + Math.sin(t * Math.PI * 4) * 0.1;
    },
  },
  {
    id: "showcase",
    name: "Showcase",
    icon: Square,
    duration: 6,
    description: "Full product showcase with zoom + rotation",
    animate: ({ camera, t, startAlpha, startRadius }) => {
      camera.alpha = startAlpha + t * Math.PI * 2;
      const zoomEase = Math.sin(t * Math.PI);
      camera.radius = startRadius * (1 - zoomEase * 0.25);
    },
  },
];

function isLikelyHelperMesh(name: string) {
  const lower = name.toLowerCase();
  return (
    lower.includes("decal") ||
    lower.includes("uv") ||
    lower.includes("guide") ||
    lower.includes("target") ||
    lower.includes("dieline") ||
    lower.includes("helper") ||
    lower.includes("collision")
  );
}

function getSimpleMaterialBase(mesh: Mesh) {
  const source = mesh.material;
  if (source instanceof PBRMaterial) {
    const color = source.albedoColor?.clone() ?? new Color3(0.72, 0.74, 0.78);
    const alpha = Math.max(0.18, Math.min(1, source.alpha ?? 1));
    const metallic = source.metallic ?? 0;
    const roughness = source.roughness ?? 0.5;
    return { color, alpha, metallic, roughness };
  }
  if (source instanceof StandardMaterial) {
    const color = source.diffuseColor?.clone() ?? new Color3(0.72, 0.74, 0.78);
    const alpha = Math.max(0.18, Math.min(1, source.alpha ?? 1));
    return { color, alpha, metallic: 0, roughness: 0.5 };
  }
  return {
    color: new Color3(0.72, 0.74, 0.78),
    alpha: 1,
    metallic: 0,
    roughness: 0.5,
  };
}

function computeBounds(meshes: AbstractMesh[]): ModelBounds | null {
  let min = new Vector3(
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  );
  let max = new Vector3(
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  );
  let hasGeometry = false;

  for (const mesh of meshes) {
    if (!(mesh instanceof Mesh)) continue;
    if (!mesh.isVisible || mesh.getTotalVertices() === 0) continue;
    mesh.computeWorldMatrix(true);
    const bbox = mesh.getBoundingInfo().boundingBox;
    min = Vector3.Minimize(min, bbox.minimumWorld);
    max = Vector3.Maximize(max, bbox.maximumWorld);
    hasGeometry = true;
  }

  if (!hasGeometry) return null;

  const size = max.subtract(min);
  const center = min.add(max).scale(0.5);
  const radius = Math.max(0.25, size.length() * 0.5);
  return { min, max, size, center, radius };
}

function frameCamera(
  camera: ArcRotateCamera,
  engine: Engine,
  bounds: ModelBounds,
) {
  const aspect =
    engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
  const vFov = camera.fov;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
  const halfX = bounds.size.x * 0.5;
  const halfY = bounds.size.y * 0.5;
  const halfZ = bounds.size.z * 0.5;

  const distanceForHeight = halfY / Math.tan(vFov / 2);
  const distanceForWidth = halfX / Math.tan(hFov / 2);
  const distance = Math.max(distanceForHeight, distanceForWidth, halfZ) * 1.35;

  camera.setTarget(Vector3.Zero());
  camera.alpha = Math.PI / 4;
  camera.beta = Math.PI / 3;
  camera.radius = Math.max(1.2, distance);
  camera.lowerRadiusLimit = Math.max(0.8, distance * 0.35);
  camera.upperRadiusLimit = Math.max(16, distance * 7);
  camera.minZ = Math.max(0.01, distance * 0.0008);
  camera.maxZ = Math.max(120, distance * 20);
}

function normalizeModelScale(
  root: TransformNode,
  meshes: Mesh[],
  bounds: ModelBounds,
) {
  const longestEdge = Math.max(
    bounds.size.x,
    bounds.size.y,
    bounds.size.z,
    0.001,
  );
  const targetLongestEdge = 2.4;
  const minScale = 0.35;
  const maxScale = 8;
  const uniformScale = Math.max(
    minScale,
    Math.min(maxScale, targetLongestEdge / longestEdge),
  );

  root.scaling.setAll(uniformScale);
  root.computeWorldMatrix(true);
  for (const mesh of meshes) {
    mesh.computeWorldMatrix(true);
  }

  return computeBounds(meshes) ?? bounds;
}

export default function SimpleModelViewer() {
  const [isComponentMounted, setIsComponentMounted] = useState(false);

  useEffect(() => {
    setIsComponentMounted(true);
  }, []);

  const categories = useMemo(() => modelsData as ModelCategory[], []);
  const totalModelCount = useMemo(
    () => categories.reduce((sum, category) => sum + category.models.length, 0),
    [categories],
  );

  const [categoryName, setCategoryName] = useState(categories[0]?.name ?? "");
  const selectedCategory = useMemo(
    () =>
      categories.find((category) => category.name === categoryName) ??
      categories[0] ??
      null,
    [categories, categoryName],
  );

  const [selectedPath, setSelectedPath] = useState(
    selectedCategory?.models[0]?.path ?? "",
  );
  const [activeSection, setActiveSection] = useState<ViewerSection>("models");
  const [searchQuery, setSearchQuery] = useState("");
  const [backgroundValue, setBackgroundValue] = useState("#eef2f7");
  const [backgroundImage, setBackgroundImage] = useState<string | null>(null);
  const [qualityMode, setQualityMode] = useState<
    "auto" | "performance" | "quality"
  >("quality");
  const [pointerMode, setPointerMode] = useState<"select" | "hand">("select");
  const [autoRotate, setAutoRotate] = useState(false);
  const [autoRotateSpeed, setAutoRotateSpeed] = useState(0.003);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordDuration, setRecordDuration] = useState(6);
  const [recordFps, setRecordFps] = useState(30);
  const [selectedAnimation, setSelectedAnimation] =
    useState<string>("rotation");
  const [videoTab, setVideoTab] = useState<"basic" | "advanced">("basic");
  const [recordingProgress, setRecordingProgress] = useState(0);
  const animationRafRef = useRef<number | null>(null);
  const animationStartRef = useRef<{
    alpha: number;
    beta: number;
    radius: number;
  } | null>(null);
  const [exportFormat, setExportFormat] = useState<"png" | "jpeg" | "webp">(
    "png",
  );
  const [exportScale, setExportScale] = useState(2);
  const [isExporting, setIsExporting] = useState(false);
  const [metallic, setMetallic] = useState(0.5);
  const [roughness, setRoughness] = useState(0.45);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const autoRotateRef = useRef(autoRotate);
  const autoRotateSpeedRef = useRef(autoRotateSpeed);

  // ── Texture Editor state ──
  const [layers, setLayers] = useState<DesignLayer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [textureCanvas, setTextureCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const [showWatermarkOverlay, setShowWatermarkOverlay] = useState(true);
  const textureEditorRef = useRef<{
    getCanvas: () => HTMLCanvasElement | null;
  }>(null);
  const dynamicTextureRef = useRef<DynamicTexture | null>(null);
  const labelShellRef = useRef<Mesh | null>(null);
  const labelShellMatRef = useRef<StandardMaterial | null>(null);
  const visibleMeshesRef = useRef<Mesh[]>([]);
  const [editTab, setEditTab] = useState<"layers" | "material">("layers");

  const getDesktopTargetOffsetX = (viewportWidth: number) => {
    const t = Math.min(1, Math.max(0, (viewportWidth - 768) / (1440 - 768)));
    return 0.15 + t * 0.3;
  };

  // Auto-offset 3D camera target so model isn't hidden behind panels
  // Note: targetScreenOffset is in view-space units (same scale as world units, NOT pixels).
  // Model is normalized to ~2.4 units tall, so use small values (0.2-0.5).
  useEffect(() => {
    const camera = cameraRef.current;
    if (!camera) return;
    const w = window.innerWidth;
    const isMobile = w < 768;
    if (isMobile) {
      // On mobile, shift model UP slightly when bottom sheet is open (positive Y = up in view space)
      camera.targetScreenOffset.x = 0;
      camera.targetScreenOffset.y = mobilePanelOpen ? 0.2 : 0;
    } else {
      camera.targetScreenOffset.x = getDesktopTargetOffsetX(w);
      camera.targetScreenOffset.y = 0;
    }
  }, [mobilePanelOpen]);

  // Update offset on window resize
  useEffect(() => {
    const handleResize = () => {
      const camera = cameraRef.current;
      if (!camera) return;
      const w = window.innerWidth;
      const isMobile = w < 768;
      if (isMobile) {
        camera.targetScreenOffset.x = 0;
        camera.targetScreenOffset.y = mobilePanelOpen ? 0.2 : 0;
      } else {
        camera.targetScreenOffset.x = getDesktopTargetOffsetX(w);
        camera.targetScreenOffset.y = 0;
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [mobilePanelOpen]);
  useEffect(() => {
    if (!selectedCategory) return;
    const alreadyValid = selectedCategory.models.some(
      (model) => model.path === selectedPath,
    );
    if (!alreadyValid) {
      setSelectedPath(selectedCategory.models[0]?.path ?? "");
    }
  }, [selectedCategory, selectedPath]);

  const selectedModel = useMemo(
    () =>
      selectedCategory?.models.find((model) => model.path === selectedPath) ??
      selectedCategory?.models[0] ??
      null,
    [selectedCategory, selectedPath],
  );

  const filteredModels = useMemo(() => {
    const models = selectedCategory?.models ?? [];
    const query = searchQuery.trim().toLowerCase();
    if (!query) return models;
    return models.filter((model) => model.name.toLowerCase().includes(query));
  }, [searchQuery, selectedCategory]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const cameraRef = useRef<ArcRotateCamera | null>(null);
  const rootRef = useRef<TransformNode | null>(null);
  const framedRadiusRef = useRef(3);
  const layoutTourRafRef = useRef<number | null>(null);
  const liveDprRef = useRef(1);
  const canvasVisibleRef = useRef(true);
  const modelLoadTokenRef = useRef(0);
  const cameraHistoryRef = useRef<{
    undo: CameraPose[];
    redo: CameraPose[];
  }>({ undo: [], redo: [] });
  const deviceTier = cachedDeviceProfile.tier;
  const [debugVisible, setDebugVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [perfStats, setPerfStats] = useState<PerfStats>({
    uiFps: 0,
    engineFps: 0,
    meshCount: 0,
    materialCount: 0,
    textureCount: 0,
    heapMb: null,
    heapLimitMb: null,
  });

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    autoRotateSpeedRef.current = autoRotateSpeed;
  }, [autoRotateSpeed]);

  // ── Auto-hide watermark when layers exist ──
  useEffect(() => {
    setShowWatermarkOverlay(layers.length === 0);
  }, [layers.length]);

  // ── UV Bounds ──
  const uvBounds = useMemo<UvBounds | null>(() => null, []);

  const defaultLayerCenter = useMemo(() => {
    if (!uvBounds) {
      return { x: TEXTURE_SIZE / 2, y: TEXTURE_SIZE / 2 };
    }
    const [minX, minY] = uvBounds.min;
    const [maxX, maxY] = uvBounds.max;

    return {
      x: ((minX + maxX) / 2) * TEXTURE_SIZE,
      y: ((minY + maxY) / 2) * TEXTURE_SIZE,
    };
  }, [uvBounds]);

  const IMAGE_BASE_SIZE = TEXTURE_SIZE;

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
      const halfExtent = Math.max(width, height) / 4;
      const padding = TEXTURE_SIZE * 0.1;

      let minX, maxX, minY, maxY;

      if (uvBounds) {
        const [uMinX, uMinY] = uvBounds.min;
        const [uMaxX, uMaxY] = uvBounds.max;

        minX = Math.max(0, uMinX * TEXTURE_SIZE - padding);
        maxX = Math.min(TEXTURE_SIZE, uMaxX * TEXTURE_SIZE + padding);
        minY = Math.max(0, uMinY * TEXTURE_SIZE - padding);
        maxY = Math.min(TEXTURE_SIZE, uMaxY * TEXTURE_SIZE + padding);
      } else {
        minX = halfExtent;
        maxX = TEXTURE_SIZE - halfExtent;
        minY = halfExtent;
        maxY = TEXTURE_SIZE - halfExtent;
      }

      return {
        ...layer,
        x: Math.min(Math.max(layer.x, minX), maxX),
        y: Math.min(Math.max(layer.y, minY), maxY),
      };
    },
    [getLayerSize, uvBounds],
  );

  // Re-clamp all layers if UV bounds change
  useEffect(() => {
    setLayers((prev) => prev.map((layer) => clampLayerPosition(layer)));
  }, [clampLayerPosition]);

  // ── Layer CRUD operations ──
  const handleTextureUpdate = useCallback((canvas: HTMLCanvasElement) => {
    setTextureCanvas(canvas);
  }, []);

  const addTextLayer = useCallback(() => {
    const id = `text-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Auto-size font: fit within ~40% of label height, max 60% of width
    let availableWidth = TEXTURE_SIZE * 0.8;
    let availableHeight = TEXTURE_SIZE * 0.3;

    if (uvBounds) {
      const [minX, minY] = uvBounds.min;
      const [maxX, maxY] = uvBounds.max;
      availableWidth = (maxX - minX) * TEXTURE_SIZE;
      availableHeight = (maxY - minY) * TEXTURE_SIZE;
    }

    const defaultText = "Your Text";
    const charWidth = 0.6;
    const targetWidth = availableWidth * 0.5;
    const maxFromWidth = Math.round(
      targetWidth / (defaultText.length * charWidth),
    );
    const maxFromHeight = Math.round(availableHeight * 0.35);
    const autoFontSize = Math.min(maxFromWidth, maxFromHeight, 120);

    const newLayer: DesignLayer = clampLayerPosition({
      id,
      type: "text",
      content: defaultText,
      x: defaultLayerCenter.x,
      y: defaultLayerCenter.y,
      scale: 1,
      rotation: 0,
      fontSize: Math.max(40, autoFontSize),
      color: "#000000",
      fontFamily: "Poppins, sans-serif",
      visible: true,
      name: `Text ${layers.length + 1}`,
    });
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(id);
  }, [layers.length, uvBounds, defaultLayerCenter, clampLayerPosition]);

  const addImageLayer = useCallback(
    (url: string, aspect = 1) => {
      const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      let uvW = TEXTURE_SIZE;
      let uvH = TEXTURE_SIZE;

      if (uvBounds) {
        const [minX, minY] = uvBounds.min;
        const [maxX, maxY] = uvBounds.max;
        uvW = (maxX - minX) * TEXTURE_SIZE;
        uvH = (maxY - minY) * TEXTURE_SIZE;
      }

      const coverScale =
        Math.max(uvW / IMAGE_BASE_SIZE, uvH / IMAGE_BASE_SIZE) * 1.02;
      const autoScale = Math.max(0.5, Math.min(4, coverScale));

      const newLayer: DesignLayer = clampLayerPosition({
        id,
        type: "image",
        content: url,
        x: defaultLayerCenter.x,
        y: defaultLayerCenter.y,
        scale: autoScale,
        rotation: 0,
        imageAspect: aspect,
        visible: true,
        name: `Image ${layers.length + 1}`,
      });
      setLayers((prev) => [...prev, newLayer]);
      setSelectedLayerId(id);
    },
    [
      layers.length,
      uvBounds,
      IMAGE_BASE_SIZE,
      defaultLayerCenter,
      clampLayerPosition,
    ],
  );

  const handleLayerUpdate = useCallback(
    (id: string, updates: Partial<DesignLayer>) => {
      setLayers((prev) =>
        prev.map((layer) =>
          layer.id === id ? { ...layer, ...updates } : layer,
        ),
      );
    },
    [],
  );

  const removeLayer = useCallback(
    (id: string) => {
      setLayers((prev) => prev.filter((l) => l.id !== id));
      if (selectedLayerId === id) setSelectedLayerId(null);
    },
    [selectedLayerId],
  );

  const duplicateLayer = useCallback((id: string) => {
    setLayers((prev) => {
      const source = prev.find((l) => l.id === id);
      if (!source) return prev;
      const newId = `${source.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const dup: DesignLayer = {
        ...source,
        id: newId,
        x: source.x + 30,
        y: source.y + 30,
        name: `${source.name ?? source.type} copy`,
      };
      return [...prev, dup];
    });
  }, []);

  const handleImageUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const url = ev.target?.result as string;
        const img = new window.Image();
        img.onload = () => {
          addImageLayer(url, img.width / img.height);
        };
        img.src = url;
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    },
    [addImageLayer],
  );

  // ── Apply texture canvas to 3D model ──
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || scene.isDisposed || !textureCanvas) return;
    if (textureCanvas.width < 2 || textureCanvas.height < 2) return;

    // Don't apply texture when there are no layers — hide the shell
    if (layers.length === 0) {
      if (labelShellRef.current && !labelShellRef.current.isDisposed()) {
        labelShellRef.current.isVisible = false;
      }
      return;
    }

    const meshes = visibleMeshesRef.current;
    if (meshes.length === 0) return;

    // Find best target mesh (label area detection)
    let targetMesh: Mesh | null = null;
    let largestVol = 0;
    for (const mesh of meshes) {
      if (mesh.isDisposed()) continue;

      const nm = (mesh.name || "").toLowerCase().trim();

      // Known main print area names (highest priority)
      const MAIN_PRINT_NAMES = new Set([
        "cgab1-10mlv3002",
        "plane002",
        "plane",
        "plane001",
        "cylinder003",
        "cylinder",
        "cube002",
        "cylinder001",
        "cylinder004",
      ]);
      const CAP_NAMES = new Set([
        "circle001",
        "circle.001",
        "circle 001",
        "circle",
      ]);

      // Skip cap meshes – never use them as label target
      if (
        CAP_NAMES.has(nm) ||
        nm.includes("cap") ||
        nm === "lid" ||
        nm === "cover"
      )
        continue;

      const bi = mesh.getBoundingInfo();
      if (bi) {
        const sz = bi.boundingBox.maximumWorld.subtract(
          bi.boundingBox.minimumWorld,
        );
        const vol = Math.abs(sz.x * sz.y * sz.z);

        // Explicit main print area names get top priority
        if (MAIN_PRINT_NAMES.has(nm) && !targetMesh) {
          targetMesh = mesh;
        } else if (
          (nm.includes("plane") || nm.includes("cylinder")) &&
          !targetMesh
        ) {
          targetMesh = mesh;
        } else if (vol > largestVol && !targetMesh) {
          largestVol = vol;
          targetMesh = mesh;
        }
      }
    }
    if (!targetMesh) return;

    // Create or update DynamicTexture
    let tex = dynamicTextureRef.current;
    const texSize = tex?.getSize();
    const sizeMismatch =
      !texSize ||
      texSize.width !== textureCanvas.width ||
      texSize.height !== textureCanvas.height;

    const texDisposed =
      !tex ||
      (() => {
        try {
          tex!.getSize();
          return false;
        } catch {
          return true;
        }
      })();
    if (texDisposed || sizeMismatch) {
      try {
        tex?.dispose();
      } catch {
        /* already gone */
      }
      tex = new DynamicTexture(
        "labelTex",
        { width: textureCanvas.width, height: textureCanvas.height },
        scene,
        false,
      );
      dynamicTextureRef.current = tex;
    }

    if (!tex) return;
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, textureCanvas.width, textureCanvas.height);
    ctx.drawImage(textureCanvas, 0, 0);
    tex.update(false);

    // Create or reuse label shell (clone of target mesh, slightly scaled up)
    let shell = labelShellRef.current;
    if (!shell || shell.isDisposed()) {
      shell = targetMesh.clone("DecalShell", targetMesh.parent, true) as Mesh;
      if (shell) {
        shell.scaling = new Vector3(1.002, 1.002, 1.002);
        shell.renderingGroupId = 1;
        shell.isPickable = false;
        labelShellRef.current = shell;
      }
    }

    if (shell) {
      let mat = labelShellMatRef.current;
      const matDisposed =
        !mat ||
        (() => {
          try {
            return !mat!.getScene();
          } catch {
            return true;
          }
        })();
      if (matDisposed) {
        mat = new StandardMaterial("shellMat", scene);
        mat.useAlphaFromDiffuseTexture = true;
        mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
        mat.backFaceCulling = false;
        mat.zOffset = -1;
        mat.specularColor = new Color3(0.15, 0.15, 0.15);
        mat.specularPower = 64;
        labelShellMatRef.current = mat;
      }
      if (!mat) return;
      mat.diffuseTexture = tex;
      if (mat.diffuseTexture) {
        mat.diffuseTexture.hasAlpha = true;
      }
      shell.material = mat;
      shell.isVisible = true;
    }
  }, [textureCanvas, layers.length]);

  const clearSceneModel = useCallback(() => {
    const scene = sceneRef.current;
    const root = rootRef.current;
    if (!scene || !root) return;

    scene.unfreezeMaterials();

    for (const animationGroup of [...scene.animationGroups]) {
      animationGroup.dispose();
    }
    for (const skeleton of [...scene.skeletons]) {
      skeleton.dispose();
    }
    for (const mesh of [...scene.meshes]) {
      mesh.dispose(false, false);
    }
    for (const transform of [...scene.transformNodes]) {
      if (transform !== root) {
        transform.dispose(false, true);
      }
    }
    for (const material of [...scene.materials]) {
      material.dispose(true, true);
    }
    for (const texture of [...scene.textures]) {
      texture.dispose();
    }

    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scaling.setAll(1);
  }, []);

  const captureCameraPose = useCallback((): CameraPose | null => {
    const camera = cameraRef.current;
    if (!camera) return null;
    return {
      alpha: camera.alpha,
      beta: camera.beta,
      radius: camera.radius,
    };
  }, []);

  const pushUndoPose = useCallback((pose: CameraPose) => {
    const history = cameraHistoryRef.current;
    history.undo.push(pose);
    if (history.undo.length > 40) {
      history.undo.shift();
    }
    history.redo = [];
  }, []);

  const applyCameraPreset = useCallback(
    (alpha: number, beta: number) => {
      const camera = cameraRef.current;
      if (!camera) return;
      const currentPose = captureCameraPose();
      if (currentPose) {
        pushUndoPose(currentPose);
      }

      if (layoutTourRafRef.current !== null) {
        window.cancelAnimationFrame(layoutTourRafRef.current);
        layoutTourRafRef.current = null;
      }

      const startAlpha = camera.alpha;
      const startBeta = camera.beta;
      const startRadius = camera.radius;
      const targetRadius = Math.max(
        camera.lowerRadiusLimit ?? 0.5,
        Math.min(camera.upperRadiusLimit ?? 100, framedRadiusRef.current),
      );

      const normalizeAngle = (value: number) => {
        const tau = Math.PI * 2;
        return ((value % tau) + tau) % tau;
      };
      const shortestDelta = (from: number, to: number) => {
        const tau = Math.PI * 2;
        const a = normalizeAngle(from);
        const b = normalizeAngle(to);
        let delta = b - a;
        if (delta > Math.PI) delta -= tau;
        if (delta < -Math.PI) delta += tau;
        return delta;
      };

      const alphaDelta = shortestDelta(startAlpha, alpha);
      const betaDelta = beta - startBeta;
      const duration = 520;
      const startTime = performance.now();

      const animate = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);

        camera.alpha = startAlpha + alphaDelta * eased;
        camera.beta = startBeta + betaDelta * eased;
        camera.radius = startRadius + (targetRadius - startRadius) * eased;

        if (progress < 1) {
          layoutTourRafRef.current = window.requestAnimationFrame(animate);
        } else {
          layoutTourRafRef.current = null;
        }
      };

      layoutTourRafRef.current = window.requestAnimationFrame(animate);
    },
    [captureCameraPose, pushUndoPose],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const antialias =
      qualityMode === "quality" ||
      deviceTier === "high" ||
      deviceTier === "mid";
    const engine = new Engine(
      canvas,
      antialias,
      {
        preserveDrawingBuffer: true,
        stencil: false,
        powerPreference: deviceTier === "high" ? "high-performance" : "default",
        adaptToDeviceRatio: false,
      },
      true,
    );
    engineRef.current = engine;

    const dprCapByTier: Record<typeof deviceTier, number> =
      qualityMode === "quality"
        ? {
            "ultra-low": 1.0,
            low: 1.2,
            mid: 1.5,
            high: 2.0,
          }
        : {
            "ultra-low": 0.62,
            low: 0.82,
            mid: 1.0,
            high: 1.25,
          };
    const minDprByTier: Record<typeof deviceTier, number> =
      qualityMode === "quality"
        ? {
            "ultra-low": 0.72,
            low: 0.82,
            mid: 1.0,
            high: 1.2,
          }
        : {
            "ultra-low": 0.42,
            low: 0.56,
            mid: 0.72,
            high: 0.85,
          };
    const deviceDpr =
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const maxDpr = Math.min(deviceDpr, dprCapByTier[deviceTier] ?? 0.9);
    const minDpr = minDprByTier[deviceTier] ?? 0.55;

    const applyDpr = (dpr: number) => {
      const next = Math.max(minDpr, Math.min(maxDpr, dpr));
      liveDprRef.current = next;
      engine.setHardwareScalingLevel(1 / Math.max(0.4, next));
    };
    applyDpr(Math.max(minDpr, maxDpr * (qualityMode === "quality" ? 1 : 0.9)));

    const scene = new Scene(engine);
    // Parse backgroundValue to set initial clear color
    try {
      const hex = backgroundValue.replace("#", "");
      const r = parseInt(hex.substring(0, 2), 16) / 255;
      const g = parseInt(hex.substring(2, 4), 16) / 255;
      const b = parseInt(hex.substring(4, 6), 16) / 255;
      scene.clearColor = new Color4(r, g, b, 1);
    } catch {
      scene.clearColor = new Color4(0.97, 0.98, 0.99, 1);
    }
    scene.skipPointerMovePicking = true;
    scene.imageProcessingConfiguration.isEnabled = false;
    scene.imageProcessingConfiguration.applyByPostProcess = false;
    scene.imageProcessingConfiguration.toneMappingEnabled = false;
    scene.imageProcessingConfiguration.exposure = 1;
    scene.imageProcessingConfiguration.contrast = 1;

    sceneRef.current = scene;

    const camera = new ArcRotateCamera(
      "camera",
      -Math.PI / 4,
      Math.PI / 3,
      5,
      Vector3.Zero(),
      scene,
    );
    // Unlocked vertical rotation so user can view top and bottom
    camera.lowerBetaLimit = 0.1;
    camera.upperBetaLimit = Math.PI - 0.1;
    camera.wheelPrecision = 45;
    camera.pinchPrecision = 70;
    camera.panningSensibility = 0;
    camera.inertia = 0.85;
    camera.attachControl(canvas, true);
    const pointerInput = (camera.inputs.attached as { pointers?: any })
      .pointers;
    if (pointerInput) {
      pointerInput.buttons = [0];
      pointerInput.panningMouseButton = 2;
    }
    cameraRef.current = camera;

    scene.ambientColor = new Color3(0.2, 0.22, 0.26);

    const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.56;
    hemi.diffuse = new Color3(1, 1, 1);
    hemi.specular = new Color3(0.6, 0.64, 0.7);
    hemi.groundColor = new Color3(0.3, 0.32, 0.36);

    const keyLight = new DirectionalLight(
      "key",
      new Vector3(-0.55, -1, -0.35),
      scene,
    );
    keyLight.position = new Vector3(5, 8, 5);
    keyLight.intensity = 0.48;

    const fillLight = new DirectionalLight(
      "fill",
      new Vector3(0.65, -0.75, 0.25),
      scene,
    );
    fillLight.position = new Vector3(-4, 4, -2);
    fillLight.intensity = 0.2;

    const rimLight = new DirectionalLight(
      "rim",
      new Vector3(0.2, -0.5, 1),
      scene,
    );
    rimLight.position = new Vector3(-2, 3, -6);
    rimLight.intensity = 0.1;

    const root = new TransformNode("model-root", scene);
    rootRef.current = root;
    setEngineReady(true);

    const targetFpsByTier: Record<typeof deviceTier, number> = {
      "ultra-low": 24,
      low: 32,
      mid: 45,
      high: 58,
    };
    const targetFps = targetFpsByTier[deviceTier] ?? 45;
    const frameBudgetMs = 1000 / targetFps;
    let lastFrameTime = 0;
    let sampledFrames = 0;
    let lowFpsWindows = 0;
    let highFpsWindows = 0;

    const qualityUpgradeTimer = window.setTimeout(
      () => {
        if (scene.isDisposed) return;
        applyDpr(maxDpr);
      },
      deviceTier === "high" ? 550 : 900,
    );

    engine.runRenderLoop(() => {
      if (scene.isDisposed) return;
      if (!canvasVisibleRef.current) return;
      if (document.hidden) return;
      if (canvas.clientWidth < 2 || canvas.clientHeight < 2) return;

      if (autoRotateRef.current) {
        camera.alpha += autoRotateSpeedRef.current;
      }

      const now = performance.now();
      if (now - lastFrameTime < frameBudgetMs) return;
      lastFrameTime = now;
      scene.render();

      sampledFrames += 1;
      if (sampledFrames < 45) return;
      sampledFrames = 0;

      const fps = engine.getFps();
      const lowThreshold = targetFps * 0.82;
      const highThreshold = targetFps * 0.97;

      if (fps < lowThreshold) {
        lowFpsWindows += 1;
        highFpsWindows = 0;
        if (lowFpsWindows >= 2 && liveDprRef.current > minDpr + 0.02) {
          applyDpr(liveDprRef.current - 0.08);
          lowFpsWindows = 0;
        }
        return;
      }

      if (fps > highThreshold && liveDprRef.current < maxDpr - 0.02) {
        highFpsWindows += 1;
        lowFpsWindows = 0;
        if (highFpsWindows >= 3) {
          applyDpr(liveDprRef.current + 0.05);
          highFpsWindows = 0;
        }
        return;
      }

      lowFpsWindows = 0;
      highFpsWindows = 0;
    });

    const onResize = () => {
      engine.resize();
    };
    window.addEventListener("resize", onResize);

    const resizeObserver = new ResizeObserver(onResize);
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const isVisible = entries.some(
            (entry) => entry.isIntersecting && entry.intersectionRatio > 0.01,
          );
          canvasVisibleRef.current = isVisible;
        },
        { threshold: [0, 0.01, 0.1] },
      );
      observer.observe(canvas);
    }

    return () => {
      window.clearTimeout(qualityUpgradeTimer);
      observer?.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      engine.stopRenderLoop();
      // Dispose texture resources
      if (labelShellRef.current && !labelShellRef.current.isDisposed()) {
        labelShellRef.current.dispose(false, true);
        labelShellRef.current = null;
      }
      try {
        labelShellMatRef.current?.dispose(true, true);
      } catch {
        /* ok */
      }
      labelShellMatRef.current = null;
      try {
        dynamicTextureRef.current?.dispose();
      } catch {
        /* ok */
      }
      dynamicTextureRef.current = null;
      visibleMeshesRef.current = [];
      scene.dispose();
      engine.dispose();
      rootRef.current = null;
      cameraRef.current = null;
      sceneRef.current = null;
      engineRef.current = null;
      setEngineReady(false);
    };
  }, [deviceTier, qualityMode, isComponentMounted]);

  useEffect(() => {
    const camera = cameraRef.current;
    if (!camera) return;
    const pointerInput = (camera.inputs.attached as { pointers?: any })
      .pointers;
    if (!pointerInput) return;
    if (pointerMode === "hand") {
      camera.panningSensibility = 65;
      pointerInput.buttons = [0];
      pointerInput.panningMouseButton = 0;
      return;
    }
    camera.panningSensibility = 0;
    pointerInput.buttons = [0];
    pointerInput.panningMouseButton = 2;
  }, [pointerMode]);

  // Update scene clear color when background changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (backgroundImage) {
      scene.clearColor = new Color4(0, 0, 0, 0);
      return;
    }

    try {
      // Parse the hex color
      const hex = backgroundValue.replace("#", "");
      const r = parseInt(hex.substring(0, 2), 16) / 255;
      const g = parseInt(hex.substring(2, 4), 16) / 255;
      const b = parseInt(hex.substring(4, 6), 16) / 255;
      scene.clearColor = new Color4(r, g, b, 1);
    } catch {
      // Fallback to default light gray if hex parse fails
      scene.clearColor = new Color4(0.97, 0.98, 0.99, 1);
    }
  }, [backgroundValue, backgroundImage]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey && event.code === "KeyD") {
        event.preventDefault();
        setDebugVisible((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    if (new URLSearchParams(window.location.search).get("debugPerf") === "1") {
      setDebugVisible(true);
    }
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    let frameHandle = 0;
    let lastMark = performance.now();
    let frames = 0;

    const tick = (now: number) => {
      frames += 1;
      if (now - lastMark >= 1000) {
        setPerfStats((prev) => ({
          ...prev,
          uiFps: Number(((frames * 1000) / (now - lastMark)).toFixed(1)),
        }));
        frames = 0;
        lastMark = now;
      }
      frameHandle = window.requestAnimationFrame(tick);
    };

    frameHandle = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameHandle);
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const scene = sceneRef.current;
      const engine = engineRef.current;
      if (!scene || !engine) return;

      const perf = window.performance as ExtendedPerformance;
      const heapMb = perf.memory?.usedJSHeapSize
        ? perf.memory.usedJSHeapSize / (1024 * 1024)
        : null;
      const heapLimitMb = perf.memory?.jsHeapSizeLimit
        ? perf.memory.jsHeapSizeLimit / (1024 * 1024)
        : null;

      setPerfStats((prev) => ({
        ...prev,
        engineFps: Number(engine.getFps().toFixed(1)),
        meshCount: scene.meshes.length,
        materialCount: scene.materials.length,
        textureCount: scene.textures.length,
        heapMb: heapMb ? Number(heapMb.toFixed(1)) : null,
        heapLimitMb: heapLimitMb ? Number(heapLimitMb.toFixed(1)) : null,
      }));
    }, 500);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const root = rootRef.current;
    const camera = cameraRef.current;
    const engine = engineRef.current;
    if (!scene || !root || !camera || !engine || !selectedModel) return;
    const preserveSourceMaterials =
      qualityMode !== "performance" && deviceTier !== "ultra-low";

    const loadToken = modelLoadTokenRef.current + 1;
    modelLoadTokenRef.current = loadToken;

    setIsLoading(true);
    setLoadError(null);

    const slash = selectedModel.path.lastIndexOf("/");
    if (slash < 0) {
      setLoadError("Invalid model path.");
      setIsLoading(false);
      return;
    }

    // Encode each path segment individually to handle spaces in folder/file names
    const rawRootUrl = selectedModel.path.slice(0, slash + 1);
    const rawFileName = selectedModel.path.slice(slash + 1);
    const rootUrl = rawRootUrl
      .split("/")
      .map((seg) => (seg ? encodeURIComponent(seg) : seg))
      .join("/");
    const fileName = encodeURIComponent(rawFileName);

    SceneLoader.LoadAssetContainerAsync(rootUrl, fileName, scene)
      .then((container) => {
        if (scene.isDisposed || loadToken !== modelLoadTokenRef.current) {
          container.dispose();
          return;
        }

        clearSceneModel();
        container.addAllToScene();

        const anisotropyLevel = qualityMode === "quality" ? 16 : 8;
        for (const texture of scene.textures) {
          if (
            texture &&
            typeof (texture as { anisotropicFilteringLevel?: number })
              .anisotropicFilteringLevel === "number"
          ) {
            (
              texture as {
                anisotropicFilteringLevel: number;
              }
            ).anisotropicFilteringLevel = anisotropyLevel;
          }
        }

        const resultMeshes = container.meshes;
        const resultTransformNodes = container.transformNodes;

        for (const node of [...resultTransformNodes, ...resultMeshes]) {
          if (!node.parent) {
            node.parent = root;
          }
        }

        const simplifiedMaterialCache = new Map<string, StandardMaterial>();
        const ensureSimplifiedMaterial = (mesh: Mesh) => {
          const {
            color,
            alpha,
            metallic,
            roughness: matRoughness,
          } = getSimpleMaterialBase(mesh);
          const materialKey = `${color.toHexString()}|${alpha.toFixed(3)}|${metallic.toFixed(2)}|${matRoughness.toFixed(2)}`;
          let sharedMaterial = simplifiedMaterialCache.get(materialKey);
          if (!sharedMaterial) {
            sharedMaterial = new StandardMaterial(
              `model-${simplifiedMaterialCache.size}`,
              scene,
            );
            sharedMaterial.diffuseColor = color;
            sharedMaterial.alpha = alpha;
            // Derive specular from metallic: more metallic = more specular reflection
            const specIntensity = 0.05 + metallic * 0.45;
            sharedMaterial.specularColor = new Color3(
              specIntensity,
              specIntensity,
              specIntensity,
            );
            sharedMaterial.specularPower = 8 + matRoughness * 80;
            // Subtle emissive boost to prevent completely dark surfaces
            const emissiveBoost = 0.03;
            sharedMaterial.emissiveColor = new Color3(
              color.r * emissiveBoost,
              color.g * emissiveBoost,
              color.b * emissiveBoost,
            );
            sharedMaterial.backFaceCulling = false;
            sharedMaterial.freeze();
            simplifiedMaterialCache.set(materialKey, sharedMaterial);
          }
          mesh.material = sharedMaterial;
        };
        const visibleMeshes: Mesh[] = [];
        const sourceMaterials = new Set<Material>();

        for (const abstractMesh of resultMeshes) {
          if (!(abstractMesh instanceof Mesh)) continue;
          if (abstractMesh.getTotalVertices() === 0) continue;

          if (isLikelyHelperMesh(abstractMesh.name ?? "")) {
            abstractMesh.isVisible = false;
            abstractMesh.isPickable = false;
            continue;
          }

          if (abstractMesh.material) {
            sourceMaterials.add(abstractMesh.material);
          }
          const material = abstractMesh.material;
          if (
            preserveSourceMaterials &&
            material &&
            material instanceof StandardMaterial
          ) {
            // Keep existing StandardMaterial (it works without env texture)
            material.specularColor = material.specularColor.scale(0.4);
            material.backFaceCulling = false;
          } else {
            // Convert PBR and unknown materials to StandardMaterial
            // (PBR materials require scene.environmentTexture to render;
            //  StandardMaterial works with directional + hemispheric lights)
            ensureSimplifiedMaterial(abstractMesh);
          }

          abstractMesh.isPickable = false;
          abstractMesh.receiveShadows = false;
          abstractMesh.alwaysSelectAsActiveMesh = true;
          visibleMeshes.push(abstractMesh);
        }

        // Store visible meshes for texture application
        visibleMeshesRef.current = visibleMeshes;

        // Dispose old label shell when model changes
        if (labelShellRef.current && !labelShellRef.current.isDisposed()) {
          labelShellRef.current.dispose(false, true);
          labelShellRef.current = null;
        }
        try {
          labelShellMatRef.current?.dispose(true, true);
        } catch {
          /* ok */
        }
        labelShellMatRef.current = null;
        try {
          dynamicTextureRef.current?.dispose();
        } catch {
          /* ok */
        }
        dynamicTextureRef.current = null;

        if (!preserveSourceMaterials && process.env.NODE_ENV === "production") {
          for (const sourceMaterial of sourceMaterials) {
            try {
              sourceMaterial.dispose(true, true);
            } catch {
              // Ignore dispose errors from partially-loaded source assets.
            }
          }
          for (const texture of [...container.textures]) {
            try {
              texture.dispose();
            } catch {
              // Ignore dispose errors from partially-loaded source assets.
            }
          }
        }

        const bounds = computeBounds(visibleMeshes);

        if (bounds) {
          const normalizedBounds = normalizeModelScale(
            root,
            visibleMeshes,
            bounds,
          );
          root.position.copyFrom(normalizedBounds.center.scale(-1));
          root.computeWorldMatrix(true);
          for (const mesh of visibleMeshes) {
            mesh.computeWorldMatrix(true);
          }
          const framedBounds = computeBounds(visibleMeshes) ?? normalizedBounds;
          frameCamera(camera, engine, framedBounds);
          framedRadiusRef.current = camera.radius;
          cameraHistoryRef.current = { undo: [], redo: [] };
        } else {
          setLoadError("No visible geometry found in this model.");
        }

        root.computeWorldMatrix(true);
        for (const mesh of visibleMeshes) {
          mesh.computeWorldMatrix(true);
        }
      })
      .catch((error: unknown) => {
        if (loadToken !== modelLoadTokenRef.current) return;
        const message =
          error instanceof Error ? error.message : "Failed to load this model.";
        setLoadError(message);
      })
      .finally(() => {
        if (loadToken !== modelLoadTokenRef.current) return;
        setIsLoading(false);
      });
  }, [clearSceneModel, deviceTier, qualityMode, selectedModel, engineReady]);

  const deviceInfo = useMemo(() => {
    const nav = (
      typeof navigator !== "undefined" ? navigator : null
    ) as ExtendedNavigator | null;
    return {
      threads: nav?.hardwareConcurrency ?? null,
      ramGb: nav?.deviceMemory ?? null,
      network: nav?.connection?.effectiveType ?? "unknown",
      ua: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
    };
  }, []);

  const zoomCamera = useCallback(
    (direction: "in" | "out") => {
      const camera = cameraRef.current;
      if (!camera) return;
      const pose = captureCameraPose();
      if (pose) {
        pushUndoPose(pose);
      }
      const min = camera.lowerRadiusLimit ?? 0.6;
      const max = camera.upperRadiusLimit ?? 120;
      const factor = direction === "in" ? 0.88 : 1.12;
      camera.radius = Math.max(min, Math.min(max, camera.radius * factor));
    },
    [captureCameraPose, pushUndoPose],
  );

  const resetView = useCallback(() => {
    applyCameraPreset(Math.PI / 4, Math.PI / 3);
  }, [applyCameraPreset]);

  const restoreCameraPose = useCallback((pose: CameraPose) => {
    const camera = cameraRef.current;
    if (!camera) return;
    camera.alpha = pose.alpha;
    camera.beta = pose.beta;
    camera.radius = pose.radius;
  }, []);

  const undoCamera = useCallback(() => {
    const history = cameraHistoryRef.current;
    if (history.undo.length === 0) return;
    const current = captureCameraPose();
    const previous = history.undo.pop();
    if (!previous) return;
    if (current) {
      history.redo.push(current);
      if (history.redo.length > 40) history.redo.shift();
    }
    restoreCameraPose(previous);
  }, [captureCameraPose, restoreCameraPose]);

  const redoCamera = useCallback(() => {
    const history = cameraHistoryRef.current;
    if (history.redo.length === 0) return;
    const current = captureCameraPose();
    const next = history.redo.pop();
    if (!next) return;
    if (current) {
      history.undo.push(current);
      if (history.undo.length > 40) history.undo.shift();
    }
    restoreCameraPose(next);
  }, [captureCameraPose, restoreCameraPose]);

  const sectionItems: Array<{
    id: ViewerSection;
    label: string;
    icon: LucideIcon;
  }> = [
    { id: "edit", label: "Edit", icon: Wand2 },
    { id: "models", label: "Models", icon: Box },
    { id: "layout", label: "Layout", icon: Layers },
    { id: "background", label: "AI BG", icon: Wallpaper },
    { id: "videos", label: "Videos", icon: Video },
    { id: "export", label: "Export", icon: Download },
  ];

  const activeSectionItem =
    sectionItems.find((item) => item.id === activeSection) ?? sectionItems[0];
  const quickCategories = categories.slice(0, 6);
  const modelCards = filteredModels.slice(0, 24);

  if (!isComponentMounted) return null;

  return (
    <TooltipProvider delayDuration={200}>
      <main className="bg-muted text-foreground relative h-svh overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block h-full w-full"
          style={{
            touchAction: "none",
            background: backgroundImage
              ? `url(${backgroundImage}) center/cover no-repeat`
              : backgroundValue,
          }}
        />

        <div className="pointer-events-none absolute inset-0">
          {/* ── Desktop sidebar nav ── */}
          <Card className="border-border/40 bg-card/95 pointer-events-auto absolute top-3 left-3 z-20 hidden w-[56px] flex-col gap-0.5 rounded-2xl p-1.5 shadow-sm backdrop-blur-sm md:flex">
            {sectionItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <Tooltip key={item.id}>
                  <TooltipTrigger asChild>
                    <Button
                      variant={active ? "secondary" : "ghost"}
                      size="icon-sm"
                      onClick={() => setActiveSection(item.id)}
                      className={`flex h-[42px] w-full flex-col gap-0 rounded-xl ${
                        active
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="text-[9px] leading-tight">
                        {item.label}
                      </span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              );
            })}
          </Card>

          {/* ── Main panel (bottom sheet on mobile, side panel on desktop) ── */}
          <Card
            className={`border-border/40 bg-card/95 pointer-events-auto absolute z-20 overflow-auto shadow-xl backdrop-blur-md transition-all duration-300 ease-out max-md:inset-x-0 max-md:bottom-[calc(env(safe-area-inset-bottom,0px)_+_64px)] max-md:z-[25] max-md:mx-2 max-md:max-h-[50svh] max-md:rounded-2xl max-md:p-2.5 md:top-3 md:left-[76px] md:max-h-[calc(100svh-24px)] md:w-[min(84vw,280px)] md:rounded-xl md:p-2.5 ${!mobilePanelOpen ? "max-md:pointer-events-none max-md:translate-y-[calc(100%+100px)] max-md:opacity-0" : "max-md:translate-y-0 max-md:opacity-100"}`}
          >
            <CardContent className="p-0">
              {/* Grab handle for mobile bottom sheet */}
              <div className="mb-1.5 flex justify-center md:hidden">
                <div className="bg-muted-foreground/30 h-1 w-8 rounded-full" />
              </div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm leading-none font-semibold">
                  {activeSectionItem?.label ?? "Models"}
                </p>
                <div className="flex items-center gap-1.5">
                  {activeSection === "models" ? (
                    <Badge
                      variant="secondary"
                      className="px-1.5 py-0 text-[10px] font-normal"
                    >
                      {totalModelCount}
                    </Badge>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setMobilePanelOpen(false)}
                    className="h-6 w-6 md:hidden"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {activeSection === "models" ? (
                <div className="space-y-2">
                  <div className="border-border bg-muted grid grid-cols-2 rounded-lg border p-0.5 text-xs">
                    <Button
                      variant="default"
                      size="sm"
                      className="h-7 rounded-md text-xs"
                    >
                      Library
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground h-7 rounded-md text-xs"
                    >
                      My
                    </Button>
                  </div>

                  <div className="relative">
                    <Search className="text-muted-foreground absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2" />
                    <Input
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search models..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {quickCategories.map((category) => (
                      <Button
                        key={category.name}
                        variant={
                          category.name === selectedCategory?.name
                            ? "default"
                            : "outline"
                        }
                        size="sm"
                        onClick={() => setCategoryName(category.name)}
                        className="h-6 rounded-full px-2.5 text-[10px]"
                      >
                        {category.displayName}
                      </Button>
                    ))}
                  </div>

                  <Select
                    value={selectedCategory?.name ?? ""}
                    onValueChange={(value) => setCategoryName(value)}
                  >
                    <SelectTrigger className="h-8 w-full text-xs">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.name} value={category.name}>
                          {category.displayName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <ScrollArea className="max-h-[40svh] pr-1">
                    <div className="grid grid-cols-3 gap-1.5">
                      {modelCards.map((model) => {
                        const active = selectedModel?.path === model.path;
                        return (
                          <Button
                            key={model.path}
                            variant={active ? "secondary" : "outline"}
                            onClick={() => setSelectedPath(model.path)}
                            className={`h-auto flex-col items-start rounded-lg p-1 ${
                              active ? "border-primary bg-primary/5" : ""
                            }`}
                          >
                            <div className="bg-muted mb-1 grid h-12 w-full place-items-center rounded-md">
                              <Box className="text-muted-foreground h-3.5 w-3.5" />
                            </div>
                            <p className="line-clamp-1 w-full text-left text-[9px] leading-tight font-normal">
                              {model.name}
                            </p>
                          </Button>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </div>
              ) : null}

              {activeSection === "edit" ? (
                <div className="space-y-3">
                  {/* Layers / Material toggle */}
                  <div className="border-border bg-muted grid grid-cols-2 rounded-lg border p-0.5 text-xs">
                    <Button
                      variant={editTab === "layers" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 rounded-md text-xs"
                      onClick={() => setEditTab("layers")}
                    >
                      <Layers className="mr-1 h-3 w-3" />
                      Layers
                    </Button>
                    <Button
                      variant={editTab === "material" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 rounded-md text-xs"
                      onClick={() => setEditTab("material")}
                    >
                      <Paintbrush className="mr-1 h-3 w-3" />
                      Material
                    </Button>
                  </div>

                  {editTab === "layers" ? (
                    <div className="space-y-3">
                      {/* Add layer buttons */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={addTextLayer}
                        >
                          <Type className="mr-1 h-3.5 w-3.5" />
                          Add Text
                        </Button>
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-8 cursor-pointer text-xs"
                        >
                          <label>
                            <ImageIcon className="mr-1 h-3.5 w-3.5" />
                            Add Image
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleImageUpload}
                            />
                          </label>
                        </Button>
                      </div>

                      {/* Layer list */}
                      {layers.length === 0 ? (
                        <div className="border-border/50 rounded-lg border border-dashed p-4 text-center">
                          <Layers className="text-muted-foreground mx-auto mb-2 h-6 w-6" />
                          <p className="text-muted-foreground text-xs">
                            No layers yet. Add text or upload an image to
                            customize your model.
                          </p>
                        </div>
                      ) : (
                        <ScrollArea className="max-h-[35svh]">
                          <div className="space-y-1">
                            {layers.map((layer) => {
                              const selected = layer.id === selectedLayerId;
                              return (
                                <div
                                  key={layer.id}
                                  onClick={() => setSelectedLayerId(layer.id)}
                                  className={`group flex cursor-pointer items-center gap-2 rounded-lg border p-1.5 transition-all ${
                                    selected
                                      ? "border-primary bg-primary/5"
                                      : "border-border/50 hover:border-border hover:bg-muted/30"
                                  }`}
                                >
                                  <div
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                                      selected
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-muted text-muted-foreground"
                                    }`}
                                  >
                                    {layer.type === "text" ? (
                                      <Type className="h-3.5 w-3.5" />
                                    ) : (
                                      <ImageIcon className="h-3.5 w-3.5" />
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium">
                                      {layer.name ??
                                        (layer.type === "text"
                                          ? layer.content.slice(0, 20)
                                          : "Image")}
                                    </p>
                                    <p className="text-muted-foreground text-[9px]">
                                      {layer.type === "text"
                                        ? `${layer.fontSize ?? 64}px`
                                        : "image"}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      className="h-5 w-5"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleLayerUpdate(layer.id, {
                                          visible: !(layer.visible ?? true),
                                        });
                                      }}
                                    >
                                      {layer.visible !== false ? (
                                        <Eye className="h-3 w-3" />
                                      ) : (
                                        <EyeOff className="h-3 w-3" />
                                      )}
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      className="h-5 w-5"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        duplicateLayer(layer.id);
                                      }}
                                    >
                                      <Copy className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      className="text-destructive h-5 w-5"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        removeLayer(layer.id);
                                      }}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </ScrollArea>
                      )}

                      {/* Selected layer properties */}
                      {selectedLayerId &&
                        (() => {
                          const layer = layers.find(
                            (l) => l.id === selectedLayerId,
                          );
                          if (!layer) return null;
                          return (
                            <div className="space-y-2">
                              <Separator />
                              <Label className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
                                Layer Properties
                              </Label>

                              {layer.type === "text" ? (
                                <>
                                  <div>
                                    <Label className="mb-1 text-xs">Text</Label>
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
                                  <div>
                                    <Label className="mb-1 text-xs">
                                      Color
                                    </Label>
                                    <AdvancedColorPicker
                                      value={layer.color ?? "#000000"}
                                      onChange={(c) =>
                                        handleLayerUpdate(layer.id, {
                                          color: c,
                                        })
                                      }
                                      label="Text Color"
                                    />
                                  </div>
                                  <div>
                                    <div className="mb-1 flex items-center justify-between">
                                      <Label className="text-xs">
                                        Font Size
                                      </Label>
                                      <span className="text-muted-foreground text-xs">
                                        {layer.fontSize ?? 64}px
                                      </span>
                                    </div>
                                    <Slider
                                      min={12}
                                      max={200}
                                      step={1}
                                      value={[layer.fontSize ?? 64]}
                                      onValueChange={([v]) =>
                                        handleLayerUpdate(layer.id, {
                                          fontSize: v,
                                        })
                                      }
                                    />
                                  </div>
                                  <div>
                                    <Label className="mb-1 text-xs">Font</Label>
                                    <Select
                                      value={
                                        layer.fontFamily ??
                                        "Poppins, sans-serif"
                                      }
                                      onValueChange={(v) =>
                                        handleLayerUpdate(layer.id, {
                                          fontFamily: v,
                                        })
                                      }
                                    >
                                      <SelectTrigger className="h-8 w-full text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {[
                                          "Poppins, sans-serif",
                                          "Inter, sans-serif",
                                          "Roboto, sans-serif",
                                          "Outfit, sans-serif",
                                          "Playfair Display, serif",
                                          "Montserrat, sans-serif",
                                        ].map((font) => (
                                          <SelectItem key={font} value={font}>
                                            <span style={{ fontFamily: font }}>
                                              {font.split(",")[0]}
                                            </span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </>
                              ) : null}

                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <Label className="text-xs">Scale</Label>
                                  <span className="text-muted-foreground text-xs">
                                    {(layer.scale ?? 1).toFixed(2)}
                                  </span>
                                </div>
                                <Slider
                                  min={0.1}
                                  max={3}
                                  step={0.01}
                                  value={[layer.scale ?? 1]}
                                  onValueChange={([v]) =>
                                    handleLayerUpdate(layer.id, { scale: v })
                                  }
                                />
                              </div>

                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <Label className="text-xs">Rotation</Label>
                                  <span className="text-muted-foreground text-xs">
                                    {Math.round(layer.rotation ?? 0)}°
                                  </span>
                                </div>
                                <Slider
                                  min={-180}
                                  max={180}
                                  step={1}
                                  value={[layer.rotation ?? 0]}
                                  onValueChange={([v]) =>
                                    handleLayerUpdate(layer.id, { rotation: v })
                                  }
                                />
                              </div>

                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <Label className="text-xs">Opacity</Label>
                                  <span className="text-muted-foreground text-xs">
                                    {Math.round((layer.opacity ?? 1) * 100)}%
                                  </span>
                                </div>
                                <Slider
                                  min={0}
                                  max={1}
                                  step={0.01}
                                  value={[layer.opacity ?? 1]}
                                  onValueChange={([v]) =>
                                    handleLayerUpdate(layer.id, { opacity: v })
                                  }
                                />
                              </div>
                            </div>
                          );
                        })()}
                    </div>
                  ) : (
                    /* Material tab */
                    <div className="space-y-3">
                      <div className="space-y-3">
                        <Label className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                          Material
                        </Label>
                        <div className="space-y-3">
                          <div>
                            <div className="mb-1.5 flex items-center justify-between">
                              <Label className="text-xs">Metallic</Label>
                              <span className="text-muted-foreground text-xs">
                                {metallic.toFixed(2)}
                              </span>
                            </div>
                            <Slider
                              min={0}
                              max={1}
                              step={0.01}
                              value={[metallic]}
                              onValueChange={([v]) => setMetallic(v)}
                            />
                          </div>
                          <div>
                            <div className="mb-1.5 flex items-center justify-between">
                              <Label className="text-xs">Roughness</Label>
                              <span className="text-muted-foreground text-xs">
                                {roughness.toFixed(2)}
                              </span>
                            </div>
                            <Slider
                              min={0}
                              max={1}
                              step={0.01}
                              value={[roughness]}
                              onValueChange={([v]) => setRoughness(v)}
                            />
                          </div>
                        </div>
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <Label className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                          Auto Rotate
                        </Label>
                        <div className="flex items-center justify-between">
                          <Label className="text-sm">Enable rotation</Label>
                          <Switch
                            checked={autoRotate}
                            onCheckedChange={setAutoRotate}
                          />
                        </div>
                        {autoRotate ? (
                          <div>
                            <div className="mb-1.5 flex items-center justify-between">
                              <Label className="text-xs">Speed</Label>
                              <span className="text-muted-foreground text-xs">
                                {autoRotateSpeed.toFixed(3)}
                              </span>
                            </div>
                            <Slider
                              min={0.001}
                              max={0.02}
                              step={0.001}
                              value={[autoRotateSpeed]}
                              onValueChange={([v]) => setAutoRotateSpeed(v)}
                            />
                          </div>
                        ) : null}
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <Label className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                          Quality
                        </Label>
                        <Select
                          value={qualityMode}
                          onValueChange={(v) =>
                            setQualityMode(
                              v as "auto" | "performance" | "quality",
                            )
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="auto">Auto Quality</SelectItem>
                            <SelectItem value="performance">
                              Performance
                            </SelectItem>
                            <SelectItem value="quality">
                              High Quality
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => setDebugVisible((prev) => !prev)}
                      >
                        {debugVisible ? "Hide debug" : "Show debug"}
                      </Button>
                    </div>
                  )}
                </div>
              ) : null}

              {activeSection === "layout" ? (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { name: "Front", alpha: Math.PI / 2, beta: Math.PI / 3 },
                      { name: "Back", alpha: -Math.PI / 2, beta: Math.PI / 3 },
                      { name: "Left", alpha: Math.PI, beta: Math.PI / 3 },
                      { name: "Right", alpha: 0, beta: Math.PI / 3 },
                      { name: "Top", alpha: Math.PI / 2, beta: 0.4 },
                      {
                        name: "Bottom",
                        alpha: Math.PI / 2,
                        beta: Math.PI / 2.05,
                      },
                      { name: "Iso", alpha: Math.PI / 4, beta: Math.PI / 3 },
                    ].map((preset) => (
                      <Button
                        key={preset.name}
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          applyCameraPreset(preset.alpha, preset.beta)
                        }
                        className="h-7 w-full text-[10px]"
                      >
                        {preset.name}
                      </Button>
                    ))}
                    <Button
                      variant="default"
                      size="sm"
                      onClick={resetView}
                      className="h-7 w-full text-[10px]"
                    >
                      Reset
                    </Button>
                  </div>
                </div>
              ) : null}

              {activeSection === "background" ? (
                <div className="space-y-2">
                  <Label className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                    Background Color
                  </Label>
                  <AdvancedColorPicker
                    value={backgroundValue}
                    onChange={(color) => {
                      setBackgroundValue(color);
                      setBackgroundImage(null);
                    }}
                    label="Background Color"
                  />

                  <Separator />

                  <Label className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                    AI Background
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Studio lighting",
                      "Nature garden",
                      "Minimal white",
                      "Dark moody",
                    ].map((mood) => (
                      <Button
                        key={mood}
                        variant={aiPrompt === mood ? "default" : "outline"}
                        size="sm"
                        onClick={() => setAiPrompt(mood)}
                        className="rounded-full text-xs"
                      >
                        {mood}
                      </Button>
                    ))}
                  </div>
                  <Input
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Describe background scene..."
                  />
                  <Button
                    disabled={aiGenerating || !aiPrompt.trim()}
                    className="w-full"
                    onClick={async () => {
                      setAiGenerating(true);
                      try {
                        const res = await fetch("/api/ai/generate", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            prompt: `Product photography background: ${aiPrompt}. Clean, professional background suitable for 3D product rendering.`,
                          }),
                        });
                        const data = await res.json();
                        if (data.imageData) {
                          setBackgroundImage(data.imageData);
                        }
                      } catch {
                        /* ignore */
                      } finally {
                        setAiGenerating(false);
                      }
                    }}
                  >
                    <Wand2 className="mr-1.5 h-4 w-4" />
                    {aiGenerating ? "Generating..." : "Generate AI Background"}
                  </Button>
                  {backgroundImage ? (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => setBackgroundImage(null)}
                    >
                      Remove AI Background
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {activeSection === "videos" ? (
                <div className="space-y-2">
                  {/* Basic / Advanced toggle */}
                  <div className="bg-muted/60 flex rounded-lg p-0.5">
                    {(["basic", "advanced"] as const).map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setVideoTab(tab)}
                        className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition-all ${
                          videoTab === tab
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {tab === "basic" ? "Basic" : "Advanced"}
                      </button>
                    ))}
                  </div>

                  {videoTab === "basic" ? (
                    <div className="space-y-2">
                      {/* Animation presets grid */}
                      <div className="space-y-1.5">
                        {ANIMATION_PRESETS.map((preset) => {
                          const Icon = preset.icon;
                          const isSelected = selectedAnimation === preset.id;
                          return (
                            <div
                              key={preset.id}
                              onClick={() => setSelectedAnimation(preset.id)}
                              className={`group relative cursor-pointer overflow-hidden rounded-lg border transition-all ${
                                isSelected
                                  ? "border-primary bg-primary/5"
                                  : "border-border/50 hover:border-border hover:bg-muted/30"
                              }`}
                            >
                              <div className="flex items-center gap-2 px-2 py-1.5">
                                <div
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                                    isSelected
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-muted text-muted-foreground"
                                  }`}
                                >
                                  <Icon className="h-3.5 w-3.5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs leading-none font-medium">
                                    {preset.name}
                                  </p>
                                  <p className="text-muted-foreground mt-0.5 text-[9px] leading-tight">
                                    {preset.description}
                                  </p>
                                </div>
                                <Badge
                                  variant="secondary"
                                  className="shrink-0 px-1.5 py-0 text-[9px]"
                                >
                                  {preset.duration}s
                                </Badge>
                              </div>
                              {isSelected && (
                                <div className="border-primary/20 bg-primary/5 border-t px-2 py-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-6 flex-1 text-[10px]"
                                      disabled={isRecording}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        // Preview animation
                                        const camera = cameraRef.current;
                                        const root = rootRef.current;
                                        if (!camera || !root) return;
                                        const anim = ANIMATION_PRESETS.find(
                                          (a) => a.id === selectedAnimation,
                                        );
                                        if (!anim) return;
                                        // Cancel any running animation
                                        if (animationRafRef.current)
                                          cancelAnimationFrame(
                                            animationRafRef.current,
                                          );
                                        setAutoRotate(false);
                                        const startAlpha = camera.alpha;
                                        const startBeta = camera.beta;
                                        const startRadius = camera.radius;
                                        const startTime = performance.now();
                                        const dur = anim.duration * 1000;
                                        const step = () => {
                                          const elapsed =
                                            performance.now() - startTime;
                                          const t = Math.min(elapsed / dur, 1);
                                          anim.animate({
                                            camera,
                                            root,
                                            t,
                                            startAlpha,
                                            startBeta,
                                            startRadius,
                                          });
                                          if (t < 1) {
                                            animationRafRef.current =
                                              requestAnimationFrame(step);
                                          } else {
                                            animationRafRef.current = null;
                                            // Restore position for Drop animation
                                            root.position.y = 0;
                                          }
                                        };
                                        animationRafRef.current =
                                          requestAnimationFrame(step);
                                      }}
                                    >
                                      <Play className="mr-1 h-3 w-3" />
                                      Preview
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="h-6 flex-1 text-[10px]"
                                      disabled={isRecording}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        // Record with animation
                                        const canvas = canvasRef.current;
                                        const camera = cameraRef.current;
                                        const root = rootRef.current;
                                        if (!canvas || !camera || !root) return;
                                        const anim = ANIMATION_PRESETS.find(
                                          (a) => a.id === selectedAnimation,
                                        );
                                        if (!anim) return;
                                        if (animationRafRef.current)
                                          cancelAnimationFrame(
                                            animationRafRef.current,
                                          );
                                        setAutoRotate(false);
                                        setIsRecording(true);
                                        setRecordingProgress(0);
                                        const startAlpha = camera.alpha;
                                        const startBeta = camera.beta;
                                        const startRadius = camera.radius;
                                        const dur = anim.duration * 1000;
                                        const stream =
                                          canvas.captureStream(recordFps);
                                        let mimeType = "video/webm;codecs=vp9";
                                        if (
                                          !MediaRecorder.isTypeSupported(
                                            mimeType,
                                          )
                                        ) {
                                          mimeType = "video/webm";
                                        }
                                        const recorder = new MediaRecorder(
                                          stream,
                                          {
                                            mimeType,
                                            videoBitsPerSecond: 8_000_000,
                                          },
                                        );
                                        const chunks: Blob[] = [];
                                        recorder.ondataavailable = (ev) => {
                                          if (ev.data.size > 0)
                                            chunks.push(ev.data);
                                        };
                                        recorder.onstop = () => {
                                          const blob = new Blob(chunks, {
                                            type: "video/webm",
                                          });
                                          const url = URL.createObjectURL(blob);
                                          const a = document.createElement("a");
                                          a.href = url;
                                          a.download = `${anim.name.toLowerCase()}-${Date.now()}.webm`;
                                          document.body.appendChild(a);
                                          a.click();
                                          document.body.removeChild(a);
                                          URL.revokeObjectURL(url);
                                          setIsRecording(false);
                                          setRecordingProgress(0);
                                          root.position.y = 0;
                                        };
                                        mediaRecorderRef.current = recorder;
                                        recorder.start();
                                        const startTime = performance.now();
                                        const step = () => {
                                          const elapsed =
                                            performance.now() - startTime;
                                          const t = Math.min(elapsed / dur, 1);
                                          setRecordingProgress(
                                            Math.round(t * 100),
                                          );
                                          anim.animate({
                                            camera,
                                            root,
                                            t,
                                            startAlpha,
                                            startBeta,
                                            startRadius,
                                          });
                                          if (t < 1) {
                                            animationRafRef.current =
                                              requestAnimationFrame(step);
                                          } else {
                                            animationRafRef.current = null;
                                            recorder.stop();
                                          }
                                        };
                                        animationRafRef.current =
                                          requestAnimationFrame(step);
                                      }}
                                    >
                                      <Download className="mr-1 h-3 w-3" />
                                      Export
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Recording progress */}
                      {isRecording && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground font-medium">
                              Recording...
                            </span>
                            <span className="text-primary font-mono">
                              {recordingProgress}%
                            </span>
                          </div>
                          <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                            <div
                              className="bg-primary h-full rounded-full transition-all duration-200"
                              style={{ width: `${recordingProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Advanced mode — manual controls */
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <div className="mb-1 flex items-center justify-between">
                          <Label className="text-xs">Rotation speed</Label>
                          <span className="text-muted-foreground font-mono text-[11px]">
                            {autoRotateSpeed.toFixed(3)}
                          </span>
                        </div>
                        <Slider
                          min={0.001}
                          max={0.02}
                          step={0.001}
                          value={[autoRotateSpeed]}
                          onValueChange={([v]) => setAutoRotateSpeed(v)}
                        />
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <Label className="text-xs">Duration</Label>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[3, 6, 9, 12].map((d) => (
                            <Button
                              key={d}
                              variant={
                                recordDuration === d ? "default" : "outline"
                              }
                              size="sm"
                              onClick={() => setRecordDuration(d)}
                            >
                              {d}s
                            </Button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-xs">FPS</Label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[24, 30, 60].map((f) => (
                            <Button
                              key={f}
                              variant={recordFps === f ? "default" : "outline"}
                              size="sm"
                              onClick={() => setRecordFps(f)}
                            >
                              {f} fps
                            </Button>
                          ))}
                        </div>
                      </div>

                      <Separator />

                      <Button
                        variant={autoRotate ? "default" : "outline"}
                        className="w-full"
                        onClick={() => setAutoRotate((prev) => !prev)}
                      >
                        <Play className="mr-1.5 h-4 w-4" />
                        {autoRotate ? "Stop preview" : "Preview rotation"}
                      </Button>

                      <Button
                        className="w-full bg-red-600 text-white hover:bg-red-700"
                        disabled={isRecording}
                        onClick={() => {
                          const canvas = canvasRef.current;
                          if (!canvas) return;
                          setAutoRotate(true);
                          setIsRecording(true);
                          setRecordingProgress(0);
                          const stream = canvas.captureStream(recordFps);
                          let mimeType = "video/webm;codecs=vp9";
                          if (!MediaRecorder.isTypeSupported(mimeType)) {
                            mimeType = "video/webm";
                          }
                          const recorder = new MediaRecorder(stream, {
                            mimeType,
                            videoBitsPerSecond: 8_000_000,
                          });
                          const chunks: Blob[] = [];
                          recorder.ondataavailable = (e) => {
                            if (e.data.size > 0) chunks.push(e.data);
                          };
                          recorder.onstop = () => {
                            const blob = new Blob(chunks, {
                              type: "video/webm",
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `model-video-${Date.now()}.webm`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                            setIsRecording(false);
                            setRecordingProgress(0);
                          };
                          mediaRecorderRef.current = recorder;
                          recorder.start();
                          const startTime = performance.now();
                          const dur = recordDuration * 1000;
                          const tick = () => {
                            const elapsed = performance.now() - startTime;
                            const t = Math.min(elapsed / dur, 1);
                            setRecordingProgress(Math.round(t * 100));
                            if (t < 1) {
                              requestAnimationFrame(tick);
                            }
                          };
                          requestAnimationFrame(tick);
                          setTimeout(() => {
                            recorder.stop();
                            setAutoRotate(false);
                          }, recordDuration * 1000);
                        }}
                      >
                        <Video className="mr-1.5 h-4 w-4" />
                        {isRecording
                          ? `Recording ${recordingProgress}%`
                          : "Record Video"}
                      </Button>

                      {/* Recording progress bar */}
                      {isRecording && (
                        <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                          <div
                            className="h-full rounded-full bg-red-500 transition-all duration-200"
                            style={{ width: `${recordingProgress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : null}

              {activeSection === "export" ? (
                <div className="space-y-2">
                  <Label className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
                    Image Export
                  </Label>
                  <div className="space-y-1.5">
                    <Label className="text-[10px]">Resolution</Label>
                    <div className="grid grid-cols-3 gap-1">
                      {[1, 2, 4].map((s) => (
                        <Button
                          key={s}
                          variant={exportScale === s ? "default" : "outline"}
                          size="sm"
                          onClick={() => setExportScale(s)}
                        >
                          {s}x
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px]">Format</Label>
                    <div className="grid grid-cols-3 gap-1">
                      {(["png", "jpeg", "webp"] as const).map((f) => (
                        <Button
                          key={f}
                          variant={exportFormat === f ? "default" : "outline"}
                          size="sm"
                          onClick={() => setExportFormat(f)}
                          className="uppercase"
                        >
                          {f}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <Button
                    className="w-full"
                    disabled={isExporting}
                    onClick={async () => {
                      const canvas = canvasRef.current;
                      if (!canvas) return;
                      setIsExporting(true);
                      try {
                        const blob = await new Promise<Blob>(
                          (resolve, reject) => {
                            canvas.toBlob(
                              (b) =>
                                b ? resolve(b) : reject(new Error("Failed")),
                              `image/${exportFormat}`,
                              exportFormat === "png" ? undefined : 0.95,
                            );
                          },
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `model-${exportScale}x-${Date.now()}.${exportFormat}`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      } catch {
                        /* ignore */
                      } finally {
                        setIsExporting(false);
                      }
                    }}
                  >
                    <Download className="mr-1.5 h-4 w-4" />
                    {isExporting
                      ? "Exporting..."
                      : `Export ${exportFormat.toUpperCase()} (${exportScale}x)`}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* ── Right toolbar (desktop only) ── */}
          <Card className="border-border/40 bg-card/95 pointer-events-auto absolute top-3 right-3 z-20 hidden w-9 flex-col gap-0 rounded-2xl p-1 shadow-md backdrop-blur-sm md:flex">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={pointerMode === "select" ? "secondary" : "ghost"}
                  size="icon-sm"
                  onClick={() => setPointerMode("select")}
                  className={`rounded-full ${
                    pointerMode === "select"
                      ? "text-primary"
                      : "text-muted-foreground"
                  }`}
                >
                  <MousePointer2 className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">Select</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={pointerMode === "hand" ? "secondary" : "ghost"}
                  size="icon-sm"
                  onClick={() => setPointerMode("hand")}
                  className={`rounded-full ${
                    pointerMode === "hand"
                      ? "text-primary"
                      : "text-muted-foreground"
                  }`}
                >
                  <Hand className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">Pan</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={undoCamera}
                  className="text-muted-foreground rounded-full"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">Undo</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={redoCamera}
                  className="text-muted-foreground rounded-full"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">Redo</TooltipContent>
            </Tooltip>
          </Card>

          {/* ── Bottom zoom controls ── */}
          <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 -translate-x-1/2 max-md:bottom-[calc(env(safe-area-inset-bottom,0px)_+_68px)] md:bottom-3">
            <Card className="border-border/40 bg-card/95 flex !flex-row items-center gap-0 rounded-full px-1 py-0.5 shadow-md backdrop-blur-sm">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:text-foreground rounded-full"
                    onClick={() => zoomCamera("out")}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Zoom out</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:text-foreground rounded-full"
                    onClick={() => zoomCamera("in")}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Zoom in</TooltipContent>
              </Tooltip>
              <Separator orientation="vertical" className="mx-0.5 h-4" />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:text-foreground rounded-full"
                    onClick={resetView}
                  >
                    <Box className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Reset view</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant={autoRotate ? "default" : "ghost"}
                    size="icon-sm"
                    className={`rounded-full ${
                      autoRotate
                        ? ""
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => setAutoRotate((prev) => !prev)}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Auto rotate</TooltipContent>
              </Tooltip>
            </Card>
          </div>

          {/* ── Mobile bottom nav (floating rounded pill) ── */}
          <div className="pointer-events-auto absolute right-0 bottom-0 left-0 z-30 px-2 pb-[max(6px,env(safe-area-inset-bottom,0px))] md:hidden">
            <Card className="border-border/30 bg-card/92 overflow-hidden rounded-2xl shadow-2xl backdrop-blur-xl">
              <div className="flex items-stretch">
                {sectionItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={`mobile-${item.id}`}
                      onClick={() => {
                        if (active && mobilePanelOpen) {
                          setMobilePanelOpen(false);
                        } else {
                          setActiveSection(item.id);
                          setMobilePanelOpen(true);
                        }
                      }}
                      className={`flex flex-1 flex-col items-center justify-center gap-0 py-2 transition-all duration-200 ${
                        active
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground active:bg-muted/60"
                      }`}
                    >
                      <Icon
                        className={`transition-all duration-200 ${
                          active ? "h-[18px] w-[18px]" : "h-4 w-4"
                        }`}
                      />
                      <span className="text-[9px] leading-tight font-medium">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* ── Loading overlay ── */}
          {isLoading ? (
            <div className="bg-background/30 absolute inset-0 z-30 grid place-items-center">
              <Card className="border-border/40 bg-card/95 px-4 py-2 shadow-sm backdrop-blur-sm">
                <p className="text-sm font-semibold">Loading model...</p>
              </Card>
            </div>
          ) : null}

          {/* ── Error badge ── */}
          {loadError ? (
            <div className="absolute bottom-5 left-5 z-30">
              <Badge variant="destructive" className="text-xs shadow-sm">
                {loadError}
              </Badge>
            </div>
          ) : null}

          {/* ── Debug overlay ── */}
          {debugVisible ? (
            <Card className="bg-foreground/90 text-background absolute top-5 right-20 z-30 max-w-[420px] border-none text-xs shadow-lg">
              <CardContent className="space-y-0.5 p-3">
                <p className="mb-1 font-semibold">
                  Performance Debug (Shift + D)
                </p>
                <p>UI FPS: {perfStats.uiFps}</p>
                <p>Engine FPS: {perfStats.engineFps}</p>
                <p>Device Tier: {deviceTier}</p>
                <p>Render DPR: {liveDprRef.current.toFixed(2)}</p>
                <p>
                  Canvas CSS: {canvasRef.current?.clientWidth ?? 0}x
                  {canvasRef.current?.clientHeight ?? 0}
                </p>
                <p>
                  Canvas Buffer: {engineRef.current?.getRenderWidth() ?? 0}x
                  {engineRef.current?.getRenderHeight() ?? 0}
                </p>
                <p>Meshes: {perfStats.meshCount}</p>
                <p>Materials: {perfStats.materialCount}</p>
                <p>Textures: {perfStats.textureCount}</p>
                <p>
                  Heap MB:{" "}
                  {perfStats.heapMb !== null
                    ? perfStats.heapMb.toFixed(1)
                    : "n/a"}
                  {perfStats.heapLimitMb !== null
                    ? ` / ${perfStats.heapLimitMb.toFixed(0)}`
                    : ""}
                </p>
                <p>CPU Threads: {deviceInfo.threads ?? "n/a"}</p>
                <p>RAM (GB): {deviceInfo.ramGb ?? "n/a"}</p>
                <p>Network: {deviceInfo.network}</p>
                <p className="mt-1 truncate text-[11px] opacity-70">
                  {deviceInfo.ua}
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* ── Hidden TextureEditor for texture generation ── */}
        <div className="pointer-events-none absolute top-0 left-0 h-0 w-0 overflow-hidden opacity-0">
          <TextureEditor
            ref={textureEditorRef}
            width={TEXTURE_SIZE}
            height={TEXTURE_SIZE}
            layers={layers}
            selectedLayerId={null}
            onLayerSelect={() => {}}
            onLayerUpdate={handleLayerUpdate}
            onLayerDelete={removeLayer}
            onLayerDuplicate={duplicateLayer}
            onTextureUpdate={handleTextureUpdate}
            showWatermarkOverlay={false}
            interactive={false}
            uvBounds={uvBounds}
          />
        </div>
      </main>
    </TooltipProvider>
  );
}
