"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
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
  Hand,
  Layers,
  type LucideIcon,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Plus,
  Redo2,
  RotateCw,
  Search,
  Undo2,
  Video,
  Wallpaper,
  Wand2,
} from "lucide-react";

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
  const [pointerMode, setPointerMode] = useState<"select" | "hand">("select");
  const [autoRotate, setAutoRotate] = useState(false);
  const [autoRotateSpeed, setAutoRotateSpeed] = useState(0.003);
  const [aiPrompt, setAiPrompt] = useState("");
  const autoRotateRef = useRef(autoRotate);
  const autoRotateSpeedRef = useRef(autoRotateSpeed);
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
    camera.lowerBetaLimit = 0.1;
    camera.upperBetaLimit = Math.PI / 2.02;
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
      scene.dispose();
      engine.dispose();
      rootRef.current = null;
      cameraRef.current = null;
      sceneRef.current = null;
      engineRef.current = null;
    };
  }, [deviceTier, qualityMode]);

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
          ensureSimplifiedMaterial(abstractMesh);

          abstractMesh.isPickable = false;
          abstractMesh.receiveShadows = false;
          abstractMesh.alwaysSelectAsActiveMesh = true;
          visibleMeshes.push(abstractMesh);
        }

        if (process.env.NODE_ENV === "production") {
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
  }, [clearSceneModel, qualityMode, selectedModel]);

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
    { id: "background", label: "AI Background", icon: Wallpaper },
    { id: "videos", label: "Videos", icon: Video },
    { id: "more", label: "More", icon: MoreHorizontal },
    { id: "ai", label: "AI Design", icon: Bot },
  ];

  const mainSections = sectionItems.filter((item) => item.id !== "ai");
  const activeSectionItem =
    sectionItems.find((item) => item.id === activeSection) ?? sectionItems[0];
  const quickCategories = categories.slice(0, 6);
  const modelCards = filteredModels.slice(0, 24);

  return (
    <main className="relative min-h-svh overflow-hidden bg-[#d7d7d9] text-[#20232c]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full"
        style={{ touchAction: "none", background: backgroundValue }}
      />

      <div className="pointer-events-none absolute inset-0">
        <div className="pointer-events-auto absolute top-5 left-5 z-20 hidden w-[70px] flex-col gap-2 rounded-2xl border border-black/10 bg-white/95 p-2 shadow-sm backdrop-blur-sm md:flex">
          {mainSections.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={`grid h-[52px] place-items-center rounded-xl border text-[11px] transition ${
                  active
                    ? "border-[#8b5cf6] bg-[#8b5cf6]/12 text-[#7c3aed]"
                    : "border-transparent text-[#4b5563] hover:border-black/10 hover:bg-black/5"
                }`}
              >
                <Icon className="mb-0.5 h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setActiveSection("ai")}
          className={`pointer-events-auto absolute bottom-5 left-5 z-20 hidden h-[72px] w-[70px] place-items-center rounded-2xl border bg-white/95 text-xs shadow-sm transition md:grid ${
            activeSection === "ai"
              ? "border-[#8b5cf6] text-[#7c3aed]"
              : "border-black/10 text-[#4b5563] hover:border-black/20"
          }`}
        >
          <Bot className="h-4 w-4" />
          <span>AI Design</span>
        </button>

        <div className="pointer-events-auto absolute top-3 left-1/2 z-20 max-h-[70svh] w-[min(94vw,320px)] -translate-x-1/2 overflow-auto rounded-2xl border border-black/10 bg-white/95 p-3 shadow-sm backdrop-blur-sm md:top-5 md:left-[104px] md:max-h-[calc(100svh-40px)] md:w-[min(84vw,320px)] md:translate-x-0">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[20px] leading-none font-semibold">
              {activeSectionItem?.label ?? "Models"}
            </p>
            {activeSection === "models" ? (
              <span className="text-xs text-[#6b7280]">
                {categories.length} categories · {totalModelCount} models
              </span>
            ) : null}
          </div>

          {activeSection === "models" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 rounded-xl border border-black/10 bg-[#f5f5f7] p-1 text-sm">
                <button className="rounded-lg bg-[#7c3aed] py-1 text-white">
                  Library
                </button>
                <button className="rounded-lg py-1 text-[#4b5563]">My</button>
              </div>

              <div className="relative">
                <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" />
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Try 4+ words to describe..."
                  className="h-10 w-full rounded-xl border border-black/10 bg-white pr-3 pl-9 text-sm outline-none focus:border-[#8b5cf6]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {quickCategories.map((category) => (
                  <button
                    key={category.name}
                    onClick={() => setCategoryName(category.name)}
                    className={`rounded-full border px-2.5 py-1 text-xs transition ${
                      category.name === selectedCategory?.name
                        ? "border-[#8b5cf6] bg-[#ede9fe] text-[#7c3aed]"
                        : "border-black/10 text-[#4b5563] hover:border-black/20"
                    }`}
                  >
                    {category.displayName}
                  </button>
                ))}
              </div>

              <select
                value={selectedCategory?.name ?? ""}
                onChange={(event) => setCategoryName(event.target.value)}
                className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-[#8b5cf6]"
              >
                {categories.map((category) => (
                  <option key={category.name} value={category.name}>
                    {category.displayName}
                  </option>
                ))}
              </select>

              <div className="max-h-[52svh] overflow-auto pr-1">
                <div className="grid grid-cols-3 gap-2">
                  {modelCards.map((model) => {
                    const active = selectedModel?.path === model.path;
                    return (
                      <button
                        key={model.path}
                        onClick={() => setSelectedPath(model.path)}
                        className={`rounded-xl border p-1.5 text-left transition ${
                          active
                            ? "border-[#7c3aed] bg-[#f5f3ff]"
                            : "border-black/10 bg-white hover:border-black/20"
                        }`}
                      >
                        <div className="mb-1.5 grid h-16 place-items-center rounded-lg bg-gradient-to-br from-[#f1f5f9] to-[#e5e7eb]">
                          <Box className="h-4 w-4 text-[#6b7280]" />
                        </div>
                        <p className="line-clamp-2 text-[10px] leading-tight text-[#374151]">
                          {model.name}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {activeSection === "edit" ? (
            <div className="space-y-3">
              <div className="rounded-xl border-2 border-dashed border-[#a78bfa] bg-[#f5f3ff] p-5 text-center">
                <p className="mb-2 text-sm font-medium text-[#6d28d9]">
                  Upload images
                </p>
                <button className="rounded-xl bg-[#7c3aed] px-4 py-2 text-sm font-medium text-white">
                  Upload
                </button>
                <p className="mt-2 text-xs text-[#6d28d9]">1020 × 265 px</p>
              </div>
              <div className="grid gap-2">
                <button className="rounded-xl border border-black/10 bg-[#f7f7f8] p-3 text-left text-sm">
                  Custom material
                </button>
                <button className="rounded-xl border border-black/10 bg-[#f7f7f8] p-3 text-left text-sm">
                  Size
                </button>
                <button className="rounded-xl border border-black/10 bg-[#f7f7f8] p-3 text-left text-sm">
                  Find similar with AI
                </button>
              </div>
              <button
                onClick={() => setAutoRotate((prev) => !prev)}
                className={`w-full rounded-xl border px-3 py-2 text-sm ${
                  autoRotate
                    ? "border-[#7c3aed] bg-[#f5f3ff] text-[#6d28d9]"
                    : "border-black/10 bg-white text-[#374151]"
                }`}
              >
                {autoRotate ? "Auto Rotate On" : "Auto Rotate Off"}
              </button>
            </div>
          ) : null}

          {activeSection === "layout" ? (
            <div className="grid grid-cols-2 gap-2">
              {[
                { name: "Front", alpha: Math.PI / 2, beta: Math.PI / 3 },
                { name: "Back", alpha: -Math.PI / 2, beta: Math.PI / 3 },
                { name: "Left", alpha: Math.PI, beta: Math.PI / 3 },
                { name: "Right", alpha: 0, beta: Math.PI / 3 },
                { name: "Top", alpha: Math.PI / 2, beta: 0.4 },
                { name: "Iso", alpha: Math.PI / 4, beta: Math.PI / 3 },
              ].map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => applyCameraPreset(preset.alpha, preset.beta)}
                  className="rounded-xl border border-black/10 bg-[#f7f7f8] p-2.5 text-sm hover:border-black/20"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          ) : null}

          {activeSection === "background" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 rounded-xl border border-black/10 bg-[#f5f5f7] p-1 text-sm">
                <button className="rounded-lg bg-[#7c3aed] py-1 text-white">
                  Color
                </button>
                <button className="rounded-lg py-1 text-[#4b5563]">AI</button>
                <button className="rounded-lg py-1 text-[#4b5563]">
                  Image
                </button>
              </div>
              <div className="grid grid-cols-8 gap-2">
                {[
                  "#d7d7d9",
                  "#f8fafc",
                  "#dbeafe",
                  "#c7d2fe",
                  "#fde68a",
                  "#fbcfe8",
                  "#111827",
                  "#d1fae5",
                ].map((color) => (
                  <button
                    key={color}
                    onClick={() => setBackgroundValue(color)}
                    className="h-7 w-7 rounded-full border border-black/10"
                    style={{ background: color }}
                  />
                ))}
              </div>
              <input
                type="color"
                value={backgroundValue}
                onChange={(event) => setBackgroundValue(event.target.value)}
                className="h-10 w-full rounded-xl border border-black/10 bg-white p-1"
              />
            </div>
          ) : null}

          {activeSection === "videos" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 rounded-xl border border-black/10 bg-[#f5f5f7] p-1 text-sm">
                <button className="rounded-lg bg-[#7c3aed] py-1 text-white">
                  Basic
                </button>
                <button className="rounded-lg py-1 text-[#4b5563]">
                  Advanced
                </button>
              </div>
              <div className="space-y-2">
                <label className="text-sm text-[#4b5563]">Rotation speed</label>
                <input
                  type="range"
                  min={0.001}
                  max={0.02}
                  step={0.001}
                  value={autoRotateSpeed}
                  onChange={(event) =>
                    setAutoRotateSpeed(Number(event.target.value))
                  }
                  className="w-full"
                />
              </div>
              <button
                onClick={() => setAutoRotate((prev) => !prev)}
                className="w-full rounded-xl border border-black/10 bg-[#f7f7f8] px-3 py-2 text-sm"
              >
                {autoRotate
                  ? "Stop rotation preview"
                  : "Start rotation preview"}
              </button>
            </div>
          ) : null}

          {activeSection === "more" ? (
            <div className="space-y-3">
              <select
                value={qualityMode}
                onChange={(event) =>
                  setQualityMode(
                    event.target.value as "auto" | "performance" | "quality",
                  )
                }
                className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm"
              >
                <option value="auto">Auto Quality</option>
                <option value="performance">Performance</option>
                <option value="quality">High Quality</option>
              </select>
              <button
                onClick={() => setDebugVisible((prev) => !prev)}
                className="w-full rounded-xl border border-black/10 bg-[#f7f7f8] px-3 py-2 text-sm"
              >
                {debugVisible ? "Hide debug" : "Show debug"}
              </button>
            </div>
          ) : null}

          {activeSection === "ai" ? (
            <div className="space-y-3">
              <input
                value={aiPrompt}
                onChange={(event) => setAiPrompt(event.target.value)}
                placeholder="Describe background mood"
                className="h-10 w-full rounded-xl border border-black/10 px-3 text-sm outline-none focus:border-[#8b5cf6]"
              />
              <button
                onClick={() => {
                  const prompt = aiPrompt.toLowerCase();
                  if (prompt.includes("dark")) setBackgroundValue("#111827");
                  else if (prompt.includes("blue"))
                    setBackgroundValue("#dbeafe");
                  else if (prompt.includes("warm"))
                    setBackgroundValue("#fef3c7");
                  else setBackgroundValue("#d7d7d9");
                }}
                className="w-full rounded-xl bg-gradient-to-r from-[#bef264] to-[#6ee7b7] px-3 py-2 text-sm font-semibold"
              >
                Create AI Background
              </button>
            </div>
          ) : null}
        </div>

        <div className="pointer-events-auto absolute top-4 right-4 z-20 flex w-12 flex-col gap-1 rounded-xl border border-black/10 bg-white/95 p-1 shadow-sm md:top-20 md:right-5">
          <button
            onClick={() => setPointerMode("select")}
            className={`grid h-9 place-items-center rounded-lg ${
              pointerMode === "select"
                ? "bg-[#f5f3ff] text-[#7c3aed]"
                : "text-[#4b5563] hover:bg-black/5"
            }`}
          >
            <MousePointer2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setPointerMode("hand")}
            className={`grid h-9 place-items-center rounded-lg ${
              pointerMode === "hand"
                ? "bg-[#f5f3ff] text-[#7c3aed]"
                : "text-[#4b5563] hover:bg-black/5"
            }`}
          >
            <Hand className="h-4 w-4" />
          </button>
          <button
            onClick={undoCamera}
            className="grid h-9 place-items-center rounded-lg text-[#4b5563] hover:bg-black/5"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={redoCamera}
            className="grid h-9 place-items-center rounded-lg text-[#4b5563] hover:bg-black/5"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 md:bottom-5">
          <div className="flex items-center gap-1 rounded-xl border border-black/10 bg-white/95 p-1 shadow-sm">
            <button
              onClick={() => zoomCamera("out")}
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/5"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              onClick={() => zoomCamera("in")}
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/5"
            >
              <Plus className="h-4 w-4" />
            </button>
            <span className="mx-1 h-5 w-px bg-black/10" />
            <button
              onClick={resetView}
              className="grid h-9 w-9 place-items-center rounded-lg text-[#374151] hover:bg-black/5"
              title="Reset view"
            >
              <Box className="h-4 w-4" />
            </button>
            <button
              onClick={() => setAutoRotate((prev) => !prev)}
              className={`grid h-9 w-9 place-items-center rounded-lg ${
                autoRotate
                  ? "bg-[#7c3aed] text-white"
                  : "text-[#374151] hover:bg-black/5"
              }`}
              title="Auto rotate"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          <div className="rounded-xl border border-black/10 bg-white/95 px-4 py-2 text-sm shadow-sm">
            Watermark free
          </div>
        </div>

        <div className="pointer-events-auto absolute right-3 bottom-20 left-3 z-20 flex gap-1 overflow-auto rounded-xl border border-black/10 bg-white/95 p-1 shadow-sm md:hidden">
          {sectionItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={`mobile-${item.id}`}
                onClick={() => setActiveSection(item.id)}
                className={`flex min-w-16 flex-col items-center rounded-lg px-2 py-1 text-[10px] ${
                  active
                    ? "bg-[#f5f3ff] text-[#7c3aed]"
                    : "text-[#4b5563] hover:bg-black/5"
                }`}
              >
                <Icon className="mb-0.5 h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <div className="absolute inset-0 z-30 grid place-items-center bg-white/32">
            <div className="rounded-xl border border-black/10 bg-white/92 px-4 py-2 text-sm font-semibold">
              Loading model...
            </div>
          </div>
        ) : null}

        {loadError ? (
          <div className="absolute bottom-5 left-5 z-30 rounded-xl border border-red-200 bg-white/95 px-3 py-2 text-xs text-red-700 shadow-sm">
            {loadError}
          </div>
        ) : null}

        {debugVisible ? (
          <div className="absolute top-5 right-20 z-30 max-w-[420px] rounded-xl bg-[#0f1116]/90 px-3 py-2 text-xs text-slate-100 shadow-lg">
            <div className="mb-1 font-semibold">
              Performance Debug (Shift + D)
            </div>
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
              {perfStats.heapMb !== null ? perfStats.heapMb.toFixed(1) : "n/a"}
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
          </div>
        ) : null}
      </div>
    </main>
  );
}
