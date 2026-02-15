"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import "@babylonjs/loaders/glTF";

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

function isLikelyHelperMesh(name: string) {
  const lower = name.toLowerCase();
  return (
    lower.includes("label") ||
    lower.includes("print") ||
    lower.includes("decal") ||
    lower.includes("uv") ||
    lower.includes("guide") ||
    lower.includes("target") ||
    lower.includes("dieline")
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

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const cameraRef = useRef<ArcRotateCamera | null>(null);
  const rootRef = useRef<TransformNode | null>(null);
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const antialias = deviceTier === "high";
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

    const dprCapByTier: Record<typeof deviceTier, number> = {
      "ultra-low": 0.62,
      low: 0.74,
      mid: 0.92,
      high: 1.0,
    };
    const minDprByTier: Record<typeof deviceTier, number> = {
      "ultra-low": 0.42,
      low: 0.5,
      mid: 0.62,
      high: 0.7,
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
    applyDpr(Math.max(minDpr, maxDpr * 0.75));

    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.97, 0.98, 0.99, 1);
    scene.skipPointerMovePicking = true;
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

    const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.95;
    hemi.groundColor = new Color3(0.22, 0.24, 0.28);

    const keyLight = new DirectionalLight(
      "key",
      new Vector3(-0.6, -1, -0.4),
      scene,
    );
    keyLight.position = new Vector3(4, 7, 4);
    keyLight.intensity = 0.45;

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
  }, [deviceTier]);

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
    clearSceneModel();

    const slash = selectedModel.path.lastIndexOf("/");
    if (slash < 0) {
      setLoadError("Invalid model path.");
      setIsLoading(false);
      return;
    }

    const rootUrl = selectedModel.path.slice(0, slash + 1);
    const fileName = selectedModel.path.slice(slash + 1);

    SceneLoader.ImportMeshAsync("", rootUrl, fileName, scene)
      .then((result) => {
        if (scene.isDisposed || loadToken !== modelLoadTokenRef.current) {
          for (const mesh of result.meshes) {
            mesh.dispose(false, false);
          }
          for (const transformNode of result.transformNodes) {
            transformNode.dispose(false, true);
          }
          for (const skeleton of result.skeletons) {
            skeleton.dispose();
          }
          for (const animationGroup of result.animationGroups) {
            animationGroup.dispose();
          }
          for (const particleSystem of result.particleSystems) {
            particleSystem.dispose();
          }
          return;
        }

        for (const node of [...result.transformNodes, ...result.meshes]) {
          if (!node.parent) {
            node.parent = root;
          }
        }

        const simplifiedMaterialCache = new Map<string, StandardMaterial>();
        const visibleMeshes: Mesh[] = [];

        for (const abstractMesh of result.meshes) {
          if (!(abstractMesh instanceof Mesh)) continue;
          if (abstractMesh.getTotalVertices() === 0) continue;

          if (isLikelyHelperMesh(abstractMesh.name ?? "")) {
            abstractMesh.isVisible = false;
            abstractMesh.isPickable = false;
            continue;
          }

          const { color, alpha } = getSimpleMaterialBase(abstractMesh);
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

          abstractMesh.material = sharedMaterial;
          abstractMesh.isPickable = false;
          abstractMesh.receiveShadows = false;
          abstractMesh.alwaysSelectAsActiveMesh = true;
          visibleMeshes.push(abstractMesh);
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
        }

        root.computeWorldMatrix(true);
        for (const mesh of visibleMeshes) {
          mesh.computeWorldMatrix(true);
          mesh.freezeWorldMatrix();
        }
        scene.freezeMaterials();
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
  }, [clearSceneModel, selectedModel]);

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

  return (
    <main
      style={{
        minHeight: "100svh",
        background: "#eef2f7",
        color: "#0f172a",
      }}
    >
      <section style={{ position: "relative", minHeight: "100svh" }}>
        <canvas
          ref={canvasRef}
          style={{
            width: "100%",
            height: "100%",
            minHeight: "100svh",
            display: "block",
            touchAction: "none",
          }}
        />

        <aside
          style={{
            position: "absolute",
            top: 14,
            left: 14,
            width: "min(92vw, 360px)",
            padding: 12,
            borderRadius: 12,
            border: "1px solid rgba(15,23,42,0.12)",
            background: "rgba(255,255,255,0.92)",
            boxShadow: "0 8px 24px rgba(15,23,42,0.08)",
            backdropFilter: "blur(6px)",
            display: "grid",
            gap: 10,
          }}
        >
          <strong style={{ fontSize: 14, lineHeight: 1.2 }}>
            Jar 3D Viewer
          </strong>
          <select
            value={selectedCategory?.name ?? ""}
            onChange={(event) => setCategoryName(event.target.value)}
            style={{
              border: "1px solid rgba(15,23,42,0.2)",
              borderRadius: 8,
              padding: "8px 10px",
              background: "#fff",
              minWidth: 170,
              fontSize: 13,
            }}
          >
            {categories.map((category) => (
              <option key={category.name} value={category.name}>
                {category.displayName}
              </option>
            ))}
          </select>
          <select
            value={selectedModel?.path ?? ""}
            onChange={(event) => setSelectedPath(event.target.value)}
            style={{
              border: "1px solid rgba(15,23,42,0.2)",
              borderRadius: 8,
              padding: "8px 10px",
              background: "#fff",
              width: "100%",
              fontSize: 13,
            }}
          >
            {selectedCategory?.models.map((model) => (
              <option key={model.path} value={model.path}>
                {model.name}
              </option>
            ))}
          </select>
        </aside>

        {isLoading ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
              background: "rgba(255,255,255,0.35)",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            Loading model...
          </div>
        ) : null}

        {loadError ? (
          <div
            style={{
              position: "absolute",
              left: 12,
              bottom: 12,
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid rgba(220,38,38,0.25)",
              background: "rgba(255,255,255,0.95)",
              color: "#b91c1c",
              fontSize: 12,
              maxWidth: 360,
            }}
          >
            {loadError}
          </div>
        ) : null}

        {debugVisible ? (
          <div
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              padding: "10px 12px",
              borderRadius: 10,
              background: "rgba(10,12,16,0.86)",
              color: "#f8fafc",
              fontSize: 12,
              lineHeight: 1.45,
              pointerEvents: "none",
              maxWidth: 420,
              whiteSpace: "pre-wrap",
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 6 }}>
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
            <div
              style={{
                marginTop: 6,
                opacity: 0.72,
                fontSize: 11,
                maxWidth: 390,
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {deviceInfo.ua}
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}
