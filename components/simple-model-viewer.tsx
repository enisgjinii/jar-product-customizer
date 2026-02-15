"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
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
  Bot,
  Box,
  Layers,
  type LucideIcon,
  MoreHorizontal,
  Search,
  Video,
  Wallpaper,
  Wand2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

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

type ViewerSection =
  | "edit"
  | "models"
  | "layout"
  | "background"
  | "videos"
  | "more"
  | "ai";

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
    return { color, alpha };
  }
  if (source instanceof StandardMaterial) {
    const color = source.diffuseColor?.clone() ?? new Color3(0.72, 0.74, 0.78);
    const alpha = Math.max(0.18, Math.min(1, source.alpha ?? 1));
    return { color, alpha };
  }
  return { color: new Color3(0.72, 0.74, 0.78), alpha: 1 };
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
  const [qualityMode, setQualityMode] = useState<
    "auto" | "performance" | "quality"
  >("quality");
  const [autoRotate, setAutoRotate] = useState(false);
  const [autoRotateSpeed, setAutoRotateSpeed] = useState(0.003);
  const [aiPrompt, setAiPrompt] = useState("");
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
  const deviceTier = cachedDeviceProfile.tier;
  const [debugVisible, setDebugVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [perfStats, setPerfStats] = useState<PerfStats>({
    uiFps: 0,
    engineFps: 0,
    meshCount: 0,
    materialCount: 0,
    textureCount: 0,
    heapMb: null,
    heapLimitMb: null,
  });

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

  const applyCameraPreset = useCallback((alpha: number, beta: number) => {
    const camera = cameraRef.current;
    if (!camera) return;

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
  }, []);

  useEffect(() => {
    if (activeSection !== "layout" || isLoading) return;

    const camera = cameraRef.current;
    if (!camera) return;

    if (layoutTourRafRef.current !== null) {
      window.cancelAnimationFrame(layoutTourRafRef.current);
      layoutTourRafRef.current = null;
    }

    const startAlpha = camera.alpha;
    const startBeta = camera.beta;
    const startRadius = camera.radius;
    const targetRadius = Math.max(
      camera.lowerRadiusLimit ?? 0.8,
      Math.min(camera.upperRadiusLimit ?? 100, framedRadiusRef.current * 1.08),
    );

    const duration = 1400;
    const startTime = performance.now();

    const animate = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased =
        progress < 0.5
          ? 2 * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 2) / 2;

      camera.alpha = startAlpha + Math.PI * 1.35 * eased;
      camera.beta =
        startBeta +
        (Math.PI / 3 - startBeta) * eased +
        Math.sin(eased * Math.PI) * 0.1;
      camera.radius = startRadius + (targetRadius - startRadius) * eased;

      if (progress < 1) {
        layoutTourRafRef.current = window.requestAnimationFrame(animate);
      } else {
        layoutTourRafRef.current = null;
      }
    };

    layoutTourRafRef.current = window.requestAnimationFrame(animate);

    return () => {
      if (layoutTourRafRef.current !== null) {
        window.cancelAnimationFrame(layoutTourRafRef.current);
        layoutTourRafRef.current = null;
      }
    };
  }, [activeSection, isLoading]);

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
        preserveDrawingBuffer: false,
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
            "ultra-low": 0.9,
            low: 1.0,
            mid: 1.2,
            high: 1.5,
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
            "ultra-low": 0.62,
            low: 0.72,
            mid: 0.9,
            high: 1.0,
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
    scene.clearColor = new Color4(0.97, 0.98, 0.99, 1);
    scene.skipPointerMovePicking = true;
    scene.imageProcessingConfiguration.applyByPostProcess = false;
    if (engine.webGLVersion > 1) {
      scene.imageProcessingConfiguration.toneMappingEnabled = true;
      scene.imageProcessingConfiguration.toneMappingType =
        ImageProcessingConfiguration.TONEMAPPING_ACES;
      scene.imageProcessingConfiguration.exposure = 1.06;
      scene.imageProcessingConfiguration.contrast = 1.08;
    } else {
      scene.imageProcessingConfiguration.toneMappingEnabled = false;
      scene.imageProcessingConfiguration.exposure = 1.04;
      scene.imageProcessingConfiguration.contrast = 1.04;
    }
    sceneRef.current = scene;

    const camera = new ArcRotateCamera(
      "camera",
      -Math.PI / 4,
      Math.PI / 3,
      5,
      Vector3.Zero(),
      scene,
    );
    camera.lowerBetaLimit = 0.1;
    camera.upperBetaLimit = Math.PI / 2.02;
    camera.wheelPrecision = 45;
    camera.pinchPrecision = 70;
    camera.panningSensibility = 0;
    camera.inertia = 0.85;
    camera.attachControl(canvas, true);
    cameraRef.current = camera;

    scene.ambientColor = new Color3(0.2, 0.22, 0.26);

    const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.72;
    hemi.diffuse = new Color3(1, 1, 1);
    hemi.specular = new Color3(0.6, 0.64, 0.7);
    hemi.groundColor = new Color3(0.3, 0.32, 0.36);

    const keyLight = new DirectionalLight(
      "key",
      new Vector3(-0.55, -1, -0.35),
      scene,
    );
    keyLight.position = new Vector3(5, 8, 5);
    keyLight.intensity = 0.68;

    const fillLight = new DirectionalLight(
      "fill",
      new Vector3(0.65, -0.75, 0.25),
      scene,
    );
    fillLight.position = new Vector3(-4, 4, -2);
    fillLight.intensity = 0.32;

    const rimLight = new DirectionalLight(
      "rim",
      new Vector3(0.2, -0.5, 1),
      scene,
    );
    rimLight.position = new Vector3(-2, 3, -6);
    rimLight.intensity = 0.22;

    const root = new TransformNode("model-root", scene);
    rootRef.current = root;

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

      if (autoRotate) {
        camera.alpha += autoRotateSpeed;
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
      scene.dispose();
      engine.dispose();
      rootRef.current = null;
      cameraRef.current = null;
      sceneRef.current = null;
      engineRef.current = null;
    };
  }, [autoRotate, autoRotateSpeed, deviceTier, qualityMode]);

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
      qualityMode === "quality" ||
      (qualityMode === "auto" &&
        (deviceTier === "high" || deviceTier === "mid"));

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

    const rootUrl = selectedModel.path.slice(0, slash + 1);
    const fileName = selectedModel.path.slice(slash + 1);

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
          const { color, alpha } = getSimpleMaterialBase(mesh);
          const materialKey = `${color.toHexString()}|${alpha.toFixed(3)}`;
          let sharedMaterial = simplifiedMaterialCache.get(materialKey);
          if (!sharedMaterial) {
            sharedMaterial = new StandardMaterial(
              `model-${simplifiedMaterialCache.size}`,
              scene,
            );
            sharedMaterial.diffuseColor = color;
            sharedMaterial.alpha = alpha;
            sharedMaterial.specularColor = new Color3(0.04, 0.04, 0.04);
            sharedMaterial.emissiveColor = new Color3(0, 0, 0);
            sharedMaterial.backFaceCulling = false;
            sharedMaterial.freeze();
            simplifiedMaterialCache.set(materialKey, sharedMaterial);
          }
          mesh.material = sharedMaterial;
        };
        const visibleMeshes: Mesh[] = [];
        let requiresCompatibilityFallback = false;

        for (const abstractMesh of resultMeshes) {
          if (!(abstractMesh instanceof Mesh)) continue;
          if (abstractMesh.getTotalVertices() === 0) continue;

          if (isLikelyHelperMesh(abstractMesh.name ?? "")) {
            abstractMesh.isVisible = false;
            abstractMesh.isPickable = false;
            continue;
          }

          if (preserveSourceMaterials) {
            const sourceMaterial = abstractMesh.material;
            if (sourceMaterial instanceof Material) {
              sourceMaterial.backFaceCulling = false;
              if (!sourceMaterial.isReady(abstractMesh, false)) {
                requiresCompatibilityFallback = true;
              }
            } else {
              requiresCompatibilityFallback = true;
            }
          } else {
            ensureSimplifiedMaterial(abstractMesh);
          }

          abstractMesh.isPickable = false;
          abstractMesh.receiveShadows = false;
          abstractMesh.alwaysSelectAsActiveMesh = true;
          visibleMeshes.push(abstractMesh);
        }

        if (preserveSourceMaterials && requiresCompatibilityFallback) {
          for (const mesh of visibleMeshes) {
            ensureSimplifiedMaterial(mesh);
          }
        }

        let bounds = computeBounds(visibleMeshes);
        if (!bounds && preserveSourceMaterials) {
          for (const mesh of visibleMeshes) {
            ensureSimplifiedMaterial(mesh);
          }
          bounds = computeBounds(visibleMeshes);
        }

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
  }, [clearSceneModel, deviceTier, qualityMode, selectedModel]);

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

  const sectionItems: Array<{
    id: ViewerSection;
    label: string;
    icon: LucideIcon;
  }> = [
    { id: "edit", label: "Edit", icon: Wand2 },
    { id: "models", label: "Models", icon: Box },
    { id: "layout", label: "Layout", icon: Layers },
    { id: "background", label: "AI Background", icon: Wallpaper },
    { id: "videos", label: "Videos", icon: Video },
    { id: "more", label: "More", icon: MoreHorizontal },
    { id: "ai", label: "AI Design", icon: Bot },
  ];

  const panelTitle =
    activeSection === "ai"
      ? "AI Design"
      : (sectionItems.find((item) => item.id === activeSection)?.label ??
        "Models");

  return (
    <main
      className="min-h-svh text-slate-900"
      style={{ background: backgroundValue }}
    >
      <section className="relative min-h-svh">
        <canvas
          ref={canvasRef}
          className="block h-full min-h-svh w-full"
          style={{ touchAction: "none" }}
        />

        <Card className="absolute top-3 left-3 z-10 w-[68px] gap-1.5 rounded-xl bg-white/95 px-1.5 py-1.5 backdrop-blur-sm">
          {sectionItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <Button
                key={item.id}
                variant={isActive ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveSection(item.id)}
                className="h-auto w-full flex-col gap-1 rounded-lg px-1 py-1.5"
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="max-w-[56px] text-center text-[9px] leading-none">
                  {item.label}
                </span>
              </Button>
            );
          })}
        </Card>

        <Card className="absolute top-3 left-22 z-10 grid max-h-[calc(100svh-24px)] w-[min(88vw,280px)] gap-2 overflow-auto rounded-xl bg-white/95 p-2.5 backdrop-blur-sm">
          <CardHeader className="space-y-0.5 px-0">
            <CardTitle className="text-2xl leading-tight">
              {panelTitle}
            </CardTitle>
          </CardHeader>

          {activeSection === "models" ? (
            <CardContent className="grid gap-2 px-0">
              <div>
                <h3 className="text-xl leading-tight font-semibold">
                  Select 3D Model
                </h3>
                <CardDescription className="mt-0.5 text-sm">
                  {categories.length} categories · {totalModelCount} models
                </CardDescription>
              </div>

              <div className="relative">
                <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search models..."
                  className="pl-9"
                />
              </div>

              <Select
                value={selectedCategory?.name ?? ""}
                onValueChange={(value) => setCategoryName(value)}
              >
                <SelectTrigger>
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

              <div className="grid grid-cols-3 gap-2">
                {filteredModels.slice(0, 30).map((model) => {
                  const active = selectedModel?.path === model.path;
                  return (
                    <Button
                      key={model.path}
                      variant={active ? "default" : "outline"}
                      onClick={() => setSelectedPath(model.path)}
                      className="h-auto min-h-[64px] flex-col gap-1 rounded-lg px-1 py-1.5"
                    >
                      <Box className="h-3.5 w-3.5" />
                      <span className="line-clamp-2 text-center text-[9px] leading-tight">
                        {model.name}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          ) : null}

          {activeSection === "edit" ? (
            <CardContent className="grid gap-2 px-0">
              <div className="flex items-center justify-between rounded-md border p-2.5">
                <Label>Auto Rotate</Label>
                <Switch
                  checked={autoRotate}
                  onCheckedChange={(checked) => setAutoRotate(checked)}
                />
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  applyCameraPreset(Math.PI / 4, Math.PI / 3);
                }}
                className="justify-start"
              >
                Reset View
              </Button>
            </CardContent>
          ) : null}

          {activeSection === "layout" ? (
            <CardContent className="grid grid-cols-2 gap-1.5 px-0">
              {[
                { name: "Front", alpha: Math.PI / 2, beta: Math.PI / 3 },
                { name: "Back", alpha: -Math.PI / 2, beta: Math.PI / 3 },
                { name: "Left", alpha: Math.PI, beta: Math.PI / 3 },
                { name: "Right", alpha: 0, beta: Math.PI / 3 },
                { name: "Top", alpha: Math.PI / 2, beta: 0.4 },
                { name: "Iso", alpha: Math.PI / 4, beta: Math.PI / 3 },
              ].map((preset) => (
                <Button
                  key={preset.name}
                  variant="outline"
                  onClick={() => applyCameraPreset(preset.alpha, preset.beta)}
                  className="h-8 text-xs"
                >
                  {preset.name}
                </Button>
              ))}
            </CardContent>
          ) : null}

          {activeSection === "background" ? (
            <CardContent className="grid gap-2 px-0">
              <Label htmlFor="background-picker">Canvas Color</Label>
              <Input
                id="background-picker"
                type="color"
                value={backgroundValue}
                onChange={(event) => setBackgroundValue(event.target.value)}
                className="h-10 p-1"
              />
              <div className="grid grid-cols-4 gap-2">
                {["#eef2f7", "#f8fafc", "#111827", "#dbeafe"].map((color) => (
                  <Button
                    key={color}
                    variant="outline"
                    onClick={() => setBackgroundValue(color)}
                    className="h-7 p-0"
                    style={{ background: color }}
                  />
                ))}
              </div>
            </CardContent>
          ) : null}

          {activeSection === "videos" ? (
            <CardContent className="grid gap-2 px-0">
              <CardDescription>Preview turntable animation.</CardDescription>
              <div className="space-y-2">
                <Label>Rotation speed</Label>
                <Slider
                  min={0.001}
                  max={0.02}
                  step={0.001}
                  value={[autoRotateSpeed]}
                  onValueChange={(value) =>
                    setAutoRotateSpeed(value[0] ?? 0.003)
                  }
                />
              </div>
              <Button
                variant="outline"
                onClick={() => setAutoRotate((prev) => !prev)}
              >
                {autoRotate
                  ? "Stop Preview Rotation"
                  : "Start Preview Rotation"}
              </Button>
            </CardContent>
          ) : null}

          {activeSection === "more" ? (
            <CardContent className="grid gap-2 px-0">
              <Label>Quality Mode</Label>
              <Select
                value={qualityMode}
                onValueChange={(value) =>
                  setQualityMode(value as "auto" | "performance" | "quality")
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select quality" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto</SelectItem>
                  <SelectItem value="performance">Performance</SelectItem>
                  <SelectItem value="quality">High Quality</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                onClick={() => setDebugVisible((prev) => !prev)}
              >
                {debugVisible ? "Hide Debug" : "Show Debug"}
              </Button>
            </CardContent>
          ) : null}

          {activeSection === "ai" ? (
            <CardContent className="grid gap-2 px-0">
              <Label htmlFor="ai-prompt">Prompt</Label>
              <Input
                id="ai-prompt"
                value={aiPrompt}
                onChange={(event) => setAiPrompt(event.target.value)}
                placeholder="Describe a mood (e.g. dark luxury, ocean blue)"
              />
              <Button
                variant="outline"
                onClick={() => {
                  const prompt = aiPrompt.toLowerCase();
                  if (prompt.includes("dark")) setBackgroundValue("#111827");
                  else if (prompt.includes("blue") || prompt.includes("ocean"))
                    setBackgroundValue("#dbeafe");
                  else if (prompt.includes("warm") || prompt.includes("gold"))
                    setBackgroundValue("#fef3c7");
                  else setBackgroundValue("#eef2f7");
                }}
              >
                Apply AI Theme
              </Button>
            </CardContent>
          ) : null}
        </Card>

        {isLoading ? (
          <Card className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-none border-0 bg-white/40">
            <CardContent className="px-0 text-sm font-semibold">
              Loading model...
            </CardContent>
          </Card>
        ) : null}

        {loadError ? (
          <Card className="absolute bottom-3 left-3 z-20 max-w-[360px] border-red-200 bg-white/95">
            <CardContent className="px-3 text-xs text-red-700">
              {loadError}
            </CardContent>
          </Card>
        ) : null}

        {debugVisible ? (
          <Card className="pointer-events-none absolute top-3 right-3 z-20 max-w-[420px] bg-slate-900/90 text-slate-100">
            <CardHeader className="px-3 pb-2">
              <CardTitle className="text-sm">
                Performance Debug (Shift + D)
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-0.5 px-3 text-xs">
              <div>UI FPS: {perfStats.uiFps}</div>
              <div>Engine FPS: {perfStats.engineFps}</div>
              <div>Device Tier: {deviceTier}</div>
              <div>Render DPR: {liveDprRef.current.toFixed(2)}</div>
              <div>
                Canvas CSS: {canvasRef.current?.clientWidth ?? 0}x
                {canvasRef.current?.clientHeight ?? 0}
              </div>
              <div>
                Canvas Buffer: {engineRef.current?.getRenderWidth() ?? 0}x
                {engineRef.current?.getRenderHeight() ?? 0}
              </div>
              <div>Meshes: {perfStats.meshCount}</div>
              <div>Materials: {perfStats.materialCount}</div>
              <div>Textures: {perfStats.textureCount}</div>
              <div>
                Heap MB:{" "}
                {perfStats.heapMb !== null
                  ? perfStats.heapMb.toFixed(1)
                  : "n/a"}
                {perfStats.heapLimitMb !== null
                  ? ` / ${perfStats.heapLimitMb.toFixed(0)}`
                  : ""}
              </div>
              <div>CPU Threads: {deviceInfo.threads ?? "n/a"}</div>
              <div>RAM (GB): {deviceInfo.ramGb ?? "n/a"}</div>
              <div>Network: {deviceInfo.network}</div>
              <div className="mt-1 truncate text-[11px] opacity-70">
                {deviceInfo.ua}
              </div>
            </CardContent>
          </Card>
        ) : null}
      </section>
    </main>
  );
}
