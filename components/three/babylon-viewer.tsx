"use client";

/**
 * BabylonScene – Replaces the old Three.js / R3F <Scene> component.
 *
 * Renders a full Babylon.js viewer: engine, scene, camera, lights,
 * environment, GLTF model loading, orbit controls, animations,
 * texture (label) application, cap handling, and layer interaction.
 *
 * Everything that was previously split across scene.tsx, model.tsx,
 * camera-helpers.tsx, theme-background.tsx, animation-controller.tsx,
 * and layer-3d-controls.tsx is consolidated here for clarity
 * (the R3F reconciler forced splitting across JSX children; with
 * imperative Babylon we keep a single component for fewer re-renders).
 */
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import type {
  CameraPose,
  CameraViewAction,
  CustomizationState,
  DesignLayer,
  MeshInfo,
  TargetFoundData,
  UvBounds,
  Vec3,
} from "@/types/customizer";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
// BoundingInfo used via .getBoundingInfo() — no direct import needed
/* ------------------------------------------------------------------ */
/*  Babylon.js imports                                                 */
/* ------------------------------------------------------------------ */
import { Engine } from "@babylonjs/core/Engines/engine";
import { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents";
import "@babylonjs/core/Helpers/sceneHelpers";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader";
import { CubeTexture } from "@babylonjs/core/Materials/Textures/cubeTexture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector2, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
// edgesRenderer import removed — not needed
import { Scene } from "@babylonjs/core/scene";
import "@babylonjs/loaders/glTF";

import type { AnimationType } from "@/components/animation-controller";
import type { BackgroundSettings } from "@/components/mockup-layout";

import { CAMERA_VIEW_PRESETS, MODEL_PRESETS } from "@/lib/constants";
import { cachedDeviceProfile } from "@/lib/device-profile";
import {
  DEFAULT_LABEL_FINISH_MATERIAL,
  STICKER_MATERIAL_PRESETS,
  getLabelFinishMaterialProps,
} from "@/lib/label-finish";

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */
export interface BabylonViewerProps {
  modelUrl: string;
  printAreaMeshName?: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas?: HTMLCanvasElement | null;
  disableCap?: boolean;
  onCapPresenceChange?: (hasCap: boolean) => void;
  onCapTargetFound?: (data: {
    uvBounds?: UvBounds;
    size?: Vec3;
    center?: Vec3;
    modelUrl?: string;
    meshId?: string;
    meshName?: string;
    meshColor?: string;
  }) => void;
  onTargetFound?: (data: TargetFoundData) => void;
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
  onLayerRotate?: (id: string) => void;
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
  backgroundSettings: BackgroundSettings;
  className?: string;
  /** Shadows toggle */
  enableShadows?: boolean;
  /** Device tier for adaptive quality */
  deviceTier?: "ultra-low" | "low" | "mid" | "high";
  /** DPR override */
  dpr?: number;
  /** Preserve drawing buffer for screenshots */
  preserveDrawingBuffer?: boolean;
  /** Data attribute for viewer role */
  viewerRole?: "main" | "pip";
  /** Callback when the canvas DOM element is available */
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  /** Callback on error */
  onError?: (error: Error) => void;
  /** Callback on retry */
  onRetry?: () => void;
}

export interface BabylonViewerHandle {
  getCanvas: () => HTMLCanvasElement | null;
  getEngine: () => Engine | null;
  getScene: () => Scene | null;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
function toVec3(v: Vector3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function isCapMeshName(name?: string): boolean {
  const n = (name ?? "").toLowerCase().trim();
  return (
    n === "circle001" ||
    n === "circle.001" ||
    n === "circle 001" ||
    n.includes("cap") ||
    n.includes("top")
  );
}

function getMeshColorHex(mesh: AbstractMesh): string | undefined {
  const mat = mesh.material;
  if (!mat) return undefined;
  if (mat instanceof PBRMaterial) {
    const c = mat.albedoColor;
    return c ? c.toHexString() : undefined;
  }
  if (mat instanceof StandardMaterial) {
    const c = mat.diffuseColor;
    return c ? c.toHexString() : undefined;
  }
  return undefined;
}

function isPbrMaterialDisposed(mat: PBRMaterial | null | undefined): boolean {
  if (!mat) return true;
  const candidate = mat as unknown as {
    isDisposed?: boolean | (() => boolean);
  };
  if (typeof candidate.isDisposed === "function") {
    return candidate.isDisposed();
  }
  return Boolean(candidate.isDisposed);
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
export const BabylonViewer = memo(
  forwardRef<BabylonViewerHandle, BabylonViewerProps>(
    function BabylonViewer(props, ref) {
      const canvasRef = useRef<HTMLCanvasElement>(null);
      const engineRef = useRef<Engine | null>(null);
      const sceneRef = useRef<Scene | null>(null);
      const cameraRef = useRef<ArcRotateCamera | null>(null);
      const rootNodeRef = useRef<TransformNode | null>(null);
      const loadedMeshesRef = useRef<AbstractMesh[]>([]);
      const animFrameRef = useRef(0);
      const prevModelUrlRef = useRef<string>("");
      const shellMeshRef = useRef<Mesh | null>(null);
      const capShellMeshRef = useRef<Mesh | null>(null);
      const labelTextureRef = useRef<DynamicTexture | null>(null);
      const capTextureRef = useRef<DynamicTexture | null>(null);
      const shellMaterialRef = useRef<PBRMaterial | null>(null);
      const capShellMaterialRef = useRef<PBRMaterial | null>(null);
      const shadowGenRef = useRef<ShadowGenerator | null>(null);

      // Keep latest props in refs to avoid re-creating the scene
      const propsRef = useRef(props);
      propsRef.current = props;

      useImperativeHandle(
        ref,
        () => ({
          getCanvas: () => canvasRef.current,
          getEngine: () => engineRef.current,
          getScene: () => sceneRef.current,
        }),
        [],
      );

      /* ============================================================== */
      /*  ENGINE + SCENE SETUP (runs once)                               */
      /* ============================================================== */
      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const p = propsRef.current;

        // ---- Engine ----
        const engine = new Engine(canvas, p.deviceTier !== "ultra-low", {
          preserveDrawingBuffer: p.preserveDrawingBuffer ?? false,
          powerPreference:
            p.deviceTier === "ultra-low" || p.deviceTier === "low"
              ? "low-power"
              : "high-performance",
          stencil: false,
          disableWebGL2Support: false,
          failIfMajorPerformanceCaveat: false,
          adaptToDeviceRatio: true,
        });
        if (p.dpr) {
          const maxDprByTier =
            p.deviceTier === "ultra-low"
              ? 0.65
              : p.deviceTier === "low"
                ? 0.9
                : p.deviceTier === "mid"
                  ? 1.1
                  : 1.25;
          const maxRoleDpr = p.viewerRole === "pip" ? 0.9 : maxDprByTier;
          const safeDpr = Math.max(0.45, Math.min(p.dpr, maxRoleDpr));
          engine.setHardwareScalingLevel(1 / safeDpr);
        }
        engineRef.current = engine;

        if (p.viewerRole) {
          canvas.dataset.viewerRole = p.viewerRole;
        }
        p.onCanvasReady?.(canvas);

        // ---- Scene ----
        const scene = new Scene(engine);
        scene.clearColor = new Color4(0, 0, 0, 0);
        scene.ambientColor = new Color3(0.2, 0.2, 0.2);
        // Performance flags
        scene.autoClear = true;
        scene.autoClearDepthAndStencil = true;
        scene.blockMaterialDirtyMechanism = false;
        scene.skipPointerMovePicking = true;
        sceneRef.current = scene;

        // ---- Camera ----
        const preset =
          MODEL_PRESETS[p.currentCategory] || MODEL_PRESETS.default;
        const camPos = preset.cameraPos || [3, 2, 5];
        const camera = new ArcRotateCamera(
          "camera",
          Math.atan2(camPos[0], camPos[2]),
          Math.acos(
            camPos[1] /
              Math.sqrt(camPos[0] ** 2 + camPos[1] ** 2 + camPos[2] ** 2),
          ),
          Math.sqrt(camPos[0] ** 2 + camPos[1] ** 2 + camPos[2] ** 2),
          Vector3.Zero(),
          scene,
        );
        camera.minZ = 0.001;
        camera.fov = (40 * Math.PI) / 180;
        camera.lowerRadiusLimit = 0.01;
        camera.upperRadiusLimit = 500;
        camera.panningSensibility = p.activeTool === "hand" ? 50 : 0;
        camera.wheelPrecision = 50;
        camera.pinchPrecision = 50;
        camera.useAutoRotationBehavior = false;
        camera.attachControl(canvas, true);
        cameraRef.current = camera;

        // ---- Lights ----
        const hemiLight = new HemisphericLight(
          "hemi",
          new Vector3(0, 1, 0),
          scene,
        );
        hemiLight.intensity = 0.4;
        hemiLight.groundColor = new Color3(0.83, 0.86, 0.89);

        const dirLight = new DirectionalLight(
          "dir",
          new Vector3(-3.5, -5.2, -5),
          scene,
        );
        dirLight.intensity = 0.72;
        dirLight.position = new Vector3(3.5, 5.2, 5);

        // Shadows
        if (p.enableShadows && p.deviceTier !== "ultra-low") {
          const shadowGen = new ShadowGenerator(
            p.deviceTier === "high" ? 1024 : 256,
            dirLight,
          );
          shadowGen.useBlurExponentialShadowMap = p.deviceTier === "high";
          shadowGen.blurKernel = 32;
          shadowGenRef.current = shadowGen;
        }

        // Fill light
        if (cachedDeviceProfile.maxLights >= 4) {
          const fillLight = new DirectionalLight(
            "fill",
            new Vector3(4, -2, 3),
            scene,
          );
          fillLight.intensity = 0.16;
          fillLight.diffuse = new Color3(0.81, 0.89, 1);
        }

        // Environment
        if (
          !cachedDeviceProfile.disableEnvironmentMap &&
          p.renderQuality !== "preview"
        ) {
          scene.createDefaultEnvironment({
            createGround: false,
            createSkybox: false,
            environmentTexture: CubeTexture.CreateFromPrefilteredData(
              "https://assets.babylonjs.com/environments/environmentSpecular.env",
              scene,
            ),
          });
        }

        // Root transform node for the model
        const rootNode = new TransformNode("modelRoot", scene);
        rootNodeRef.current = rootNode;

        // ---- Render loop ----
        const targetFps =
          p.viewerRole === "pip"
            ? 24
            : p.deviceTier === "ultra-low"
              ? 24
              : p.deviceTier === "low"
                ? 30
                : 60;
        const frameBudgetMs = 1000 / targetFps;
        let lastRenderTime = 0;

        engine.runRenderLoop(() => {
          if (scene && !scene.isDisposed) {
            const now = performance.now();
            if (now - lastRenderTime < frameBudgetMs) return;
            if (document.hidden) return;
            lastRenderTime = now;
            scene.render();
          }
        });

        // ---- Resize ----
        const handleResize = () => engine.resize();
        window.addEventListener("resize", handleResize);
        const observer = new ResizeObserver(() => engine.resize());
        const parent = canvas.parentElement;
        if (parent) observer.observe(parent);

        // ---- Context loss ----
        canvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          console.warn("[BabylonJS] WebGL context lost");
        });
        canvas.addEventListener("webglcontextrestored", () => {
          console.log("[BabylonJS] WebGL context restored");
        });

        return () => {
          window.removeEventListener("resize", handleResize);
          observer.disconnect();
          engine.stopRenderLoop();
          scene.dispose();
          engine.dispose();
          engineRef.current = null;
          sceneRef.current = null;
          cameraRef.current = null;
          rootNodeRef.current = null;
          shellMeshRef.current = null;
          capShellMeshRef.current = null;
          labelTextureRef.current = null;
          capTextureRef.current = null;
          if (shellMaterialRef.current) {
            shellMaterialRef.current.dispose();
            shellMaterialRef.current = null;
          }
          if (capShellMaterialRef.current) {
            capShellMaterialRef.current.dispose();
            capShellMaterialRef.current = null;
          }
          shadowGenRef.current = null;
          loadedMeshesRef.current = [];
        };
      }, []); // eslint-disable-line react-hooks/exhaustive-deps

      /* ============================================================== */
      /*  MODEL LOADING                                                  */
      /* ============================================================== */
      useEffect(() => {
        const scene = sceneRef.current;
        const rootNode = rootNodeRef.current;
        if (!scene || scene.isDisposed || !rootNode || !props.modelUrl) return;

        // Skip if same model already loaded
        if (prevModelUrlRef.current === props.modelUrl) return;
        prevModelUrlRef.current = props.modelUrl;

        // ── Thorough cleanup ───────────────────────────────────────────
        // Clear overlay refs
        shellMeshRef.current = null;
        capShellMeshRef.current = null;
        if (labelTextureRef.current) {
          labelTextureRef.current.dispose();
          labelTextureRef.current = null;
        }
        if (capTextureRef.current) {
          capTextureRef.current.dispose();
          capTextureRef.current = null;
        }
        if (shellMaterialRef.current) {
          shellMaterialRef.current.dispose();
          shellMaterialRef.current = null;
        }
        if (capShellMaterialRef.current) {
          capShellMaterialRef.current.dispose();
          capShellMaterialRef.current = null;
        }

        // Nuclear cleanup: dispose ALL meshes in the scene.
        // This catches the GLTF __root__ TransformNode and any orphans
        // that aren't children of rootNode.
        for (const m of [...scene.meshes]) {
          if (!m.isDisposed()) m.dispose(false, true);
        }
        // Also dispose all transform nodes except our rootNode
        for (const tn of [...scene.transformNodes]) {
          if (tn !== rootNode && !tn.isDisposed()) tn.dispose(false, true);
        }
        loadedMeshesRef.current = [];

        // Reset rootNode transform
        rootNode.position = Vector3.Zero();
        rootNode.scaling = Vector3.One();
        rootNode.rotation = Vector3.Zero();

        // ── Load new model ─────────────────────────────────────────────
        const lastSlash = props.modelUrl.lastIndexOf("/");
        const rootUrl = props.modelUrl.substring(0, lastSlash + 1);
        const fileName = props.modelUrl.substring(lastSlash + 1);

        let cancelled = false;

        SceneLoader.ImportMeshAsync("", rootUrl, fileName, scene)
          .then((result) => {
            if (cancelled || scene.isDisposed) return;

            const allMeshes = result.meshes;

            // ── Parent ALL top-level nodes to rootNode ─────────────────
            // The GLTF loader creates a __root__ TransformNode that holds
            // all child meshes.  It appears in result.transformNodes, NOT
            // result.meshes.  We must parent it (and any other orphan
            // nodes) to rootNode so our scaling/centering takes effect
            // and cleanup can find them later.
            const allNodes: Array<AbstractMesh | TransformNode> = [
              ...allMeshes,
              ...(result.transformNodes ?? []),
            ];
            allNodes.forEach((n) => {
              if (!n.parent) n.parent = rootNode;
            });

            // Keep track of all loaded meshes for later disposal
            loadedMeshesRef.current = allMeshes;

            // ── Force native display ─────────────────────────────────
            // Disable wireframe mode and edge rendering on all meshes
            // so models display exactly as they were made.
            allMeshes.forEach((m) => {
              if (m.material) {
                (m.material as unknown as { wireframe: boolean }).wireframe =
                  false;
              }
              // Disable any edges rendering that may have been enabled
              try {
                m.disableEdgesRendering();
              } catch {
                /* no-op */
              }
            });

            // ── Compute world-space bounding box ───────────────────────
            rootNode.computeWorldMatrix(true);
            allMeshes.forEach((m) => m.computeWorldMatrix(true));

            let min = new Vector3(Infinity, Infinity, Infinity);
            let max = new Vector3(-Infinity, -Infinity, -Infinity);
            let hasValidBounds = false;

            allMeshes.forEach((m) => {
              if (!(m instanceof Mesh)) return;
              if (!m.getTotalVertices || m.getTotalVertices() === 0) return;
              m.refreshBoundingInfo({
                applySkeleton: false,
                applyMorph: false,
              });
              const bi = m.getBoundingInfo();
              if (!bi) return;
              min = Vector3.Minimize(min, bi.boundingBox.minimumWorld);
              max = Vector3.Maximize(max, bi.boundingBox.maximumWorld);
              hasValidBounds = true;
            });

            if (!hasValidBounds) {
              min = new Vector3(-1, -1, -1);
              max = new Vector3(1, 1, 1);
            }

            const originalSize = max.subtract(min);
            const center = min.add(max).scale(0.5);

            // Center model at world origin; keep native scale to avoid
            // precision and framing artifacts from double-normalization.
            rootNode.scaling = Vector3.One();
            rootNode.position = center.scale(-1);

            // Recompute world matrices and bounds after centering
            rootNode.computeWorldMatrix(true);
            allMeshes.forEach((m) => m.computeWorldMatrix(true));

            let centeredMin = new Vector3(Infinity, Infinity, Infinity);
            let centeredMax = new Vector3(-Infinity, -Infinity, -Infinity);
            let hasCenteredBounds = false;

            allMeshes.forEach((m) => {
              if (!(m instanceof Mesh)) return;
              if (!m.getTotalVertices || m.getTotalVertices() === 0) return;
              const bi = m.getBoundingInfo();
              if (!bi) return;
              centeredMin = Vector3.Minimize(
                centeredMin,
                bi.boundingBox.minimumWorld,
              );
              centeredMax = Vector3.Maximize(
                centeredMax,
                bi.boundingBox.maximumWorld,
              );
              hasCenteredBounds = true;
            });

            if (!hasCenteredBounds) {
              centeredMin = new Vector3(-1, -1, -1);
              centeredMax = new Vector3(1, 1, 1);
            }

            const centeredSize = centeredMax.subtract(centeredMin);

            // ── Collect mesh info, detect cap & target ─────────────────
            const meshInfos: MeshInfo[] = [];
            let meshCounter = 1;
            let targetMesh = null as AbstractMesh | null;
            let capMesh = null as AbstractMesh | null;
            let maxVolume = 0;

            allMeshes.forEach((mesh) => {
              if (!(mesh instanceof Mesh)) return;
              if (!mesh.getTotalVertices || mesh.getTotalVertices() === 0)
                return;

              const name = mesh.name?.trim() || `Mesh ${meshCounter}`;
              meshInfos.push({ id: mesh.uniqueId.toString(), name });
              meshCounter++;

              // Cap detection
              if (isCapMeshName(mesh.name)) {
                if (props.disableCap) mesh.isVisible = false;
                if (!capMesh) capMesh = mesh;
                return;
              }

              // Target mesh detection (for label area)
              const bi = mesh.getBoundingInfo();
              if (bi) {
                const sz = bi.boundingBox.maximumWorld.subtract(
                  bi.boundingBox.minimumWorld,
                );
                const vol = Math.abs(sz.x * sz.y * sz.z);
                const meshName = mesh.name?.toLowerCase() ?? "";

                if (
                  props.printAreaMeshName &&
                  meshName === props.printAreaMeshName.toLowerCase()
                ) {
                  targetMesh = mesh;
                  return;
                }

                if (
                  meshName === "plane001" ||
                  meshName.includes("plane") ||
                  meshName.includes("cylinder")
                ) {
                  if (!targetMesh) targetMesh = mesh;
                }

                if (vol > maxVolume) {
                  maxVolume = vol;
                  if (!targetMesh) targetMesh = mesh;
                }
              }

              // Shadow
              if (shadowGenRef.current) {
                shadowGenRef.current.addShadowCaster(mesh);
              }
              mesh.receiveShadows = true;
            });

            // ── Notify parent ──────────────────────────────────────────
            propsRef.current.onMeshesReady?.(meshInfos);
            propsRef.current.onCapPresenceChange?.(
              props.disableCap ? false : Boolean(capMesh),
            );

            if (capMesh && !props.disableCap) {
              const capBi = (capMesh as Mesh).getBoundingInfo();
              const capSize = capBi
                ? capBi.boundingBox.maximumWorld.subtract(
                    capBi.boundingBox.minimumWorld,
                  )
                : undefined;
              const capCenter = capBi
                ? capBi.boundingBox.minimumWorld
                    .add(capBi.boundingBox.maximumWorld)
                    .scale(0.5)
                : undefined;
              propsRef.current.onCapTargetFound?.({
                size: capSize ? toVec3(capSize) : undefined,
                center: capCenter ? toVec3(capCenter) : undefined,
                modelUrl: props.modelUrl,
                meshId: capMesh.uniqueId.toString(),
                meshName: capMesh.name,
                meshColor: getMeshColorHex(capMesh),
              });
            }

            if (targetMesh) {
              const tBi = (targetMesh as Mesh).getBoundingInfo();
              const tSize = tBi
                ? tBi.boundingBox.maximumWorld.subtract(
                    tBi.boundingBox.minimumWorld,
                  )
                : new Vector3(1, 1, 1);
              const tCenter = tBi
                ? tBi.boundingBox.minimumWorld
                    .add(tBi.boundingBox.maximumWorld)
                    .scale(0.5)
                : Vector3.Zero();

              propsRef.current.onTargetFound?.({
                center: toVec3(tCenter),
                size: toVec3(tSize),
                modelSize: toVec3(originalSize),
                modelUrl: props.modelUrl,
                meshId: (targetMesh as Mesh).uniqueId.toString(),
                meshName: targetMesh.name,
                meshColor: getMeshColorHex(targetMesh),
              });
            }

            // ── Auto-frame camera ──────────────────────────────────────
            // Fit the camera so the model fills the viewport. All limits
            // are relative to the actual model size — no hard-coded
            // minimum distances that break small models.
            const camera = cameraRef.current;
            if (camera) {
              camera.setTarget(Vector3.Zero());
              const halfX = Math.max(centeredSize.x * 0.5, 0.0001);
              const halfY = Math.max(centeredSize.y * 0.5, 0.0001);
              const halfZ = Math.max(centeredSize.z * 0.5, 0.0001);
              const engine = engineRef.current;
              const renderWidth = Math.max(engine?.getRenderWidth() ?? 1, 1);
              const renderHeight = Math.max(engine?.getRenderHeight() ?? 1, 1);
              const fovY = Math.max(camera.fov, 0.01);
              const aspect = renderWidth / renderHeight;
              const fovX = 2 * Math.atan(Math.tan(fovY * 0.5) * aspect);
              const distanceForHeight =
                halfY / Math.max(Math.tan(fovY * 0.5), 0.0001);
              const distanceForWidth =
                halfX / Math.max(Math.tan(fovX * 0.5), 0.0001);
              const depthSafety = halfZ;
              // Tighter padding = model fills more of the viewport
              const fitPadding = props.viewerRole === "pip" ? 1.0 : 0.92;

              const fittedRadius =
                Math.max(distanceForHeight, distanceForWidth, depthSafety) *
                fitPadding;

              // Scale everything relative to model — no hard minimums
              const modelExtent = Math.max(halfX, halfY, halfZ, 0.001);
              camera.radius = fittedRadius;
              camera.minZ = modelExtent * 0.001;
              camera.lowerRadiusLimit = fittedRadius * 0.3;
              camera.upperRadiusLimit = fittedRadius * 5;
              // Ensure nice default angle
              camera.alpha = Math.PI / 4;
              camera.beta = Math.PI / 3;
            }

            // ── Apply initial customization ────────────────────────────
            applyCustomization(
              allMeshes,
              propsRef.current.customization,
              propsRef.current.meshColorOverrides,
              propsRef.current.globalMaterialOverride,
            );

            if (targetMesh && propsRef.current.textureCanvas) {
              applyLabelTexture(
                targetMesh as Mesh,
                propsRef.current.textureCanvas,
                scene,
              );
            }

            if (
              capMesh &&
              !props.disableCap &&
              propsRef.current.capTextureCanvas
            ) {
              applyCapTexture(
                capMesh as Mesh,
                propsRef.current.capTextureCanvas,
                scene,
              );
            }
          })
          .catch((error) => {
            if (cancelled) return;
            console.error("[BabylonViewer] Model load failed:", error);
            propsRef.current.onError?.(
              error instanceof Error ? error : new Error(String(error)),
            );
          });

        return () => {
          cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [props.modelUrl]);

      /* ============================================================== */
      /*  APPLY CUSTOMIZATION (color, roughness, metalness)              */
      /* ============================================================== */
      const applyCustomization = useCallback(
        (
          meshes: AbstractMesh[],
          customization: CustomizationState,
          meshColorOverrides: Record<string, string>,
          globalOverride: boolean,
        ) => {
          meshes.forEach((mesh) => {
            if (!(mesh instanceof Mesh)) return;
            const mat = mesh.material;
            if (!mat) return;

            const id = mesh.uniqueId.toString();
            const overrideColor = meshColorOverrides[id];

            if (mat instanceof PBRMaterial) {
              if (overrideColor) {
                mat.albedoColor = Color3.FromHexString(overrideColor);
                mat.roughness = customization.roughness;
                mat.metallic = customization.metalness;
              } else if (globalOverride) {
                mat.albedoColor = Color3.FromHexString(customization.color);
                mat.roughness = customization.roughness;
                mat.metallic = customization.metalness;
              }
            } else if (mat instanceof StandardMaterial) {
              if (overrideColor) {
                mat.diffuseColor = Color3.FromHexString(overrideColor);
              } else if (globalOverride) {
                mat.diffuseColor = Color3.FromHexString(customization.color);
              }
            }
          });
        },
        [],
      );

      // React to customization changes
      useEffect(() => {
        if (loadedMeshesRef.current.length === 0) return;
        applyCustomization(
          loadedMeshesRef.current,
          props.customization,
          props.meshColorOverrides,
          props.globalMaterialOverride,
        );
      }, [
        props.customization,
        props.meshColorOverrides,
        props.globalMaterialOverride,
        applyCustomization,
      ]);

      /* ============================================================== */
      /*  LABEL TEXTURE APPLICATION                                      */
      /* ============================================================== */
      const applyLabelTexture = useCallback(
        (targetMesh: Mesh, canvas: HTMLCanvasElement, scene: Scene) => {
          // Create or update dynamic texture from the canvas
          if (labelTextureRef.current) {
            labelTextureRef.current.dispose();
          }

          const tex = new DynamicTexture(
            "labelTexture",
            { width: canvas.width, height: canvas.height },
            scene,
            false,
          );
          const texCtx = tex.getContext();
          texCtx.drawImage(canvas, 0, 0);
          tex.update(false);
          labelTextureRef.current = tex;

          // Create a clone material for the shell
          let shell = shellMeshRef.current;
          if (!shell) {
            shell = targetMesh.clone(
              "DecalShell",
              targetMesh.parent,
              true,
            ) as Mesh;
            if (shell) {
              shell.scaling = new Vector3(1.001, 1.001, 1.001);
              shell.renderingGroupId = 1;
              shellMeshRef.current = shell;
            }
          }

          if (shell) {
            let shellMat = shellMaterialRef.current;
            if (isPbrMaterialDisposed(shellMat)) {
              shellMat = new PBRMaterial("shellMat", scene);
              shellMat.useAlphaFromAlbedoTexture = true;
              shellMat.transparencyMode = PBRMaterial.MATERIAL_ALPHABLEND;
              shellMat.roughness = DEFAULT_LABEL_FINISH_MATERIAL.roughness;
              shellMat.metallic = DEFAULT_LABEL_FINISH_MATERIAL.metalness;
              shellMat.clearCoat.isEnabled = true;
              shellMat.clearCoat.intensity =
                DEFAULT_LABEL_FINISH_MATERIAL.clearcoat;
              shellMat.clearCoat.roughness =
                DEFAULT_LABEL_FINISH_MATERIAL.clearcoatRoughness;
              shellMat.backFaceCulling = false;
              shellMat.zOffset = -1;
              shellMaterialRef.current = shellMat;
            }

            shellMat.albedoTexture = tex;
            shellMat.albedoTexture.hasAlpha = true;
            shell.material = shellMat;
          }
        },
        [],
      );

      // React to texture canvas changes
      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene || !props.textureCanvas) return;

        // Find target mesh
        const meshes = loadedMeshesRef.current;
        let targetMesh: Mesh | null = null;
        for (const m of meshes) {
          if (!(m instanceof Mesh)) continue;
          if (isCapMeshName(m.name)) continue;
          const meshName = m.name?.toLowerCase() ?? "";
          if (
            props.printAreaMeshName &&
            meshName === props.printAreaMeshName.toLowerCase()
          ) {
            targetMesh = m;
            break;
          }
          if (
            meshName === "plane001" ||
            meshName.includes("plane") ||
            meshName.includes("cylinder")
          ) {
            if (!targetMesh) targetMesh = m;
          }
          if (!targetMesh) targetMesh = m;
        }

        if (targetMesh) {
          applyLabelTexture(targetMesh, props.textureCanvas, scene);
        }
      }, [props.textureCanvas, props.printAreaMeshName, applyLabelTexture]);

      /* ============================================================== */
      /*  CAP TEXTURE APPLICATION                                        */
      /* ============================================================== */
      const applyCapTexture = useCallback(
        (capMesh: Mesh, canvas: HTMLCanvasElement, scene: Scene) => {
          if (capTextureRef.current) {
            capTextureRef.current.dispose();
          }

          const tex = new DynamicTexture(
            "capTexture",
            { width: canvas.width, height: canvas.height },
            scene,
            false,
          );
          const texCtx = tex.getContext();
          texCtx.drawImage(canvas, 0, 0);
          tex.update(false);
          capTextureRef.current = tex;

          let shell = capShellMeshRef.current;
          if (!shell) {
            shell = capMesh.clone("CapShell", capMesh.parent, true) as Mesh;
            if (shell) {
              shell.scaling = new Vector3(1.001, 1.001, 1.001);
              shell.renderingGroupId = 1;
              capShellMeshRef.current = shell;
            }
          }

          if (shell) {
            let capMat = capShellMaterialRef.current;
            if (isPbrMaterialDisposed(capMat)) {
              capMat = new PBRMaterial("capShellMat", scene);
              capMat.useAlphaFromAlbedoTexture = true;
              capMat.transparencyMode = PBRMaterial.MATERIAL_ALPHABLEND;
              capMat.roughness = 0.4;
              capMat.metallic = 0;
              capMat.backFaceCulling = false;
              capMat.zOffset = -1;
              capShellMaterialRef.current = capMat;
            }

            capMat.albedoTexture = tex;
            capMat.albedoTexture.hasAlpha = true;
            shell.material = capMat;
          }
        },
        [],
      );

      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene || !props.capTextureCanvas || props.disableCap) return;

        const meshes = loadedMeshesRef.current;
        let capMesh: Mesh | null = null;
        for (const m of meshes) {
          if (m instanceof Mesh && isCapMeshName(m.name)) {
            capMesh = m;
            break;
          }
        }
        if (capMesh) {
          applyCapTexture(capMesh, props.capTextureCanvas, scene);
        }
      }, [props.capTextureCanvas, props.disableCap, applyCapTexture]);

      /* ============================================================== */
      /*  AUTO-ROTATE                                                    */
      /* ============================================================== */
      useEffect(() => {
        const camera = cameraRef.current;
        if (!camera) return;

        if (props.autoRotate) {
          camera.useAutoRotationBehavior = true;
          if (camera.autoRotationBehavior) {
            camera.autoRotationBehavior.idleRotationSpeed =
              cachedDeviceProfile.tier === "ultra-low" ? 0.05 : 0.1;
            camera.autoRotationBehavior.idleRotationWaitTime = 0;
            camera.autoRotationBehavior.idleRotationSpinupTime = 0;
          }
        } else {
          camera.useAutoRotationBehavior = false;
        }
      }, [props.autoRotate]);

      /* ============================================================== */
      /*  ZOOM ACTIONS                                                   */
      /* ============================================================== */
      useEffect(() => {
        const camera = cameraRef.current;
        if (!camera || !props.zoomAction) return;

        switch (props.zoomAction.type) {
          case "in":
            camera.radius *= 0.8;
            break;
          case "out":
            camera.radius *= 1.25;
            break;
          case "reset":
            camera.radius = 5;
            camera.alpha = Math.PI / 4;
            camera.beta = Math.PI / 3;
            break;
        }
      }, [props.zoomAction]);

      /* ============================================================== */
      /*  CAMERA VIEW ACTIONS                                            */
      /* ============================================================== */
      useEffect(() => {
        const camera = cameraRef.current;
        const action = props.cameraViewAction;
        if (!camera || !action) return;

        if (action.kind === "saved") {
          const pose = action.pose;
          const pos = new Vector3(...pose.position);
          const tgt = new Vector3(...pose.target);
          camera.setTarget(tgt);
          camera.setPosition(pos);
          return;
        }

        const preset = CAMERA_VIEW_PRESETS.find((e) => e.id === action.preset);
        if (!preset) return;

        camera.alpha = preset.azimuth;
        camera.beta = preset.polar;
      }, [props.cameraViewAction]);

      /* ============================================================== */
      /*  CAMERA POSE REPORTING                                          */
      /* ============================================================== */
      useEffect(() => {
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!scene || !camera || !props.onCameraPoseChange) return;

        let lastSig = "";
        const obs = scene.onAfterRenderObservable.add(() => {
          const pos = camera.position;
          const tgt = camera.target;
          const sig = `${pos.x.toFixed(3)},${pos.y.toFixed(3)},${pos.z.toFixed(3)}|${tgt.x.toFixed(3)},${tgt.y.toFixed(3)},${tgt.z.toFixed(3)}`;
          if (sig === lastSig) return;
          lastSig = sig;
          propsRef.current.onCameraPoseChange?.({
            position: [pos.x, pos.y, pos.z],
            target: [tgt.x, tgt.y, tgt.z],
          });
        });

        return () => {
          scene.onAfterRenderObservable.remove(obs);
        };
      }, [props.onCameraPoseChange]);

      /* ============================================================== */
      /*  TOOL MODE (select vs hand – controls panning)                  */
      /* ============================================================== */
      useEffect(() => {
        const camera = cameraRef.current;
        if (!camera) return;
        camera.panningSensibility = props.activeTool === "hand" ? 50 : 0;
      }, [props.activeTool]);

      /* ============================================================== */
      /*  BACKGROUND                                                     */
      /* ============================================================== */
      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) return;

        const bg = props.backgroundSettings;
        if (bg.type === "solid") {
          scene.clearColor = Color4.FromHexString(bg.value + "ff");
        } else if (bg.type === "gradient" && props.isRecording) {
          // For gradients during recording, use a solid fallback
          const matches = bg.value.match(/#[a-fA-F0-9]{3,6}/g);
          if (matches && matches.length >= 1) {
            scene.clearColor = Color4.FromHexString(matches[0] + "ff");
          }
        } else if (!props.isRecording) {
          scene.clearColor = new Color4(0, 0, 0, 0);
        }
      }, [props.backgroundSettings, props.isRecording]);

      /* ============================================================== */
      /*  ANIMATION                                                      */
      /* ============================================================== */
      useEffect(() => {
        const scene = sceneRef.current;
        const rootNode = rootNodeRef.current;
        if (
          !scene ||
          !rootNode ||
          props.activeAnimation === "none" ||
          !props.isRecording
        )
          return;

        const startTime = performance.now();
        const initialPos = rootNode.position.clone();
        const initialRot = rootNode.rotation.clone();
        const initialScale = rootNode.scaling.clone();

        // Setup
        if (props.activeAnimation === "drop") {
          rootNode.position.y += 5;
        } else if (props.activeAnimation === "scale") {
          rootNode.scaling = new Vector3(0.01, 0.01, 0.01);
        } else if (props.activeAnimation === "entrance") {
          rootNode.position.x -= 5;
        }

        const getDuration = (type: AnimationType) => {
          switch (type) {
            case "rotation":
            case "rotation2":
              return 4;
            case "drop":
            case "entrance":
              return 2;
            case "scale":
            case "float":
            case "heartbeat":
              return 1.5;
            case "emphasis":
            case "shake":
            case "wobble":
              return 1;
            case "swing":
              return 2;
            default:
              return 2;
          }
        };

        const easeOutBounce = (x: number): number => {
          const n1 = 7.5625;
          const d1 = 2.75;
          if (x < 1 / d1) return n1 * x * x;
          else if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
          else if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
          else return n1 * (x -= 2.625 / d1) * x + 0.984375;
        };

        const easeOutElastic = (x: number): number => {
          const c4 = (2 * Math.PI) / 3;
          return x === 0
            ? 0
            : x === 1
              ? 1
              : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
        };

        const easeOutExpo = (x: number): number =>
          x === 1 ? 1 : 1 - Math.pow(2, -10 * x);

        const duration = getDuration(props.activeAnimation);

        const obs = scene.onBeforeRenderObservable.add(() => {
          const elapsed = (performance.now() - startTime) / 1000;
          const progress = Math.min(elapsed / duration, 1);

          switch (props.activeAnimation) {
            case "rotation":
              rootNode.rotation.y = initialRot.y + Math.PI * 2 * progress;
              break;
            case "rotation2":
              rootNode.rotation.y = initialRot.y + Math.PI * 2 * progress;
              rootNode.rotation.x =
                initialRot.x + Math.sin(progress * Math.PI * 2) * 0.3;
              break;
            case "drop":
              rootNode.position.y =
                initialPos.y + 5 * (1 - easeOutBounce(progress));
              break;
            case "scale": {
              const sv = easeOutElastic(progress);
              rootNode.scaling = new Vector3(
                initialScale.x * sv,
                initialScale.y * sv,
                initialScale.z * sv,
              );
              break;
            }
            case "emphasis": {
              const pulse = 1 + Math.sin(progress * Math.PI) * 0.15;
              rootNode.scaling = new Vector3(
                initialScale.x * pulse,
                initialScale.y * pulse,
                initialScale.z * pulse,
              );
              break;
            }
            case "entrance":
              rootNode.position.x =
                initialPos.x + -5 * (1 - easeOutExpo(progress)) + 5;
              break;
            case "float":
              rootNode.position.y =
                initialPos.y + Math.sin(progress * Math.PI * 2) * 0.5;
              break;
            case "shake": {
              const shake =
                Math.sin(progress * Math.PI * 16) * 0.1 * (1 - progress);
              rootNode.position.x = initialPos.x + shake;
              break;
            }
            case "swing":
              rootNode.rotation.z =
                initialRot.z + Math.sin(progress * Math.PI * 2) * 0.2;
              break;
            case "heartbeat": {
              const hb =
                1 +
                (Math.sin(progress * Math.PI * 4 - Math.PI / 2) * 0.1 + 0.1) *
                  (1 - progress);
              rootNode.scaling = new Vector3(
                initialScale.x * hb,
                initialScale.y * hb,
                initialScale.z * hb,
              );
              break;
            }
            case "wobble":
              rootNode.rotation.z =
                initialRot.z + Math.sin(progress * Math.PI * 4) * 0.1;
              rootNode.rotation.x =
                initialRot.x + Math.cos(progress * Math.PI * 4) * 0.1;
              break;
          }

          if (progress >= 1) {
            // Loop: reset start time
            // (the old code reset on completion for recording)
          }
        });

        return () => {
          scene.onBeforeRenderObservable.remove(obs);
          rootNode.position = initialPos;
          rootNode.rotation = initialRot;
          rootNode.scaling = initialScale;
        };
      }, [props.activeAnimation, props.isRecording]);

      /* ============================================================== */
      /*  MESH CLICK / LAYER INTERACTION                                 */
      /* ============================================================== */
      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) return;

        const obs = scene.onPointerObservable.add((pointerInfo) => {
          if (pointerInfo.type === PointerEventTypes.POINTERPICK) {
            const pickResult = pointerInfo.pickInfo;
            if (pickResult?.hit && pickResult.pickedMesh) {
              const meshId = pickResult.pickedMesh.uniqueId.toString();
              propsRef.current.onMeshSelect(meshId);
            } else {
              propsRef.current.onMeshSelect(null);
            }
          }
        });

        return () => {
          scene.onPointerObservable.remove(obs);
        };
      }, []);

      /* ============================================================== */
      /*  CAP ROTATION                                                   */
      /* ============================================================== */
      useEffect(() => {
        if (props.capRotationAngle === undefined) return;
        const meshes = loadedMeshesRef.current;
        for (const m of meshes) {
          if (m instanceof Mesh && isCapMeshName(m.name)) {
            m.rotation.y = (props.capRotationAngle * Math.PI) / 180;
            break;
          }
        }
      }, [props.capRotationAngle]);

      /* ============================================================== */
      /*  LABEL FINISH EFFECTS                                           */
      /* ============================================================== */
      useEffect(() => {
        const shell = shellMeshRef.current;
        if (!shell || !shell.material) return;
        const mat = shell.material as PBRMaterial;

        const finishProps = getLabelFinishMaterialProps(
          props.customization.labelFinish.finishes,
        );
        const stickerProps =
          STICKER_MATERIAL_PRESETS[
            props.customization.labelFinish.stickerMaterial
          ] ?? null;

        mat.roughness = stickerProps?.roughness ?? finishProps.roughness;
        mat.metallic = stickerProps?.metalness ?? finishProps.metalness;
        if (mat.clearCoat) {
          mat.clearCoat.intensity =
            stickerProps?.clearcoat ?? finishProps.clearcoat;
          mat.clearCoat.roughness =
            stickerProps?.clearcoatRoughness ?? finishProps.clearcoatRoughness;
        }
      }, [
        props.customization.labelFinish.finishes,
        props.customization.labelFinish.stickerMaterial,
      ]);

      /* ============================================================== */
      /*  Cap visibility toggle                                          */
      /* ============================================================== */
      useEffect(() => {
        loadedMeshesRef.current.forEach((m) => {
          if (m instanceof Mesh && isCapMeshName(m.name)) {
            m.isVisible = !props.disableCap;
          }
        });
      }, [props.disableCap]);

      /* ============================================================== */
      /*  RENDER                                                         */
      /* ============================================================== */
      return (
        <canvas
          ref={canvasRef}
          className={props.className}
          style={{ width: "100%", height: "100%", outline: "none" }}
          touch-action="none"
        />
      );
    },
  ),
);
