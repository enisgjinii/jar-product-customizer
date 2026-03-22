"use client";

import type React from "react";
import {
  Suspense,
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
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
  ViewerTool,
  ViewerZoomAction,
} from "@/types/customizer";
import { Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import type { AnimationType } from "@/components/animation-controller";
import type { BackgroundSettings } from "@/components/mockup-layout";

import { CAMERA_VIEW_PRESETS } from "@/lib/constants";
import { getLabelFinishMaterialProps } from "@/lib/label-finish";

useGLTF.setDecoderPath("/draco/");

// ─── Public handle / controls types (unchanged) ───────────────────────────────

type ViewerControlsHandle = {
  autoRotate: boolean;
  enablePan: boolean;
  enableRotate: boolean;
  maxDistance: number;
  minDistance: number;
  mouseButtons: {
    LEFT: number;
    MIDDLE: number;
    RIGHT: number;
  };
  screenSpacePanning: boolean;
  target: THREE.Vector3;
  touches: {
    ONE: number;
    TWO: number;
  };
  update: () => void;
};

type MeshCandidate = {
  centerY: number;
  dims: [number, number, number];
  mesh: THREE.Mesh;
  nameLower: string;
  vertexCount: number;
  volume: number;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const MAIN_PRINT_AREA_NAMES = new Set([
  "cgab1-10mlv3002",
  "cgab1-10mlv3.002",
  "plane002",
  "plane",
  "plane001",
  "cylinder003",
  "cylinder",
  "cube002",
  "cylinder001",
  "cylinder004",
]);

const CAP_PRINT_SURFACE_NAMES = new Set([
  "circle001",
  "circle.001",
  "circle 001",
  "circle",
]);

const MODEL_GROUND_SINK = 0.006;

/** All userData keys used by this viewer — namespaced to avoid GLTF tool collisions */
const UD = {
  originalMaterial: "__viewerOriginalMaterial",
  managedMaterial: "__viewerManagedMaterial",
  labelMaterial: "__viewerLabelMaterial",
  capLabelMaterial: "__viewerCapLabelMaterial",
  originalColorHex: "__viewerOriginalColorHex",
} as const;

// ─── Mesh classification helpers ──────────────────────────────────────────────

function hasPrintSurfaceHint(nameLower: string): boolean {
  return (
    nameLower.includes("label") ||
    nameLower.includes("print") ||
    nameLower.includes("decal") ||
    nameLower.includes("target") ||
    nameLower.includes("uv")
  );
}

function hasMainPrintSurfaceHint(nameLower: string): boolean {
  return (
    MAIN_PRINT_AREA_NAMES.has(nameLower) ||
    hasPrintSurfaceHint(nameLower) ||
    nameLower.includes("plane") ||
    nameLower.includes("cylinder")
  );
}

function isCapPrintSurfaceMesh(name?: string): boolean {
  if (!name) return false;
  const n = name.toLowerCase().trim();
  if (MAIN_PRINT_AREA_NAMES.has(n)) return false;
  if (CAP_PRINT_SURFACE_NAMES.has(n)) return true;
  const capLike =
    n.includes("cap") ||
    n.includes("lid") ||
    n.includes("cover") ||
    n.includes("top");
  return (
    capLike &&
    (hasPrintSurfaceHint(n) ||
      n.includes("plane") ||
      n.includes("circle") ||
      n.includes("disc"))
  );
}

function isCapMesh(name?: string): boolean {
  if (!name) return false;
  const n = name.toLowerCase().trim();
  if (MAIN_PRINT_AREA_NAMES.has(n)) return false;
  if (isCapPrintSurfaceMesh(n)) return false;
  return (
    n === "cap" ||
    n === "cap-top" ||
    n === "cap_top" ||
    n === "captop" ||
    n === "top cap" ||
    n === "topcap" ||
    n === "lid" ||
    n === "lid-top" ||
    n === "cover" ||
    n === "top" ||
    n === "top-mesh" ||
    n === "top_mesh" ||
    n.includes("cap") ||
    (n.includes("top") && !n.includes("body") && !n.includes("bottle"))
  );
}

function isDedicatedPrintSurface(mesh: THREE.Mesh): boolean {
  const n = mesh.name?.toLowerCase().trim() ?? "";
  return (
    MAIN_PRINT_AREA_NAMES.has(n) ||
    CAP_PRINT_SURFACE_NAMES.has(n) ||
    hasPrintSurfaceHint(n)
  );
}

function isLikelySceneHelperName(name?: string): boolean {
  const n = name?.toLowerCase().trim() ?? "";
  return (
    n.includes("floor") ||
    n.includes("ground") ||
    n.includes("helper") ||
    n.includes("gizmo") ||
    n.includes("axis") ||
    n.includes("grid") ||
    n.includes("shadow") ||
    n.includes("hover")
  );
}

// ─── Material / geometry utilities ───────────────────────────────────────────

/**
 * Deep-clones a GLTF scene including all geometries and materials.
 * `Object3D.clone(true)` shares material/geometry references across instances,
 * causing color/texture mutations to bleed between remounts.
 */
function deepCloneScene(source: THREE.Object3D): THREE.Object3D {
  const root = source.clone(true);
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry = node.geometry.clone();
    if (Array.isArray(node.material)) {
      node.material = node.material.map((m) => m.clone());
    } else if (node.material) {
      node.material = (node.material as THREE.Material).clone();
    }
  });
  return root;
}

function disposeMaterial(
  mat: THREE.Material | THREE.Material[] | null | undefined,
): void {
  if (!mat) return;
  if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
  else mat.dispose();
}

function getFirstMaterial(
  mat: THREE.Material | THREE.Material[] | undefined,
): THREE.Material | null {
  if (!mat) return null;
  return Array.isArray(mat) ? (mat[0] ?? null) : mat;
}

function setMaterialSide(
  mat: THREE.Material | THREE.Material[] | undefined,
  side: THREE.Side,
): void {
  if (!mat) return;
  if (Array.isArray(mat)) {
    mat.forEach((m) => {
      m.side = side;
      m.shadowSide = THREE.FrontSide;
      m.needsUpdate = true;
    });
    return;
  }
  mat.side = side;
  mat.shadowSide = THREE.FrontSide;
  mat.needsUpdate = true;
}

function getMeshOriginalColorHex(mesh: THREE.Mesh): string | undefined {
  const stored = mesh.userData[UD.originalColorHex];
  if (typeof stored === "string" && stored) return stored;
  const mat = getFirstMaterial(mesh.material);
  if (mat && "color" in mat && mat.color instanceof THREE.Color) {
    const hex = `#${mat.color.getHexString()}`;
    mesh.userData[UD.originalColorHex] = hex;
    return hex;
  }
  return undefined;
}

// ─── UV / bounds utilities ────────────────────────────────────────────────────

function toVec3(v: THREE.Vector3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function extractUvBoundsFromGeometry(
  geometry: THREE.BufferGeometry,
): UvBounds | null {
  const uv = geometry.getAttribute("uv");
  if (!(uv instanceof THREE.BufferAttribute)) return null;
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  minU = Math.max(0, Math.min(1, minU));
  maxU = Math.max(0, Math.min(1, maxU));
  minV = Math.max(0, Math.min(1, minV));
  maxV = Math.max(0, Math.min(1, maxV));
  if (maxU - minU < 0.01 || maxV - minV < 0.01) return null;
  return {
    min: [minU, minV],
    max: [maxU, maxV],
    center: [(minU + maxU) / 2, (minV + maxV) / 2],
  };
}

function buildMeshCandidate(mesh: THREE.Mesh): MeshCandidate | null {
  const box = new THREE.Box3().setFromObject(mesh);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const dims = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)].sort(
    (a, b) => a - b,
  ) as [number, number, number];
  return {
    centerY: center.y,
    dims,
    mesh,
    nameLower: mesh.name?.toLowerCase().trim() ?? "",
    vertexCount: mesh.geometry.attributes.position?.count ?? 0,
    volume: Math.abs(size.x * size.y * size.z),
  };
}

/**
 * Scores candidates to find the best main label/print surface mesh.
 * Priority: explicit name override → known name set → heuristic scoring.
 */
function resolveMainLabelMesh(
  meshes: THREE.Mesh[],
  explicitName?: string,
): THREE.Mesh | null {
  const candidates = meshes
    .map(buildMeshCandidate)
    .filter((c): c is MeshCandidate => c !== null);
  if (candidates.length === 0) return null;

  const explicit = explicitName?.toLowerCase().trim();
  if (explicit) {
    const direct = candidates.find((c) => c.nameLower === explicit);
    if (direct) return direct.mesh;
  }

  const hinted = candidates.filter((c) => hasMainPrintSurfaceHint(c.nameLower));
  const pool = hinted.length > 0 ? hinted : candidates;
  const maxVolume = Math.max(...pool.map((c) => c.volume || 0));
  const overallDims = pool.reduce<[number, number, number]>(
    (acc, c) => [
      Math.max(acc[0], c.dims[0]),
      Math.max(acc[1], c.dims[1]),
      Math.max(acc[2], c.dims[2]),
    ],
    [0.0001, 0.0001, 0.0001],
  );

  let best: MeshCandidate | null = null;
  let bestScore = -Infinity;
  for (const c of pool) {
    const [minDim, midDim, maxDim] = c.dims;
    const thinness = maxDim > 0 ? minDim / maxDim : 0;
    const volumeRatio = maxVolume > 0 ? c.volume / maxVolume : 0;
    const midCoverage = midDim / Math.max(overallDims[1], 0.0001);
    const maxCoverage = maxDim / Math.max(overallDims[2], 0.0001);
    let score = 0;
    if (MAIN_PRINT_AREA_NAMES.has(c.nameLower)) score += 200;
    if (hasPrintSurfaceHint(c.nameLower)) score += 90;
    if (c.nameLower.includes("plane")) score += 70;
    if (c.nameLower.includes("cylinder")) score += 15;
    if (
      c.nameLower.includes("cap") ||
      c.nameLower.includes("lid") ||
      c.nameLower.includes("top")
    )
      score -= 120;
    if (thinness < 0.08) score += 60;
    else if (thinness < 0.2) score += 25;
    score += volumeRatio * 30 + midCoverage * 20 + maxCoverage * 20;
    score += Math.max(0, c.vertexCount) / 10000;
    score += Math.max(0, c.centerY) * 0.01;
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best?.mesh ?? null;
}

function computeCombinedBounds(meshes: THREE.Object3D[]): THREE.Box3 | null {
  if (meshes.length === 0) return null;
  const bounds = new THREE.Box3();
  let has = false;
  for (const m of meshes) {
    const mb = new THREE.Box3().setFromObject(m);
    if (mb.isEmpty()) continue;
    if (!has) {
      bounds.copy(mb);
      has = true;
    } else {
      bounds.union(mb);
    }
  }
  return has ? bounds : null;
}

function hasRenderableLayerContent(layers?: DesignLayer[] | null): boolean {
  if (!layers?.length) return false;
  return layers.some((layer) => {
    if (layer.visible === false || (layer.opacity ?? 1) <= 0) return false;
    if (layer.type === "text") return layer.content.trim().length > 0;
    return Boolean(layer.content);
  });
}

function getFitDistanceMultiplier(viewerRole?: "main" | "pip"): number {
  return viewerRole === "pip" ? 1.5 : 1.32;
}

function computeFitDistance(
  bounds: THREE.Box3,
  camera: THREE.PerspectiveCamera,
  viewerRole?: "main" | "pip",
): number {
  const size = bounds.getSize(new THREE.Vector3());
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const aspect = Math.max(camera.aspect || 1, 0.0001);
  const fitH = (size.y * 0.5) / Math.tan(vFov * 0.5);
  const fitW = (size.x * 0.5) / (Math.tan(vFov * 0.5) * aspect);
  const depth = size.z * (viewerRole === "pip" ? 1.1 : 0.95);
  return (Math.max(fitH, fitW) + depth) * getFitDistanceMultiplier(viewerRole);
}

// ─── Public API types (API-stable — do not modify) ────────────────────────────

export interface Product3DViewerProps {
  modelUrl: string;
  printAreaMeshName?: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas?: HTMLCanvasElement | null;
  capLayers?: DesignLayer[];
  disableCap?: boolean;
  onCapMeshPresenceChange?: (hasCapMesh: boolean) => void;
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
  activeTool: ViewerTool;
  activeAnimation: AnimationType;
  isRecording: boolean;
  zoomAction: ViewerZoomAction | null;
  cameraViewAction: CameraViewAction | null;
  onCameraPoseChange?: (pose: CameraPose) => void;
  capRotationAngle?: number;
  renderQuality?: "full" | "preview";
  lowPerformanceMode?: boolean;
  backgroundSettings: BackgroundSettings;
  className?: string;
  enableShadows?: boolean;
  deviceTier?: "ultra-low" | "low" | "mid" | "high";
  dpr?: number;
  preserveDrawingBuffer?: boolean;
  viewerRole?: "main" | "pip";
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  onModelReady?: () => void;
  onError?: (error: Error) => void;
  onRetry?: () => void;
}

export interface Product3DViewerHandle {
  getCanvas: () => HTMLCanvasElement | null;
  getRenderer: () => THREE.WebGLRenderer | null;
  getEngine: () => THREE.WebGLRenderer | null;
  getScene: () => THREE.Scene | null;
  getFrameCount: () => number;
  resetCamera: () => void;
  captureScreenshot: (
    bgHex?: string | null,
    mimeType?: string,
    quality?: number,
  ) => string | null;
}

// ─── RendererSync ──────────────────────────────────────────────────────────────

function RendererSync({
  cameraRef,
  frameCountRef,
  rendererRef,
  sceneRef,
}: {
  cameraRef: React.RefObject<THREE.Camera | null>;
  frameCountRef: React.RefObject<number>;
  rendererRef: React.RefObject<THREE.WebGLRenderer | null>;
  sceneRef: React.RefObject<THREE.Scene | null>;
}): null {
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    cameraRef.current = camera;
    rendererRef.current = gl;
    sceneRef.current = scene;
  }, [camera, cameraRef, gl, rendererRef, scene, sceneRef]);
  useFrame(() => {
    frameCountRef.current += 1;
  });
  return null;
}

// ─── SceneLighting ─────────────────────────────────────────────────────────────

function SceneLighting({
  deviceTier,
  enableShadows,
  modelBounds,
  viewerRole,
}: {
  deviceTier?: Product3DViewerProps["deviceTier"];
  enableShadows?: boolean;
  modelBounds: THREE.Box3 | null;
  viewerRole?: Product3DViewerProps["viewerRole"];
}): React.ReactElement {
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const targetRef = useRef<THREE.Group | null>(null);

  const lighting = useMemo(() => {
    if (!modelBounds || modelBounds.isEmpty()) {
      return {
        fillPosition: [-3, 2.4, -2.2] as [number, number, number],
        frustum: 4.8,
        keyPosition: [4, 6, 4] as [number, number, number],
        target: [0, 0.8, 0] as [number, number, number],
      };
    }
    const center = modelBounds.getCenter(new THREE.Vector3());
    const size = modelBounds.getSize(new THREE.Vector3());
    const footprint = Math.max(size.x, size.z, 0.8);
    const keyHeight = Math.max(size.y * 1.6, 2.7);
    const keyOffsetX = Math.max(size.x * 2.25, 2.8);
    const keyOffsetZ = Math.max(size.z * 1.85, 2.35);
    const frustum = Math.max(footprint * 3.6, size.y * 1.8, 4.2);
    return {
      fillPosition: [
        center.x - Math.max(size.x * 1.35, 1.8),
        center.y + Math.max(size.y * 0.72, 1.35),
        center.z - Math.max(size.z * 1.2, 1.5),
      ] as [number, number, number],
      frustum,
      keyPosition: [
        center.x + keyOffsetX,
        center.y + keyHeight,
        center.z + keyOffsetZ,
      ] as [number, number, number],
      target: [center.x, modelBounds.min.y + size.y * 0.18, center.z] as [
        number,
        number,
        number,
      ],
    };
  }, [modelBounds]);

  useEffect(() => {
    const keyLight = keyLightRef.current;
    const target = targetRef.current;
    if (!keyLight || !target) return;
    target.position.set(...lighting.target);
    target.updateMatrixWorld();
    keyLight.target = target;
    keyLight.shadow.camera.left = -lighting.frustum;
    keyLight.shadow.camera.right = lighting.frustum;
    keyLight.shadow.camera.top = lighting.frustum;
    keyLight.shadow.camera.bottom = -lighting.frustum;
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = Math.max(lighting.keyPosition[1] * 2.2, 12);
    keyLight.shadow.camera.updateProjectionMatrix();
  }, [lighting]);

  return (
    <>
      <ambientLight intensity={viewerRole === "pip" ? 0.95 : 1.15} />
      <group ref={targetRef} position={lighting.target} />
      <directionalLight
        ref={keyLightRef}
        position={lighting.keyPosition}
        color="#ffffff"
        intensity={viewerRole === "pip" ? 1.25 : 2}
        castShadow={Boolean(enableShadows && viewerRole === "main")}
        shadow-bias={-0.0005}
        shadow-normalBias={0.015}
        shadow-radius={8}
        shadow-mapSize-width={deviceTier === "high" ? 4096 : 2048}
        shadow-mapSize-height={deviceTier === "high" ? 4096 : 2048}
      />
      <directionalLight
        position={lighting.fillPosition}
        color="#ffffff"
        intensity={viewerRole === "pip" ? 0.55 : 0.9}
      />
    </>
  );
}

function StudioStage({
  backgroundSettings,
  enableShadows,
  modelBounds,
  viewerRole,
}: {
  backgroundSettings?: BackgroundSettings;
  enableShadows?: boolean;
  modelBounds: THREE.Box3 | null;
  viewerRole?: Product3DViewerProps["viewerRole"];
}): React.ReactElement | null {
  const { scene } = useThree();

  useEffect(() => {
    if (viewerRole !== "main") return;
    const previous = scene.background;

    if (!backgroundSettings) {
      scene.background = new THREE.Color("#e8e8e8");
    } else if (backgroundSettings.type === "solid") {
      scene.background = new THREE.Color(backgroundSettings.value);
    } else {
      scene.background = null;
    }

    return () => {
      scene.background = previous;
    };
  }, [backgroundSettings, scene, viewerRole]);

  const config = useMemo(() => {
    if (
      viewerRole !== "main" ||
      !modelBounds ||
      modelBounds.isEmpty()
    ) {
      return null;
    }

    const center = modelBounds.getCenter(new THREE.Vector3());
    const size = modelBounds.getSize(new THREE.Vector3());
    const planeSize = Math.max(size.x, size.z, 1.2) * 12;

    return {
      floorY: modelBounds.min.y,
      gridDivisions: 20,
      gridSize: Math.max(20, planeSize),
      opacity: enableShadows ? (size.y > 1.8 ? 0.2 : 0.24) : 0,
      planeSize,
      position: [center.x, modelBounds.min.y - 0.0025, center.z] as [
        number,
        number,
        number,
      ],
    };
  }, [enableShadows, modelBounds, viewerRole]);

  if (!config) return null;

  return (
    <>
      <mesh
        position={config.position}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        renderOrder={-2}
      >
        <planeGeometry args={[config.planeSize, config.planeSize]} />
        <shadowMaterial transparent opacity={config.opacity} />
      </mesh>
      <gridHelper
        args={[config.gridSize, config.gridDivisions, "#bfbfbf", "#d9d9d9"]}
        position={[config.position[0], config.floorY + 0.001, config.position[2]]}
        renderOrder={-1}
      />
    </>
  );
}

// ─── CameraController ──────────────────────────────────────────────────────────

function CameraController({
  activeTool,
  autoRotate,
  cameraViewAction,
  controlsRef,
  modelBounds,
  onPoseChange,
  viewerRole,
  zoomAction,
}: {
  activeTool: ViewerTool;
  autoRotate: boolean;
  cameraViewAction: CameraViewAction | null;
  controlsRef: React.RefObject<ViewerControlsHandle | null>;
  modelBounds: THREE.Box3 | null;
  onPoseChange?: (pose: CameraPose) => void;
  viewerRole?: Product3DViewerProps["viewerRole"];
  zoomAction: ViewerZoomAction | null;
}): React.ReactElement {
  const { camera, gl, size } = useThree();
  const lastActionTsRef = useRef(0);
  const lastZoomTsRef = useRef(0);
  const framedRef = useRef(false);
  const framedAtSizeRef = useRef<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.enableRotate = activeTool !== "hand";
    controls.enablePan = activeTool === "hand";
    controls.autoRotate = autoRotate && activeTool !== "hand";
    controls.screenSpacePanning = true;
    controls.mouseButtons = {
      LEFT: activeTool === "hand" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: activeTool === "hand" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
    };
    controls.touches = {
      ONE: activeTool === "hand" ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();
  }, [activeTool, autoRotate, controlsRef]);

  useEffect(() => {
    gl.domElement.style.cursor = activeTool === "hand" ? "grab" : "default";
    return () => {
      gl.domElement.style.cursor = "default";
    };
  }, [activeTool, gl]);

  useEffect(() => {
    if (!modelBounds || modelBounds.isEmpty() || !controlsRef.current) return;
    // Re-frame if never framed, model changed, or canvas resized by >60px
    const prev = framedAtSizeRef.current;
    const sizeChanged =
      !prev ||
      Math.abs(prev.w - size.width) > 60 ||
      Math.abs(prev.h - size.height) > 60;
    if (framedRef.current && !sizeChanged) return;
    framedRef.current = true;
    framedAtSizeRef.current = { w: size.width, h: size.height };
    const center = modelBounds.getCenter(new THREE.Vector3());
    const distance = computeFitDistance(
      modelBounds,
      camera as THREE.PerspectiveCamera,
      viewerRole,
    );
    const preset = CAMERA_VIEW_PRESETS.find((e) => e.id === "front-right");
    if (!preset) return;
    const position = new THREE.Vector3()
      .setFromSpherical(
        new THREE.Spherical(distance, preset.polar, preset.azimuth),
      )
      .add(center);
    camera.position.copy(position);
    controlsRef.current.target.copy(center);
    controlsRef.current.minDistance = distance * 0.4;
    controlsRef.current.maxDistance = distance * 4.25;
    controlsRef.current.update();
  }, [camera, controlsRef, modelBounds, size.width, size.height, viewerRole]);

  useEffect(() => {
    framedRef.current = false;
    framedAtSizeRef.current = null;
  }, [modelBounds]);

  useEffect(() => {
    if (!cameraViewAction || !controlsRef.current || !modelBounds) return;
    if (cameraViewAction.timestamp === lastActionTsRef.current) return;
    lastActionTsRef.current = cameraViewAction.timestamp;
    const center = modelBounds.getCenter(new THREE.Vector3());
    const currentDistance = camera.position.distanceTo(center);
    if (cameraViewAction.kind === "preset") {
      const preset = CAMERA_VIEW_PRESETS.find(
        (e) => e.id === cameraViewAction.preset,
      );
      if (!preset) return;
      const position = new THREE.Vector3()
        .setFromSpherical(
          new THREE.Spherical(currentDistance, preset.polar, preset.azimuth),
        )
        .add(center);
      camera.position.copy(position);
      controlsRef.current.target.copy(center);
    } else {
      const { position, target } = cameraViewAction.pose;
      camera.position.set(...position);
      controlsRef.current.target.set(...target);
    }
    controlsRef.current.update();
  }, [camera, cameraViewAction, controlsRef, modelBounds]);

  useEffect(() => {
    if (!zoomAction || !controlsRef.current || !modelBounds) return;
    if (zoomAction.timestamp === lastZoomTsRef.current) return;
    lastZoomTsRef.current = zoomAction.timestamp;
    const center = modelBounds.getCenter(new THREE.Vector3());
    const dir = camera.position.clone().sub(center).normalize();
    const current = camera.position.distanceTo(center);
    let next = current;
    if (zoomAction.type === "in")
      next = Math.max(controlsRef.current.minDistance, current * 0.7);
    else if (zoomAction.type === "out")
      next = Math.min(controlsRef.current.maxDistance, current * 1.43);
    else
      next = computeFitDistance(
        modelBounds,
        camera as THREE.PerspectiveCamera,
        viewerRole,
      );
    camera.position.copy(center).addScaledVector(dir, next);
    controlsRef.current.update();
  }, [camera, controlsRef, modelBounds, viewerRole, zoomAction]);

  useFrame(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (activeTool === "hand" && modelBounds) {
      const center = modelBounds.getCenter(new THREE.Vector3());
      const size = modelBounds.getSize(new THREE.Vector3());
      const limit = Math.max(size.x, size.y, size.z) * 0.65;
      const offset = controls.target.clone().sub(center);
      if (offset.length() > limit) {
        offset.setLength(limit);
        controls.target.copy(center.clone().add(offset));
      }
    }
    onPoseChange?.({
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    });
  });

  return (
    <OrbitControls
      ref={controlsRef as React.Ref<any>}
      enableDamping
      dampingFactor={0.07}
      autoRotate={autoRotate && activeTool !== "hand"}
      autoRotateSpeed={1.45}
      enablePan={activeTool === "hand"}
      enableRotate={activeTool !== "hand"}
      makeDefault={viewerRole !== "pip"}
    />
  );
}

// ─── ViewerInteractionBridge ───────────────────────────────────────────────────

function ViewerInteractionBridge({
  activeTool,
  onMeshSelect,
  selectableMeshesRef,
  viewerRole,
}: {
  activeTool: ViewerTool;
  onMeshSelect: (id: string | null) => void;
  selectableMeshesRef: React.RefObject<THREE.Mesh[]>;
  viewerRole?: Product3DViewerProps["viewerRole"];
}): null {
  const { camera, gl } = useThree();
  const raycasterRef = useRef(new THREE.Raycaster());
  const pointerRef = useRef(new THREE.Vector2());

  useEffect(() => {
    if (viewerRole === "pip") return;
    const canvas = gl.domElement;

    const getHitMesh = (e: PointerEvent): THREE.Mesh | null => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycasterRef.current.setFromCamera(pointerRef.current, camera);
      const hits = raycasterRef.current.intersectObjects(
        selectableMeshesRef.current.filter((m) => m.visible),
        false,
      );
      return hits[0]?.object instanceof THREE.Mesh ? hits[0].object : null;
    };

    const onMove = (e: PointerEvent) => {
      if (activeTool !== "select") {
        canvas.style.cursor = activeTool === "hand" ? "grab" : "default";
        return;
      }
      canvas.style.cursor = getHitMesh(e) ? "pointer" : "default";
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || activeTool !== "select") return;
      onMeshSelect(getHitMesh(e)?.uuid ?? null);
    };
    const onLeave = () => {
      canvas.style.cursor = activeTool === "hand" ? "grab" : "default";
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerleave", onLeave);
    return () => {
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.style.cursor = "default";
    };
  }, [activeTool, camera, gl, onMeshSelect, selectableMeshesRef, viewerRole]);

  return null;
}

// ─── useLabelSurface ──────────────────────────────────────────────────────────

/**
 * Manages a label/print-area mesh's CanvasTexture and MeshPhysicalMaterial.
 * Reuses the same THREE.CanvasTexture when the canvas element reference hasn't changed.
 * Avoids redundant material recreation — only marks needsUpdate when properties differ.
 */
function useLabelSurface(
  mesh: THREE.Mesh | null,
  textureCanvas: HTMLCanvasElement | null,
  layers: DesignLayer[] | undefined,
  finishes: CustomizationState["labelFinish"]["finishes"],
  disabled: boolean,
  materialKey: typeof UD.labelMaterial | typeof UD.capLabelMaterial,
): void {
  const textureRef = useRef<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    if (!mesh) return;

    // Capture original material once, before any viewer modification
    if (!mesh.userData[UD.originalMaterial]) {
      mesh.userData[UD.originalMaterial] = Array.isArray(mesh.material)
        ? mesh.material.map((m: THREE.Material) => m.clone())
        : ((mesh.material as THREE.Material | undefined)?.clone() ?? null);
    }

    const restoreOriginal = () => {
      const orig = mesh.userData[UD.originalMaterial] as
        | THREE.Material
        | THREE.Material[]
        | null;
      if (orig) {
        setMaterialSide(orig, THREE.DoubleSide);
        mesh.material = orig;
      }
    };

    if (!textureCanvas || disabled) {
      restoreOriginal();
      mesh.visible = !isDedicatedPrintSurface(mesh) && !disabled;
      return;
    }

    // Only allocate a new CanvasTexture when the canvas DOM reference changes
    if (!textureRef.current || textureRef.current.image !== textureCanvas) {
      textureRef.current?.dispose();
      const tex = new THREE.CanvasTexture(textureCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textureRef.current = tex;
    } else {
      textureRef.current.needsUpdate = true;
    }

    const finishProps = getLabelFinishMaterialProps(finishes);
    const hasContent = hasRenderableLayerContent(layers);
    const isDedicated = isDedicatedPrintSurface(mesh);
    const isPlaceholder = isDedicated && !hasContent;

    // Reuse managed material — create once per mesh per key
    let mat = mesh.userData[materialKey] as
      | THREE.MeshPhysicalMaterial
      | undefined;
    if (!(mat instanceof THREE.MeshPhysicalMaterial)) {
      mat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        side: THREE.DoubleSide,
      });
      mesh.userData[materialKey] = mat;
    }

    mat.map = textureRef.current;
    mat.roughness = finishProps.roughness;
    mat.metalness = finishProps.metalness;
    mat.clearcoat = finishProps.clearcoat;
    mat.clearcoatRoughness = finishProps.clearcoatRoughness;
    mat.opacity = isPlaceholder ? 0.35 : 1;
    mat.transparent = isPlaceholder || isDedicated;
    mat.depthWrite = !isPlaceholder;
    mat.needsUpdate = true;

    mesh.material = mat;
    mesh.visible = true;
  }, [mesh, textureCanvas, layers, finishes, disabled, materialKey]);

  // Dispose texture on hook unmount — materials are disposed by ProductModel's cleanup
  useEffect(
    () => () => {
      textureRef.current?.dispose();
      textureRef.current = null;
    },
    [],
  );
}

// ─── ProductModel ──────────────────────────────────────────────────────────────

interface ProductModelProps {
  capLayers?: DesignLayer[];
  capRotationAngle?: number;
  capTextureCanvas?: HTMLCanvasElement | null;
  customization: CustomizationState;
  disableCap?: boolean;
  enableShadows?: boolean;
  globalMaterialOverride: boolean;
  layers: DesignLayer[];
  meshColorOverrides: Record<string, string>;
  modelUrl: string;
  onBoundsReady?: (bounds: THREE.Box3) => void;
  onCapMeshPresenceChange?: (value: boolean) => void;
  onCapPresenceChange?: (value: boolean) => void;
  onCapTargetFound?: Product3DViewerProps["onCapTargetFound"];
  onMeshesReady?: (meshes: MeshInfo[]) => void;
  onModelReady?: () => void;
  onTargetFound?: (data: TargetFoundData) => void;
  printAreaMeshName?: string;
  selectableMeshesRef: React.RefObject<THREE.Mesh[]>;
  textureCanvas: HTMLCanvasElement | null;
}

const ProductModel = memo(function ProductModel({
  capLayers,
  capRotationAngle = 0,
  capTextureCanvas,
  customization,
  disableCap,
  enableShadows,
  globalMaterialOverride,
  layers,
  meshColorOverrides,
  modelUrl,
  onBoundsReady,
  onCapMeshPresenceChange,
  onCapPresenceChange,
  onCapTargetFound,
  onMeshesReady,
  onModelReady,
  onTargetFound,
  printAreaMeshName,
  selectableMeshesRef,
  textureCanvas,
}: ProductModelProps) {
  const gltf = useGLTF(modelUrl);

  // Deep-clone on every new gltf.scene — prevents material/geometry bleed across remounts
  const scene = useMemo(() => deepCloneScene(gltf.scene), [gltf.scene]);

  const allMeshes = useMemo(() => {
    const meshes: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (isLikelySceneHelperName(obj.name)) {
        obj.visible = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
        return;
      }
      setMaterialSide(
        obj.material,
        isDedicatedPrintSurface(obj) ? THREE.DoubleSide : THREE.FrontSide,
      );
      obj.castShadow = Boolean(enableShadows && !isDedicatedPrintSurface(obj));
      obj.receiveShadow = false;
      meshes.push(obj);
    });
    return meshes;
  }, [enableShadows, scene]);

  // Renamed for clarity: printMesh → mainLabelMesh, capPrintMesh → capLabelMesh, capGeometryMesh → capBodyMesh
  const mainLabelMesh = useMemo(
    () => resolveMainLabelMesh(allMeshes, printAreaMeshName),
    [allMeshes, printAreaMeshName],
  );

  const capLabelMesh = useMemo(
    () =>
      disableCap
        ? null
        : (allMeshes.find((m) => isCapPrintSurfaceMesh(m.name)) ?? null),
    [allMeshes, disableCap],
  );

  const capBodyMesh = useMemo(
    () =>
      disableCap ? null : (allMeshes.find((m) => isCapMesh(m.name)) ?? null),
    [allMeshes, disableCap],
  );

  const bodyMeshes = useMemo(
    () =>
      allMeshes.filter(
        (m) => m !== mainLabelMesh && m !== capLabelMesh && !isCapMesh(m.name),
      ),
    [allMeshes, capLabelMesh, mainLabelMesh],
  );

  const visualMeshes = useMemo(() => {
    const base = [...bodyMeshes, ...(capBodyMesh ? [capBodyMesh] : [])];
    return base.length > 0 ? base : allMeshes;
  }, [allMeshes, bodyMeshes, capBodyMesh]);

  const visualBounds = useMemo(
    () => computeCombinedBounds(visualMeshes),
    [visualMeshes],
  );

  const modelOffset = useMemo(() => {
    if (!visualBounds) return new THREE.Vector3(0, 0, 0);
    const center = visualBounds.getCenter(new THREE.Vector3());
    return new THREE.Vector3(
      -center.x,
      -visualBounds.min.y - MODEL_GROUND_SINK,
      -center.z,
    );
  }, [visualBounds]);

  const translateBounds = useCallback(
    (bounds: THREE.Box3) => bounds.clone().translate(modelOffset),
    [modelOffset],
  );

  // Sync selectable meshes for raycasting
  useEffect(() => {
    selectableMeshesRef.current = allMeshes.filter(
      (m) =>
        !isDedicatedPrintSurface(m) &&
        !isLikelySceneHelperName(m.name) &&
        (m.geometry.attributes.position?.count ?? 0) > 0,
    );
  }, [allMeshes, selectableMeshesRef]);

  // ─── Body / cap-body material override ────────────────────────────────────
  useEffect(() => {
    const targets = [...bodyMeshes, ...(capBodyMesh ? [capBodyMesh] : [])];
    for (const mesh of targets) {
      // Persist original material once — captures pre-modification state
      if (!mesh.userData[UD.originalMaterial]) {
        mesh.userData[UD.originalMaterial] = Array.isArray(mesh.material)
          ? mesh.material.map((m: THREE.Material) => m.clone())
          : ((mesh.material as THREE.Material | undefined)?.clone() ?? null);
      }

      const overrideHex =
        meshColorOverrides[mesh.uuid] ?? meshColorOverrides[mesh.name];
      const shouldCustomize = Boolean(overrideHex) || globalMaterialOverride;

      if (!shouldCustomize) {
        const orig = mesh.userData[UD.originalMaterial] as
          | THREE.Material
          | THREE.Material[]
          | null
          | undefined;
        if (orig) {
          setMaterialSide(orig, THREE.FrontSide);
          mesh.material = orig;
        }
        continue;
      }

      // Reuse or create a single MeshPhysicalMaterial per mesh
      let mat = mesh.userData[UD.managedMaterial] as
        | THREE.MeshPhysicalMaterial
        | undefined;
      if (!(mat instanceof THREE.MeshPhysicalMaterial)) {
        const source = getFirstMaterial(mesh.material);
        const origColor =
          source && "color" in source && source.color instanceof THREE.Color
            ? source.color.clone()
            : new THREE.Color(0xffffff);
        mat = new THREE.MeshPhysicalMaterial({
          color: origColor,
          roughness:
            source instanceof THREE.MeshStandardMaterial
              ? source.roughness
              : customization.roughness,
          metalness:
            source instanceof THREE.MeshStandardMaterial
              ? source.metalness
              : customization.metalness,
          side: THREE.FrontSide,
        });
        mesh.userData[UD.managedMaterial] = mat;
      }

      mat.color.set(overrideHex ?? customization.color);
      mat.roughness = customization.roughness;
      mat.metalness = customization.metalness;
      mat.needsUpdate = true;
      mesh.material = mat;
    }
  }, [
    bodyMeshes,
    capBodyMesh,
    customization.color,
    customization.metalness,
    customization.roughness,
    globalMaterialOverride,
    meshColorOverrides,
  ]);

  // ─── Cap visibility ────────────────────────────────────────────────────────
  useEffect(() => {
    if (capBodyMesh) capBodyMesh.visible = !disableCap;
    if (capLabelMesh) capLabelMesh.visible = !disableCap;
  }, [capBodyMesh, capLabelMesh, disableCap]);

  // ─── Cap rotation ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!capBodyMesh) return;
    capBodyMesh.rotation.y = (capRotationAngle * Math.PI) / 180;
  }, [capBodyMesh, capRotationAngle]);

  // ─── Label surface sync — shared hook eliminates ~60 lines of duplication ──
  useLabelSurface(
    mainLabelMesh,
    textureCanvas,
    layers,
    customization.labelFinish.finishes,
    false,
    UD.labelMaterial,
  );
  useLabelSurface(
    capLabelMesh,
    capTextureCanvas ?? null,
    capLayers,
    customization.labelFinish.finishes,
    Boolean(disableCap),
    UD.capLabelMaterial,
  );

  // ─── Notify parent of bounds + target mesh info ────────────────────────────
  useEffect(() => {
    onMeshesReady?.(allMeshes.map((m) => ({ id: m.uuid, name: m.name })));

    if (visualBounds) onBoundsReady?.(translateBounds(visualBounds));

    if (mainLabelMesh) {
      const mb = new THREE.Box3().setFromObject(mainLabelMesh);
      const tb = translateBounds(mb);
      const modelSize = (visualBounds ?? mb).getSize(new THREE.Vector3());
      onTargetFound?.({
        center: toVec3(tb.getCenter(new THREE.Vector3())),
        size: toVec3(tb.getSize(new THREE.Vector3())),
        uvBounds:
          extractUvBoundsFromGeometry(mainLabelMesh.geometry) ?? undefined,
        modelSize: toVec3(modelSize),
        modelUrl,
        meshId: mainLabelMesh.uuid,
        meshName: mainLabelMesh.name,
        meshColor: getMeshOriginalColorHex(mainLabelMesh),
      });
    }

    onCapMeshPresenceChange?.(Boolean(capBodyMesh));
    onCapPresenceChange?.(Boolean(capLabelMesh) || Boolean(capBodyMesh));

    if (capLabelMesh) {
      const mb = new THREE.Box3().setFromObject(capLabelMesh);
      const tb = translateBounds(mb);
      onCapTargetFound?.({
        uvBounds:
          extractUvBoundsFromGeometry(capLabelMesh.geometry) ?? undefined,
        size: toVec3(tb.getSize(new THREE.Vector3())),
        center: toVec3(tb.getCenter(new THREE.Vector3())),
        modelUrl,
        meshId: capLabelMesh.uuid,
        meshName: capLabelMesh.name,
        meshColor: getMeshOriginalColorHex(capLabelMesh),
      });
    }

    onModelReady?.();
  }, [
    allMeshes,
    capBodyMesh,
    capLabelMesh,
    mainLabelMesh,
    modelUrl,
    onBoundsReady,
    onCapMeshPresenceChange,
    onCapPresenceChange,
    onCapTargetFound,
    onMeshesReady,
    onModelReady,
    onTargetFound,
    translateBounds,
    visualBounds,
  ]);

  // ─── Comprehensive cleanup on unmount ─────────────────────────────────────
  useEffect(
    () => () => {
      for (const mesh of allMeshes) {
        // Dispose all viewer-created materials
        disposeMaterial(mesh.userData[UD.managedMaterial] ?? null);
        disposeMaterial(mesh.userData[UD.labelMaterial] ?? null);
        disposeMaterial(mesh.userData[UD.capLabelMaterial] ?? null);
        // Dispose the deep-cloned original material (would otherwise leak)
        disposeMaterial(mesh.userData[UD.originalMaterial] ?? null);
        // Dispose the deep-cloned geometry (from deepCloneScene)
        mesh.geometry?.dispose();
      }
    },
    [allMeshes],
  );

  return (
    <group position={[modelOffset.x, modelOffset.y, modelOffset.z]}>
      <primitive object={scene} />
    </group>
  );
});

// ─── Product3DViewer ───────────────────────────────────────────────────────────

export const Product3DViewer = forwardRef<
  Product3DViewerHandle,
  Product3DViewerProps
>(function Product3DViewer(props, ref) {
  const {
    activeTool,
    autoRotate,
    cameraViewAction,
    className,
    dpr,
    enableShadows,
    onCanvasReady,
    preserveDrawingBuffer,
    viewerRole,
    zoomAction,
  } = props;

  const cameraRef = useRef<THREE.Camera | null>(null);
  const controlsRef = useRef<ViewerControlsHandle | null>(null);
  const frameCountRef = useRef(0);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const selectableMeshesRef = useRef<THREE.Mesh[]>([]);
  const [modelBounds, setModelBounds] = useState<THREE.Box3 | null>(null);

  const shadowMapsEnabled = Boolean(enableShadows && viewerRole === "main");

  const resetCamera = useCallback(() => {
    const camera = cameraRef.current as THREE.PerspectiveCamera | null;
    const controls = controlsRef.current;
    if (!camera || !controls || !modelBounds) return;
    const center = modelBounds.getCenter(new THREE.Vector3());
    const distance = computeFitDistance(modelBounds, camera, viewerRole);
    const preset = CAMERA_VIEW_PRESETS.find((e) => e.id === "front-right");
    if (!preset) return;
    const position = new THREE.Vector3()
      .setFromSpherical(
        new THREE.Spherical(distance, preset.polar, preset.azimuth),
      )
      .add(center);
    camera.position.copy(position);
    controls.target.copy(center);
    controls.update();
  }, [modelBounds, viewerRole]);

  useImperativeHandle(
    ref,
    () => ({
      getCanvas: () => rendererRef.current?.domElement ?? null,
      getRenderer: () => rendererRef.current,
      getEngine: () => rendererRef.current,
      getScene: () => sceneRef.current,
      getFrameCount: () => frameCountRef.current,
      resetCamera,
      captureScreenshot: (
        bgHex?: string | null,
        mimeType = "image/png",
        quality = 1,
      ) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        const prev = scene.background;
        if (bgHex) scene.background = new THREE.Color(bgHex);
        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL(mimeType, quality);
        if (bgHex) {
          scene.background = prev;
          renderer.render(scene, camera);
        }
        return dataUrl;
      },
    }),
    [resetCamera],
  );

  const handleBoundsReady = useCallback((bounds: THREE.Box3) => {
    setModelBounds(bounds.clone());
  }, []);

  const handleCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      gl.outputColorSpace = THREE.SRGBColorSpace;
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1;
      gl.shadowMap.enabled = shadowMapsEnabled;
      gl.shadowMap.type = THREE.PCFSoftShadowMap;
      gl.setClearColor("#000000", 0);
      onCanvasReady?.(gl.domElement);
    },
    [onCanvasReady, shadowMapsEnabled],
  );

  return (
    <div
      className={`relative overflow-hidden${className ? ` ${className}` : ""}`}
    >
      <Canvas
        camera={{ fov: 45, near: 0.01, far: 500 }}
        dpr={dpr ?? 1}
        shadows={shadowMapsEnabled}
        gl={{
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: preserveDrawingBuffer ?? false,
        }}
        onCreated={handleCreated}
        className="absolute inset-0"
      >
        <RendererSync
          cameraRef={cameraRef}
          frameCountRef={frameCountRef}
          rendererRef={rendererRef}
          sceneRef={sceneRef}
        />

        <SceneLighting
          deviceTier={props.deviceTier}
          enableShadows={shadowMapsEnabled}
          modelBounds={modelBounds}
          viewerRole={viewerRole}
        />
        <StudioStage
          backgroundSettings={props.backgroundSettings}
          enableShadows={shadowMapsEnabled}
          modelBounds={modelBounds}
          viewerRole={viewerRole}
        />
        <Environment preset="studio" />

        {props.modelUrl ? (
          <Suspense fallback={null}>
            <ProductModel
              capLayers={props.capLayers}
              capRotationAngle={props.capRotationAngle}
              capTextureCanvas={props.capTextureCanvas}
              customization={props.customization}
              disableCap={props.disableCap}
              enableShadows={shadowMapsEnabled}
              globalMaterialOverride={props.globalMaterialOverride}
              layers={props.layers}
              meshColorOverrides={props.meshColorOverrides}
              modelUrl={props.modelUrl}
              onBoundsReady={handleBoundsReady}
              onCapMeshPresenceChange={props.onCapMeshPresenceChange}
              onCapPresenceChange={props.onCapPresenceChange}
              onCapTargetFound={props.onCapTargetFound}
              onMeshesReady={props.onMeshesReady}
              onModelReady={props.onModelReady}
              onTargetFound={props.onTargetFound}
              printAreaMeshName={props.printAreaMeshName}
              selectableMeshesRef={selectableMeshesRef}
              textureCanvas={props.textureCanvas}
            />
          </Suspense>
        ) : null}

        <ViewerInteractionBridge
          activeTool={activeTool}
          onMeshSelect={props.onMeshSelect}
          selectableMeshesRef={selectableMeshesRef}
          viewerRole={viewerRole}
        />

        <CameraController
          activeTool={activeTool}
          autoRotate={autoRotate}
          cameraViewAction={cameraViewAction}
          controlsRef={controlsRef}
          modelBounds={modelBounds}
          onPoseChange={props.onCameraPoseChange}
          viewerRole={viewerRole}
          zoomAction={zoomAction}
        />
      </Canvas>
    </div>
  );
});

Product3DViewer.displayName = "Product3DViewer";

export const MemoizedProduct3DViewer = memo(Product3DViewer);
