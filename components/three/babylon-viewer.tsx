"use client";

/**
 * BabylonViewer – Clean rebuild from scratch.
 *
 * A single imperative Babylon.js component that handles:
 *   • Engine, Scene, Camera, Lights, Environment
 *   • GLB model loading (Draco-compressed) with auto-fit framing
 *   • Label texture overlay (DecalShell clone pattern)
 *   • Cap texture overlay
 *   • Material customization (color, roughness, metalness)
 *   • Label finish effects
 *   • Animations for recording
 *   • Camera presets, zoom, auto-rotate
 *   • Background settings
 *   • Pointer / mesh selection
 *   • Adaptive quality by device tier
 */
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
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
import { Animation } from "@babylonjs/core/Animations/animation";
import { CubicEase, EasingFunction } from "@babylonjs/core/Animations/easing";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
/* ------------------------------------------------------------------ */
/*  Babylon.js imports                                                 */
/* ------------------------------------------------------------------ */
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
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
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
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
/*  Props & Handle                                                     */
/* ------------------------------------------------------------------ */
export interface BabylonViewerProps {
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

export interface BabylonViewerHandle {
  getCanvas: () => HTMLCanvasElement | null;
  getEngine: () => Engine | null;
  getScene: () => Scene | null;
  resetCamera: () => void;
  /**
   * Force a synchronous render then capture the canvas as a data-URL.
   * Works regardless of `preserveDrawingBuffer`.
   * @param bgHex  Optional opaque background hex (e.g. "#ffffff"). If omitted the current scene clear colour is used.
   * @param mimeType  e.g. "image/png" (default), "image/jpeg", "image/webp"
   * @param quality  0-1 quality for lossy formats
   */
  captureScreenshot: (
    bgHex?: string | null,
    mimeType?: string,
    quality?: number,
  ) => string | null;
}

type MeshCandidate = {
  mesh: Mesh;
  size: Vector3;
  volume: number;
  vertexCount: number;
  nameLower: string;
  centerY: number;
  dims: [number, number, number];
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Canonical main print area mesh names (lowercase). */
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

/** Canonical top-cap print surface mesh names (lowercase). */
const CAP_PRINT_SURFACE_NAMES = new Set([
  "circle001",
  "circle.001",
  "circle 001",
  "circle",
]);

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

function toVec3(v: Vector3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function isCapMesh(name?: string): boolean {
  if (!name) return false;
  const n = name.toLowerCase().trim();

  // Never treat a main print area mesh as cap
  if (MAIN_PRINT_AREA_NAMES.has(n)) return false;

  // Dedicated print planes/surfaces above the cap are not the cap geometry.
  if (isCapPrintSurfaceMesh(n)) return false;

  // Common cap mesh naming patterns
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
    // More flexible pattern matching
    n.includes("cap") ||
    (n.includes("top") && !n.includes("body") && !n.includes("bottle"))
  );
}

function isCapRotationMesh(name?: string): boolean {
  if (!isCapMesh(name)) return false;
  const n = name?.toLowerCase().trim() ?? "";
  // Avoid rotating print planes / decal targets that may sit on top of the cap.
  if (
    n.includes("label") ||
    n.includes("decal") ||
    n.includes("print") ||
    n.includes("sticker") ||
    n.includes("logo") ||
    n.includes("text") ||
    n.includes("uv") ||
    n.includes("plane")
  ) {
    return false;
  }
  return true;
}

function buildMeshCandidate(mesh: Mesh): MeshCandidate | null {
  const bi = mesh.getBoundingInfo();
  if (!bi) return null;

  const size = bi.boundingBox.maximumWorld.subtract(
    bi.boundingBox.minimumWorld,
  );
  const dims = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)].sort(
    (a, b) => a - b,
  ) as [number, number, number];

  return {
    mesh,
    size,
    volume: Math.abs(size.x * size.y * size.z),
    vertexCount: mesh.getTotalVertices?.() ?? 0,
    nameLower: mesh.name?.toLowerCase().trim() ?? "",
    centerY: bi.boundingBox.centerWorld.y,
    dims,
  };
}

function resolveEmbossedCapOverlayMeshIds(
  candidates: MeshCandidate[],
): Set<number> {
  if (candidates.length < 2) return new Set();

  const topCenterY = Math.max(
    ...candidates.map((candidate) => candidate.centerY),
  );
  const bottomCenterY = Math.min(
    ...candidates.map((candidate) => candidate.centerY),
  );
  const centerSpan = Math.max(topCenterY - bottomCenterY, 0.0001);
  const overallFootprint = Math.max(
    ...candidates.map((candidate) =>
      Math.max(candidate.dims[1], candidate.dims[2]),
    ),
    0.0001,
  );
  const overlayIds = new Set<number>();

  for (const candidate of candidates) {
    const footprint = Math.max(candidate.dims[1], candidate.dims[2]);
    const thickness = candidate.dims[0];
    const thinness = thickness / Math.max(candidate.dims[2], 0.0001);
    const verticalRatio = (candidate.centerY - bottomCenterY) / centerSpan;
    const coverage = footprint / overallFootprint;

    if (candidate.vertexCount < 20000) continue;
    if (verticalRatio < 0.76) continue;
    if (thinness > 0.28) continue;
    if (coverage < 0.68) continue;
    if (
      candidate.nameLower.includes("plane") ||
      hasPrintSurfaceHint(candidate.nameLower)
    ) {
      continue;
    }

    const hasSupportingMeshUnderneath = candidates.some((other) => {
      if (other.mesh.uniqueId === candidate.mesh.uniqueId) return false;
      if (other.centerY >= candidate.centerY) return false;
      if (other.vertexCount <= 0) return false;
      if (
        other.nameLower.includes("plane") ||
        hasPrintSurfaceHint(other.nameLower)
      ) {
        return false;
      }

      const otherFootprint = Math.max(other.dims[1], other.dims[2]);
      const footprintDelta =
        Math.abs(otherFootprint - footprint) / Math.max(footprint, 0.0001);
      const verticalGap = candidate.centerY - other.centerY;

      return (
        footprintDelta < 0.18 &&
        other.dims[0] > thickness * 2.2 &&
        verticalGap < centerSpan * 0.3
      );
    });

    if (hasSupportingMeshUnderneath) {
      overlayIds.add(candidate.mesh.uniqueId);
    }
  }

  return overlayIds;
}

function resolveMainPrintTarget(
  candidates: MeshCandidate[],
  explicitName?: string,
): MeshCandidate | null {
  if (candidates.length === 0) return null;

  const normalizedExplicitName = explicitName?.toLowerCase().trim();
  if (normalizedExplicitName) {
    const explicitMatch = candidates.find(
      (candidate) => candidate.nameLower === normalizedExplicitName,
    );
    if (explicitMatch) return explicitMatch;
  }

  const hintedCandidates = candidates.filter((candidate) =>
    hasMainPrintSurfaceHint(candidate.nameLower),
  );
  const scoringPool =
    hintedCandidates.length > 0 ? hintedCandidates : candidates;
  const maxVolume = Math.max(
    ...scoringPool.map((candidate) => candidate.volume || 0),
  );
  const overallDims = scoringPool.reduce<[number, number, number]>(
    (acc, candidate) => [
      Math.max(acc[0], candidate.dims[0]),
      Math.max(acc[1], candidate.dims[1]),
      Math.max(acc[2], candidate.dims[2]),
    ],
    [0.0001, 0.0001, 0.0001],
  );

  let bestCandidate: MeshCandidate | null = null;
  let bestScore = -Infinity;

  for (const candidate of scoringPool) {
    const [minDim, midDim, maxDim] = candidate.dims;
    const thinness = maxDim > 0 ? minDim / maxDim : 0;
    const volumeRatio = maxVolume > 0 ? candidate.volume / maxVolume : 0;
    const midCoverage = midDim / Math.max(overallDims[1], 0.0001);
    const maxCoverage = maxDim / Math.max(overallDims[2], 0.0001);
    const n = candidate.nameLower;

    let score = 0;

    if (MAIN_PRINT_AREA_NAMES.has(n)) {
      score += 200;
    }
    if (
      n.includes("label") ||
      n.includes("print") ||
      n.includes("decal") ||
      n.includes("target") ||
      n.includes("uv")
    ) {
      score += 90;
    }
    if (n.includes("plane")) score += 70;
    if (n.includes("cylinder")) score += 15;
    if (n.includes("cap") || n.includes("lid") || n.includes("top")) {
      score -= 120;
    }

    if (thinness < 0.18) score += 26;
    else if (thinness < 0.32) score += 14;

    if (midCoverage < 0.45) score -= 65;
    if (maxCoverage < 0.55) score -= 65;
    if (midCoverage > 0.72 && maxCoverage > 0.72) score += 18;

    if (hintedCandidates.length === 0) {
      score += volumeRatio * 100;
    } else if (scoringPool.length > 1) {
      if (volumeRatio < 0.8) score += 12;
      if (volumeRatio > 0.96 && !hasPrintSurfaceHint(n)) score -= 8;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  return bestCandidate ?? candidates[0] ?? null;
}

function resolveTopPrintTarget(
  topSurfaceCandidates: MeshCandidate[],
  comparisonPool: MeshCandidate[],
  mainTargetCandidate: MeshCandidate | null,
  capGeometryCandidates: MeshCandidate[],
): MeshCandidate | null {
  if (topSurfaceCandidates.length === 0) return null;

  const scoringPool =
    comparisonPool.length > 0 ? comparisonPool : topSurfaceCandidates;
  const maxCenterY = Math.max(
    ...scoringPool.map((candidate) => candidate.centerY),
    0.0001,
  );
  const minCenterY = Math.min(
    ...scoringPool.map((candidate) => candidate.centerY),
    0,
  );
  const centerSpan = Math.max(maxCenterY - minCenterY, 0.0001);
  const overallDims = scoringPool.reduce<[number, number, number]>(
    (acc, candidate) => [
      Math.max(acc[0], candidate.dims[0]),
      Math.max(acc[1], candidate.dims[1]),
      Math.max(acc[2], candidate.dims[2]),
    ],
    [0.0001, 0.0001, 0.0001],
  );
  const capAnchor =
    [...capGeometryCandidates].sort((a, b) => b.centerY - a.centerY)[0] ?? null;

  let bestCandidate: MeshCandidate | null = null;
  let bestScore = -Infinity;

  for (const candidate of topSurfaceCandidates) {
    if (
      mainTargetCandidate &&
      candidate.mesh.uniqueId === mainTargetCandidate.mesh.uniqueId
    ) {
      continue;
    }

    const n = candidate.nameLower;
    const verticalRatio = (candidate.centerY - minCenterY) / centerSpan;
    const midCoverage = candidate.dims[1] / Math.max(overallDims[1], 0.0001);
    const maxCoverage = candidate.dims[2] / Math.max(overallDims[2], 0.0001);
    const anchorDeltaRatio = capAnchor
      ? Math.abs(candidate.centerY - capAnchor.centerY) / centerSpan
      : 0;

    let score = verticalRatio * 90 + midCoverage * 18 + maxCoverage * 12;

    if (CAP_PRINT_SURFACE_NAMES.has(n)) score += 180;
    if (n.includes("cap") || n.includes("lid") || n.includes("cover")) {
      score += 60;
    }
    if (n.includes("top")) score += 45;
    if (n.includes("circle") || n.includes("disc")) score += 24;
    if (capAnchor) score -= anchorDeltaRatio * 45;
    if (
      mainTargetCandidate &&
      candidate.centerY <= mainTargetCandidate.centerY
    ) {
      score -= 80;
    }
    if (midCoverage < 0.08 || maxCoverage < 0.08) score -= 90;

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  return bestCandidate;
}

function getAutoFramePaddingMultiplier(
  renderWidth: number,
  renderHeight: number,
): number {
  const aspect = renderWidth / Math.max(renderHeight, 1);
  const isMobilePortrait = renderWidth <= 768 && renderHeight > renderWidth;

  // Start with a little more breathing room so the model opens slightly smaller
  // and stays comfortably inside the viewport on embedded Shopify pages.
  let padding = isMobilePortrait ? 1.92 : 1.78;

  // For square-ish or portrait viewports, add extra padding
  // so tall/narrow models don't appear vertically stretched
  if (aspect < 1.3) {
    padding += (1.3 - aspect) * 0.45;
  }

  return padding;
}

function applyWheelZoom(camera: ArcRotateCamera, event: WheelEvent): void {
  const modeMultiplier =
    event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1;
  const normalizedDelta = event.deltaY * modeMultiplier;
  const factor = Math.exp(normalizedDelta * 0.00105);
  const lowerLimit = camera.lowerRadiusLimit ?? 0.05;
  const upperLimit = camera.upperRadiusLimit ?? 9999;

  camera.radius = Math.min(
    Math.max(camera.radius * factor, lowerLimit),
    upperLimit,
  );
}

function getMeshColor(mesh: AbstractMesh): string | undefined {
  const mat = mesh.material;
  if (!mat) return undefined;
  if (mat instanceof PBRMaterial) return mat.albedoColor?.toHexString();
  if (mat instanceof StandardMaterial) return mat.diffuseColor?.toHexString();
  return undefined;
}

/** Extract UV min/max/center bounds from a mesh's UV set. */
function extractMeshUvBounds(mesh: Mesh): UvBounds | null {
  const uvData = mesh.getVerticesData(VertexBuffer.UVKind);
  if (!uvData || uvData.length < 2) return null;
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (let i = 0; i < uvData.length; i += 2) {
    const u = uvData[i];
    const v = uvData[i + 1];
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  // Clamp to [0,1] for safety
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

function safeDisposed(mat: PBRMaterial | null | undefined): boolean {
  if (!mat) return true;
  const m = mat as unknown as { isDisposed?: boolean | (() => boolean) };
  return typeof m.isDisposed === "function"
    ? m.isDisposed()
    : Boolean(m.isDisposed);
}

function canvasHasVisiblePixels(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  const { width, height } = canvas;
  if (width === 0 || height === 0) return false;
  const data = ctx.getImageData(0, 0, width, height).data;
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] > 4) return true;
  }
  return false;
}

function analyzeCanvasTexture(canvas: HTMLCanvasElement): {
  signature: string;
  hasVisible: boolean;
} {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { width, height } = canvas;
  if (!ctx || width === 0 || height === 0) {
    return { signature: "0x0:empty", hasVisible: false };
  }

  // Fast sparse sampling to avoid full texture scans on every edit frame.
  const cols = Math.min(8, Math.max(3, Math.floor(width / 128) + 2));
  const rows = Math.min(8, Math.max(3, Math.floor(height / 128) + 2));
  let hash = 2166136261 >>> 0;
  let sampledVisible = false;

  const samplePoint = (x: number, y: number) => {
    const px = Math.min(width - 1, Math.max(0, x));
    const py = Math.min(height - 1, Math.max(0, y));
    const data = ctx.getImageData(px, py, 1, 1).data;
    hash ^= data[0] ?? 0;
    hash = Math.imul(hash, 16777619);
    hash ^= data[1] ?? 0;
    hash = Math.imul(hash, 16777619);
    hash ^= data[2] ?? 0;
    hash = Math.imul(hash, 16777619);
    hash ^= data[3] ?? 0;
    hash = Math.imul(hash, 16777619);
    if ((data[3] ?? 0) > 4) sampledVisible = true;
  };

  for (let row = 0; row < rows; row++) {
    const y = Math.round((row / Math.max(1, rows - 1)) * (height - 1));
    for (let col = 0; col < cols; col++) {
      const x = Math.round((col / Math.max(1, cols - 1)) * (width - 1));
      samplePoint(x, y);
    }
  }

  samplePoint(Math.floor(width / 2), Math.floor(height / 2));
  samplePoint(Math.floor(width * 0.25), Math.floor(height * 0.5));
  samplePoint(Math.floor(width * 0.75), Math.floor(height * 0.5));

  if (sampledVisible) {
    return {
      signature: `${width}x${height}:${(hash >>> 0).toString(16)}:1`,
      hasVisible: true,
    };
  }

  // Fallback to exact alpha scan only when sparse sampling looks empty.
  // This preserves correctness for very small/thin artwork.
  return {
    signature: `${width}x${height}:${(hash >>> 0).toString(16)}:0`,
    hasVisible: canvasHasVisiblePixels(canvas),
  };
}

function colorSaturation(c: Color3): number {
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  if (max <= 0) return 0;
  return (max - min) / max;
}

function color3ToCssRgb(color?: Color3 | null) {
  if (!color) return "rgb(255,255,255)";
  const r = Math.round(Math.max(0, Math.min(1, color.r)) * 255);
  const g = Math.round(Math.max(0, Math.min(1, color.g)) * 255);
  const b = Math.round(Math.max(0, Math.min(1, color.b)) * 255);
  return `rgb(${r},${g},${b})`;
}

function color3FromHexSafe(
  hex?: string | null,
  fallback = new Color3(1, 1, 1),
) {
  if (!hex) return fallback.clone();
  try {
    return Color3.FromHexString(hex);
  } catch {
    return fallback.clone();
  }
}

function hasRenderableLayerContent(layers?: DesignLayer[] | null): boolean {
  if (!layers?.length) return false;
  return layers.some((layer) => {
    if (layer.visible === false || (layer.opacity ?? 1) <= 0) return false;
    if (layer.type === "text") return layer.content.trim().length > 0;
    return Boolean(layer.content);
  });
}

function isDedicatedTargetSurfaceMesh(mesh: Mesh): boolean {
  return (
    isLikelyDedicatedPrintSurfaceMesh(mesh) ||
    isCapPrintSurfaceMesh(mesh.name) ||
    hasPrintSurfaceHint((mesh.name ?? "").toLowerCase().trim())
  );
}

function setDedicatedSurfaceVisibility(
  mesh: Mesh | null,
  shouldShow: boolean,
): void {
  if (!mesh || mesh.isDisposed()) return;
  if (!isDedicatedTargetSurfaceMesh(mesh)) return;
  mesh.isVisible = shouldShow;
  mesh.isPickable = shouldShow;
}

function hasVisibleTextureCanvas(canvas?: HTMLCanvasElement | null): boolean {
  if (!canvas) return false;
  return analyzeCanvasTexture(canvas).hasVisible;
}

function getMeshOriginalBackFaceCulling(mesh: Mesh, fallback = true): boolean {
  const meta = (mesh.metadata ??= {}) as Record<string, unknown>;
  const saved = meta.__originalBackFaceCulling;
  if (typeof saved === "boolean") return saved;

  const mat = mesh.material;
  const current =
    mat instanceof PBRMaterial || mat instanceof StandardMaterial
      ? mat.backFaceCulling
      : fallback;
  meta.__originalBackFaceCulling = current;
  return current;
}

function getMeshOriginalTwoSidedLighting(
  mesh: Mesh,
  fallback = false,
): boolean {
  const meta = (mesh.metadata ??= {}) as Record<string, unknown>;
  const saved = meta.__originalTwoSidedLighting;
  if (typeof saved === "boolean") return saved;

  const mat = mesh.material;
  const current = mat instanceof PBRMaterial ? mat.twoSidedLighting : fallback;
  meta.__originalTwoSidedLighting = current;
  return current;
}

function applyMeshSidedness(
  mesh: Mesh,
  material: PBRMaterial | StandardMaterial,
  forceDoubleSided = false,
): void {
  const originalBackFaceCulling = getMeshOriginalBackFaceCulling(mesh, true);
  const backFaceCulling = forceDoubleSided ? false : originalBackFaceCulling;

  material.backFaceCulling = backFaceCulling;

  if (material instanceof PBRMaterial) {
    const originalTwoSidedLighting = getMeshOriginalTwoSidedLighting(
      mesh,
      false,
    );
    const shouldUseTwoSidedLighting =
      forceDoubleSided || !backFaceCulling || originalTwoSidedLighting;

    material.twoSidedLighting = shouldUseTwoSidedLighting;
    // Imported double-sided solids often look fine in Blender but show black
    // backside facets in Babylon unless normals are forced forward.
    material.forceNormalForward = shouldUseTwoSidedLighting;
  }
}

function getMeshOriginalColorHex(mesh: Mesh): string | undefined {
  const meta = (mesh.metadata ??= {}) as Record<string, unknown>;
  const saved = meta.__originalDisplayColorHex;
  if (typeof saved === "string" && saved) return saved;
  const current = getMeshColor(mesh);
  if (current) meta.__originalDisplayColorHex = current;
  return current;
}

function getCompositeBaseColorForMesh(
  mesh: Mesh,
  customization: CustomizationState,
  overrides: Record<string, string>,
  globalOverride: boolean,
) {
  const overrideHex = overrides[mesh.uniqueId.toString()];
  if (overrideHex) return color3FromHexSafe(overrideHex);
  if (globalOverride) return color3FromHexSafe(customization.color);
  return color3FromHexSafe(getMeshOriginalColorHex(mesh));
}

function isLikelyDedicatedPrintSurfaceMesh(mesh: Mesh): boolean {
  const n = (mesh.name ?? "").toLowerCase();
  if (
    n.includes("label") ||
    n.includes("decal") ||
    n.includes("print") ||
    n.includes("target") ||
    n.includes("uv") ||
    n.includes("plane")
  ) {
    return true;
  }

  const bi = mesh.getBoundingInfo?.();
  if (!bi) return false;
  const size = bi.boundingBox.maximumWorld.subtract(
    bi.boundingBox.minimumWorld,
  );
  const dims = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)].sort(
    (a, b) => a - b,
  );
  const minDim = dims[0] ?? 0;
  const maxDim = dims[2] ?? 1;
  if (maxDim <= 0) return false;

  // Very thin meshes are usually label planes/shells and should preserve alpha.
  return minDim / maxDim < 0.08;
}

function isLikelyGuideMesh(mesh: Mesh): boolean {
  const n = (mesh.name ?? "").toLowerCase().trim();

  // Never hide explicitly-listed print-area or cap meshes
  if (MAIN_PRINT_AREA_NAMES.has(n) || CAP_PRINT_SURFACE_NAMES.has(n))
    return false;
  if (isCapPrintSurfaceMesh(n) || isLikelyDedicatedPrintSurfaceMesh(mesh))
    return false;

  const strongHint =
    n.includes("label") ||
    n.includes("print") ||
    n.includes("decal") ||
    n.includes("uv") ||
    n.includes("guide") ||
    n.includes("target") ||
    n.includes("dieline");
  const weakHint = n.includes("plane") || n.includes("cylinder");
  if (!strongHint && !weakHint) return false;

  const mat = mesh.material;
  if (!mat) return false;

  let alpha = 1;
  let color: Color3 | null = null;
  let hasOpacityTexture = false;

  if (mat instanceof PBRMaterial) {
    alpha = mat.alpha ?? 1;
    color = mat.albedoColor ?? null;
    hasOpacityTexture = Boolean(
      mat.opacityTexture || mat.albedoTexture?.hasAlpha,
    );
  } else if (mat instanceof StandardMaterial) {
    alpha = mat.alpha ?? 1;
    color = mat.diffuseColor ?? null;
    hasOpacityTexture = Boolean(
      mat.opacityTexture || mat.diffuseTexture?.hasAlpha,
    );
  }

  const semiTransparent = alpha < 0.82 || hasOpacityTexture;
  const sat = color ? colorSaturation(color) : 0;
  const vivid = sat > 0.42;

  if (strongHint) return semiTransparent || vivid;
  return semiTransparent && vivid;
}

function getTierLightBudget(
  tier: BabylonViewerProps["deviceTier"],
  viewerRole: BabylonViewerProps["viewerRole"],
) {
  if (viewerRole === "pip") {
    if (tier === "high") return 3;
    if (tier === "mid") return 2;
    return 1;
  }
  if (tier === "high") return 4;
  if (tier === "mid") return 3;
  if (tier === "low") return 2;
  return 1;
}

const RENDER_BASE_MODEL_ONLY = true;
const SHOW_STUDIO_GROUND = true;
const STUDIO_FLOOR_GRID_MESH_NAME = "__studio_floor_grid__";
const STUDIO_SHADOW_BLOB_MESH_NAME = "__studio_shadow_blob__";
const HOVER_BOX_MESH_NAME = "__hover_bbox__";

const MODEL_HELPER_NAME_HINTS = [
  "arrow",
  "axis",
  "axes",
  "backdrop",
  "background",
  "floor",
  "gizmo",
  "ground",
  "helper",
  "locator",
  "origin",
  "pivot",
  "reference",
  "shadow",
  "stage",
  "studio",
];

function shouldShowStudioGround(viewerRole: BabylonViewerProps["viewerRole"]) {
  return SHOW_STUDIO_GROUND && viewerRole === "main";
}

function hasCustomBackground(
  background?: BabylonViewerProps["backgroundSettings"],
) {
  if (!background) return false;
  return Boolean(String(background.value || "").trim());
}

function shouldRenderStudioGround(
  viewerRole: BabylonViewerProps["viewerRole"],
  background?: BabylonViewerProps["backgroundSettings"],
) {
  return shouldShowStudioGround(viewerRole) && !hasCustomBackground(background);
}

function hasHelperNameHint(nameLower: string) {
  return MODEL_HELPER_NAME_HINTS.some((hint) => nameLower.includes(hint));
}

function isLikelySceneHelperMesh(mesh: Mesh): boolean {
  const nameLower = (mesh.name ?? "").toLowerCase().trim();
  if (!nameLower) return false;

  if (
    MAIN_PRINT_AREA_NAMES.has(nameLower) ||
    CAP_PRINT_SURFACE_NAMES.has(nameLower) ||
    isCapPrintSurfaceMesh(nameLower)
  ) {
    return false;
  }

  if (hasHelperNameHint(nameLower)) {
    return true;
  }

  if (
    !(nameLower.includes("plane") || nameLower.includes("card")) ||
    isLikelyDedicatedPrintSurfaceMesh(mesh)
  ) {
    return false;
  }

  const bi = mesh.getBoundingInfo?.();
  if (!bi) return false;
  const size = bi.boundingBox.maximumWorld.subtract(
    bi.boundingBox.minimumWorld,
  );
  const dims = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)].sort(
    (a, b) => a - b,
  );
  const minDim = dims[0] ?? 0;
  const maxDim = dims[2] ?? 0;

  return maxDim > 2 && minDim / Math.max(maxDim, 0.0001) < 0.012;
}

function isStudioHelperMesh(mesh: AbstractMesh) {
  return (
    mesh.name === STUDIO_FLOOR_GRID_MESH_NAME ||
    mesh.name === STUDIO_SHADOW_BLOB_MESH_NAME ||
    mesh.name === HOVER_BOX_MESH_NAME
  );
}

/** Compute axis-aligned bounding box of real geometry meshes */
function computeSceneBounds(meshes: AbstractMesh[]) {
  let min = new Vector3(Infinity, Infinity, Infinity);
  let max = new Vector3(-Infinity, -Infinity, -Infinity);
  let valid = false;

  for (const m of meshes) {
    if (!(m instanceof Mesh)) continue;
    if (!m.getTotalVertices || m.getTotalVertices() === 0) continue;
    m.refreshBoundingInfo({ applySkeleton: false, applyMorph: false });
    const bi = m.getBoundingInfo();
    if (!bi) continue;
    min = Vector3.Minimize(min, bi.boundingBox.minimumWorld);
    max = Vector3.Maximize(max, bi.boundingBox.maximumWorld);
    valid = true;
  }

  if (!valid) {
    min = new Vector3(-1, -1, -1);
    max = new Vector3(1, 1, 1);
  }

  return { min, max, size: max.subtract(min), center: min.add(max).scale(0.5) };
}

const IGNORED_BABYLON_MEMO_PROPS = new Set<keyof BabylonViewerProps>([
  "layers",
  "capLayers",
  "selectedLayerId",
  "onLayerUpdate",
  "onLayerDelete",
  "onLayerDuplicate",
  "onLayerSelect",
  "onLayerRotate",
  // These are often passed inline and don't need to trigger rerenders.
  "onCanvasReady",
  "onError",
  "onRetry",
]);

function areBabylonViewerPropsEqual(
  prev: BabylonViewerProps,
  next: BabylonViewerProps,
) {
  const keys = new Set([
    ...(Object.keys(prev) as Array<keyof BabylonViewerProps>),
    ...(Object.keys(next) as Array<keyof BabylonViewerProps>),
  ]);

  for (const key of keys) {
    if (IGNORED_BABYLON_MEMO_PROPS.has(key)) continue;
    if (prev[key] !== next[key]) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
export const BabylonViewer = memo(
  forwardRef<BabylonViewerHandle, BabylonViewerProps>(
    function BabylonViewer(props, ref) {
      /* ---- Refs ---- */
      const canvasRef = useRef<HTMLCanvasElement>(null);
      const engineRef = useRef<Engine | null>(null);
      const sceneRef = useRef<Scene | null>(null);
      const cameraRef = useRef<ArcRotateCamera | null>(null);
      const rootNodeRef = useRef<TransformNode | null>(null);
      const loadedMeshesRef = useRef<AbstractMesh[]>([]);
      const mainTargetMeshRef = useRef<Mesh | null>(null);
      const topTargetMeshRef = useRef<Mesh | null>(null);
      const prevModelUrlRef = useRef("");
      const modelLoadTokenRef = useRef(0);
      const shellMeshRef = useRef<Mesh | null>(null);
      const capShellMeshRef = useRef<Mesh | null>(null);
      const labelTextureRef = useRef<DynamicTexture | null>(null);
      const capTextureRef = useRef<DynamicTexture | null>(null);
      const shellMatRef = useRef<PBRMaterial | null>(null);
      const capShellMatRef = useRef<PBRMaterial | null>(null);
      const shadowGenRef = useRef<ShadowGenerator | null>(null);
      const studioFloorRef = useRef<Mesh | null>(null);
      const studioFloorMaterialRef = useRef<StandardMaterial | null>(null);
      const studioShadowBlobRef = useRef<Mesh | null>(null);
      const studioShadowBlobMaterialRef = useRef<StandardMaterial | null>(null);
      const hoverBoxRef = useRef<Mesh | null>(null);
      const hoverBoxMatRef = useRef<StandardMaterial | null>(null);
      const canvasVisibleRef = useRef(true);
      const lastLabelTextureSignatureRef = useRef<string | null>(null);
      const lastCapTextureSignatureRef = useRef<string | null>(null);
      const recentInteractionUntilRef = useRef(0);
      const panMaxDistanceRef = useRef(1.0);
      /** Vertical center of the model after bottom-alignment (for camera targeting). */
      const modelCenterYRef = useRef(0);

      // Tracks an in-progress hand-tool drag
      const handDragRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        startTarget: Vector3;
      } | null>(null);

      // Latest props — avoids re-creating closures
      const propsRef = useRef(props);
      propsRef.current = props;

      const applyCameraToolMode = useCallback(
        (
          camera: ArcRotateCamera,
          activeTool: BabylonViewerProps["activeTool"],
          _deviceTier: BabylonViewerProps["deviceTier"],
        ) => {
          const canvas = canvasRef.current;
          if (!canvas) return;

          if (activeTool === "hand") {
            // Fully detach Babylon's camera control.
            // Our custom pointer/wheel listeners (below) own ALL input in hand mode.
            camera.detachControl();
            // Clear any orbit inertia so the model doesn't keep spinning.
            camera.inertialAlphaOffset = 0;
            camera.inertialBetaOffset = 0;
            camera.inertialRadiusOffset = 0;
          } else {
            // Re-attach Babylon control for orbit (select mode).
            camera.attachControl(canvas, true);
            camera.panningSensibility = 0; // no babylon panning
            camera.panningInertia = 0;
            camera.angularSensibilityX = 500;
            camera.angularSensibilityY = 500;
          }
        },
        [],
      );

      useImperativeHandle(
        ref,
        () => ({
          getCanvas: () => canvasRef.current,
          getEngine: () => engineRef.current,
          getScene: () => sceneRef.current,
          resetCamera: () => {
            const camera = cameraRef.current;
            if (!camera) return;
            camera.setTarget(new Vector3(0, modelCenterYRef.current, 0));
            camera.alpha = Math.PI / 4;
            camera.beta = Math.PI / 3;
            if (loadedMeshesRef.current.length > 0) {
              const cb = computeSceneBounds(loadedMeshesRef.current);
              const fovY = camera.fov;
              const eng = engineRef.current;
              const aspect =
                (eng?.getRenderWidth() ?? 1) / (eng?.getRenderHeight() ?? 1);
              let framePadding = getAutoFramePaddingMultiplier(
                eng?.getRenderWidth() ?? 1,
                eng?.getRenderHeight() ?? 1,
              );
              const modelMaxHoriz = Math.max(cb.size.x, cb.size.z, 0.001);
              const heightToWidthRatio = cb.size.y / modelMaxHoriz;
              if (heightToWidthRatio > 1.5) {
                framePadding += Math.min(
                  (heightToWidthRatio - 1.5) * 0.25,
                  0.6,
                );
              }
              const fovX = 2 * Math.atan(Math.tan(fovY * 0.5) * aspect);
              const dForH = (cb.size.y * 0.5) / Math.tan(fovY * 0.5);
              const dForW = (cb.size.x * 0.5) / Math.tan(fovX * 0.5);
              const radius =
                Math.max(dForH, dForW, cb.size.z * 0.5) * framePadding;
              camera.lowerRadiusLimit = Math.max(radius * 0.3, 0.01);
              camera.upperRadiusLimit = radius * 4;
              camera.radius = radius;
            }
          },
          captureScreenshot: (
            bgHex?: string | null,
            mimeType = "image/png",
            quality?: number,
          ): string | null => {
            const scene = sceneRef.current;
            const engine = engineRef.current;
            const canvas = canvasRef.current;
            if (!scene || !engine || !canvas) return null;

            // Temporarily hide helper meshes (hover box, gizmo)
            const hoverBox = hoverBoxRef.current;
            const wasHoverVisible = hoverBox?.isEnabled() ?? false;
            if (hoverBox) hoverBox.setEnabled(false);
            // Optionally swap to an opaque background
            const prevClear = scene.clearColor.clone();
            if (bgHex) {
              scene.clearColor = Color4.FromHexString(
                bgHex.length === 7 ? bgHex + "ff" : bgHex,
              );
            }

            // Force a synchronous render so the buffer is fresh
            scene.render();

            const dataUrl = canvas.toDataURL(mimeType, quality);

            // Restore
            scene.clearColor = prevClear;
            if (hoverBox) hoverBox.setEnabled(wasHoverVisible);

            return dataUrl;
          },
        }),
        [],
      );

      /* ============================================================ */
      /*  ENGINE + SCENE (once)                                        */
      /* ============================================================ */
      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const p = propsRef.current;
        const lightBudget = getTierLightBudget(p.deviceTier, p.viewerRole);
        const ultraLowTier = p.deviceTier === "ultra-low";

        // --- Engine ---
        const pipHighQualityMode =
          p.viewerRole === "pip" &&
          p.renderQuality === "full" &&
          !p.lowPerformanceMode &&
          (p.deviceTier === "mid" || p.deviceTier === "high");
        const antialias =
          p.viewerRole === "pip"
            ? p.deviceTier === "mid" || p.deviceTier === "high"
            : p.deviceTier === "mid" || p.deviceTier === "high";
        const engine = new Engine(canvas, antialias, {
          preserveDrawingBuffer: p.preserveDrawingBuffer ?? false,
          powerPreference:
            p.deviceTier === "ultra-low" || p.deviceTier === "low"
              ? "low-power"
              : "high-performance",
          stencil: false,
          adaptToDeviceRatio: true,
        });

        const maxDprByTier: Record<string, number> = {
          "ultra-low": 0.65,
          low: 0.85,
          mid: 1.05,
          high: 1.2,
        };
        const dprCap =
          p.viewerRole === "pip"
            ? pipHighQualityMode
              ? p.deviceTier === "high"
                ? 1.25
                : 1.1
              : 1.0
            : (maxDprByTier[p.deviceTier ?? "mid"] ?? 1.0);
        const baseDpr = Math.max(0.45, Math.min(p.dpr ?? 1, dprCap));
        const minAdaptiveDpr = Math.max(
          0.45,
          p.viewerRole === "pip" ? baseDpr * 0.8 : baseDpr * 0.58,
        );
        let activeDpr = baseDpr;
        const applyDpr = (nextDpr: number) => {
          activeDpr = Math.max(minAdaptiveDpr, Math.min(nextDpr, baseDpr));
          engine.setHardwareScalingLevel(1 / Math.max(0.45, activeDpr));
        };
        applyDpr(
          Math.max(
            minAdaptiveDpr,
            baseDpr * (p.viewerRole === "pip" ? 0.88 : 0.74),
          ),
        );
        engineRef.current = engine;

        if (p.viewerRole) canvas.dataset.viewerRole = p.viewerRole;
        p.onCanvasReady?.(canvas);

        // --- Scene ---
        const scene = new Scene(engine);
        scene.clearColor = new Color4(0, 0, 0, 0);
        scene.ambientColor = new Color3(0.2, 0.2, 0.2);
        scene.skipPointerMovePicking = p.viewerRole === "pip";
        scene.imageProcessingConfiguration.isEnabled = true;
        scene.imageProcessingConfiguration.applyByPostProcess = false;
        scene.imageProcessingConfiguration.toneMappingEnabled =
          !p.lowPerformanceMode &&
          !ultraLowTier &&
          (p.viewerRole !== "pip" || p.renderQuality === "full");
        scene.imageProcessingConfiguration.exposure = ultraLowTier
          ? 1.0
          : p.viewerRole === "pip"
            ? 1.04
            : 1.08;
        scene.imageProcessingConfiguration.contrast = ultraLowTier
          ? 1.0
          : p.viewerRole === "pip"
            ? 1.06
            : 1.12;
        sceneRef.current = scene;

        // --- Camera ---
        const preset =
          MODEL_PRESETS[p.currentCategory] ?? MODEL_PRESETS.default;
        const cp = preset.cameraPos ?? [3, 2, 5];
        const camera = new ArcRotateCamera(
          "camera",
          Math.atan2(cp[0], cp[2]),
          Math.acos(cp[1] / Math.sqrt(cp[0] ** 2 + cp[1] ** 2 + cp[2] ** 2)),
          Math.sqrt(cp[0] ** 2 + cp[1] ** 2 + cp[2] ** 2),
          Vector3.Zero(),
          scene,
        );
        camera.minZ = 0.001;
        camera.fov = (40 * Math.PI) / 180;
        const initialRadius = camera.radius;
        camera.lowerRadiusLimit = Math.max(initialRadius * 0.45, 0.05);
        camera.upperRadiusLimit = Math.max(
          initialRadius * 3.5,
          initialRadius + 1,
        );

        // Enable massive vertical rotation around the model (so you can view the top and bottom easily)
        camera.lowerBetaLimit = 0.1; // Almost directly above
        camera.upperBetaLimit = Math.PI - 0.1; // Almost directly below

        camera.wheelPrecision = 50;
        camera.pinchPrecision = 50;
        camera.wheelDeltaPercentage = 0.012;
        camera.pinchDeltaPercentage = 0.012;
        if (p.deviceTier === "ultra-low") {
          camera.wheelPrecision = 80;
          camera.pinchPrecision = 80;
          camera.inertia = 0.75;
        } else if (p.deviceTier === "low") {
          camera.inertia = 0.82;
        }
        camera.attachControl(canvas, true);
        applyCameraToolMode(camera, p.activeTool, p.deviceTier);
        cameraRef.current = camera;

        // --- Lights ---
        const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
        hemi.intensity = 0.62;
        hemi.groundColor = new Color3(0.78, 0.82, 0.87);
        hemi.diffuse = new Color3(0.98, 0.99, 1);
        hemi.specular = new Color3(0.22, 0.22, 0.24);

        const dir = new DirectionalLight(
          "dir",
          new Vector3(-3.5, -5.2, -5),
          scene,
        );
        dir.intensity = 1.08;
        dir.position = new Vector3(3.5, 5.2, 5);
        dir.diffuse = new Color3(1, 0.985, 0.96);
        dir.specular = new Color3(1, 1, 1);

        // No directional shadow map — Pacdora uses only a contact shadow blob
        shadowGenRef.current = null;

        // Rim / edge separation light
        if (lightBudget >= 3) {
          const rim = new DirectionalLight(
            "rim",
            new Vector3(2.6, -1.5, 4),
            scene,
          );
          rim.intensity = p.viewerRole === "pip" ? 0.12 : 0.18;
          rim.diffuse = new Color3(0.86, 0.93, 1);
        }

        // Fill light
        if (lightBudget >= 4) {
          const fill = new DirectionalLight(
            "fill",
            new Vector3(4, -2, 3),
            scene,
          );
          fill.intensity = 0.28;
          fill.diffuse = new Color3(0.81, 0.89, 1);
        }

        // Reflections/IBL for more realistic plastics and glossy labels.
        // Uses a bundled local env map, so no network dependency.
        const allowEnvironmentMap =
          !p.lowPerformanceMode &&
          !ultraLowTier &&
          !(
            p.viewerRole === "pip" &&
            p.renderQuality !== "full" &&
            (p.deviceTier === "ultra-low" || p.deviceTier === "low")
          ) &&
          !cachedDeviceProfile.disableEnvironmentMap;
        if (allowEnvironmentMap) {
          try {
            scene.environmentTexture = CubeTexture.CreateFromPrefilteredData(
              "/environments/environment.env",
              scene,
            );
            scene.environmentIntensity =
              p.viewerRole === "pip"
                ? p.renderQuality === "full"
                  ? 0.38
                  : 0.28
                : p.lowPerformanceMode
                  ? 0.3
                  : 0.46;
          } catch {
            scene.environmentIntensity = 0;
          }
        } else {
          scene.environmentIntensity = 0;
        }

        if (shouldRenderStudioGround(p.viewerRole, p.backgroundSettings)) {
          // Clean studio floor with no visible grid lines.
          const studioFloor = MeshBuilder.CreateGround(
            STUDIO_FLOOR_GRID_MESH_NAME,
            { width: 80, height: 80, subdivisions: 2 },
            scene,
          );
          studioFloor.isPickable = false;
          studioFloor.receiveShadows = false;
          studioFloor.position = new Vector3(0, -1, 0);
          studioFloor.renderingGroupId = 0;

          const floorMat = new StandardMaterial("studioFloorMaterial", scene);
          floorMat.backFaceCulling = false;
          floorMat.disableLighting = true;
          floorMat.diffuseColor = new Color3(0.955, 0.96, 0.968);
          floorMat.emissiveColor = new Color3(0.955, 0.96, 0.968);
          floorMat.specularColor = new Color3(0, 0, 0);
          floorMat.alpha = 0.96;
          studioFloor.material = floorMat;

          // Use an almost invisible grounding fade instead of a visible shadow.
          const shadowBlob = MeshBuilder.CreateDisc(
            STUDIO_SHADOW_BLOB_MESH_NAME,
            { radius: 1.1, tessellation: 72 },
            scene,
          );
          shadowBlob.isPickable = false;
          shadowBlob.rotation.x = Math.PI / 2;
          shadowBlob.position = new Vector3(0, -0.995, 0);
          shadowBlob.scaling = new Vector3(1.0, 1.0, 0.6);
          shadowBlob.renderingGroupId = 0;

          const shadowBlobMat = new StandardMaterial(
            "studioShadowBlobMaterial",
            scene,
          );
          shadowBlobMat.disableLighting = true;
          shadowBlobMat.diffuseColor = new Color3(0.76, 0.79, 0.84);
          shadowBlobMat.emissiveColor = new Color3(0.76, 0.79, 0.84);
          shadowBlobMat.specularColor = new Color3(0, 0, 0);
          shadowBlobMat.alpha = 0.035;
          shadowBlobMat.backFaceCulling = false;
          shadowBlob.material = shadowBlobMat;

          studioFloorRef.current = studioFloor;
          studioFloorMaterialRef.current = floorMat;
          studioShadowBlobRef.current = shadowBlob;
          studioShadowBlobMaterialRef.current = shadowBlobMat;
        }

        // --- Hover bounding-box wireframe (blue, hidden by default) ---
        if (p.viewerRole === "main") {
          const hoverBox = MeshBuilder.CreateBox(
            HOVER_BOX_MESH_NAME,
            { size: 1 },
            scene,
          );
          hoverBox.isPickable = false;
          hoverBox.setEnabled(false);
          hoverBox.renderingGroupId = 1;

          const hoverMat = new StandardMaterial("hoverBoxMat", scene);
          hoverMat.wireframe = true;
          hoverMat.disableLighting = true;
          hoverMat.emissiveColor = new Color3(0.35, 0.65, 1.0);
          hoverMat.diffuseColor = new Color3(0, 0, 0);
          hoverMat.specularColor = new Color3(0, 0, 0);
          hoverMat.alpha = 0.85;
          hoverMat.backFaceCulling = false;
          hoverBox.material = hoverMat;

          hoverBoxRef.current = hoverBox;
          hoverBoxMatRef.current = hoverMat;
        }

        // Root node
        const rootNode = new TransformNode("modelRoot", scene);
        rootNodeRef.current = rootNode;

        // --- Render loop (fps capped by tier) ---
        const baseTargetFps =
          p.viewerRole === "pip"
            ? p.renderQuality === "full"
              ? 30
              : 24
            : p.deviceTier === "ultra-low"
              ? 16
              : p.deviceTier === "low"
                ? 22
                : p.deviceTier === "mid"
                  ? 38
                  : 52;
        const idleTargetFps =
          p.viewerRole === "pip"
            ? 14
            : p.deviceTier === "ultra-low"
              ? 8
              : p.deviceTier === "low"
                ? 10
                : p.deviceTier === "mid"
                  ? 16
                  : 22;
        let lastFrame = 0;
        let sampledFrames = 0;
        let lowFpsWindows = 0;
        let highFpsWindows = 0;
        const qualityUpgradeTimer = window.setTimeout(
          () => {
            if (scene.isDisposed) return;
            applyDpr(baseDpr);
          },
          p.viewerRole === "pip" ? 850 : 650,
        );

        engine.runRenderLoop(() => {
          if (!scene || scene.isDisposed) return;
          if (!canvasVisibleRef.current) return;
          if (canvas.clientWidth <= 1 || canvas.clientHeight <= 1) return;
          const now = performance.now();
          const live = propsRef.current;
          const needsContinuousRender =
            live.autoRotate ||
            live.isRecording ||
            live.activeAnimation !== "none";
          const boosted = now < recentInteractionUntilRef.current;
          const activeTargetFps =
            needsContinuousRender || boosted ? baseTargetFps : idleTargetFps;
          const frameBudget = 1000 / Math.max(1, activeTargetFps);
          if (now - lastFrame < frameBudget) return;
          if (document.hidden) return;
          lastFrame = now;
          scene.render();

          if (p.viewerRole === "pip") return;
          if (propsRef.current.isRecording) return;

          sampledFrames++;
          if (sampledFrames < 45) return;
          sampledFrames = 0;

          const fps = engine.getFps();
          const lowFpsThreshold = activeTargetFps * 0.8;
          const highFpsThreshold = activeTargetFps * 0.96;
          if (fps < lowFpsThreshold) {
            lowFpsWindows++;
            highFpsWindows = 0;
            if (lowFpsWindows >= 2 && activeDpr > minAdaptiveDpr + 0.01) {
              applyDpr(activeDpr - 0.08);
              lowFpsWindows = 0;
            } else if (lowFpsWindows >= 3 && shadowGenRef.current) {
              shadowGenRef.current.dispose();
              shadowGenRef.current = null;
              loadedMeshesRef.current.forEach((mesh) => {
                if (mesh instanceof Mesh) mesh.receiveShadows = false;
              });
              lowFpsWindows = 0;
            } else if (lowFpsWindows >= 4 && scene.environmentTexture) {
              scene.environmentTexture = null;
              scene.environmentIntensity = 0;
              scene.imageProcessingConfiguration.toneMappingEnabled = false;
              lowFpsWindows = 0;
            }
            return;
          }

          if (fps > highFpsThreshold && activeDpr < baseDpr - 0.01) {
            highFpsWindows++;
            lowFpsWindows = 0;
            if (highFpsWindows >= 3) {
              applyDpr(activeDpr + 0.05);
              highFpsWindows = 0;
            }
            return;
          }

          lowFpsWindows = 0;
          highFpsWindows = 0;
        });

        // --- Resize ---
        let resizeRafId: number | null = null;
        let lastResizeWidth = -1;
        let lastResizeHeight = -1;
        const scheduleEngineResize = () => {
          if (resizeRafId !== null) return;
          resizeRafId = window.requestAnimationFrame(() => {
            resizeRafId = null;
            const resizeTarget = canvas.parentElement ?? canvas;
            const nextWidth = resizeTarget.clientWidth;
            const nextHeight = resizeTarget.clientHeight;
            if (
              nextWidth === lastResizeWidth &&
              nextHeight === lastResizeHeight
            ) {
              return;
            }
            lastResizeWidth = nextWidth;
            lastResizeHeight = nextHeight;
            engine.resize();
          });
        };
        const onResize = () => scheduleEngineResize();
        window.addEventListener("resize", onResize);
        const ro = new ResizeObserver(() => scheduleEngineResize());
        if (canvas.parentElement) ro.observe(canvas.parentElement);
        scheduleEngineResize();

        const markInteractionActive = () => {
          recentInteractionUntilRef.current =
            performance.now() + (p.viewerRole === "pip" ? 600 : 700);
        };
        recentInteractionUntilRef.current = performance.now() + 1200;
        const cameraMatrixObs = camera.onViewMatrixChangedObservable.add(() => {
          markInteractionActive();
        });
        canvas.addEventListener("pointerdown", markInteractionActive, {
          passive: true,
        });
        canvas.addEventListener("wheel", markInteractionActive, {
          passive: true,
        });
        canvas.addEventListener("touchstart", markInteractionActive, {
          passive: true,
        });

        let io: IntersectionObserver | null = null;
        if (typeof IntersectionObserver !== "undefined") {
          io = new IntersectionObserver(
            (entries) => {
              const visible = entries.some(
                (entry) =>
                  entry.isIntersecting && entry.intersectionRatio > 0.01,
              );
              canvasVisibleRef.current = visible;
            },
            { threshold: [0, 0.01, 0.1] },
          );
          io.observe(canvas);
        }

        // --- Context loss ---
        const onContextLost = (e: Event) => e.preventDefault();
        canvas.addEventListener("webglcontextlost", onContextLost);

        // --- Cleanup ---
        return () => {
          window.removeEventListener("resize", onResize);
          window.clearTimeout(qualityUpgradeTimer);
          camera.onViewMatrixChangedObservable.remove(cameraMatrixObs);
          canvas.removeEventListener("pointerdown", markInteractionActive);
          canvas.removeEventListener("wheel", markInteractionActive);
          canvas.removeEventListener("touchstart", markInteractionActive);
          io?.disconnect();
          canvas.removeEventListener("webglcontextlost", onContextLost);
          ro.disconnect();
          if (resizeRafId !== null) {
            window.cancelAnimationFrame(resizeRafId);
            resizeRafId = null;
          }
          engine.stopRenderLoop();
          scene.dispose();
          engine.dispose();
          engineRef.current = null;
          sceneRef.current = null;
          cameraRef.current = null;
          rootNodeRef.current = null;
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
          lastLabelTextureSignatureRef.current = null;
          lastCapTextureSignatureRef.current = null;
          if (shellMatRef.current) {
            shellMatRef.current.dispose();
            shellMatRef.current = null;
          }
          if (capShellMatRef.current) {
            capShellMatRef.current.dispose();
            capShellMatRef.current = null;
          }
          shadowGenRef.current = null;
          studioFloorRef.current = null;
          studioFloorMaterialRef.current = null;
          studioShadowBlobRef.current = null;
          studioShadowBlobMaterialRef.current = null;
          if (hoverBoxRef.current) {
            hoverBoxRef.current.dispose();
            hoverBoxRef.current = null;
          }
          if (hoverBoxMatRef.current) {
            hoverBoxMatRef.current.dispose();
            hoverBoxMatRef.current = null;
          }
          loadedMeshesRef.current = [];
        };
      }, []); // eslint-disable-line react-hooks/exhaustive-deps

      /* ============================================================ */
      /*  MODEL LOADING                                                */
      /* ============================================================ */
      useEffect(() => {
        const scene = sceneRef.current;
        const rootNode = rootNodeRef.current;
        if (!scene || scene.isDisposed || !rootNode || !props.modelUrl) return;
        if (prevModelUrlRef.current === props.modelUrl) return;
        prevModelUrlRef.current = props.modelUrl;

        // --- Cleanup previous model ---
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
        lastLabelTextureSignatureRef.current = null;
        lastCapTextureSignatureRef.current = null;
        if (shellMatRef.current) {
          shellMatRef.current.dispose();
          shellMatRef.current = null;
        }
        if (capShellMatRef.current) {
          capShellMatRef.current.dispose();
          capShellMatRef.current = null;
        }

        // Dispose every mesh and transform node in scene (nuclear cleanup)
        for (const m of [...scene.meshes]) {
          if (isStudioHelperMesh(m)) continue;
          if (!m.isDisposed()) m.dispose(false, true);
        }
        for (const tn of [...scene.transformNodes]) {
          if (tn !== rootNode && !tn.isDisposed()) tn.dispose(false, true);
        }
        loadedMeshesRef.current = [];
        mainTargetMeshRef.current = null;
        topTargetMeshRef.current = null;
        rootNode.position = Vector3.Zero();
        rootNode.scaling = Vector3.One();
        rootNode.rotation = Vector3.Zero();

        // --- Load GLB ---
        const loadToken = modelLoadTokenRef.current + 1;
        modelLoadTokenRef.current = loadToken;

        const slash = props.modelUrl.lastIndexOf("/");
        const rootUrl = props.modelUrl.substring(0, slash + 1);
        const fileName = props.modelUrl.substring(slash + 1);
        let cancelled = false;

        SceneLoader.LoadAssetContainerAsync(rootUrl, fileName, scene)
          .then((container) => {
            if (
              cancelled ||
              scene.isDisposed ||
              loadToken !== modelLoadTokenRef.current
            ) {
              container.dispose();
              return;
            }

            container.addAllToScene();
            const allMeshes = container.meshes;

            // Parent all top-level nodes to rootNode
            [...allMeshes, ...(container.transformNodes ?? [])].forEach((n) => {
              if (!n.parent) n.parent = rootNode;
            });

            loadedMeshesRef.current = allMeshes;

            // Keep base model display solid/faithful (no ghost translucency)
            for (const mesh of allMeshes) {
              if (!(mesh instanceof Mesh)) continue;
              const mat = mesh.material;
              if (!mat) continue;
              getMeshOriginalColorHex(mesh);
              const isDedicatedTargetSurface =
                isDedicatedTargetSurfaceMesh(mesh);
              if (mat instanceof PBRMaterial) {
                mat.alpha = 1;
                if (!isDedicatedTargetSurface) {
                  mat.transparencyMode = PBRMaterial.MATERIAL_OPAQUE;
                }
                applyMeshSidedness(mesh, mat, isDedicatedTargetSurface);
              } else if (mat instanceof StandardMaterial) {
                mat.alpha = 1;
                applyMeshSidedness(mesh, mat, isDedicatedTargetSurface);
              }
            }

            // --- Classify meshes ---
            const meshInfos: MeshInfo[] = [];
            let counter = 1;
            let capGeometryMeshFound: Mesh | null = null;
            const labelCandidates: MeshCandidate[] = [];
            const topSurfaceCandidates: MeshCandidate[] = [];
            const capGeometryCandidates: MeshCandidate[] = [];
            const geometryCandidates: MeshCandidate[] = [];

            for (const mesh of allMeshes) {
              if (!(mesh instanceof Mesh)) continue;
              if (isLikelySceneHelperMesh(mesh)) {
                mesh.isVisible = false;
                mesh.isPickable = false;
                continue;
              }
              if (!mesh.getTotalVertices || mesh.getTotalVertices() === 0)
                continue;

              if (RENDER_BASE_MODEL_ONLY && isLikelyGuideMesh(mesh)) {
                mesh.isVisible = false;
                mesh.isPickable = false;
                continue;
              }

              meshInfos.push({
                id: mesh.uniqueId.toString(),
                name: mesh.name?.trim() || `Mesh ${counter}`,
              });
              counter++;

              const candidate = buildMeshCandidate(mesh);
              if (candidate) {
                geometryCandidates.push(candidate);
              }
              const isCapGeometry = isCapMesh(mesh.name);
              if (isCapGeometry) {
                if (props.disableCap) mesh.isVisible = false;
                if (!capGeometryMeshFound) capGeometryMeshFound = mesh;
                if (candidate) {
                  capGeometryCandidates.push(candidate);
                }
              } else if (candidate) {
                if (isCapPrintSurfaceMesh(mesh.name)) {
                  topSurfaceCandidates.push(candidate);
                } else {
                  labelCandidates.push(candidate);
                }
              }

              // Shadows
              if (shadowGenRef.current) {
                shadowGenRef.current.addShadowCaster(mesh);
                mesh.receiveShadows = true;
              } else {
                mesh.receiveShadows = false;
              }
            }

            const embossedCapOverlayMeshIds =
              resolveEmbossedCapOverlayMeshIds(geometryCandidates);
            if (embossedCapOverlayMeshIds.size > 0) {
              for (const candidate of geometryCandidates) {
                if (!embossedCapOverlayMeshIds.has(candidate.mesh.uniqueId)) {
                  continue;
                }
                candidate.mesh.isVisible = false;
                candidate.mesh.isPickable = false;
              }
            }

            const filteredLabelCandidates = labelCandidates.filter(
              (candidate) =>
                !embossedCapOverlayMeshIds.has(candidate.mesh.uniqueId),
            );
            const filteredTopSurfaceCandidates = topSurfaceCandidates.filter(
              (candidate) =>
                !embossedCapOverlayMeshIds.has(candidate.mesh.uniqueId),
            );
            const filteredCapGeometryCandidates = capGeometryCandidates.filter(
              (candidate) =>
                !embossedCapOverlayMeshIds.has(candidate.mesh.uniqueId),
            );

            const mainTargetCandidate = resolveMainPrintTarget(
              filteredLabelCandidates,
              props.printAreaMeshName,
            );
            const topTargetCandidate = resolveTopPrintTarget(
              filteredTopSurfaceCandidates,
              [
                ...filteredLabelCandidates,
                ...filteredTopSurfaceCandidates,
                ...filteredCapGeometryCandidates,
              ],
              mainTargetCandidate,
              filteredCapGeometryCandidates,
            );
            const targetMesh = mainTargetCandidate?.mesh ?? null;
            const topTargetMesh = topTargetCandidate?.mesh ?? null;

            mainTargetMeshRef.current = targetMesh;
            topTargetMeshRef.current = topTargetMesh;
            setDedicatedSurfaceVisibility(
              targetMesh,
              hasVisibleTextureCanvas(propsRef.current.textureCanvas),
            );
            setDedicatedSurfaceVisibility(
              topTargetMesh,
              !props.disableCap &&
                hasRenderableLayerContent(propsRef.current.capLayers),
            );

            // --- Compute bounds & bottom-align model ---
            rootNode.computeWorldMatrix(true);
            allMeshes.forEach((m) => m.computeWorldMatrix(true));
            const renderableMeshes = allMeshes.filter(
              (m) => !(m instanceof Mesh) || m.isVisible,
            );
            const bounds = computeSceneBounds(renderableMeshes);

            // Bottom-align: model sits ON the ground (bottom at Y=0),
            // centered in XZ.  This keeps every model consistently
            // above the floor regardless of its original origin.
            rootNode.position = new Vector3(
              -bounds.center.x,
              -bounds.min.y,
              -bounds.center.z,
            );

            // Remember vertical center for camera targeting
            const modelHeight = Math.abs(bounds.size.y);
            modelCenterYRef.current = modelHeight * 0.5;

            // Position and scale the studio floor/grid to match the current model.
            if (
              shouldRenderStudioGround(
                propsRef.current.viewerRole,
                propsRef.current.backgroundSettings,
              )
            ) {
              const maxFootprint = Math.max(
                Math.abs(bounds.size.x),
                Math.abs(bounds.size.z),
                modelHeight,
                1,
              );
              // Floor sits at Y=0 with a tiny offset so it doesn't z-fight
              // with the model's base.
              const floorY = -Math.max(0.003, modelHeight * 0.005);

              const studioFloor = studioFloorRef.current;
              if (studioFloor && !studioFloor.isDisposed()) {
                const targetFloorSize = Math.max(24, maxFootprint * 10.5);
                studioFloor.scaling.x = targetFloorSize / 64;
                studioFloor.scaling.z = targetFloorSize / 64;
                studioFloor.position.x = 0;
                studioFloor.position.z = 0;
                studioFloor.position.y = floorY;
                studioFloor.receiveShadows = Boolean(shadowGenRef.current);
              }

              const floorMat = studioFloorMaterialRef.current;
              if (floorMat) {
                const floorAlpha = Math.max(
                  0.9,
                  Math.min(0.98, 0.94 + maxFootprint * 0.003),
                );
                floorMat.alpha = floorAlpha;
              }

              const shadowBlob = studioShadowBlobRef.current;
              const shadowBlobMat = studioShadowBlobMaterialRef.current;
              if (shadowBlob && !shadowBlob.isDisposed()) {
                const blobX = Math.max(0.8, Math.abs(bounds.size.x) * 0.95);
                const blobZ = Math.max(0.65, Math.abs(bounds.size.z) * 0.9);
                shadowBlob.position.x = 0;
                shadowBlob.position.z = 0;
                shadowBlob.position.y = floorY + 0.003;
                shadowBlob.scaling.x = blobX;
                shadowBlob.scaling.y = blobZ;
                shadowBlob.scaling.z = 1;
              }
              if (shadowBlobMat) {
                const footprint = Math.max(
                  Math.abs(bounds.size.x),
                  Math.abs(bounds.size.z),
                  0.75,
                );
                shadowBlobMat.alpha = Math.max(
                  0.015,
                  Math.min(0.04, 0.02 + footprint * 0.006),
                );
              }
            }

            propsRef.current.onModelReady?.();

            // --- Notify parent ---
            propsRef.current.onMeshesReady?.(meshInfos);
            propsRef.current.onCapMeshPresenceChange?.(
              props.disableCap ? false : Boolean(capGeometryMeshFound),
            );
            propsRef.current.onCapPresenceChange?.(
              props.disableCap ? false : Boolean(topTargetMesh),
            );

            if (topTargetMesh && !props.disableCap) {
              const cbi = topTargetMesh.getBoundingInfo();
              const capUv = extractMeshUvBounds(topTargetMesh);
              propsRef.current.onCapTargetFound?.({
                uvBounds: capUv ?? undefined,
                size: cbi
                  ? toVec3(
                      cbi.boundingBox.maximumWorld.subtract(
                        cbi.boundingBox.minimumWorld,
                      ),
                    )
                  : undefined,
                center: cbi
                  ? toVec3(
                      cbi.boundingBox.minimumWorld
                        .add(cbi.boundingBox.maximumWorld)
                        .scale(0.5),
                    )
                  : undefined,
                modelUrl: props.modelUrl,
                meshId: topTargetMesh.uniqueId.toString(),
                meshName: topTargetMesh.name,
                meshColor: getMeshColor(topTargetMesh),
              });
            }

            if (targetMesh) {
              const tbi = targetMesh.getBoundingInfo();
              const mainUv = extractMeshUvBounds(targetMesh);
              const tSize = tbi
                ? tbi.boundingBox.maximumWorld.subtract(
                    tbi.boundingBox.minimumWorld,
                  )
                : new Vector3(1, 1, 1);
              const tCenter = tbi
                ? tbi.boundingBox.minimumWorld
                    .add(tbi.boundingBox.maximumWorld)
                    .scale(0.5)
                : Vector3.Zero();
              propsRef.current.onTargetFound?.({
                center: toVec3(tCenter),
                size: toVec3(tSize),
                uvBounds: mainUv ?? undefined,
                modelSize: toVec3(bounds.size),
                modelUrl: props.modelUrl,
                meshId: targetMesh.uniqueId.toString(),
                meshName: targetMesh.name,
                meshColor: getMeshColor(targetMesh),
              });
            }

            // --- Auto-frame camera ---
            const camera = cameraRef.current;
            if (camera) {
              // Recompute bounds after bottom-alignment
              rootNode.computeWorldMatrix(true);
              allMeshes.forEach((m) => m.computeWorldMatrix(true));
              const cb = computeSceneBounds(renderableMeshes);

              // Target the vertical center of the model (not origin)
              const camTarget = new Vector3(0, modelCenterYRef.current, 0);
              camera.setTarget(camTarget);
              camera.alpha = Math.PI / 4;
              camera.beta = Math.PI / 3;

              // Calculate distance so model fills the viewport
              const halfX = cb.size.x * 0.5;
              const halfY = cb.size.y * 0.5;
              const halfZ = cb.size.z * 0.5;
              const fovY = camera.fov;
              const eng = engineRef.current;
              const aspect =
                (eng?.getRenderWidth() ?? 1) / (eng?.getRenderHeight() ?? 1);
              let framePadding = getAutoFramePaddingMultiplier(
                eng?.getRenderWidth() ?? 1,
                eng?.getRenderHeight() ?? 1,
              );

              // Extra breathing room for tall/narrow models (e.g. bottles)
              const modelMaxHoriz = Math.max(cb.size.x, cb.size.z, 0.001);
              const heightToWidthRatio = cb.size.y / modelMaxHoriz;
              if (heightToWidthRatio > 1.5) {
                framePadding += Math.min(
                  (heightToWidthRatio - 1.5) * 0.25,
                  0.6,
                );
              }

              const fovX = 2 * Math.atan(Math.tan(fovY * 0.5) * aspect);

              const dForH = halfY / Math.tan(fovY * 0.5);
              const dForW = halfX / Math.tan(fovX * 0.5);
              const radius = Math.max(dForH, dForW, halfZ) * framePadding;

              console.log("[BabylonViewer] Auto-frame:", {
                boundsSize: { x: cb.size.x, y: cb.size.y, z: cb.size.z },
                heightToWidthRatio,
                framePadding,
                radius,
                aspect,
                renderW: eng?.getRenderWidth(),
                renderH: eng?.getRenderHeight(),
                prevLowerLimit: camera.lowerRadiusLimit,
              });

              // Set limits BEFORE radius so BabylonJS doesn't clamp on next frame
              camera.lowerRadiusLimit = Math.max(radius * 0.3, 0.01);
              camera.upperRadiusLimit = radius * 4;
              camera.radius = radius;
              camera.minZ = Math.max(radius * 0.001, 0.0001);

              // Max pan travel = ~35% of the fit radius so the model stays on screen
              panMaxDistanceRef.current = Math.max(radius * 0.35, 0.1);
            }

            // --- Apply initial customization (also needed in base-model mode) ---
            applyCustomization(
              allMeshes,
              propsRef.current.customization,
              propsRef.current.meshColorOverrides,
              propsRef.current.globalMaterialOverride,
            );

            // --- Apply initial textures (works in base-model mode too) ---
            if (targetMesh && propsRef.current.textureCanvas) {
              applyLabelTexture(
                targetMesh as Mesh,
                propsRef.current.textureCanvas,
                scene,
              );
            }
            if (
              topTargetMesh &&
              !props.disableCap &&
              propsRef.current.capTextureCanvas
            ) {
              applyCapTexture(
                topTargetMesh,
                propsRef.current.capTextureCanvas,
                scene,
              );
            }
          })
          .catch((err) => {
            if (cancelled) return;
            console.error("[BabylonViewer] Load failed:", err);
            propsRef.current.onError?.(
              err instanceof Error ? err : new Error(String(err)),
            );
          });

        return () => {
          cancelled = true;
        };
      }, [props.modelUrl]); // eslint-disable-line react-hooks/exhaustive-deps

      /* ============================================================ */
      /*  CUSTOMIZATION                                                */
      /* ============================================================ */
      const applyCustomization = useCallback(
        (
          meshes: AbstractMesh[],
          cust: CustomizationState,
          overrides: Record<string, string>,
          globalOverride: boolean,
        ) => {
          for (const mesh of meshes) {
            if (!(mesh instanceof Mesh)) continue;
            const mat = mesh.material;
            if (!mat) continue;
            if (
              mat instanceof PBRMaterial &&
              (mat.name === "customLabelMat" || mat.name === "customCapMat") &&
              Boolean(mat.albedoTexture)
            ) {
              continue;
            }
            const id = mesh.uniqueId.toString();
            const oc = overrides[id];

            if (mat instanceof PBRMaterial) {
              if (oc) {
                mat.albedoColor = Color3.FromHexString(oc);
                mat.roughness = cust.roughness;
                mat.metallic = cust.metalness;
              } else if (globalOverride) {
                mat.albedoColor = Color3.FromHexString(cust.color);
                mat.roughness = cust.roughness;
                mat.metallic = cust.metalness;
              }
            } else if (mat instanceof StandardMaterial) {
              if (oc) {
                mat.diffuseColor = Color3.FromHexString(oc);
              } else if (globalOverride) {
                mat.diffuseColor = Color3.FromHexString(cust.color);
              }
            }
          }
        },
        [],
      );

      useEffect(() => {
        if (loadedMeshesRef.current.length === 0) return;
        applyCustomization(
          loadedMeshesRef.current,
          props.customization,
          props.meshColorOverrides,
          props.globalMaterialOverride,
        );
        recentInteractionUntilRef.current = performance.now() + 250;
      }, [
        props.customization,
        props.meshColorOverrides,
        props.globalMaterialOverride,
        applyCustomization,
      ]);

      /* ============================================================ */
      /*  LABEL TEXTURE                                                */
      /* ============================================================ */
      const applyLabelTexture = useCallback(
        (
          target: Mesh,
          canvas: HTMLCanvasElement,
          scene: Scene,
          canvasSignature?: string,
        ) => {
          let tex = labelTextureRef.current;
          const texSize = tex?.getSize();
          const sizeMismatch =
            !texSize ||
            texSize.width !== canvas.width ||
            texSize.height !== canvas.height;
          if (
            !sizeMismatch &&
            canvasSignature &&
            lastLabelTextureSignatureRef.current === canvasSignature
          ) {
            setDedicatedSurfaceVisibility(target, true);
            shellMeshRef.current = target;
            return;
          }
          if (!tex || sizeMismatch) {
            tex?.dispose();
            tex = new DynamicTexture(
              "labelTex",
              { width: canvas.width, height: canvas.height },
              scene,
              false,
            );
            labelTextureRef.current = tex;
            lastLabelTextureSignatureRef.current = null;
          }
          const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const compositeBaseColor = getCompositeBaseColorForMesh(
            target,
            propsRef.current.customization,
            propsRef.current.meshColorOverrides,
            propsRef.current.globalMaterialOverride,
          );
          // Create unique material for target mesh instead of a shell
          let mat = target.material as PBRMaterial;
          if (!mat || mat.name !== "customLabelMat") {
            // Preserve the original material's visual properties so the
            // jar keeps its glossy / metallic look after the label texture
            // is applied.
            const origPBR =
              target.material instanceof PBRMaterial ? target.material : null;
            mat = new PBRMaterial("customLabelMat", scene);
            // Keep design texture colors true-to-source (avoid multiplying by body color).
            mat.albedoColor = new Color3(1, 1, 1);
            mat.roughness =
              origPBR != null
                ? origPBR.roughness
                : DEFAULT_LABEL_FINISH_MATERIAL.roughness;
            mat.metallic =
              origPBR != null
                ? origPBR.metallic
                : DEFAULT_LABEL_FINISH_MATERIAL.metalness;
            mat.clearCoat.isEnabled = true;
            mat.clearCoat.intensity = origPBR?.clearCoat?.isEnabled
              ? origPBR.clearCoat.intensity
              : DEFAULT_LABEL_FINISH_MATERIAL.clearcoat;
            mat.clearCoat.roughness = origPBR?.clearCoat?.isEnabled
              ? origPBR.clearCoat.roughness
              : DEFAULT_LABEL_FINISH_MATERIAL.clearcoatRoughness;
            applyMeshSidedness(
              target,
              mat,
              isDedicatedTargetSurfaceMesh(target),
            );
            target.material = mat;
            shellMatRef.current = mat;
          } else {
            shellMatRef.current = mat;
            applyMeshSidedness(
              target,
              mat,
              isDedicatedTargetSurfaceMesh(target),
            );
          }

          const isDedicatedPrintSurface =
            isLikelyDedicatedPrintSurfaceMesh(target);
          // Check whether there is actual user-uploaded content (text/image layers).
          const currentLayers = propsRef.current.layers ?? [];
          const hasUserContent = hasRenderableLayerContent(currentLayers);
          setDedicatedSurfaceVisibility(target, true);
          const useOpaqueComposite = !isDedicatedPrintSurface;
          // When the dedicated print surface has no real user content (only
          // a placeholder/watermark), render it with alpha blending so the
          // underlying jar body colour shows through instead of a solid
          // white band.
          const showTransparentPlaceholder =
            isDedicatedPrintSurface && !hasUserContent;
          // Body-mesh fallback targets should always receive a flattened
          // composite so placeholder/logo artwork stays readable on dark models
          // instead of being multiplied away by the container color.
          if (useOpaqueComposite) {
            ctx.globalCompositeOperation = "source-over";
            ctx.fillStyle = color3ToCssRgb(compositeBaseColor);
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(canvas, 0, 0);
          tex.update(false);
          lastLabelTextureSignatureRef.current = canvasSignature ?? null;
          shellMeshRef.current = target;

          // Keep texture pixels true-to-source so auto-contrast placeholder
          // artwork remains readable on dark containers.
          mat.albedoColor = new Color3(1, 1, 1);
          mat.albedoTexture = tex;
          const useAlpha = !useOpaqueComposite || showTransparentPlaceholder;
          mat.albedoTexture.hasAlpha = useAlpha;
          mat.useAlphaFromAlbedoTexture = useAlpha;
          mat.alpha = showTransparentPlaceholder ? 0.35 : 1;
          mat.transparencyMode =
            useAlpha || showTransparentPlaceholder
              ? PBRMaterial.PBRMATERIAL_ALPHABLEND
              : PBRMaterial.MATERIAL_OPAQUE;
        },
        [],
      );

      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene || !props.textureCanvas) return;
        const analysis = analyzeCanvasTexture(props.textureCanvas);
        if (!analysis.hasVisible) {
          setDedicatedSurfaceVisibility(mainTargetMeshRef.current, false);
          if (shellMatRef.current && !safeDisposed(shellMatRef.current)) {
            shellMatRef.current.albedoTexture = null;
            shellMatRef.current.useAlphaFromAlbedoTexture = false;
          }
          shellMeshRef.current = null;
          if (labelTextureRef.current) {
            labelTextureRef.current.dispose();
            labelTextureRef.current = null;
          }
          lastLabelTextureSignatureRef.current = null;
          return;
        }
        const target = mainTargetMeshRef.current;
        if (target) {
          applyLabelTexture(
            target,
            props.textureCanvas,
            scene,
            analysis.signature,
          );
          recentInteractionUntilRef.current = performance.now() + 250;
        }
      }, [props.textureCanvas, props.printAreaMeshName, applyLabelTexture]);

      /* ============================================================ */
      /*  CAP TEXTURE                                                  */
      /* ============================================================ */
      const applyCapTexture = useCallback(
        (
          capMesh: Mesh,
          canvas: HTMLCanvasElement,
          scene: Scene,
          canvasSignature?: string,
        ) => {
          let tex = capTextureRef.current;
          const texSize = tex?.getSize();
          const sizeMismatch =
            !texSize ||
            texSize.width !== canvas.width ||
            texSize.height !== canvas.height;
          if (
            !sizeMismatch &&
            canvasSignature &&
            lastCapTextureSignatureRef.current === canvasSignature
          ) {
            setDedicatedSurfaceVisibility(
              capMesh,
              hasRenderableLayerContent(propsRef.current.capLayers),
            );
            capShellMeshRef.current = capMesh;
            return;
          }
          if (!tex || sizeMismatch) {
            tex?.dispose();
            tex = new DynamicTexture(
              "capTex",
              { width: canvas.width, height: canvas.height },
              scene,
              false,
            );
            capTextureRef.current = tex;
            lastCapTextureSignatureRef.current = null;
          }
          const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const compositeBaseColor = getCompositeBaseColorForMesh(
            capMesh,
            propsRef.current.customization,
            propsRef.current.meshColorOverrides,
            propsRef.current.globalMaterialOverride,
          );
          // Apply cap directly to the cap's material instead of a shell clone
          let mat = capMesh.material as PBRMaterial;
          if (!mat || mat.name !== "customCapMat") {
            const origPBR =
              capMesh.material instanceof PBRMaterial ? capMesh.material : null;
            mat = new PBRMaterial("customCapMat", scene);
            // Neutral base prevents design tinting.
            mat.albedoColor = new Color3(1, 1, 1);
            mat.roughness = origPBR != null ? origPBR.roughness : 0.4;
            mat.metallic = origPBR != null ? origPBR.metallic : 0;
            applyMeshSidedness(
              capMesh,
              mat,
              isDedicatedTargetSurfaceMesh(capMesh),
            );
            capMesh.material = mat;
            capShellMatRef.current = mat;
          } else {
            capShellMatRef.current = mat;
            applyMeshSidedness(
              capMesh,
              mat,
              isDedicatedTargetSurfaceMesh(capMesh),
            );
          }

          setDedicatedSurfaceVisibility(
            capMesh,
            hasRenderableLayerContent(propsRef.current.capLayers),
          );

          // Keep cap geometry fully solid and blend design over the cap color.
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = color3ToCssRgb(compositeBaseColor);
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(canvas, 0, 0);
          tex.update(false);
          lastCapTextureSignatureRef.current = canvasSignature ?? null;
          capShellMeshRef.current = capMesh;

          mat.albedoColor = new Color3(1, 1, 1);
          mat.albedoTexture = tex;
          mat.albedoTexture.hasAlpha = false;
          mat.useAlphaFromAlbedoTexture = false;
          mat.alpha = 1;
          mat.transparencyMode = PBRMaterial.MATERIAL_OPAQUE;
        },
        [],
      );

      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene || !props.capTextureCanvas || props.disableCap) return;
        const analysis = analyzeCanvasTexture(props.capTextureCanvas);
        if (!analysis.hasVisible) {
          setDedicatedSurfaceVisibility(topTargetMeshRef.current, false);
          if (capShellMatRef.current && !safeDisposed(capShellMatRef.current)) {
            capShellMatRef.current.albedoTexture = null;
            capShellMatRef.current.useAlphaFromAlbedoTexture = false;
          }
          capShellMeshRef.current = null;
          if (capTextureRef.current) {
            capTextureRef.current.dispose();
            capTextureRef.current = null;
          }
          lastCapTextureSignatureRef.current = null;
          return;
        }
        const cap = topTargetMeshRef.current;
        if (cap) {
          applyCapTexture(
            cap,
            props.capTextureCanvas,
            scene,
            analysis.signature,
          );
          recentInteractionUntilRef.current = performance.now() + 250;
        }
      }, [props.capTextureCanvas, props.disableCap, applyCapTexture]);

      // Re-composite label/cap textures when package color overrides change so
      // baked fallback fills update without tinting the artwork itself.
      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) return;

        const mainTarget = shellMeshRef.current;
        if (
          mainTarget &&
          props.textureCanvas &&
          labelTextureRef.current &&
          !mainTarget.isDisposed()
        ) {
          const analysis = analyzeCanvasTexture(props.textureCanvas);
          if (analysis.hasVisible) {
            applyLabelTexture(mainTarget, props.textureCanvas, scene);
          }
        }

        const capTarget = capShellMeshRef.current;
        if (
          capTarget &&
          !props.disableCap &&
          props.capTextureCanvas &&
          capTextureRef.current &&
          !capTarget.isDisposed()
        ) {
          const analysis = analyzeCanvasTexture(props.capTextureCanvas);
          if (analysis.hasVisible) {
            applyCapTexture(capTarget, props.capTextureCanvas, scene);
          }
        }
      }, [
        props.customization.color,
        props.meshColorOverrides,
        props.globalMaterialOverride,
        props.textureCanvas,
        props.capTextureCanvas,
        props.disableCap,
        applyLabelTexture,
        applyCapTexture,
      ]);

      /* ============================================================ */
      /*  AUTO-ROTATE                                                  */
      /* ============================================================ */
      useEffect(() => {
        const camera = cameraRef.current;
        if (!camera) return;
        if (props.autoRotate) {
          camera.useAutoRotationBehavior = true;
          if (camera.autoRotationBehavior) {
            camera.autoRotationBehavior.idleRotationSpeed =
              props.deviceTier === "ultra-low" || props.deviceTier === "low"
                ? 0.05
                : 0.1;
            camera.autoRotationBehavior.idleRotationWaitTime = 0;
            camera.autoRotationBehavior.idleRotationSpinupTime = 0;
          }
        } else {
          camera.useAutoRotationBehavior = false;
        }
      }, [props.autoRotate, props.deviceTier]);

      /* ============================================================ */
      /*  ZOOM                                                         */
      /* ============================================================ */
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
            camera.setTarget(new Vector3(0, modelCenterYRef.current, 0));
            camera.alpha = Math.PI / 4;
            camera.beta = Math.PI / 3;
            // Re-fit
            if (loadedMeshesRef.current.length > 0) {
              const cb = computeSceneBounds(loadedMeshesRef.current);
              const fovY = camera.fov;
              const eng = engineRef.current;
              const aspect =
                (eng?.getRenderWidth() ?? 1) / (eng?.getRenderHeight() ?? 1);
              let framePadding = getAutoFramePaddingMultiplier(
                eng?.getRenderWidth() ?? 1,
                eng?.getRenderHeight() ?? 1,
              );
              const modelMaxHoriz = Math.max(cb.size.x, cb.size.z, 0.001);
              const heightToWidthRatio = cb.size.y / modelMaxHoriz;
              if (heightToWidthRatio > 1.5) {
                framePadding += Math.min(
                  (heightToWidthRatio - 1.5) * 0.25,
                  0.6,
                );
              }
              const fovX = 2 * Math.atan(Math.tan(fovY * 0.5) * aspect);
              const dForH = (cb.size.y * 0.5) / Math.tan(fovY * 0.5);
              const dForW = (cb.size.x * 0.5) / Math.tan(fovX * 0.5);
              const radius =
                Math.max(dForH, dForW, cb.size.z * 0.5) * framePadding;
              camera.lowerRadiusLimit = Math.max(radius * 0.3, 0.01);
              camera.upperRadiusLimit = radius * 4;
              camera.radius = radius;
            }
            break;
        }
      }, [props.zoomAction]);

      /* ============================================================ */
      /*  CAMERA VIEWS  (smooth animated transition)                    */
      /* ============================================================ */
      useEffect(() => {
        const camera = cameraRef.current;
        const scene = sceneRef.current;
        const action = props.cameraViewAction;
        if (!camera || !scene || !action) return;

        const ANIM_FPS = 60;
        const ANIM_FRAMES = 40; // ~667 ms at 60 fps
        const ease = new CubicEase();
        ease.setEasingMode(EasingFunction.EASINGMODE_EASEINOUT);

        if (action.kind === "saved") {
          const targetPos = new Vector3(...action.pose.position);
          const targetTgt = new Vector3(...action.pose.target);

          // Animate camera.position
          const posAnim = new Animation(
            "camPos",
            "position",
            ANIM_FPS,
            Animation.ANIMATIONTYPE_VECTOR3,
            Animation.ANIMATIONLOOPMODE_CONSTANT,
          );
          posAnim.setKeys([
            { frame: 0, value: camera.position.clone() },
            { frame: ANIM_FRAMES, value: targetPos },
          ]);
          posAnim.setEasingFunction(ease);

          // Animate camera.target
          const tgtAnim = new Animation(
            "camTgt",
            "target",
            ANIM_FPS,
            Animation.ANIMATIONTYPE_VECTOR3,
            Animation.ANIMATIONLOOPMODE_CONSTANT,
          );
          tgtAnim.setKeys([
            { frame: 0, value: camera.target.clone() },
            { frame: ANIM_FRAMES, value: targetTgt },
          ]);
          tgtAnim.setEasingFunction(ease);

          scene.stopAnimation(camera);
          scene.beginDirectAnimation(
            camera,
            [posAnim, tgtAnim],
            0,
            ANIM_FRAMES,
            false,
          );
          return;
        }

        const preset = CAMERA_VIEW_PRESETS.find((e) => e.id === action.preset);
        if (preset) {
          // Animate alpha (azimuth)
          const alphaAnim = new Animation(
            "camAlpha",
            "alpha",
            ANIM_FPS,
            Animation.ANIMATIONTYPE_FLOAT,
            Animation.ANIMATIONLOOPMODE_CONSTANT,
          );
          // Choose shortest rotation path
          let startAlpha = camera.alpha;
          let endAlpha = preset.azimuth;
          let diff = endAlpha - startAlpha;
          if (diff > Math.PI) startAlpha += 2 * Math.PI;
          else if (diff < -Math.PI) startAlpha -= 2 * Math.PI;
          alphaAnim.setKeys([
            { frame: 0, value: startAlpha },
            { frame: ANIM_FRAMES, value: endAlpha },
          ]);
          alphaAnim.setEasingFunction(ease);

          // Animate beta (polar)
          const betaAnim = new Animation(
            "camBeta",
            "beta",
            ANIM_FPS,
            Animation.ANIMATIONTYPE_FLOAT,
            Animation.ANIMATIONLOOPMODE_CONSTANT,
          );
          betaAnim.setKeys([
            { frame: 0, value: camera.beta },
            { frame: ANIM_FRAMES, value: preset.polar },
          ]);
          betaAnim.setEasingFunction(ease);

          scene.stopAnimation(camera);
          scene.beginDirectAnimation(
            camera,
            [alphaAnim, betaAnim],
            0,
            ANIM_FRAMES,
            false,
          );
        }
      }, [props.cameraViewAction]);

      /* ============================================================ */
      /*  CAMERA POSE REPORTING                                        */
      /* ============================================================ */
      useEffect(() => {
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!scene || !camera || !props.onCameraPoseChange) return;

        let lastSig = "";
        const obs = scene.onAfterRenderObservable.add(() => {
          const p = camera.position;
          const t = camera.target;
          const sig = `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}|${t.x.toFixed(3)},${t.y.toFixed(3)},${t.z.toFixed(3)}`;
          if (sig === lastSig) return;
          lastSig = sig;
          propsRef.current.onCameraPoseChange?.({
            position: [p.x, p.y, p.z],
            target: [t.x, t.y, t.z],
          });
        });

        return () => {
          scene.onAfterRenderObservable.remove(obs);
        };
      }, [props.onCameraPoseChange]);

      /* ============================================================ */
      /*  TOOL MODE (panning)                                          */
      /* ============================================================ */
      useEffect(() => {
        const camera = cameraRef.current;
        if (!camera) return;
        applyCameraToolMode(camera, props.activeTool, props.deviceTier);
      }, [applyCameraToolMode, props.activeTool, props.deviceTier]);

      useEffect(() => {
        const shouldShowHelpers = shouldRenderStudioGround(
          props.viewerRole,
          props.backgroundSettings,
        );
        const studioFloor = studioFloorRef.current;
        const shadowBlob = studioShadowBlobRef.current;

        if (studioFloor && !studioFloor.isDisposed()) {
          studioFloor.setEnabled(shouldShowHelpers);
          studioFloor.isVisible = shouldShowHelpers;
        }

        if (shadowBlob && !shadowBlob.isDisposed()) {
          shadowBlob.setEnabled(shouldShowHelpers);
          shadowBlob.isVisible = shouldShowHelpers;
        }
      }, [props.backgroundSettings, props.viewerRole]);

      useEffect(() => {
        setDedicatedSurfaceVisibility(
          mainTargetMeshRef.current,
          hasVisibleTextureCanvas(props.textureCanvas),
        );
        setDedicatedSurfaceVisibility(
          topTargetMeshRef.current,
          !props.disableCap && hasRenderableLayerContent(props.capLayers),
        );
      }, [props.textureCanvas, props.capLayers, props.disableCap]);

      /* ============================================================ */
      /*  BACKGROUND                                                   */
      /* ============================================================ */
      useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) return;
        const bg = props.backgroundSettings;
        if (!props.isRecording && props.viewerRole === "main") {
          scene.clearColor = new Color4(0, 0, 0, 0);
        } else if (bg.type === "solid") {
          scene.clearColor = Color4.FromHexString(bg.value + "ff");
        } else if (bg.type === "gradient" && props.isRecording) {
          const m = bg.value.match(/#[a-fA-F0-9]{3,6}/g);
          if (m?.[0]) scene.clearColor = Color4.FromHexString(m[0] + "ff");
        } else if (!props.isRecording) {
          scene.clearColor = new Color4(0, 0, 0, 0);
        }
      }, [props.backgroundSettings, props.isRecording, props.viewerRole]);

      /* ============================================================ */
      /*  ANIMATION                                                    */
      /* ============================================================ */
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

        const t0 = performance.now();
        const p0 = rootNode.position.clone();
        const r0 = rootNode.rotation.clone();
        const s0 = rootNode.scaling.clone();

        // Pre-animation setup
        if (props.activeAnimation === "drop") rootNode.position.y += 5;
        else if (props.activeAnimation === "scale")
          rootNode.scaling = new Vector3(0.01, 0.01, 0.01);
        else if (props.activeAnimation === "entrance") rootNode.position.x -= 5;

        const durations: Record<string, number> = {
          rotation: 4,
          rotation2: 4,
          drop: 2,
          entrance: 2,
          scale: 1.5,
          float: 1.5,
          heartbeat: 1.5,
          emphasis: 1,
          shake: 1,
          wobble: 1,
          swing: 2,
        };
        const dur = durations[props.activeAnimation] ?? 2;

        const easeOutBounce = (x: number) => {
          const n = 7.5625,
            d = 2.75;
          if (x < 1 / d) return n * x * x;
          if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
          if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
          return n * (x -= 2.625 / d) * x + 0.984375;
        };
        const easeOutElastic = (x: number) => {
          if (x === 0 || x === 1) return x;
          return (
            Math.pow(2, -10 * x) *
              Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) +
            1
          );
        };
        const easeOutExpo = (x: number) =>
          x === 1 ? 1 : 1 - Math.pow(2, -10 * x);

        const obs = scene.onBeforeRenderObservable.add(() => {
          const prog = Math.min((performance.now() - t0) / 1000 / dur, 1);
          switch (props.activeAnimation) {
            case "rotation":
              rootNode.rotation.y = r0.y + Math.PI * 2 * prog;
              break;
            case "rotation2":
              rootNode.rotation.y = r0.y + Math.PI * 2 * prog;
              rootNode.rotation.x = r0.x + Math.sin(prog * Math.PI * 2) * 0.3;
              break;
            case "drop":
              rootNode.position.y = p0.y + 5 * (1 - easeOutBounce(prog));
              break;
            case "scale": {
              const sv = easeOutElastic(prog);
              rootNode.scaling = new Vector3(s0.x * sv, s0.y * sv, s0.z * sv);
              break;
            }
            case "emphasis": {
              const pulse = 1 + Math.sin(prog * Math.PI) * 0.15;
              rootNode.scaling = new Vector3(
                s0.x * pulse,
                s0.y * pulse,
                s0.z * pulse,
              );
              break;
            }
            case "entrance":
              rootNode.position.x = p0.x + -5 * (1 - easeOutExpo(prog)) + 5;
              break;
            case "float":
              rootNode.position.y = p0.y + Math.sin(prog * Math.PI * 2) * 0.5;
              break;
            case "shake":
              rootNode.position.x =
                p0.x + Math.sin(prog * Math.PI * 16) * 0.1 * (1 - prog);
              break;
            case "swing":
              rootNode.rotation.z = r0.z + Math.sin(prog * Math.PI * 2) * 0.2;
              break;
            case "heartbeat": {
              const hb =
                1 +
                (Math.sin(prog * Math.PI * 4 - Math.PI / 2) * 0.1 + 0.1) *
                  (1 - prog);
              rootNode.scaling = new Vector3(s0.x * hb, s0.y * hb, s0.z * hb);
              break;
            }
            case "wobble":
              rootNode.rotation.z = r0.z + Math.sin(prog * Math.PI * 4) * 0.1;
              rootNode.rotation.x = r0.x + Math.cos(prog * Math.PI * 4) * 0.1;
              break;
          }
        });

        return () => {
          scene.onBeforeRenderObservable.remove(obs);
          rootNode.position = p0;
          rootNode.rotation = r0;
          rootNode.scaling = s0;
        };
      }, [props.activeAnimation, props.isRecording]);

      /* ============================================================ */
      /*  HAND TOOL — custom pointer-delta pan                        */
      /* ============================================================ */
      useEffect(() => {
        if (props.activeTool !== "hand") return;
        const canvasEl = canvasRef.current;
        if (!canvasEl) return;

        const onDown = (e: PointerEvent) => {
          if (e.button !== 0) return;
          const camera = cameraRef.current;
          if (!camera) return;
          canvasEl.setPointerCapture(e.pointerId);
          handDragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startTarget: camera.target.clone(),
          };
        };

        const onMove = (e: PointerEvent) => {
          const drag = handDragRef.current;
          if (!drag || drag.pointerId !== e.pointerId) return;
          const camera = cameraRef.current;
          if (!camera) return;

          const rect = canvasEl.getBoundingClientRect();
          const dx = e.clientX - drag.startX;
          const dy = e.clientY - drag.startY;

          // Scale: pixels → world units. 1 canvas-height = camera.radius worth of travel.
          const panScale = camera.radius / Math.max(rect.height, 1);

          // Extract camera right/up from view matrix (world-space)
          const vm = camera.getViewMatrix(true);
          // View matrix row 0 = right, row 1 = up (in camera space → world columns)
          // To move camera target: subtract right * dx, add up * dy
          const rx = vm.m[0];
          const ry = vm.m[4];
          const rz = vm.m[8];
          const ux = vm.m[1];
          const uy = vm.m[5];
          const uz = vm.m[9];

          // Negate dx so dragging right moves the view right (object goes left)
          const wx = -dx * panScale * rx + dy * panScale * ux;
          const wy = -dx * panScale * ry + dy * panScale * uy;
          const wz = -dx * panScale * rz + dy * panScale * uz;

          let nx = drag.startTarget.x + wx;
          let ny = drag.startTarget.y + wy;
          let nz = drag.startTarget.z + wz;

          // Hard clamp: target can't drift farther than panMaxDistanceRef from origin
          const maxPan = panMaxDistanceRef.current;
          const distSq = nx * nx + ny * ny + nz * nz;
          if (distSq > maxPan * maxPan) {
            const scale = maxPan / Math.sqrt(distSq);
            nx *= scale;
            ny *= scale;
            nz *= scale;
          }

          camera.target.set(nx, ny, nz);
        };

        const onUp = (e: PointerEvent) => {
          if (
            handDragRef.current &&
            handDragRef.current.pointerId === e.pointerId
          ) {
            try {
              canvasEl.releasePointerCapture(e.pointerId);
            } catch (_) {
              /* ignore */
            }
            handDragRef.current = null;
          }
        };

        canvasEl.addEventListener("pointerdown", onDown);
        canvasEl.addEventListener("pointermove", onMove);
        canvasEl.addEventListener("pointerup", onUp);
        canvasEl.addEventListener("pointercancel", onUp);

        return () => {
          handDragRef.current = null;
          canvasEl.removeEventListener("pointerdown", onDown);
          canvasEl.removeEventListener("pointermove", onMove);
          canvasEl.removeEventListener("pointerup", onUp);
          canvasEl.removeEventListener("pointercancel", onUp);
          // Re-attach Babylon control when leaving hand mode
          const camera = cameraRef.current;
          if (camera) {
            camera.attachControl(canvasEl, true);
            camera.panningSensibility = 0;
            camera.panningInertia = 0;
            camera.angularSensibilityX = 500;
            camera.angularSensibilityY = 500;
          }
        };
      }, [props.activeTool]);

      useEffect(() => {
        const canvasEl = canvasRef.current;
        if (!canvasEl) return;

        const onWheelCapture = (event: WheelEvent) => {
          const camera = cameraRef.current;
          if (!camera) return;

          recentInteractionUntilRef.current =
            performance.now() + (props.viewerRole === "pip" ? 600 : 700);

          if (event.cancelable) {
            event.preventDefault();
          }

          // Keep wheel scrolling scoped to the viewer so the iframe/page does not
          // scroll while the pointer is over the 3D canvas.
          event.stopImmediatePropagation();
          applyWheelZoom(camera, event);
        };

        canvasEl.addEventListener("wheel", onWheelCapture, {
          passive: false,
          capture: true,
        });

        return () => {
          canvasEl.removeEventListener("wheel", onWheelCapture, true);
        };
      }, [props.viewerRole]);

      /* ============================================================ */
      /*  MESH CLICK                                                  */
      /* ============================================================ */
      useEffect(() => {
        if (props.viewerRole === "pip") return;
        if (props.activeTool !== "select") return;
        const scene = sceneRef.current;
        if (!scene) return;

        const obs = scene.onPointerObservable.add((info) => {
          if (info.type !== PointerEventTypes.POINTERPICK) return;
          const pick = info.pickInfo;

          // Determine if user clicked a real model mesh
          const hitMesh =
            pick?.hit &&
            pick.pickedMesh &&
            !isStudioHelperMesh(pick.pickedMesh) &&
            !(
              pick.pickedMesh instanceof Mesh &&
              isLikelySceneHelperMesh(pick.pickedMesh)
            )
              ? pick.pickedMesh
              : null;

          // Propagate to parent (existing behaviour)
          propsRef.current.onMeshSelect(
            hitMesh ? hitMesh.uniqueId.toString() : null,
          );
        });

        return () => {
          scene.onPointerObservable.remove(obs);
        };
      }, [props.viewerRole, props.activeTool]);

      /* ============================================================ */
      /*  HOVER BOUNDING BOX (blue wireframe on pointer move)          */
      /* ============================================================ */
      useEffect(() => {
        if (props.viewerRole === "pip") return;
        if (props.activeTool !== "select") return;
        const scene = sceneRef.current;
        const hoverBox = hoverBoxRef.current;
        if (!scene || !hoverBox) return;

        const obs = scene.onPointerObservable.add((info) => {
          if (info.type !== PointerEventTypes.POINTERMOVE) return;

          const pick = scene.pick(
            scene.pointerX,
            scene.pointerY,
            (m) =>
              m.isPickable &&
              !isStudioHelperMesh(m) &&
              !(m instanceof Mesh && isLikelySceneHelperMesh(m)),
          );

          if (pick?.hit && pick.pickedMesh) {
            // Compute world bounds of the ENTIRE model (all loaded meshes), not just one mesh
            const allMeshes = loadedMeshesRef.current;
            if (allMeshes.length === 0) {
              hoverBox.setEnabled(false);
              return;
            }

            const wholeBounds = computeSceneBounds(allMeshes);
            const cx = wholeBounds.center.x;
            const cy = wholeBounds.center.y;
            const cz = wholeBounds.center.z;
            const sx = Math.max(wholeBounds.size.x, 0.01);
            const sy = Math.max(wholeBounds.size.y, 0.01);
            const sz = Math.max(wholeBounds.size.z, 0.01);

            // Add slight padding (5%)
            const pad = 1.05;
            hoverBox.position.set(cx, cy, cz);
            hoverBox.scaling.set(sx * pad, sy * pad, sz * pad);
            hoverBox.rotation.set(0, 0, 0);
            hoverBox.setEnabled(true);
          } else {
            hoverBox.setEnabled(false);
          }
        });

        return () => {
          scene.onPointerObservable.remove(obs);
          hoverBox.setEnabled(false);
        };
      }, [props.viewerRole, props.activeTool]);

      /* ============================================================ */
      /*  CAP ROTATION                                                 */
      /* ============================================================ */
      useEffect(() => {
        if (props.capRotationAngle === undefined) return;
        for (const m of loadedMeshesRef.current) {
          if (m instanceof Mesh && isCapRotationMesh(m.name)) {
            m.rotation.y = (props.capRotationAngle * Math.PI) / 180;
            break;
          }
        }
      }, [props.capRotationAngle]);

      /* ============================================================ */
      /*  LABEL FINISH                                                 */
      /* ============================================================ */
      useEffect(() => {
        if (RENDER_BASE_MODEL_ONLY) return;
        const shell = shellMeshRef.current;
        if (!shell?.material) return;
        const mat = shell.material as PBRMaterial;
        const fp = getLabelFinishMaterialProps(
          props.customization.labelFinish.finishes,
        );
        const sp =
          STICKER_MATERIAL_PRESETS[
            props.customization.labelFinish.stickerMaterial
          ] ?? null;

        mat.roughness = sp?.roughness ?? fp.roughness;
        mat.metallic = sp?.metalness ?? fp.metalness;
        if (mat.clearCoat) {
          mat.clearCoat.intensity = sp?.clearcoat ?? fp.clearcoat;
          mat.clearCoat.roughness =
            sp?.clearcoatRoughness ?? fp.clearcoatRoughness;
        }
      }, [
        props.customization.labelFinish.finishes,
        props.customization.labelFinish.stickerMaterial,
      ]);

      /* ============================================================ */
      /*  CAP VISIBILITY                                               */
      /* ============================================================ */
      useEffect(() => {
        loadedMeshesRef.current.forEach((m) => {
          if (m instanceof Mesh && isCapMesh(m.name))
            m.isVisible = !props.disableCap;
        });
      }, [props.disableCap]);

      /* ============================================================ */
      /*  RENDER                                                       */
      /* ============================================================ */
      return (
        <canvas
          ref={canvasRef}
          className={props.className}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            outline: "none",
            overscrollBehavior: "contain",
          }}
          touch-action="none"
        />
      );
    },
  ),
  areBabylonViewerPropsEqual,
);
