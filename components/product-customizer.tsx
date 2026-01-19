"use client";

import type React from "react";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useTheme } from "next-themes";
import NextImage from "next/image";
import { useRouter, useSearchParams } from "next/navigation";

import { addToCart } from "@/app/actions/cart";
import { getLiveCurrencyRate } from "@/app/actions/currency";
import { detectUserCurrency } from "@/app/actions/location";
import { type ModelCategory, getModels } from "@/app/actions/models";
import {
  Billboard,
  Bounds,
  Center,
  ContactShadows,
  Decal,
  Environment,
  Html,
  Line,
  OrbitControls,
  PerspectiveCamera,
  useBounds,
  useGLTF,
} from "@react-three/drei";
import {
  Canvas,
  createPortal,
  extend,
  useFrame,
  useThree,
} from "@react-three/fiber";
import {
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  Menu,
  Move,
  Palette,
  Plus,
  RotateCw,
  Search,
  Share2,
  ShoppingCart,
  Trash2,
  Type,
  Upload,
  Video,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import * as THREE from "three";
// @ts-ignore
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
// @ts-ignore
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils";

// @ts-ignore

import { AdvancedColorPicker } from "@/components/ui/advanced-color-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ColorHarmonyAnalyzer } from "@/components/ui/color-harmony-analyzer";
import { ColorHistory } from "@/components/ui/color-history";
import { ColorPaletteManager } from "@/components/ui/color-palette-manager";
import { ColorRecommender } from "@/components/ui/color-recommender";
import { GradientPicker } from "@/components/ui/gradient-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { TextureEditor } from "@/components/texture-editor";

import { formatPrice, getCurrencyData } from "@/lib/currency";
import { applyDielineOverlay } from "@/lib/dieline";

interface DesignLayer {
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
}

interface CustomizationState {
  color: string;
  material: string;
  roughness: number;
  metalness: number;
  useGradient: boolean;
  gradient?: {
    stops: Array<{ color: string; position: number }>;
    angle: number;
  };
}

type CustomizationUpdater =
  | CustomizationState
  | ((prev: CustomizationState) => CustomizationState);

interface MeshInfo {
  id: string;
  name: string;
}

function ThemeBackground() {
  const { scene } = useThree();
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const isDark = resolvedTheme !== "light";
    scene.background = new THREE.Color(isDark ? "#0b0f19" : "#f8fafc");
  }, [resolvedTheme, scene]);

  return null;
}

type UvBounds = {
  min: [number, number];
  max: [number, number];
  center: [number, number];
};

type TargetFoundData = {
  center: THREE.Vector3;
  size: THREE.Vector3;
  uvMapUrl?: string;
  uvBounds?: UvBounds;
  modelSize?: THREE.Vector3;
  dielineEdgesUrl?: string | null;
};

// Function to generate text texture
const createTextTexture = (
  text: string,
  color: string,
  font: string = "Arial",
) => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return ""; // Return empty string or handle error appropriately

  // Canvas size - increased for better quality
  canvas.width = 1024;
  canvas.height = 1024;
  if (!ctx) return "";

  // Set canvas size (large enough for quality)
  canvas.width = 1024;
  canvas.height = 1024;

  // Clear
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Configure text
  ctx.font = `bold 200px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Draw text
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  return canvas.toDataURL("image/png");
};

function Model({
  modelUrl,
  customization,
  textureCanvas,
  onTargetFound,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
  layers,
  selectedLayerId,
  onLayerUpdate,
  onDragStateChange,
  onLayerDelete,
  onLayerDuplicate,
  onLayerSelect,
  globalMaterialOverride,
}: {
  modelUrl: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  onTargetFound?: (data: {
    center: THREE.Vector3;
    size: THREE.Vector3;
    uvMapUrl?: string;
    uvBounds?: UvBounds;
    modelSize?: THREE.Vector3;
    dielineEdgesUrl?: string | null;
  }) => void;
  meshColorOverrides: Record<string, string>;
  onMeshSelect: (id: string | null) => void;
  onMeshesReady?: (meshes: MeshInfo[]) => void;
  layers: DesignLayer[];
  selectedLayerId: string | null;
  onLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  onDragStateChange: (isDragging: boolean) => void;
  onLayerDelete: (id: string) => void;
  onLayerDuplicate: (id: string) => void;
  onLayerSelect: (id: string | null) => void;
  globalMaterialOverride: boolean;
}) {
  const { scene } = useGLTF(modelUrl, true, true, (loader) => {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(
      "https://www.gstatic.com/draco/versioned/decoders/1.5.7/",
    );
    (loader as any).setDRACOLoader(dracoLoader);
  });
  const { camera, raycaster, pointer, controls, invalidate } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const [meshes, setMeshes] = useState<{ [key: string]: THREE.Mesh }>({});
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const preserveAuthoredShading = useMemo(
    () => modelUrl.includes("/DRAM Download Dec 27 2025/30 DRAM GLB/"),
    [modelUrl],
  );
  const isDraggingRef = useRef(false);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const originalMaterialsRef = useRef<
    Record<string, THREE.MeshStandardMaterial>
  >({});
  const TEXTURE_SIZE = 1024;
  const IMAGE_BASE_SIZE = TEXTURE_SIZE;

  // Refs to prevent stale closures in useFrame
  const selectedLayerIdRef = useRef(selectedLayerId);
  const onLayerUpdateRef = useRef(onLayerUpdate);

  // Keep refs in sync with props
  useEffect(() => {
    selectedLayerIdRef.current = selectedLayerId;
  }, [selectedLayerId]);
  useEffect(() => {
    onLayerUpdateRef.current = onLayerUpdate;
  }, [onLayerUpdate]);

  // Normalize model: scale to fit unit size (centering handled by <Center>)
  const { normalizedScene, scale, originalSize } = useMemo(() => {
    const clonedScene = scene.clone(true);
    const box = new THREE.Box3().setFromObject(clonedScene);
    const originalSize = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(originalSize.x, originalSize.y, originalSize.z);
    const targetSize = 2;
    const scale = maxDim > 0 ? targetSize / maxDim : 1;
    return { normalizedScene: clonedScene, scale, originalSize };
  }, [scene]);

  useEffect(() => {
    if (!normalizedScene) return;

    const meshMap: { [key: string]: THREE.Mesh } = {};
    const meshInfos: MeshInfo[] = [];
    let meshCounter = 1;
    originalMaterialsRef.current = {};

    normalizedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        meshMap[mesh.uuid] = mesh;
        const defaultName = mesh.name?.trim() || `Mesh ${meshCounter}`;
        meshInfos.push({ id: mesh.uuid, name: defaultName });
        meshCounter += 1;

        if (mesh.geometry && !preserveAuthoredShading) {
          const geometry = mesh.geometry as THREE.BufferGeometry;
          const hasNormals = !!geometry.attributes.normal;

          if (!hasNormals) {
            try {
              const merged = mergeVertices(geometry, 1e-4);
              merged.computeVertexNormals();
              if (merged !== geometry) {
                geometry.dispose();
                mesh.geometry = merged;
              }
            } catch (e) {
              console.warn("Failed to compute normals:", e);
            }
          }
        }

        if (mesh.material && !Array.isArray(mesh.material)) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat && typeof mat.clone === "function") {
            const cloned = mat.clone();

            // Preserve authored flat shading for DRAM models
            if (!preserveAuthoredShading) {
              cloned.flatShading = false;
            }
            cloned.envMapIntensity = 1.0;
            cloned.needsUpdate = true;

            mesh.material = cloned;
            originalMaterialsRef.current[mesh.uuid] = cloned.clone();
          }
        }
      }
    });

    setMeshes(meshMap);
    onMeshesReady?.(meshInfos);
  }, [normalizedScene, onMeshesReady]);

  // Update colors and material properties when customization changes
  useEffect(() => {
    Object.values(meshes).forEach((mesh) => {
      if (!mesh.material || Array.isArray(mesh.material)) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const overrideColor = meshColorOverrides[mesh.uuid];

      if (overrideColor) {
        mat.color.set(overrideColor);
        mat.roughness = customization.roughness;
        mat.metalness = customization.metalness;
        if (!preserveAuthoredShading) {
          mat.flatShading = false;
        }
        mat.envMapIntensity = 1.0;
        mat.needsUpdate = true;
        return;
      }

      if (globalMaterialOverride) {
        mat.color.set(customization.color);
        mat.roughness = customization.roughness;
        mat.metalness = customization.metalness;
        if (!preserveAuthoredShading) {
          mat.flatShading = false;
        }
        mat.envMapIntensity = 1.0;
        mat.needsUpdate = true;
        return;
      }

      const original = originalMaterialsRef.current[mesh.uuid];
      if (original) {
        mat.copy(original);
        if (!preserveAuthoredShading) {
          mat.flatShading = false;
        }
        mat.envMapIntensity = 1.0;
        mat.needsUpdate = true;
      }
    });
  }, [
    customization.color,
    customization.roughness,
    customization.metalness,
    meshes,
    meshColorOverrides,
    globalMaterialOverride,
    preserveAuthoredShading,
  ]);

  // Determine target mesh (Plane or largest)
  const targetMesh = useMemo((): THREE.Mesh | null => {
    let target: THREE.Mesh | null = null;
    let maxVolume = 0;

    let namedPlane: THREE.Mesh | null = null;
    let largestPlane: THREE.Mesh | null = null;
    let maxPlaneVol = 0;

    normalizedScene.traverse((child: any) => {
      if (child.isMesh) {
        if (child.geometry) {
          child.geometry.computeBoundingBox();
          const box = child.geometry.boundingBox;
          if (box) {
            const vol =
              (box.max.x - box.min.x) *
              (box.max.y - box.min.y) *
              (box.max.z - box.min.z);

            // Track largest mesh overall
            if (vol > maxVolume) {
              target = child;
              maxVolume = vol;
            }

            // Track explicit Plane001 first
            if (
              !namedPlane &&
              child.name &&
              child.name.toLowerCase() === "plane001"
            ) {
              namedPlane = child;
            }

            // Track largest Plane fallback
            if (child.name && child.name.toLowerCase().includes("plane")) {
              if (vol > maxPlaneVol) {
                largestPlane = child;
                maxPlaneVol = vol;
              }
            }
          }
        }
        if (!target) target = child;
      }
    });
    return namedPlane || largestPlane || target;
  }, [normalizedScene]);

  // Split Effect: Shell Lifecycle (Stable & Idempotent)
  useEffect(() => {
    if (!targetMesh) return;

    // IMPORTANT: Check if shell already exists (React Strict Mode can run effects twice)
    let existingShell = targetMesh.children.find(
      (c) => c.name === "DecalShell",
    ) as THREE.Mesh | undefined;
    if (existingShell) {
      // Shell already exists, do nothing on mount
      return () => {}; // No cleanup needed for existing shell in this effect instance
    }

    const shell = new THREE.Mesh(
      targetMesh.geometry.clone(),
      new THREE.MeshStandardMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        roughness: 1,
        metalness: 0,
      }),
    );
    shell.name = "DecalShell";
    shell.scale.setScalar(1.001);
    targetMesh.add(shell);

    return () => {
      if (targetMesh && shell) {
        targetMesh.remove(shell);
        shell.geometry.dispose();
        if (shell.material) {
          const m = shell.material as THREE.MeshStandardMaterial;
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    };
  }, [targetMesh]);

  // Split Effect: Texture Update (Dynamic)
  useEffect(() => {
    if (!targetMesh || !textureCanvas) return;

    const shell = targetMesh.children.find(
      (c) => c.name === "DecalShell",
    ) as THREE.Mesh;
    if (shell && shell.material) {
      const mat = shell.material as THREE.MeshStandardMaterial;
      if (!mat.map) {
        mat.map = new THREE.CanvasTexture(textureCanvas);
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.flipY = false;
        mat.map.magFilter = THREE.LinearFilter;
        mat.map.minFilter = THREE.LinearFilter;
        mat.map.wrapS = THREE.ClampToEdgeWrapping;
        mat.map.wrapT = THREE.ClampToEdgeWrapping;
      } else {
        mat.map.image = textureCanvas;
        mat.map.flipY = false;
      }
      mat.map.needsUpdate = true;
      mat.needsUpdate = true;
    }
  }, [targetMesh, textureCanvas]);

  // Helper to extract UV wireframe (Outline/Dieline only)
  const extractUVMap = (mesh: THREE.Mesh): string | null => {
    if (!mesh.geometry) return null;
    const geom = mesh.geometry;
    const uvs = geom.attributes.uv;
    const index = geom.index;
    if (!uvs) return null;

    const size = 1024;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.strokeStyle = "rgba(100, 100, 255, 0.8)"; // Blue for visibility
    ctx.lineWidth = 2;
    ctx.beginPath();

    // Draw logic
    const drawLine = (a: number, b: number) => {
      const ax = uvs.getX(a) * size;
      const ay = (1 - uvs.getY(a)) * size; // Flip Y for canvas
      const bx = uvs.getX(b) * size;
      const by = (1 - uvs.getY(b)) * size;
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    };

    if (index) {
      // Indexed geometry: Count edges to find boundaries
      const edgeCounts = new Map<string, number>();
      const addEdge = (a: number, b: number) => {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
      };

      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i);
        const b = index.getX(i + 1);
        const c = index.getX(i + 2);
        addEdge(a, b);
        addEdge(b, c);
        addEdge(c, a);
      }

      // Draw only boundary edges (count === 1)
      edgeCounts.forEach((count, key) => {
        if (count === 1) {
          const [a, b] = key.split("_").map(Number);
          drawLine(a, b);
        }
      });
    } else {
      // Non-indexed: Fallback to full wireframe (rare)
      for (let i = 0; i < uvs.count; i += 3) {
        drawLine(i, i + 1);
        drawLine(i + 1, i + 2);
        drawLine(i + 2, i);
      }
    }
    ctx.stroke();
    return canvas.toDataURL();
  };

  const computeUvBounds = (mesh: THREE.Mesh): UvBounds | null => {
    const uvs = mesh.geometry?.attributes?.uv as
      | THREE.BufferAttribute
      | undefined;
    if (!uvs) return null;

    let minU = Infinity;
    let minV = Infinity;
    let maxU = -Infinity;
    let maxV = -Infinity;

    for (let i = 0; i < uvs.count; i++) {
      const u = uvs.getX(i);
      const v = uvs.getY(i);
      if (u < minU) minU = u;
      if (v < minV) minV = v;
      if (u > maxU) maxU = u;
      if (v > maxV) maxV = v;
    }

    if (
      !Number.isFinite(minU) ||
      !Number.isFinite(minV) ||
      !Number.isFinite(maxU) ||
      !Number.isFinite(maxV)
    )
      return null;

    // Clamp to [0,1] just in case the model has slightly out-of-range UVs
    minU = Math.max(0, Math.min(1, minU));
    minV = Math.max(0, Math.min(1, minV));
    maxU = Math.max(0, Math.min(1, maxU));
    maxV = Math.max(0, Math.min(1, maxV));

    return {
      min: [minU, minV],
      max: [maxU, maxV],
      center: [(minU + maxU) / 2, (minV + maxV) / 2],
    };
  };

  const generateDielineEdges = (mesh: THREE.Mesh, size: number = 1024) => {
    const geom = mesh.geometry;
    if (!geom) return null;

    geom.computeBoundingBox();
    const box = geom.boundingBox;
    if (!box) return null;

    const dims = new THREE.Vector3();
    box.getSize(dims);
    const axes = [dims.x, dims.y, dims.z];
    const normalAxis = axes.indexOf(Math.min(...axes));
    const axisA = (normalAxis + 1) % 3;
    const axisB = (normalAxis + 2) % 3;

    const edges = new THREE.EdgesGeometry(geom, 10);
    const pos = edges.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos || pos.count < 2) return null;

    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const coords = [x, y, z];
      const a = coords[axisA];
      const b = coords[axisB];
      if (a < minA) minA = a;
      if (a > maxA) maxA = a;
      if (b < minB) minB = b;
      if (b > maxB) maxB = b;
    }

    if (!Number.isFinite(minA) || !Number.isFinite(minB)) return null;

    const width = Math.max(0.00001, maxA - minA);
    const height = Math.max(0.00001, maxB - minB);
    const pad = size * 0.06;
    const usable = size - pad * 2;
    const scale = Math.min(usable / width, usable / height);
    const drawW = width * scale;
    const drawH = height * scale;
    const offsetX = (size - drawW) / 2;
    const offsetY = (size - drawH) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "#00a7ff";
    ctx.lineWidth = Math.max(2, size * 0.002);
    ctx.beginPath();

    for (let i = 0; i < pos.count; i += 2) {
      const x1 = pos.getX(i);
      const y1 = pos.getY(i);
      const z1 = pos.getZ(i);
      const x2 = pos.getX(i + 1);
      const y2 = pos.getY(i + 1);
      const z2 = pos.getZ(i + 1);
      const c1 = [x1, y1, z1];
      const c2 = [x2, y2, z2];
      const a1 = c1[axisA];
      const b1 = c1[axisB];
      const a2 = c2[axisA];
      const b2 = c2[axisB];

      const px1 = (a1 - minA) * scale + offsetX;
      const py1 = (maxB - b1) * scale + offsetY;
      const px2 = (a2 - minA) * scale + offsetX;
      const py2 = (maxB - b2) * scale + offsetY;

      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
    }

    ctx.stroke();
    return canvas.toDataURL("image/png");
  };

  const handleMeshClick = (e: any) => {
    e.stopPropagation();
    onMeshSelect(e.object.uuid);
  };

  // Helper to get layer size (scaled)
  const getLayerSize = (layer: DesignLayer) => {
    if (layer.type === "image") {
      const aspect = layer.imageAspect ?? 1;
      const base = IMAGE_BASE_SIZE;
      const width = aspect >= 1 ? base / aspect : base;
      const height = aspect >= 1 ? base : base * aspect;
      return { width: width * layer.scale, height: height * layer.scale };
    } else {
      const fontSize = layer.fontSize || 48;
      const width = fontSize * layer.content.length * 0.6 * layer.scale;
      const height = fontSize * layer.scale;
      return { width, height };
    }
  };

  // Helper to check if click is on a layer and get layer info
  const getLayerAtPoint = (uv: THREE.Vector2): string | null => {
    if (!layers || layers.length === 0) return null;

    // Convert UV to canvas coordinates (invert Y: UV v=0 is bottom, canvas y=0 is top)
    const canvasX = uv.x * TEXTURE_SIZE;
    const canvasY = uv.y * TEXTURE_SIZE;

    // Check each layer (in reverse order - topmost first)
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      const { width: layerWidth, height: layerHeight } = getLayerSize(layer);

      // Add padding to make clicking easier
      const padding = 40;
      const left = layer.x - layerWidth / 2 - padding;
      const right = layer.x + layerWidth / 2 + padding;
      const top = layer.y - layerHeight / 2 - padding;
      const bottom = layer.y + layerHeight / 2 + padding;

      if (
        canvasX >= left &&
        canvasX <= right &&
        canvasY >= top &&
        canvasY <= bottom
      ) {
        return layer.id;
      }
    }
    return null;
  };

  // Handle pointer down on the shell mesh (start drag)
  const handleShellPointerDown = (e: any) => {
    e.stopPropagation();
    const isDecalHit =
      e.object?.name === "DecalShell" || e.object === targetMesh;
    if (!isDecalHit) return;
    if (!layers || layers.length === 0 || !e.uv) return;

    const layerId = getLayerAtPoint(e.uv);
    if (!layerId) {
      onLayerSelect(null);
      return;
    }

    const layer = layers.find((l) => l.id === layerId);
    if (!layer) return;

    // Convert UV to canvas coordinates (invert Y: UV v=0 is bottom, canvas y=0 is top)
    const canvasX = e.uv.x * TEXTURE_SIZE;
    const canvasY = e.uv.y * TEXTURE_SIZE;

    // Use consistent sizing matching getLayerAtPoint
    const { width, height } = getLayerSize(layer);
    const halfW = width / 2;
    const halfH = height / 2;

    const dx = canvasX - layer.x;
    const dy = canvasY - layer.y;
    const angleRad = (-layer.rotation * Math.PI) / 180;
    const rx = dx * Math.cos(angleRad) - dy * Math.sin(angleRad);
    const ry = dx * Math.sin(angleRad) + dy * Math.cos(angleRad);

    // ONLY check corner controls if the layer is ALREADY selected
    // This prevents accidental scale/rotate when trying to move an unselected layer
    const isLayerSelected = selectedLayerId === layer.id;
    const hitR = 35; // Reduced hit radius for better precision

    if (isLayerSelected) {
      // Controls (corner buttons) - only active when layer is already selected
      if (Math.hypot(rx - -halfW, ry - -halfH) < hitR) {
        onLayerDuplicate(layer.id);
        return;
      }
      if (Math.hypot(rx - halfW, ry - -halfH) < hitR) {
        onLayerUpdate(layer.id, { rotation: (layer.rotation + 15) % 360 });
        return;
      }
      if (Math.hypot(rx - -halfW, ry - halfH) < hitR) {
        onLayerDelete(layer.id);
        return;
      }
      if (Math.hypot(rx - halfW, ry - halfH) < hitR) {
        onLayerUpdate(layer.id, {
          scale: Math.max(0.2, Math.min(layer.scale * 1.1, 4)),
        });
        return;
      }
    }

    // Inside bounds -> start drag (for both selected and unselected layers)
    const dragPadding = 30;
    if (
      Math.abs(rx) < halfW + dragPadding &&
      Math.abs(ry) < halfH + dragPadding
    ) {
      dragOffsetRef.current = { dx: canvasX - layer.x, dy: canvasY - layer.y };
      onLayerSelect(layerId);
      isDraggingRef.current = true;
      onDragStateChange(true);
      if (controls) (controls as any).enabled = false;
      document.body.style.cursor = "grabbing";
      invalidate();
    } else {
      onLayerSelect(null);
    }
  };

  // Handle pointer move for cursor feedback
  const handleShellPointerMove = (e: any) => {
    const isDecalHit =
      e.object?.name === "DecalShell" || e.object === targetMesh;
    if (!isDecalHit) return;
    if (isDraggingRef.current || !layers || layers.length === 0 || !e.uv)
      return;
    const layerId = getLayerAtPoint(e.uv);
    if (!layerId) {
      document.body.style.cursor = "default";
      return;
    }

    const layer = layers.find((l) => l.id === layerId);
    if (!layer) {
      document.body.style.cursor = "default";
      return;
    }

    // Convert UV to canvas coordinates (invert Y)
    const canvasX = e.uv.x * TEXTURE_SIZE;
    const canvasY = e.uv.y * TEXTURE_SIZE;
    // Use consistent sizing
    const { width, height } = getLayerSize(layer);
    const halfW = width / 2;
    const halfH = height / 2;
    const dx = canvasX - layer.x;
    const dy = canvasY - layer.y;
    const angleRad = (-layer.rotation * Math.PI) / 180;
    const rx = dx * Math.cos(angleRad) - dy * Math.sin(angleRad);
    const ry = dx * Math.sin(angleRad) + dy * Math.cos(angleRad);
    const hitR = 50;

    // More forgiving move cursor area
    if (Math.abs(rx) < halfW + 20 && Math.abs(ry) < halfH + 20) {
      document.body.style.cursor = "move";
      return;
    }
    if (
      Math.hypot(rx - -halfW, ry - -halfH) < hitR ||
      Math.hypot(rx - halfW, ry - -halfH) < hitR ||
      Math.hypot(rx - -halfW, ry - halfH) < hitR ||
      Math.hypot(rx - halfW, ry - halfH) < hitR
    ) {
      document.body.style.cursor = "pointer";
      return;
    }
    document.body.style.cursor = "default";
  };

  // Drag update: update position directly for instant response
  useFrame(() => {
    const currentSelectedId = selectedLayerIdRef.current;
    if (!isDraggingRef.current || !currentSelectedId || !targetMesh) return;

    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(targetMesh, true)[0];
    if (!hit?.uv || !dragOffsetRef.current) return;

    // Direct position update with inverted Y coordinate for proper alignment
    const canvasX = hit.uv.x * TEXTURE_SIZE;
    const canvasY = hit.uv.y * TEXTURE_SIZE;
    const newX = canvasX - dragOffsetRef.current.dx;
    const newY = canvasY - dragOffsetRef.current.dy;

    // Use ref to get current callback - batch update for smoother interaction
    onLayerUpdateRef.current(currentSelectedId, { x: newX, y: newY });
  });

  // Handle pointer up globally
  useEffect(() => {
    const handlePointerUp = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        dragOffsetRef.current = null;
        onDragStateChange(false);
        if (controls) (controls as any).enabled = true;
        document.body.style.cursor = "default";
      }
    };

    window.addEventListener("pointerup", handlePointerUp);
    return () => window.removeEventListener("pointerup", handlePointerUp);
  }, [onDragStateChange, controls]);

  // Report target dims & extract UVs
  useEffect(() => {
    if (targetMesh && targetMesh.geometry) {
      targetMesh.geometry.computeBoundingBox();
      const box = targetMesh.geometry.boundingBox;
      if (box) {
        const size = new THREE.Vector3();
        box.getSize(size);
        const center = new THREE.Vector3();
        box.getCenter(center);

        // Generate UV Map overlay if not already done
        if (targetMesh.userData.uvMapUrl === undefined) {
          try {
            console.log(
              "[UV DEBUG] Extracting UVs from targetMesh:",
              targetMesh.name,
              targetMesh.geometry?.attributes?.uv ? "Has UVs" : "NO UVs",
            );
            targetMesh.userData.uvMapUrl = extractUVMap(targetMesh);
            console.log(
              "[UV DEBUG] Extracted URL:",
              targetMesh.userData.uvMapUrl ? "SUCCESS" : "FAILED/NULL",
            );
          } catch (e) {
            console.error("Failed to extract UVs", e);
            targetMesh.userData.uvMapUrl = null;
          }
        }

        // Compute UV bounds for centering new layers
        if (targetMesh.userData.uvBounds === undefined) {
          try {
            targetMesh.userData.uvBounds = computeUvBounds(targetMesh);
          } catch {
            targetMesh.userData.uvBounds = null;
          }
        }

        if (targetMesh.userData.dielineEdgesUrl === undefined) {
          try {
            targetMesh.userData.dielineEdgesUrl = generateDielineEdges(
              targetMesh,
              TEXTURE_SIZE,
            );
          } catch {
            targetMesh.userData.dielineEdgesUrl = null;
          }
        }

        console.log(
          "[UV DEBUG] Calling onTargetFound with uvMapUrl:",
          targetMesh.userData.uvMapUrl ? "Present" : "Missing",
        );
        onTargetFound?.({
          center,
          size,
          uvMapUrl: targetMesh.userData.uvMapUrl,
          uvBounds: targetMesh.userData.uvBounds ?? undefined,
          modelSize: originalSize,
          dielineEdgesUrl: targetMesh.userData.dielineEdgesUrl ?? null,
        });
      }
    }
  }, [targetMesh, onTargetFound, originalSize]);

  const handlePointerMissed = useCallback(
    (e: any) => {
      onMeshSelect(null);
      document.body.style.cursor = "default";
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        onDragStateChange(false);
        if (controls) (controls as any).enabled = true;
      }
    },
    [onMeshSelect, onDragStateChange, controls],
  );

  return (
    <group ref={groupRef} onPointerMissed={handlePointerMissed}>
      <primitive
        object={normalizedScene}
        scale={[scale, scale, scale]}
        onClick={handleMeshClick}
        onPointerDown={handleShellPointerDown}
        onPointerMove={handleShellPointerMove}
      />
    </group>
  );
}

function CameraController({ modelUrl }: { modelUrl: string }) {
  const { camera, controls } = useThree();
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    // Model is now normalized to ~2 units, so set fixed camera position
    const distance = 5;
    camera.position.set(distance * 0.6, distance * 0.4, distance);
    camera.lookAt(0, 0, 0);

    if (controls && "target" in controls) {
      (controls as any).target.set(0, 0, 0);
      (controls as any).update();
    }

    camera.updateProjectionMatrix();
  }, [camera, controls, modelUrl]);

  return null;
}

// AutoResize keeps the WebGL canvas sized to its parent element using ResizeObserver.
function AutoResize() {
  const { gl, camera } = useThree();

  useEffect(() => {
    const canvas = gl.domElement as HTMLCanvasElement;
    if (!canvas) return;

    // R3F wraps the canvas in a wrapper div; try to observe the outer container (grandparent)
    const wrapper = canvas.parentElement as HTMLElement | null;
    const container =
      (wrapper?.parentElement as HTMLElement | null) || wrapper || canvas;
    if (!container) return;

    // Ensure wrapper can be stretched
    if (wrapper) {
      wrapper.style.width = "100%";
      wrapper.style.height = "100%";
      wrapper.style.display = "block";
    }

    const resize = (width: number, height: number) => {
      const w = Math.max(1, Math.floor(width));
      const h = Math.max(1, Math.floor(height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Keep GL sized to container
      gl.setPixelRatio(dpr);
      gl.setSize(w, h, false);

      // Also explicitly set the wrapper size in pixels to avoid it staying at a previous small height
      if (wrapper) {
        wrapper.style.width = `${w}px`;
        wrapper.style.height = `${h}px`;
      }

      if ((camera as any).isPerspectiveCamera) {
        (camera as any).aspect = w / h;
        (camera as any).updateProjectionMatrix();
      }
    };

    const observer = new ResizeObserver((entries: ResizeObserverEntry[]) => {
      const entry = entries[0];
      if (!entry) return;
      const cr = entry.contentRect;
      resize(cr.width, cr.height);
    });

    observer.observe(container);

    const handleWindow = () => {
      let rect = container.getBoundingClientRect();

      // If the container is collapsed (height <= 2px), compute a sensible fallback
      // using the viewport height minus reserved UI space (header/footer) so the
      // canvas doesn't end up at 1px tall.
      if (rect.height <= 2) {
        const reserved = 120; // space for top bar / controls
        const fallbackHeight = Math.max(200, window.innerHeight - reserved);
        rect = {
          width: rect.width || Math.max(300, window.innerWidth - 48),
          height: fallbackHeight,
          x: rect.x,
          y: rect.y,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          left: rect.left,
          toJSON: rect.toJSON,
        } as DOMRect;
      }

      resize(rect.width, rect.height);
    };

    // Fallbacks for cases where ResizeObserver may miss updates
    window.addEventListener("resize", handleWindow);
    document.addEventListener("visibilitychange", handleWindow);

    // Initial size
    handleWindow();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleWindow);
      document.removeEventListener("visibilitychange", handleWindow);
    };
  }, [gl, camera]);

  return null;
}

function FitOnMount() {
  const bounds = useBounds();
  useEffect(() => {
    bounds.refresh().fit();
  }, [bounds]);
  return null;
}

function Scene({
  modelUrl,
  customization,
  textureCanvas,
  onTargetFound,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
  currentCategory,
  autoRotate,
  layers,
  selectedLayerId,
  onLayerUpdate,
  onLayerDelete,
  onLayerDuplicate,
  onLayerSelect,
  onLayerRotate,
  globalMaterialOverride,
}: {
  modelUrl: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  onTargetFound?: (data: {
    center: THREE.Vector3;
    size: THREE.Vector3;
    uvMapUrl?: string;
    uvBounds?: UvBounds;
    modelSize?: THREE.Vector3;
    dielineEdgesUrl?: string | null;
  }) => void;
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
  onLayerRotate: (id: string) => void;
  globalMaterialOverride: boolean;
}) {
  const preset = MODEL_PRESETS[currentCategory] || MODEL_PRESETS.default;
  const controlsRef = useRef<any>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Disable controls when dragging
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled = !isDragging;
    }
  }, [isDragging]);

  return (
    <>
      <PerspectiveCamera makeDefault position={preset.cameraPos} fov={40} />
      <OrbitControls
        ref={controlsRef}
        enablePan={true}
        enableZoom={true}
        enableRotate={true}
        autoRotate={autoRotate}
        autoRotateSpeed={4}
        minDistance={1}
        maxDistance={12}
        target={[0, 0, 0]}
      />
      <ambientLight intensity={preset.intensity} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <Environment
        files="https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr"
        background={false}
        blur={0.1}
      />

      {/* 3D Layer Controls Overlay */}

      <ContactShadows
        position={[0, -1.4, 0]}
        opacity={0.7}
        scale={10}
        blur={2.5}
        far={4}
      />

      <Suspense
        fallback={
          <Html center>
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="text-foreground h-8 w-8 animate-spin" />
              <span className="text-muted-foreground text-xs font-medium">
                Loading 3D Model...
              </span>
            </div>
          </Html>
        }
      >
        <Bounds key={modelUrl} clip margin={1.6}>
          <FitOnMount />
          <Center>
            <Model
              modelUrl={modelUrl}
              customization={customization}
              textureCanvas={textureCanvas}
              onTargetFound={onTargetFound}
              meshColorOverrides={meshColorOverrides}
              onMeshSelect={onMeshSelect}
              onMeshesReady={onMeshesReady}
              layers={layers}
              selectedLayerId={selectedLayerId}
              onLayerUpdate={onLayerUpdate}
              onDragStateChange={setIsDragging}
              onLayerDelete={onLayerDelete}
              onLayerDuplicate={onLayerDuplicate}
              onLayerSelect={onLayerSelect}
              globalMaterialOverride={globalMaterialOverride}
            />
          </Center>
        </Bounds>
        {/* Bounds handles camera framing now, CameraController removed for Enterprise automation */}
      </Suspense>
    </>
  );
}

const MATERIAL_PRESETS = [
  { id: "standard", name: "Standard", roughness: 0.5, metalness: 0.5 },
  { id: "metallic", name: "Metallic", roughness: 0.2, metalness: 0.9 },
  { id: "matte", name: "Matte", roughness: 0.8, metalness: 0 },
];

const COLOR_OPTIONS = [
  // Neutrals
  { name: "Stone", hex: "#d1d5db" },
  { name: "White", hex: "#f8fafc" },
  { name: "Black", hex: "#0f172a" },
  { name: "Charcoal", hex: "#1f2937" },
  { name: "Gray", hex: "#6b7280" },

  // Blues
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Sky", hex: "#0ea5e9" },
  { name: "Cyan", hex: "#06b6d4" },

  // Greens
  { name: "Emerald", hex: "#059669" },
  { name: "Green", hex: "#10b981" },
  { name: "Mint", hex: "#6ee7b7" },

  // Reds & Pinks
  { name: "Red", hex: "#dc2626" },
  { name: "Crimson", hex: "#e11d48" },
  { name: "Rose", hex: "#f472b6" },

  // Yellows & Oranges
  { name: "Amber", hex: "#f59e0b" },
  { name: "Orange", hex: "#f97316" },
  { name: "Yellow", hex: "#eab308" },

  // Purples
  { name: "Purple", hex: "#9333ea" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Pink", hex: "#ec4899" },
];

const MATERIALS = [
  { id: "standard", label: "Standard", roughness: 0.5, metalness: 0.0 },
  { id: "matte", label: "Matte", roughness: 1.0, metalness: 0.0 },
  { id: "glossy", label: "Glossy", roughness: 0.1, metalness: 0.0 },
  { id: "metallic", label: "Metallic", roughness: 0.2, metalness: 1.0 },
  { id: "chrome", label: "Chrome", roughness: 0.0, metalness: 1.0 },
  { id: "brushed", label: "Brushed", roughness: 0.5, metalness: 0.8 },
  { id: "satin", label: "Satin", roughness: 0.3, metalness: 0.2 },
  { id: "ceramic", label: "Ceramic", roughness: 0.1, metalness: 0.1 },
  { id: "rubber", label: "Rubber", roughness: 0.9, metalness: 0.0 },
  { id: "hard_plastic", label: "Hard Plastic", roughness: 0.4, metalness: 0.1 },
];

const MODEL_PRESETS: Record<
  string,
  { intensity: number; cameraPos: [number, number, number]; env: string }
> = {
  default: { intensity: 0.5, cameraPos: [3, 2, 5], env: "city" },
  "13 TRIANGLE GLB": {
    intensity: 0.7,
    cameraPos: [2, 1.5, 3],
    env: "apartment",
  },
  "19 TRIANGLE GLB": {
    intensity: 0.6,
    cameraPos: [2.5, 1.8, 4],
    env: "studio",
  },
  "30 TRIANGLE GLB": { intensity: 0.8, cameraPos: [3, 2, 5], env: "lobby" },
  "60 TRIANGLE GLB": { intensity: 0.9, cameraPos: [4, 3, 7], env: "warehouse" },
  "90 TRIANGLE GLB": { intensity: 1.0, cameraPos: [5, 4, 8], env: "park" },
};

export default function ProductCustomizer() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [modelUrl, setModelUrl] = useState(
    "/DRAM Download Dec 27 2025/30 DRAM GLB/30 DRAM CLEAR.glb",
  );
  const [currentCategory, setCurrentCategory] = useState<string>("default");
  const [isUploading, setIsUploading] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);

  const [customization, setCustomization] = useState<CustomizationState>({
    color: "#d1d5db",
    material: "standard",
    roughness: 0.5,
    metalness: 0.5,
    useGradient: false,
    gradient: {
      stops: [
        { color: "#d1d5db", position: 0 },
        { color: "#1e3a8a", position: 100 },
      ],
      angle: 90,
    },
  });

  const [meshList, setMeshList] = useState<MeshInfo[]>([]);
  const [selectedMeshId, setSelectedMeshId] = useState<string | null>(null);
  const [meshColorOverrides, setMeshColorOverrides] = useState<
    Record<string, string>
  >({});
  const [isGlobalMaterialOverrideActive, setIsGlobalMaterialOverrideActive] =
    useState(false);

  const updateCustomization = (
    updater: CustomizationUpdater,
    options: { activateOverride?: boolean } = {},
  ) => {
    if (options.activateOverride === false) {
      setIsGlobalMaterialOverrideActive(false);
    } else {
      setIsGlobalMaterialOverrideActive(true);
    }

    setCustomization((prev) =>
      typeof updater === "function"
        ? (updater as (prevState: CustomizationState) => CustomizationState)(
            prev,
          )
        : updater,
    );
  };

  // Layers State
  const [layers, setLayers] = useState<DesignLayer[]>([]);

  // Models State
  const [modelCategories, setModelCategories] = useState<ModelCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [modelCategoryFilter, setModelCategoryFilter] = useState("all");
  const [locale, setLocale] = useState("en-US");
  const [autoRotate, setAutoRotate] = useState(false);
  const [stepIndex, setStepIndex] = useState(0); // Current step index (0 = color, 1 = material, etc.)
  const [showMenu, setShowMenu] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const scrollModels = (direction: "left" | "right") => {
    if (scrollContainerRef.current) {
      const scrollAmount = 300;
      scrollContainerRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  const STEPS = [
    { id: "color", label: "Color" },
    { id: "material", label: "Material" },
    { id: "models", label: "Models" },
    { id: "decor", label: "Decor" },
    { id: "export", label: "Export" },
  ];

  const currentStep = STEPS[stepIndex];
  const nextStep = () => setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  const prevStep = () => setStepIndex((i) => Math.max(i - 1, 0));
  const [customPalette, setCustomPalette] = useState<
    Array<{ name: string; hex: string; isFavorite?: boolean }>
  >([]);
  const basePrice = 149.99;
  const [liveRates, setLiveRates] = useState<
    Record<string, string | undefined>
  >({});

  useEffect(() => {
    if (showMenu) {
      const currencies = [
        "EUR",
        "GBP",
        "JPY",
        "CAD",
        "AUD",
        "CHF",
        "CNY",
        "INR",
        "SGD",
        "KRW",
      ];
      Promise.all(currencies.map((c) => getLiveCurrencyRate(1, c))).then(
        (results) => {
          const newRates: Record<string, string | undefined> = {};
          currencies.forEach((c, i) => {
            newRates[c] = results[i] || undefined;
          });
          setLiveRates(newRates);
        },
      );
    }
  }, [showMenu, basePrice]);

  // Auto-Save Effect
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        // Filter out large base64 image data to prevent quota errors
        const lightLayers = layers.map((layer) => ({
          ...layer,
          // Only keep image content if it's a URL (not base64) or small
          content:
            layer.type === "image" &&
            layer.content.startsWith("data:") &&
            layer.content.length > 50000
              ? "" // Clear large base64 images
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
    }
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
          if (decoded.m) setModelUrl(decoded.m);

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
          getModels().then(setModelCategories);
          return;
        } catch (e) {
          console.error("Failed to parse share data", e);
          toast.error("Invalid share link");
        }
      }

      // Load Session (only if no share link)
      const savedSession = localStorage.getItem("productCustomizerSession");
      if (savedSession) {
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
            if (session.modelUrl) setModelUrl(session.modelUrl);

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
      console.log("Detected user currency:", currency);
      // Map currency to a likely locale for formatting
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
    getModels().then(setModelCategories);
  }, [router, searchParams]);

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

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return modelCategories;

    return modelCategories
      .map((category) => ({
        ...category,
        models: category.models.filter((model) =>
          model.name.toLowerCase().includes(searchQuery.toLowerCase()),
        ),
      }))
      .filter((category) => category.models.length > 0);
  }, [modelCategories, searchQuery]);

  const availableCategoryFilters = useMemo(
    () => ["all", ...modelCategories.map((category) => category.name)],
    [modelCategories],
  );

  const allModelsWithCategory = useMemo(
    () =>
      filteredCategories.flatMap((category) =>
        category.models.map((model) => ({
          ...model,
          categoryName: category.name,
        })),
      ),
    [filteredCategories],
  );

  const displayModels = useMemo(() => {
    if (modelCategoryFilter === "all") {
      return allModelsWithCategory;
    }

    return allModelsWithCategory.filter(
      (model) => model.categoryName === modelCategoryFilter,
    );
  }, [allModelsWithCategory, modelCategoryFilter]);

  useEffect(() => {
    if (!availableCategoryFilters.includes(modelCategoryFilter)) {
      setModelCategoryFilter("all");
      return;
    }

    if (modelCategoryFilter !== "all" && displayModels.length === 0) {
      setModelCategoryFilter("all");
    }
  }, [availableCategoryFilters, modelCategoryFilter, displayModels.length]);

  useEffect(() => {
    setMeshList([]);
    setSelectedMeshId(null);
    setMeshColorOverrides({});
    setIsGlobalMaterialOverrideActive(false);
  }, [modelUrl]);

  const handleMeshesDetected = useCallback((meshes: MeshInfo[]) => {
    setMeshList(meshes);
    setSelectedMeshId((prev) =>
      prev && meshes.some((mesh) => mesh.id === prev) ? prev : null,
    );
  }, []);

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
  const TEXTURE_SIZE = 1024;
  const IMAGE_BASE_SIZE = TEXTURE_SIZE;
  // Layers state moved to top
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [textureCanvas, setTextureCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const textureEditorRef = useRef<any>(null);
  const [showWatermarkOverlay, setShowWatermarkOverlay] = useState(true);

  // Auto-show watermark when no layers exist
  useEffect(() => {
    const shouldShow = layers.length === 0;
    if (showWatermarkOverlay !== shouldShow) {
      setShowWatermarkOverlay(shouldShow);
    }
  }, [layers, showWatermarkOverlay]);

  const [targetDims, setTargetDims] = useState<{
    center: THREE.Vector3;
    size: THREE.Vector3;
  } | null>(null);
  const [modelDims, setModelDims] = useState<THREE.Vector3 | null>(null);
  const [uvBounds, setUvBounds] = useState<UvBounds | null>(null);
  const [uvOverlayUrl, setUvOverlayUrl] = useState<string | null>(null);
  const [dielineEdgesUrl, setDielineEdgesUrl] = useState<string | null>(null);

  // Dieline preview panel (Export step)
  const [isDielinePreviewOpen, setIsDielinePreviewOpen] = useState(false);
  const [dielinePreviewUrl, setDielinePreviewUrl] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!isDielinePreviewOpen) {
      setDielinePreviewUrl(null);
      return;
    }

    if (dielineEdgesUrl) {
      setDielinePreviewUrl(dielineEdgesUrl);
      return;
    }

    if (!textureCanvas) {
      setDielinePreviewUrl(null);
      return;
    }

    const composed = applyDielineOverlay(textureCanvas, uvBounds, undefined, {
      modelSize: modelDims,
      targetSize: targetDims?.size ?? null,
    });
    try {
      setDielinePreviewUrl(composed.toDataURL("image/png"));
    } catch {
      setDielinePreviewUrl(null);
    }
  }, [
    isDielinePreviewOpen,
    textureCanvas,
    uvBounds,
    modelDims,
    targetDims,
    dielineEdgesUrl,
  ]);

  const getLayerSize = useCallback(
    (layer: DesignLayer) => {
      if (layer.type === "image") {
        const aspect = layer.imageAspect ?? 1;
        const base = IMAGE_BASE_SIZE * layer.scale;
        const width = aspect >= 1 ? base / aspect : base;
        const height = aspect >= 1 ? base : base * aspect;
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
      // Allow generous movement while keeping the layer roughly within the UV island.
      const halfExtent = Math.max(width, height) / 2;

      const bounds = uvBounds
        ? {
            minX: uvBounds.min[0] * TEXTURE_SIZE + halfExtent,
            maxX: uvBounds.max[0] * TEXTURE_SIZE - halfExtent,
            minY: uvBounds.min[1] * TEXTURE_SIZE + halfExtent,
            maxY: uvBounds.max[1] * TEXTURE_SIZE - halfExtent,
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
  const handleTargetFound = useCallback((data: TargetFoundData) => {
    console.log(
      "[UV DEBUG] ProductCustomizer received onTargetFound, uvMapUrl:",
      data.uvMapUrl ? "Present" : "Missing",
    );
    setTargetDims({ center: data.center, size: data.size });
    if (data.uvMapUrl) setUvOverlayUrl(data.uvMapUrl);
    if (data.uvBounds) setUvBounds(data.uvBounds);
    if (data.modelSize) setModelDims(data.modelSize);
    if (data.dielineEdgesUrl) setDielineEdgesUrl(data.dielineEdgesUrl);
  }, []);

  const defaultLayerCenter = useMemo(() => {
    if (!uvBounds) return { x: TEXTURE_SIZE / 2, y: TEXTURE_SIZE / 2 };
    const centerU = (uvBounds.min[0] + uvBounds.max[0]) / 2;
    const centerV = (uvBounds.min[1] + uvBounds.max[1]) / 2;
    return { x: centerU * TEXTURE_SIZE, y: centerV * TEXTURE_SIZE };
  }, [uvBounds]);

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
  const addTextLayer = () => {
    console.log(
      "[LAYER DEBUG] addTextLayer called, uvBounds:",
      uvBounds,
      "defaultLayerCenter:",
      defaultLayerCenter,
    );
    const id = Math.random().toString(36).substr(2, 9);
    const newLayer: DesignLayer = {
      id,
      type: "text",
      content: "Your Text",
      x: defaultLayerCenter.x,
      y: defaultLayerCenter.y,
      scale: 1,
      rotation: 0, // No rotation needed - text will appear horizontally on the jar body
      fontSize: 60,
      color: "#000000",
      fontFamily: "Arial",
    };
    setLayers((prev) => [...prev, clampLayerPosition(newLayer)]);
    setSelectedLayerId(id);
    // setShowWatermarkOverlay(false);
  };

  const addImageLayer = (url: string) => {
    const id = Math.random().toString(36).substr(2, 9);
    const uvW = uvBounds
      ? (uvBounds.max[0] - uvBounds.min[0]) * TEXTURE_SIZE
      : TEXTURE_SIZE;
    const uvH = uvBounds
      ? (uvBounds.max[1] - uvBounds.min[1]) * TEXTURE_SIZE
      : TEXTURE_SIZE;
    const centerX = uvBounds
      ? ((uvBounds.min[0] + uvBounds.max[0]) / 2) * TEXTURE_SIZE
      : defaultLayerCenter.x;
    const centerY = uvBounds
      ? ((uvBounds.min[1] + uvBounds.max[1]) / 2) * TEXTURE_SIZE
      : defaultLayerCenter.y;
    const initialScale = Math.max(0.5, Math.min(4, defaultImageScale));
    const newLayer: DesignLayer = {
      id,
      type: "image",
      content: url,
      x: centerX,
      y: centerY,
      scale: initialScale,
      rotation: 0, // No rotation needed - images display correctly on cylindrical surface
      imageAspect: 1,
    };
    setLayers((prev) => [...prev, clampLayerPosition(newLayer)]);
    setSelectedLayerId(id);
    // setShowWatermarkOverlay(false);

    const img = new Image();
    img.onload = () => {
      const aspect = img.height / Math.max(1, img.width);
      const baseW = aspect >= 1 ? IMAGE_BASE_SIZE / aspect : IMAGE_BASE_SIZE;
      const baseH = aspect >= 1 ? IMAGE_BASE_SIZE : IMAGE_BASE_SIZE * aspect;
      const coverScale = Math.max(uvW / baseW, uvH / baseH) * 1.02;
      const scale = Math.max(0.5, Math.min(4, coverScale));
      setLayers((prev) =>
        prev.map((layer) =>
          layer.id === id
            ? clampLayerPosition({
                ...layer,
                imageAspect: aspect,
                scale,
              })
            : layer,
        ),
      );
    };
    img.src = url;
  };

  const handleRotateLayer = (layerId: string) => {
    const layer = layers.find((l) => l.id === layerId);
    if (!layer) return;

    // Rotate 45 degrees
    const currentRotation = layer.rotation || 0;
    handleLayerUpdate(layerId, { rotation: (currentRotation + 45) % 360 });
  };

  const handleLayerUpdate = (id: string, updates: Partial<DesignLayer>) => {
    setLayers((prev) =>
      prev.map((layer) => {
        if (layer.id !== id) return layer;
        return clampLayerPosition({ ...layer, ...updates });
      }),
    );
  };

  const removeLayer = (id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id));
    if (selectedLayerId === id) setSelectedLayerId(null);
  };

  const duplicateLayer = (id: string) => {
    const original = layers.find((l) => l.id === id);
    if (!original) return;
    const newId = Math.random().toString(36).substr(2, 9);
    const cloned: DesignLayer = {
      ...original,
      id: newId,
      x: original.x + 30,
      y: original.y + 30,
    };
    setLayers((prev) => [...prev, clampLayerPosition(cloned)]);
    setSelectedLayerId(newId);
  };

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

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Use a data URL so the image reliably renders in Konva and survives session restore.
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : null;
      if (!result) return;
      addImageLayer(result);
    };
    reader.readAsDataURL(file);
  };

  const handleTextureUpdate = useCallback((canvas: HTMLCanvasElement) => {
    setTextureCanvas(canvas);
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.match(/\.(glb|gltf)$/i)) {
      toast.error("Invalid file type: Please upload a GLB or GLTF file");
      return;
    }

    setIsUploading(true);
    const url = URL.createObjectURL(file);
    setModelUrl(url);
    setIsUploading(false);

    toast.success(`${file.name} loaded successfully!`);
  };

  const handleAddToCart = async () => {
    setIsAddingToCart(true);

    // Capture final texture as image for reference
    const textureDataUrl = textureCanvas?.toDataURL();

    const result = await addToCart({
      productId: "custom-product-001",
      variantId: "custom-variant-001",
      quantity: 1,
      title: "Custom 3D Model",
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
        totalPrice: basePrice,
        currency: getCurrencyData(locale).code,
        exports: {
          imageUrl: textureDataUrl, // Save texture map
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
    const canvas = document.querySelector("canvas");
    if (!canvas) return;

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

    const link = document.createElement("a");
    link.download = `custom-design-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png", 1.0);
    link.click();

    // Restore
    if (dielineTexture) setTextureCanvas(prevTexture);
    if (prevSelected) setSelectedLayerId(prevSelected);
    toast.success("4K Image Exported");
  };

  const handleExportVideo = async () => {
    const canvas = document.querySelector("canvas");
    if (!canvas) return;

    const toastId = toast.loading("Recording 360 rotation...");

    // Clear selection & apply dieline overlay for the whole recording
    const prevSelected = selectedLayerId;
    setSelectedLayerId(null);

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

    const nextFrame = () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await nextFrame();

    setAutoRotate(true);

    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/mp4")
      ? "video/mp4"
      : "video/webm";
    const mediaRecorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    mediaRecorder.onstop = () => {
      setAutoRotate(false);

      // Restore original label texture + selection
      if (dielineTexture) setTextureCanvas(prevTexture);
      if (prevSelected) setSelectedLayerId(prevSelected);

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `custom-rotation-${Date.now()}.${mimeType === "video/mp4" ? "mp4" : "webm"}`;
      link.click();

      toast.success("Video Exported", { id: toastId });
    };

    mediaRecorder.start();

    // Rotate for one full cycle (assuming 4 speed, it takes about 5-6 seconds for 360)
    setTimeout(() => {
      mediaRecorder.stop();
    }, 6000);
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

  return (
    <div className="bg-background flex min-h-[100svh] min-w-[100svw] flex-col overflow-hidden">
      <div className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] left-[calc(0.75rem+env(safe-area-inset-left))] z-50 flex items-center gap-2">
        <div className="bg-card/50 border-border/50 flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border shadow-sm backdrop-blur-md transition-transform duration-300 hover:scale-105 sm:h-10 sm:w-10">
          <NextImage
            src="/icon.png"
            alt="Logo"
            width={32}
            height={32}
            className="h-8 w-auto min-w-8 object-contain"
            priority
          />
        </div>
        <ModeToggle />
        <Button
          variant="outline"
          size="icon"
          onClick={handleShare}
          className="bg-background/80 hover:bg-background/90 border-border/50 h-9 w-9 rounded-full shadow-md backdrop-blur-sm sm:h-10 sm:w-10"
        >
          <Share2 className="h-[1.2rem] w-[1.2rem]" />
          <span className="sr-only">Share Design</span>
        </Button>
      </div>
      {/* 3D Viewer - Full Screen */}
      <div className="from-muted/50 to-muted relative h-full min-h-0 flex-1 basis-0 bg-gradient-to-b pb-[calc(8rem+env(safe-area-inset-bottom))] sm:pb-32">
        <div className="from-background/50 via-background/20 pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] to-transparent" />
        <Canvas
          className="absolute inset-0 h-full w-full"
          shadows
          gl={{
            preserveDrawingBuffer: true,
            powerPreference: "high-performance",
            antialias: true,
          }}
          frameloop="demand"
          onCreated={({ gl, scene }) => {
            // Use filmic tone mapping + sRGB output to better match DCC previews
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.0;
            gl.outputColorSpace = THREE.SRGBColorSpace;

            // Handle context loss gracefully
            gl.domElement.addEventListener("webglcontextlost", (e) => {
              e.preventDefault();
              console.warn("[WebGL] Context lost, attempting recovery...");
              toast.error("Graphics reset. Please refresh if issues persist.", {
                duration: 5000,
              });
            });
            gl.domElement.addEventListener("webglcontextrestored", () => {
              console.log("[WebGL] Context restored!");
              toast.success("Graphics restored!");
            });
          }}
        >
          <AutoResize />
          <ThemeBackground />
          <Scene
            modelUrl={modelUrl}
            customization={customization}
            textureCanvas={textureCanvas}
            onTargetFound={handleTargetFound}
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
          />
        </Canvas>

        {isUploading && (
          <div className="bg-background/80 absolute inset-0 flex items-center justify-center">
            <Loader2 className="text-primary h-8 w-8 animate-spin" />
          </div>
        )}
      </div>

      {/* Control Panel - HIDDEN (Wizard-only UI) */}
      <div className="bg-card/80 border-border/50 z-10 hidden max-h-screen w-[420px] overflow-y-auto border-l shadow-2xl backdrop-blur-md">
        <div className="space-y-6 p-6 pb-24 lg:pb-6">
          {/* Header */}
          <div>
            <h1 className="text-foreground text-2xl font-bold">
              Customize Your Product
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Configure materials, colors, and textures in real-time
            </p>
          </div>

          {/* Upload Model */}
          <Card className="border-border hover:border-primary border-2 border-dashed p-4 transition-colors">
            <Label htmlFor="model-upload" className="cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-lg">
                  <Upload className="text-primary h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="text-foreground text-sm font-medium">
                    Upload 3D Model
                  </p>
                  <p className="text-muted-foreground text-xs">
                    GLB or GLTF format
                  </p>
                </div>
              </div>
            </Label>
            <input
              id="model-upload"
              type="file"
              accept=".glb,.gltf"
              className="hidden"
              onChange={handleFileUpload}
            />
          </Card>

          {/* Customization Controls */}
          <Tabs defaultValue="models" className="w-full">
            <TabsList className="bg-muted/50 grid w-full grid-cols-5 rounded-xl p-1">
              <TabsTrigger
                value="models"
                className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
              >
                Models
              </TabsTrigger>
              <TabsTrigger
                value="color"
                className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
              >
                Color
              </TabsTrigger>
              <TabsTrigger
                value="material"
                className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
              >
                Material
              </TabsTrigger>
              <TabsTrigger
                value="decorations"
                className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
              >
                Decor
              </TabsTrigger>
              <TabsTrigger
                value="export"
                className="data-[state=active]:bg-background data-[state=active]:text-primary rounded-lg transition-all duration-300 data-[state=active]:shadow-sm"
              >
                Export
              </TabsTrigger>
            </TabsList>

            <TabsContent value="export" className="mt-4 space-y-6">
              <div className="space-y-4">
                <div className="border-border bg-secondary/20 rounded-xl border p-4">
                  <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                    <Download className="text-primary h-4 w-4" />
                    High-Resolution Render
                  </h3>
                  <p className="text-muted-foreground mb-4 text-xs">
                    Generate a studio-quality 4K PNG of your current design with
                    transparency.
                  </p>
                  <Button
                    onClick={handleExportImage}
                    className="w-full"
                    variant="outline"
                  >
                    Export Studio Image
                  </Button>
                </div>

                <div className="border-border bg-secondary/20 rounded-xl border p-4">
                  <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                    <Video className="text-primary h-4 w-4" />
                    360° Cinematic Video
                  </h3>
                  <p className="text-muted-foreground mb-4 text-xs">
                    Create a smooth 360-degree rotation video of your customized
                    product.
                  </p>
                  <Button
                    onClick={handleExportVideo}
                    className="w-full"
                    variant="outline"
                  >
                    Generate Showcase Video
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="models" className="mt-4 space-y-4">
              <div className="relative">
                <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                <Input
                  placeholder="Search models..."
                  className="bg-secondary/50 border-0 pl-9 focus-visible:ring-1"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="max-h-[60vh] space-y-6 overflow-y-auto pr-2 pb-4">
                {modelCategories.length === 0 ? (
                  <div className="animate-pulse space-y-6">
                    {/* Skeleton Loading State */}
                    {[1, 2].map((i) => (
                      <div key={i} className="space-y-3">
                        <div className="bg-muted/50 h-6 w-24 rounded-md" />
                        <div className="grid grid-cols-2 gap-3">
                          {[1, 2, 3, 4].map((j) => (
                            <div
                              key={j}
                              className="bg-muted/30 aspect-square rounded-xl"
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredCategories.length === 0 ? (
                  <div className="text-muted-foreground py-12 text-center">
                    <p>No models found matching &quot;{searchQuery}&quot;</p>
                  </div>
                ) : (
                  filteredCategories.map((category) => (
                    <div key={category.name} className="space-y-3">
                      <div className="bg-card border-border/50 sticky top-0 z-10 flex items-center gap-2 border-b py-2 backdrop-blur-sm">
                        <div className="bg-primary h-1 w-1 rounded-full" />
                        <h3 className="text-foreground/90 text-sm font-semibold">
                          {category.name}
                        </h3>
                        <span className="text-muted-foreground bg-secondary ml-auto rounded-full px-2 py-0.5 text-xs">
                          {category.models.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {category.models.map((model) => (
                          <button
                            key={model.path}
                            onClick={() => {
                              setModelUrl(model.path);
                              setCurrentCategory(category.name);
                            }}
                            className={`group hover:shadow-primary/5 relative flex aspect-square flex-col justify-end overflow-hidden rounded-xl text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg ${
                              modelUrl === model.path
                                ? "ring-primary ring-offset-card bg-primary/5 ring-2 ring-offset-2"
                                : "border-border/50 bg-secondary/30 hover:border-primary/30 hover:bg-secondary/50 border"
                            } `}
                          >
                            {/* Abstract Pattern Background since no thumbnails */}
                            <div
                              className={`absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] opacity-10 transition-transform duration-500 group-hover:scale-110 ${modelUrl === model.path ? "from-primary via-primary/50 to-transparent" : "from-foreground via-foreground/50 to-transparent"} `}
                            />

                            <div className="absolute inset-0 flex items-center justify-center">
                              <Box
                                className={`h-8 w-8 transition-all duration-300 ${modelUrl === model.path ? "text-primary scale-110" : "text-muted-foreground/40 group-hover:text-primary/60 group-hover:scale-110"} `}
                              />
                            </div>

                            <div className="from-background/90 via-background/60 relative z-10 w-full bg-gradient-to-t to-transparent p-3 pt-6">
                              <span
                                className={`block truncate text-xs font-medium transition-colors ${modelUrl === model.path ? "text-primary" : "text-card-foreground/80 group-hover:text-card-foreground"} `}
                              >
                                {model.name}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>

            <TabsContent
              value="color"
              className="mt-4 max-h-screen space-y-4 overflow-y-auto"
            >
              {/* Advanced Color Picker */}
              <AdvancedColorPicker
                value={customization.color}
                onChange={(color) => {
                  updateCustomization(
                    (prev) => ({
                      ...prev,
                      color,
                      useGradient: false,
                    }),
                    { activateOverride: true },
                  );
                  window.dispatchEvent(
                    new CustomEvent("colorSelected", { detail: color }),
                  );
                }}
                label="Advanced Color Picker"
              />

              {/* Color History */}
              <ColorHistory
                onColorSelect={(color) => {
                  updateCustomization(
                    (prev) => ({
                      ...prev,
                      color,
                      useGradient: false,
                    }),
                    { activateOverride: true },
                  );
                }}
              />

              {/* Color Harmony Analyzer */}
              <ColorHarmonyAnalyzer
                baseColor={customization.color}
                onColorSelect={(color) => {
                  updateCustomization(
                    (prev) => ({
                      ...prev,
                      color,
                      useGradient: false,
                    }),
                    { activateOverride: true },
                  );
                  window.dispatchEvent(
                    new CustomEvent("colorSelected", { detail: color }),
                  );
                }}
              />

              {/* Quick Presets */}
              <div>
                <Label className="mb-3 block text-sm font-medium">
                  Quick Color Presets
                </Label>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color.hex}
                      onClick={() => {
                        updateCustomization(
                          (prev) => ({
                            ...prev,
                            color: color.hex,
                            useGradient: false,
                          }),
                          { activateOverride: true },
                        );
                        window.dispatchEvent(
                          new CustomEvent("colorSelected", {
                            detail: color.hex,
                          }),
                        );
                      }}
                      className={`h-10 rounded-lg border-2 text-xs transition-all ${
                        customization.color === color.hex &&
                        !customization.useGradient
                          ? "border-primary scale-105 shadow-lg"
                          : "border-border hover:border-primary/50"
                      } `}
                      style={{ backgroundColor: color.hex }}
                      title={color.name}
                    />
                  ))}
                </div>
                <p className="text-muted-foreground mt-2 text-xs">
                  {COLOR_OPTIONS.find((c) => c.hex === customization.color)
                    ?.name || "Custom"}
                </p>
              </div>

              {/* Custom Palette Manager */}
              <ColorPaletteManager
                colors={customPalette}
                onAddColor={(color) => {
                  const updated = [
                    ...customPalette,
                    { ...color, isFavorite: false },
                  ];
                  setCustomPalette(updated);
                  localStorage.setItem(
                    "customColorPalette",
                    JSON.stringify(updated),
                  );
                }}
                onRemoveColor={(hex) => {
                  const updated = customPalette.filter((c) => c.hex !== hex);
                  setCustomPalette(updated);
                  localStorage.setItem(
                    "customColorPalette",
                    JSON.stringify(updated),
                  );
                }}
                onToggleFavorite={(hex) => {
                  const updated = customPalette.map((c) =>
                    c.hex === hex ? { ...c, isFavorite: !c.isFavorite } : c,
                  );
                  setCustomPalette(updated);
                  localStorage.setItem(
                    "customColorPalette",
                    JSON.stringify(updated),
                  );
                }}
                onSelectColor={(color) => {
                  updateCustomization(
                    (prev) => ({
                      ...prev,
                      color,
                      useGradient: false,
                    }),
                    { activateOverride: true },
                  );
                  window.dispatchEvent(
                    new CustomEvent("colorSelected", { detail: color }),
                  );
                }}
                title="My Color Palette"
                showFavorites={true}
              />

              {/* Gradient Option */}
              <div className="border-t pt-4">
                <div className="mb-4 flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="use-gradient"
                    checked={customization.useGradient}
                    onChange={(e) =>
                      updateCustomization(
                        (prev) => ({
                          ...prev,
                          useGradient: e.target.checked,
                        }),
                        { activateOverride: true },
                      )
                    }
                    className="h-4 w-4 rounded"
                  />
                  <Label
                    htmlFor="use-gradient"
                    className="cursor-pointer text-sm font-medium"
                  >
                    Use Gradient Color
                  </Label>
                </div>

                {customization.useGradient && customization.gradient && (
                  <GradientPicker
                    value={customization.gradient}
                    onChange={(gradient) =>
                      updateCustomization((prev) => ({ ...prev, gradient }), {
                        activateOverride: true,
                      })
                    }
                  />
                )}
              </div>

              {/* Per-Mesh Color Customization */}
              <div className="border-border space-y-3 border-t pt-4">
                <div className="flex items-center gap-3">
                  <Label className="text-sm font-medium">
                    Mesh-Specific Colors
                  </Label>
                  <p className="text-muted-foreground flex-1 text-xs">
                    Click a mesh in the viewport or pick a name to color it
                    individually.
                  </p>
                </div>
                <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                  {meshList.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      Upload a model to reveal its meshes.
                    </p>
                  ) : (
                    meshList.map((mesh) => {
                      const isActive = mesh.id === selectedMeshId;
                      const indicatorColor =
                        meshColorOverrides[mesh.id] ?? customization.color;
                      return (
                        <button
                          key={mesh.id}
                          type="button"
                          onClick={() => handleMeshSelection(mesh.id)}
                          className={`flex w-full items-center justify-between rounded-lg border p-3 text-sm transition-colors ${isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                        >
                          <span className="truncate">{mesh.name}</span>
                          <span
                            className="border-border h-4 w-4 rounded-full border"
                            style={{ backgroundColor: indicatorColor }}
                          />
                        </button>
                      );
                    })
                  )}
                </div>
                {selectedMeshId && (
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">
                      Color for selected mesh
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={selectedMeshColor}
                        onChange={(e) => handleMeshColorChange(e.target.value)}
                        className="border-border h-10 w-14 cursor-pointer rounded border"
                      />
                      <Input
                        value={selectedMeshColor}
                        onChange={(e) => handleMeshColorChange(e.target.value)}
                        className="h-10 flex-1 text-sm"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={resetSelectedMeshColor}
                      >
                        Reset
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Color Recommendations */}
              <div className="border-t pt-4">
                <ColorRecommender
                  currentColor={customization.color}
                  onColorSelect={(color) => {
                    updateCustomization(
                      (prev) => ({
                        ...prev,
                        color,
                        useGradient: false,
                      }),
                      { activateOverride: true },
                    );
                    window.dispatchEvent(
                      new CustomEvent("colorSelected", { detail: color }),
                    );
                  }}
                  material={customization.material as any}
                />
              </div>
            </TabsContent>

            <TabsContent value="material" className="mt-4 space-y-4">
              <div>
                <Label className="mb-3 block text-sm font-medium">
                  Material Type
                </Label>
                <div className="grid gap-2">
                  {MATERIAL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() =>
                        updateCustomization(
                          (prev) => ({
                            ...prev,
                            material: preset.id as any,
                            roughness: preset.roughness,
                            metalness: preset.metalness,
                          }),
                          { activateOverride: true },
                        )
                      }
                      className={`rounded-lg border-2 p-4 text-left transition-all ${
                        customization.material === preset.id
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/50"
                      } `}
                    >
                      <p className="text-sm font-medium">{preset.name}</p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        Roughness: {preset.roughness} • Metalness:{" "}
                        {preset.metalness}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <Label className="mb-2 block text-sm font-medium">
                    Roughness: {customization.roughness.toFixed(2)}
                  </Label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={customization.roughness}
                    onChange={(e) =>
                      updateCustomization(
                        (prev) => ({
                          ...prev,
                          roughness: Number.parseFloat(e.target.value),
                          material: "standard",
                        }),
                        { activateOverride: true },
                      )
                    }
                    className="bg-muted h-2 w-full cursor-pointer appearance-none rounded-lg"
                  />
                </div>

                <div>
                  <Label className="mb-2 block text-sm font-medium">
                    Metalness: {customization.metalness.toFixed(2)}
                  </Label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={customization.metalness}
                    onChange={(e) =>
                      updateCustomization(
                        (prev) => ({
                          ...prev,
                          metalness: Number.parseFloat(e.target.value),
                          material: "standard",
                        }),
                        { activateOverride: true },
                      )
                    }
                    className="bg-muted h-2 w-full cursor-pointer appearance-none rounded-lg"
                  />
                </div>

                <div className="border-border/50 flex items-center gap-2 border-t pt-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={() => {
                      updateCustomization(
                        {
                          color: "#d1d5db",
                          material: "standard",
                          roughness: 0.5,
                          metalness: 0.5,
                          useGradient: false,
                        },
                        { activateOverride: false },
                      );
                      setMeshColorOverrides({});
                      setSelectedMeshId(null);
                    }}
                  >
                    Reset Design
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="decorations" className="mt-4 space-y-6">
              <div className="space-y-4">
                <div className="bg-secondary/30 border-border/50 rounded-xl border p-4">
                  <h3 className="mb-2 text-sm font-medium">Design Editor</h3>
                  <div
                    className="border-border/50 relative flex justify-center overflow-hidden rounded-lg border bg-white"
                    style={{ width: 300, height: 300 }}
                  >
                    <div
                      style={{
                        transform: `scale(${300 / TEXTURE_SIZE})`,
                        transformOrigin: "top left",
                        width: TEXTURE_SIZE,
                        height: TEXTURE_SIZE,
                        position: "relative",
                        zIndex: 5,
                      }}
                    >
                      <TextureEditor
                        ref={textureEditorRef}
                        width={TEXTURE_SIZE} // Texture generation size
                        height={TEXTURE_SIZE}
                        layers={layers}
                        selectedLayerId={selectedLayerId}
                        onLayerSelect={setSelectedLayerId}
                        onLayerUpdate={handleLayerUpdate}
                        onTextureUpdate={handleTextureUpdate}
                        uvOverlayUrl={uvOverlayUrl || undefined}
                        uvBounds={uvBounds}
                        showWatermarkOverlay={showWatermarkOverlay}
                        watermarkText="Upload your images"
                        watermarkOpacity={0.1}
                      />
                    </div>
                  </div>
                  <p className="text-muted-foreground mt-2 text-center text-xs">
                    Drag, resize and rotate elements on the canvas
                  </p>
                  {selectedLayerId && (
                    <div className="bg-primary/10 border-primary/20 mt-3 rounded-lg border p-2">
                      <p className="text-primary text-center text-xs">
                        💡 Click and drag on the 3D model to reposition this
                        element
                      </p>
                    </div>
                  )}
                </div>

                {/* Controls */}
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    onClick={addTextLayer}
                    variant="outline"
                    className="flex items-center gap-2"
                  >
                    <Type className="h-4 w-4" /> Add Text
                  </Button>
                  <Label
                    htmlFor="img-upload-layer"
                    className="cursor-pointer"
                    onClick={() => setShowWatermarkOverlay(true)}
                  >
                    <div className="border-input bg-background hover:bg-accent hover:text-accent-foreground flex h-10 items-center justify-center gap-2 rounded-md border px-4 py-2">
                      <ImageIcon className="h-4 w-4" /> Add Image
                    </div>
                  </Label>
                  <Input
                    id="img-upload-layer"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </div>

                {/* Properties Panel for Selected Layer */}
                {selectedLayerId && (
                  <div className="bg-secondary/30 border-border/50 space-y-3 rounded-xl border p-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold">
                        Layer Properties
                      </h4>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive h-6 w-6"
                        onClick={() => removeLayer(selectedLayerId)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    {layers.find((l) => l.id === selectedLayerId)?.type ===
                      "text" && (
                      <div className="space-y-2">
                        <Label className="text-xs">Text Content</Label>
                        <Input
                          value={
                            layers.find((l) => l.id === selectedLayerId)
                              ?.content
                          }
                          onChange={(e) =>
                            handleLayerUpdate(selectedLayerId, {
                              content: e.target.value,
                            })
                          }
                        />
                        <div className="flex gap-2">
                          <input
                            type="color"
                            value={
                              layers.find((l) => l.id === selectedLayerId)
                                ?.color
                            }
                            onChange={(e) =>
                              handleLayerUpdate(selectedLayerId, {
                                color: e.target.value,
                              })
                            }
                            className="h-8 w-8 cursor-pointer rounded border"
                          />
                          <Input
                            type="number"
                            placeholder="Size"
                            value={
                              layers.find((l) => l.id === selectedLayerId)
                                ?.fontSize
                            }
                            onChange={(e) =>
                              handleLayerUpdate(selectedLayerId, {
                                fontSize: Number(e.target.value),
                              })
                            }
                            className="h-8 flex-1"
                          />
                        </div>
                      </div>
                    )}

                    {layers.find((l) => l.id === selectedLayerId)?.type ===
                      "image" && (
                      <div className="space-y-2">
                        <Label className="text-xs">Image Actions</Label>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => fitLayerToUv(selectedLayerId)}
                          className="w-full"
                        >
                          Fit to UV area
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* Layer List */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Layers</Label>
                  <div className="space-y-1">
                    {layers.map((layer, i) => (
                      <div
                        key={layer.id}
                        onClick={() => setSelectedLayerId(layer.id)}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm ${selectedLayerId === layer.id ? "border-primary bg-primary/10" : "border-border bg-background"} `}
                      >
                        {layer.type === "text" ? (
                          <Type className="h-3 w-3" />
                        ) : (
                          <ImageIcon className="h-3 w-3" />
                        )}
                        <span className="flex-1 truncate">
                          {layer.type === "text"
                            ? layer.content
                            : `Image ${i + 1}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          {/* Add to Cart */}
          <div className="border-border space-y-4 border-t pt-4">
            <div className="flex items-center justify-between px-1">
              <div className="space-y-0.5">
                <p className="text-muted-foreground text-sm font-medium">
                  Total Price
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-foreground text-2xl font-bold">
                    {formatPrice(basePrice, locale)}
                  </span>
                  <span className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase">
                    {getCurrencyData(locale).code}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-muted-foreground text-[10px] font-semibold tracking-widest uppercase">
                  Local Price Active
                </p>
                <p className="text-primary text-xs font-medium">
                  Real-time Conversion
                </p>
              </div>
            </div>

            <Button
              onClick={handleAddToCart}
              disabled={isAddingToCart}
              className="shadow-primary/20 hover:shadow-primary/30 h-14 w-full text-base font-semibold shadow-lg transition-all duration-300 active:scale-[0.98]"
              size="lg"
            >
              {isAddingToCart ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <ShoppingCart className="mr-2 h-5 w-5" />
                  Secure Checkout
                </>
              )}
            </Button>
          </div>

          {/* Summary */}
          <Card className="bg-muted/50 border-none p-4 shadow-inner">
            <h3 className="text-muted-foreground mb-3 text-xs font-bold tracking-widest uppercase">
              Enterprise Configuration
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Base Model</span>
                <span className="font-medium">{currentCategory}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Primary Finish</span>
                <span className="font-medium capitalize">
                  {customization.material}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Active Decorations
                </span>
                <span className="font-medium">{layers.length}</span>
              </div>
              <div className="border-border/50 flex items-center justify-between border-t pt-2">
                <span className="text-muted-foreground">
                  Precision Controls
                </span>
                <span className="text-[10px] font-bold tracking-tighter text-emerald-500 uppercase">
                  Active
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Floating Wizard Navigation */}
      <div className="bg-card/95 border-border/50 fixed right-2 bottom-2 left-2 z-40 overflow-hidden rounded-2xl border pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur-xl sm:right-4 sm:bottom-4 sm:left-4 md:right-8 md:left-8 lg:right-16 lg:left-16">
        {/* Step Content Row */}
        <div className="border-border/20 border-b px-3 py-3 sm:px-4 sm:py-4 md:px-6">
          {/* COLOR STEP */}
          {currentStep.id === "color" && (
            <div className="space-y-3">
              <p className="text-muted-foreground text-center text-xs">
                Select a color for your product
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.hex}
                    onClick={() =>
                      updateCustomization(
                        (p) => ({ ...p, color: c.hex, useGradient: false }),
                        { activateOverride: true },
                      )
                    }
                    className={`h-8 w-8 shrink-0 rounded-full border-2 transition-all hover:scale-110 md:h-10 md:w-10 ${customization.color === c.hex ? "border-foreground ring-foreground/20 scale-110 ring-2" : "border-border/30"}`}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                  />
                ))}
              </div>
              <p className="text-center text-xs font-medium">
                {COLOR_OPTIONS.find((c) => c.hex === customization.color)
                  ?.name || "Custom"}
              </p>
            </div>
          )}

          {/* MATERIAL STEP */}
          {currentStep.id === "material" && (
            <div className="space-y-3">
              <p className="text-muted-foreground text-center text-xs">
                Select a finish
              </p>
              <div className="scrollbar-hide mx-auto flex max-w-full snap-x items-center justify-center gap-2 overflow-x-auto px-1 pb-2">
                {MATERIALS.map((mat) => (
                  <button
                    key={mat.id}
                    onClick={() =>
                      updateCustomization(
                        (p) => ({
                          ...p,
                          material: mat.id,
                          roughness: mat.roughness,
                          metalness: mat.metalness,
                        }),
                        { activateOverride: true },
                      )
                    }
                    className={`flex min-w-[80px] shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border-2 px-4 py-3 transition-all ${
                      customization.material === mat.id
                        ? "border-primary bg-primary/5 scale-105 shadow-sm"
                        : "hover:bg-muted/50 border-transparent"
                    }`}
                  >
                    <div
                      className={`h-8 w-8 rounded-full border shadow-sm ${
                        customization.material === mat.id
                          ? "ring-primary ring-2 ring-offset-2"
                          : ""
                      }`}
                      style={{
                        background:
                          mat.metalness > 0.5
                            ? `linear-gradient(135deg, #eee 0%, #999 50%, #eee 100%)`
                            : mat.roughness > 0.5
                              ? "#e5e5e5"
                              : `linear-gradient(135deg, #fff 0%, #f0f0f0 100%)`,
                        filter:
                          mat.roughness > 0.5
                            ? "contrast(0.9)"
                            : "contrast(1.1)",
                      }}
                    />
                    <span
                      className={`text-[10px] whitespace-nowrap ${customization.material === mat.id ? "font-bold" : "text-muted-foreground"}`}
                    >
                      {mat.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* MODELS STEP */}
          {currentStep.id === "models" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <p className="text-muted-foreground text-xs font-medium">
                  Choose a model
                </p>
                <span className="bg-secondary text-secondary-foreground rounded-full px-2 py-1 text-[10px] font-bold">
                  {displayModels.length} Models
                </span>
              </div>

              <div className="scrollbar-hide -mx-2 flex max-w-full items-center gap-2 overflow-x-auto px-2 pb-1">
                {availableCategoryFilters.map((category) => {
                  const label = category === "all" ? "All" : category;
                  const count =
                    category === "all"
                      ? allModelsWithCategory.length
                      : (filteredCategories.find((c) => c.name === category)
                          ?.models.length ?? 0);

                  return (
                    <button
                      key={category}
                      onClick={() => {
                        setModelCategoryFilter(category);
                        scrollContainerRef.current?.scrollTo({
                          left: 0,
                          behavior: "smooth",
                        });
                      }}
                      className={`flex items-center gap-1 rounded-full border px-3 py-1 text-[10px] font-semibold tracking-wide uppercase transition-all ${
                        modelCategoryFilter === category
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border/60 text-muted-foreground hover:bg-muted/40"
                      }`}
                    >
                      <span>{label}</span>
                      <span className="text-[9px] opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="group/scroller relative">
                {/* Left Scroll Button */}
                <button
                  onClick={() => scrollModels("left")}
                  className="bg-background/80 border-border absolute top-1/2 left-0 z-10 -ml-3 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border opacity-0 shadow-lg transition-opacity group-hover/scroller:opacity-100 disabled:opacity-0 md:-ml-4"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div
                  ref={scrollContainerRef}
                  className="scrollbar-hide -mx-2 mx-auto flex max-w-full snap-x snap-mandatory items-center justify-center gap-2 overflow-x-auto scroll-smooth px-2 py-2 md:gap-3"
                >
                  {modelCategories.length === 0
                    ? Array.from({ length: 6 }).map((_, i) => (
                        <div
                          key={i}
                          className="flex min-w-[80px] shrink-0 snap-start flex-col items-center gap-2 px-3 py-3 md:min-w-[100px]"
                        >
                          <Skeleton className="h-10 w-10 rounded-full md:h-12 md:w-12" />
                          <Skeleton className="h-2 w-16 rounded-full" />
                        </div>
                      ))
                    : displayModels.map((m) => (
                        <button
                          key={m.path}
                          onClick={() => {
                            setModelUrl(m.path);
                            setCurrentCategory(m.categoryName);
                          }}
                          className={`group flex min-w-[80px] shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border-2 px-3 py-3 transition-all md:min-w-[100px] ${modelUrl === m.path ? "border-primary bg-primary/5 scale-105 shadow-sm" : "hover:bg-muted/50 border-transparent"}`}
                        >
                          <div
                            className={`rounded-full p-2 ${modelUrl === m.path ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground group-hover:text-foreground"}`}
                          >
                            <Box className="h-5 w-5 md:h-6 md:w-6" />
                          </div>
                          <span
                            className={`text-[9px] whitespace-nowrap md:text-[10px] ${modelUrl === m.path ? "text-foreground font-bold" : "text-muted-foreground"}`}
                          >
                            {m.name}
                          </span>
                        </button>
                      ))}
                </div>

                {/* Right Scroll Button */}
                <button
                  onClick={() => scrollModels("right")}
                  className="bg-background/80 border-border absolute top-1/2 right-0 z-10 -mr-3 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border opacity-0 shadow-lg transition-opacity group-hover/scroller:opacity-100 md:-mr-4"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* DECOR STEP */}
          {currentStep.id === "decor" && (
            <div className="space-y-3">
              {/* Layer Selection / Add New */}
              {!selectedLayerId ? (
                <div className="space-y-3">
                  <p className="text-muted-foreground text-center text-xs">
                    Add text or images to your design
                  </p>
                  <div className="flex items-center justify-center gap-2 md:gap-3">
                    <Button
                      onClick={addTextLayer}
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-full px-4 text-xs"
                    >
                      <Type className="mr-1.5 h-3 w-3" />
                      Text
                    </Button>
                    <Label htmlFor="img-wizard">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-full px-4 text-xs"
                        asChild
                      >
                        <span>
                          <ImageIcon className="mr-1.5 h-3 w-3" />
                          Image
                        </span>
                      </Button>
                    </Label>
                    <input
                      id="img-wizard"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </div>
                  {layers.length > 0 && (
                    <div className="scrollbar-hide flex max-w-full justify-center gap-1.5 overflow-x-auto pb-1">
                      {layers.map((l, i) => (
                        <button
                          key={l.id}
                          onClick={() => setSelectedLayerId(l.id)}
                          className="border-border/50 bg-muted/20 hover:bg-muted hover:border-primary/50 text-muted-foreground hover:text-foreground flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-all"
                        >
                          {l.type === "image" ? (
                            <ImageIcon className="h-4 w-4" />
                          ) : (
                            <Type className="h-4 w-4" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* Compact Layer Editor - Popover Style */
                (() => {
                  const layer = layers.find((l) => l.id === selectedLayerId);
                  if (!layer) return null;
                  return (
                    <div className="bg-card/95 border-border/50 animate-in fade-in slide-in-from-bottom-2 space-y-2.5 rounded-xl border p-3 shadow-lg backdrop-blur-xl">
                      {/* Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="bg-primary/10 flex h-6 w-6 items-center justify-center rounded-md">
                            {layer.type === "image" ? (
                              <ImageIcon className="text-primary h-3 w-3" />
                            ) : (
                              <Type className="text-primary h-3 w-3" />
                            )}
                          </div>
                          <span className="text-[11px] font-semibold tracking-wide uppercase">
                            {layer.type}
                          </span>
                        </div>
                        <button
                          onClick={() => setSelectedLayerId(null)}
                          className="hover:bg-muted flex h-6 w-6 items-center justify-center rounded-md transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Text Controls - Compact */}
                      {layer.type === "text" && (
                        <div className="space-y-2">
                          <input
                            value={layer.content}
                            onChange={(e) =>
                              handleLayerUpdate(layer.id, {
                                content: e.target.value,
                              })
                            }
                            className="border-border/50 bg-background/50 focus:ring-primary/50 h-8 w-full rounded-lg border px-2.5 text-xs focus:ring-1 focus:outline-none"
                            placeholder="Enter text..."
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={layer.color || "#000000"}
                              onChange={(e) =>
                                handleLayerUpdate(layer.id, {
                                  color: e.target.value,
                                })
                              }
                              className="h-7 w-7 cursor-pointer rounded-md border-0 p-0"
                            />
                            <select
                              className="border-border/50 bg-background/50 h-7 flex-1 rounded-md border px-2 text-[11px]"
                              value={layer.fontFamily || "Arial"}
                              onChange={(e) =>
                                handleLayerUpdate(layer.id, {
                                  fontFamily: e.target.value,
                                })
                              }
                            >
                              {[
                                "Arial",
                                "Impact",
                                "Georgia",
                                "Courier New",
                                "Verdana",
                              ].map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                            <div className="bg-muted/30 flex h-7 min-w-[80px] items-center gap-1 rounded-md px-2">
                              <span className="text-muted-foreground w-5 text-[10px]">
                                {layer.fontSize || 40}
                              </span>
                              <Slider
                                min={16}
                                max={100}
                                step={4}
                                value={[layer.fontSize || 40]}
                                onValueChange={([v]) =>
                                  handleLayerUpdate(layer.id, { fontSize: v })
                                }
                                className="w-12"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Transform Row - Inline */}
                      <div className="border-border/30 flex items-center gap-3 border-t pt-1">
                        <div className="flex flex-1 items-center gap-1.5">
                          <span className="text-muted-foreground w-8 text-[9px] uppercase">
                            Scale
                          </span>
                          <Slider
                            min={0.2}
                            max={2.5}
                            step={0.1}
                            value={[layer.scale]}
                            onValueChange={([v]) =>
                              handleLayerUpdate(layer.id, { scale: v })
                            }
                            className="flex-1"
                          />
                          <span className="w-6 text-right font-mono text-[10px]">
                            {layer.scale.toFixed(1)}
                          </span>
                        </div>
                        <div className="flex flex-1 items-center gap-1.5">
                          <span className="text-muted-foreground w-6 text-[9px] uppercase">
                            Rot
                          </span>
                          <Slider
                            min={0}
                            max={360}
                            step={5}
                            value={[layer.rotation]}
                            onValueChange={([v]) =>
                              handleLayerUpdate(layer.id, { rotation: v })
                            }
                            className="flex-1"
                          />
                          <span className="w-7 text-right font-mono text-[10px]">
                            {Math.round(layer.rotation)}°
                          </span>
                        </div>
                      </div>

                      {/* Delete Button - Compact */}
                      <button
                        onClick={() => {
                          removeLayer(layer.id);
                          setSelectedLayerId(null);
                        }}
                        className="bg-destructive/10 hover:bg-destructive/20 text-destructive flex h-7 w-full items-center justify-center gap-1.5 rounded-md text-[11px] font-medium transition-colors"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {/* EXPORT STEP */}
          {currentStep.id === "export" && (
            <div className="space-y-3">
              <p className="text-muted-foreground text-center text-xs">
                Export your finished design
              </p>
              <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:gap-4">
                <Button
                  onClick={handleExportImage}
                  variant="outline"
                  className="h-10 w-full rounded-full px-4 sm:w-auto md:px-6"
                >
                  <Download className="mr-2 h-4 w-4" />
                  4K Image
                </Button>
                <Button
                  onClick={handleExportVideo}
                  variant="outline"
                  className="h-10 w-full rounded-full px-4 sm:w-auto md:px-6"
                >
                  <Video className="mr-2 h-4 w-4" />
                  360° Video
                </Button>
                <Button
                  onClick={handleAddToCart}
                  disabled={isAddingToCart}
                  className="h-10 w-full rounded-full px-4 sm:w-auto md:px-6"
                >
                  {isAddingToCart ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <ShoppingCart className="mr-2 h-4 w-4" />
                  )}
                  Add to Cart
                </Button>
              </div>

              {/* Dieline Preview entry (opens sidebar/drawer) */}
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setIsDielinePreviewOpen(true)}
                  className="border-border/60 bg-muted/20 hover:bg-muted/35 hover:border-primary/40 flex w-full max-w-[520px] items-center gap-3 rounded-2xl border px-4 py-3 transition-all"
                >
                  <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-xl">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 text-left">
                    <p className="text-sm font-semibold">Dieline Preview</p>
                    <p className="text-muted-foreground truncate text-[11px]">
                      View label trim/bleed/safe lines for your current design
                    </p>
                  </div>
                  <ChevronRight className="text-muted-foreground h-5 w-5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Bar */}
        <div className="bg-muted/30 relative flex items-center justify-between px-3 py-2 md:px-6 md:py-3">
          {/* Left: Step Indicator Pills or Collapse */}
          <div className="z-10 flex flex-1 items-center justify-start">
            <div className="hidden items-center gap-1 sm:flex">
              {STEPS.map((step, i) => (
                <button
                  key={step.id}
                  onClick={() => setStepIndex(i)}
                  className={`rounded-full px-2 py-1 text-[10px] transition-all ${stepIndex === i ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"}`}
                >
                  {step.label}
                </button>
              ))}
            </div>
            <button className="hover:bg-muted flex h-8 w-8 items-center justify-center rounded-full sm:hidden">
              <ChevronDown className="h-5 w-5" />
            </button>
          </div>

          {/* Center: Step Navigation (Absolute Centered) */}
          <div className="absolute top-1/2 left-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 md:gap-6">
            <button
              onClick={prevStep}
              disabled={stepIndex === 0}
              className={`border-border/50 hover:bg-muted flex h-8 w-8 items-center justify-center rounded-full border transition-all md:h-9 md:w-9 ${stepIndex === 0 ? "cursor-not-allowed opacity-30" : ""}`}
            >
              <ChevronLeft className="h-4 w-4 md:h-5 md:w-5" />
            </button>
            <div className="min-w-[80px] text-center md:min-w-[100px]">
              <p className="text-xs font-medium md:text-sm">
                {currentStep.label}
              </p>
              <p className="text-muted-foreground text-[9px] md:text-[10px]">
                {stepIndex + 1} of {STEPS.length}
              </p>
            </div>
            <button
              onClick={nextStep}
              disabled={stepIndex === STEPS.length - 1}
              className={`border-border/50 hover:bg-muted flex h-8 w-8 items-center justify-center rounded-full border transition-all md:h-9 md:w-9 ${stepIndex === STEPS.length - 1 ? "cursor-not-allowed opacity-30" : ""}`}
            >
              <ChevronRight className="h-4 w-4 md:h-5 md:w-5" />
            </button>
          </div>

          {/* Right: Menu Button */}
          <div className="z-10 flex flex-1 items-center justify-end">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="hover:bg-muted border-border/50 flex items-center gap-1 rounded-full border px-2 py-1.5 md:px-3 md:py-2"
            >
              <Menu className="h-4 w-4" />
              <span className="hidden text-xs sm:inline md:text-sm">Menu</span>
            </button>
          </div>
        </div>
      </div>

      {/* Compact Menu Popover (Fixed Position) */}
      {showMenu && (
        <div className="bg-card/95 border-border/50 animate-in slide-in-from-bottom-2 fade-in fixed right-3 bottom-44 left-3 z-[60] w-auto overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl sm:right-4 sm:bottom-48 sm:left-auto sm:w-72 md:right-8 lg:right-16">
          <div className="space-y-1 p-2">
            {STEPS.map((step, i) => (
              <button
                key={step.id}
                onClick={() => {
                  setStepIndex(i);
                  setShowMenu(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors ${stepIndex === i ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-muted-foreground"}`}
              >
                <span className="text-sm">{step.label}</span>
                {stepIndex === i && (
                  <div className="bg-primary h-1.5 w-1.5 rounded-full" />
                )}
              </button>
            ))}
          </div>

          <div className="border-border/10 border-t px-3 py-2">
            <p className="text-muted-foreground mb-2 text-[10px] font-semibold tracking-wider uppercase">
              Live Rates (1 USD)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                "EUR",
                "GBP",
                "JPY",
                "CAD",
                "AUD",
                "CHF",
                "CNY",
                "INR",
                "SGD",
                "KRW",
              ].map((c) => (
                <div
                  key={c}
                  className="bg-muted/30 flex items-center justify-between rounded px-2 py-1.5"
                >
                  <span className="text-muted-foreground text-[10px] font-bold">
                    {c}
                  </span>
                  {liveRates[c] ? (
                    <span className="text-xs font-medium tabular-nums">
                      {liveRates[c]}
                    </span>
                  ) : (
                    <Skeleton className="bg-muted-foreground/20 h-3 w-12 rounded-sm" />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="border-border/10 bg-muted/20 border-t p-2">
            <Button
              onClick={handleAddToCart}
              disabled={isAddingToCart}
              size="sm"
              className="h-10 w-full rounded-xl font-medium"
            >
              {isAddingToCart ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ShoppingCart className="mr-2 h-4 w-4" />
              )}
              Checkout • {formatPrice(basePrice, locale)}
            </Button>
          </div>
        </div>
      )}

      {/* Dieline Preview Panel */}
      {isDielinePreviewOpen && (
        <>
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close dieline preview"
            onClick={() => setIsDielinePreviewOpen(false)}
            className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[2px]"
          />

          {/* Desktop: right sidebar */}
          <div className="fixed top-0 right-0 z-[80] hidden h-full w-[420px] max-w-[92vw] flex-col border-l border-white/10 bg-white/95 shadow-2xl backdrop-blur-xl md:flex dark:border-white/10 dark:bg-zinc-900/95">
            <div className="flex items-center justify-between border-b border-black/10 p-4 dark:border-white/10">
              <div>
                <p className="text-sm font-semibold">Dieline Preview</p>
                <p className="text-muted-foreground text-xs">
                  Trim / Bleed / Safe
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDielinePreviewOpen(false)}
                className="hover:bg-muted flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="border-border/60 bg-muted/15 mb-4 rounded-2xl border p-4">
                <p className="text-xs font-semibold">
                  Dimensions (from 3D model)
                </p>
                <p className="text-muted-foreground mt-1 text-[11px]">
                  Units are the model&apos;s native units.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-muted/20 rounded-xl p-3">
                    <p className="text-muted-foreground text-[10px] font-semibold uppercase">
                      Model (W×H×D)
                    </p>
                    <p className="mt-1 font-mono">
                      {modelDims
                        ? `${modelDims.x.toFixed(3)} × ${modelDims.y.toFixed(3)} × ${modelDims.z.toFixed(3)}`
                        : "—"}
                    </p>
                  </div>
                  <div className="bg-muted/20 rounded-xl p-3">
                    <p className="text-muted-foreground text-[10px] font-semibold uppercase">
                      Label Mesh (W×H×D)
                    </p>
                    <p className="mt-1 font-mono">
                      {targetDims
                        ? `${targetDims.size.x.toFixed(3)} × ${targetDims.size.y.toFixed(3)} × ${targetDims.size.z.toFixed(3)}`
                        : "—"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-border/60 bg-muted/20 overflow-hidden rounded-2xl border">
                <div className="aspect-square w-full bg-white">
                  {dielinePreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={dielinePreviewUrl}
                      alt="Dieline preview"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
                      Add a layer or wait for the label texture to generate.
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <Button
                  variant="outline"
                  onClick={handleDownloadDielinePreview}
                  disabled={!dielinePreviewUrl}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Download PNG
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsDielinePreviewOpen(false)}
                >
                  Close
                </Button>
              </div>
            </div>
          </div>

          {/* Mobile: bottom drawer */}
          <div className="fixed right-0 bottom-0 left-0 z-[80] flex max-h-[82vh] flex-col overflow-hidden rounded-t-3xl border-t border-white/10 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur-xl md:hidden dark:border-white/10 dark:bg-zinc-900/95">
            <div className="flex items-center justify-between border-b border-black/10 p-4 dark:border-white/10">
              <div>
                <p className="text-sm font-semibold">Dieline Preview</p>
                <p className="text-muted-foreground text-xs">
                  Trim / Bleed / Safe
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDielinePreviewOpen(false)}
                className="hover:bg-muted flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="border-border/60 bg-muted/15 mb-4 rounded-2xl border p-4">
                <p className="text-xs font-semibold">
                  Dimensions (from 3D model)
                </p>
                <p className="text-muted-foreground mt-1 text-[11px]">
                  Units are the model&apos;s native units.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-3 text-xs">
                  <div className="bg-muted/20 rounded-xl p-3">
                    <p className="text-muted-foreground text-[10px] font-semibold uppercase">
                      Model (W×H×D)
                    </p>
                    <p className="mt-1 font-mono">
                      {modelDims
                        ? `${modelDims.x.toFixed(3)} × ${modelDims.y.toFixed(3)} × ${modelDims.z.toFixed(3)}`
                        : "—"}
                    </p>
                  </div>
                  <div className="bg-muted/20 rounded-xl p-3">
                    <p className="text-muted-foreground text-[10px] font-semibold uppercase">
                      Label Mesh (W×H×D)
                    </p>
                    <p className="mt-1 font-mono">
                      {targetDims
                        ? `${targetDims.size.x.toFixed(3)} × ${targetDims.size.y.toFixed(3)} × ${targetDims.size.z.toFixed(3)}`
                        : "—"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-border/60 bg-muted/20 overflow-hidden rounded-2xl border">
                <div className="aspect-square w-full bg-white">
                  {dielinePreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={dielinePreviewUrl}
                      alt="Dieline preview"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
                      Add a layer or wait for the label texture to generate.
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3">
                <Button
                  variant="outline"
                  onClick={handleDownloadDielinePreview}
                  disabled={!dielinePreviewUrl}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Download PNG
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsDielinePreviewOpen(false)}
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Hidden Texture Editor for generating canvas */}
      <div className="pointer-events-none absolute top-0 left-0 h-0 w-0 overflow-hidden opacity-0">
        <TextureEditor
          width={1024}
          height={1024}
          layers={layers}
          selectedLayerId={selectedLayerId}
          onLayerSelect={setSelectedLayerId}
          onLayerUpdate={handleLayerUpdate}
          onTextureUpdate={setTextureCanvas}
          uvOverlayUrl={uvOverlayUrl || undefined}
          showWatermarkOverlay={showWatermarkOverlay}
          uvBounds={uvBounds}
        />
      </div>
    </div>
  );
}

useGLTF.preload(
  "/DRAM Download Dec 27 2025/30 DRAM GLB/30 DRAM CLEAR.glb",
  true,
  true,
  (loader) => {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(
      "https://www.gstatic.com/draco/versioned/decoders/1.5.7/",
    );
    (loader as any).setDRACOLoader(dracoLoader);
  },
);
