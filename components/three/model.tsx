"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  CustomizationState,
  DesignLayer,
  MeshInfo,
  TargetFoundData,
  UvBounds,
} from "@/types/customizer";
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

import type { AnimationType } from "@/components/animation-controller";

import { cachedDeviceProfile } from "@/lib/device-profile";
import {
  DEFAULT_LABEL_FINISH_MATERIAL,
  STICKER_MATERIAL_PRESETS,
  getLabelFinishMaterialProps,
} from "@/lib/label-finish";
import { sharedDracoLoader } from "@/lib/model-loading";

export const Model = memo(function Model({
  modelUrl,
  customization,
  textureCanvas,
  capTextureCanvas,
  disableCap,
  onTargetFound,
  onCapTargetFound,
  requestUvOverlay,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
  onCapPresenceChange,
  layers,
  selectedLayerId,
  onLayerUpdate,
  onDragStateChange,
  onLayerDelete,
  onLayerDuplicate,
  onLayerSelect,

  globalMaterialOverride,
  activeTool,
  activeAnimation,
  isRecording,
  printAreaMeshName,
  capRotationAngle,
}: {
  modelUrl: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas?: HTMLCanvasElement | null;
  disableCap?: boolean;
  onTargetFound?: (data: TargetFoundData) => void;
  onCapTargetFound?: (data: {
    uvBounds?: UvBounds;
    size?: THREE.Vector3;
    center?: THREE.Vector3;
    modelUrl?: string;
    meshId?: string;
    meshName?: string;
    meshColor?: string;
  }) => void;
  requestUvOverlay?: boolean;
  meshColorOverrides: Record<string, string>;
  onMeshSelect: (id: string | null) => void;
  onMeshesReady?: (meshes: MeshInfo[]) => void;
  onCapPresenceChange?: (hasCap: boolean) => void;
  layers: DesignLayer[];
  selectedLayerId: string | null;
  onLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  onDragStateChange: (isDragging: boolean) => void;
  onLayerDelete: (id: string) => void;
  onLayerDuplicate: (id: string) => void;
  onLayerSelect: (id: string | null) => void;
  globalMaterialOverride: boolean;
  activeTool: "select" | "hand";
  activeAnimation: AnimationType;
  isRecording: boolean;
  printAreaMeshName?: string;
  capRotationAngle?: number;
}) {
  const { scene } = useGLTF(modelUrl, true, true, (loader) => {
    (loader as any).setDRACOLoader(sharedDracoLoader);
  });
  const { camera, raycaster, pointer, controls, invalidate, gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const [meshes, setMeshes] = useState<{ [key: string]: THREE.Mesh }>({});
  const [meshInfos, setMeshInfos] = useState<MeshInfo[]>([]);
  const spotMaskRef = useRef<THREE.CanvasTexture | null>(null);
  const spotInverseMaskRef = useRef<THREE.CanvasTexture | null>(null);
  const spotMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spotInverseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uvOverlayUrlRef = useRef<string | null>(null);
  const uvOverlayGenerationRef = useRef<{
    modelUrl: string;
    inFlight: boolean;
  } | null>(null);
  const preserveAuthoredShading = useMemo(
    () => modelUrl.includes("/models/30 DRAM GLB/"),
    [modelUrl],
  );
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{
    initialLayerX: number;
    initialLayerY: number;
    initialMouseX: number;
    initialMouseY: number;
  } | null>(null);
  const originalMaterialsRef = useRef<
    Record<string, THREE.MeshStandardMaterial>
  >({});
  const TEXTURE_WIDTH = textureCanvas?.width ?? 2048;
  const TEXTURE_HEIGHT = textureCanvas?.height ?? 2048;
  const IMAGE_BASE_SIZE = Math.min(TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const maxSupportedAnisotropy = useMemo(() => {
    const maxAnisotropy = gl.capabilities.getMaxAnisotropy?.() ?? 8;
    return Math.max(4, Math.min(16, maxAnisotropy));
  }, [gl]);
  const configureCanvasTextureSampling = useCallback(
    (texture: THREE.Texture) => {
      texture.flipY = false;
      texture.generateMipmaps = false;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.anisotropy = 1;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
    },
    [],
  );
  const getMeshColorHex = useCallback((mesh: THREE.Mesh) => {
    const extractColor = (material: any) =>
      material?.color?.getHexString
        ? `#${material.color.getHexString()}`
        : undefined;
    const material = mesh.material as any;
    if (Array.isArray(material)) {
      for (const mat of material) {
        const color = extractColor(mat);
        if (color) return color;
      }
      return undefined;
    }
    return extractColor(material);
  }, []);

  const revokeObjectUrl = useCallback((url: string | null) => {
    if (!url) return;
    if (url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
  }, []);

  const canvasToObjectUrl = useCallback(
    (canvas: HTMLCanvasElement, type: string = "image/png", quality?: number) =>
      new Promise<string | null>((resolve) => {
        if (typeof canvas.toBlob !== "function") {
          try {
            resolve(canvas.toDataURL(type, quality));
          } catch {
            resolve(null);
          }
          return;
        }
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(null);
            resolve(URL.createObjectURL(blob));
          },
          type,
          quality,
        );
      }),
    [],
  );

  // Refs to prevent stale closures during drag
  const selectedLayerIdRef = useRef(selectedLayerId);
  const onLayerUpdateRef = useRef(onLayerUpdate);
  const pointerCaptureTargetRef = useRef<EventTarget | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const dragLayerIdRef = useRef<string | null>(null);
  const dragLastUpdateRef = useRef<{
    x: number;
    y: number;
    time: number;
  } | null>(null);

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
    const nextMeshInfos: MeshInfo[] = [];
    let meshCounter = 1;
    originalMaterialsRef.current = {};

    // Read device profile for geometry simplification (module-level cached)
    const profile = cachedDeviceProfile;
    const shouldSimplifyGeometry = profile.simplifyGeometry;
    const geometryDetail = profile.geometryDetail;

    normalizedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        meshMap[mesh.uuid] = mesh;
        const defaultName = mesh.name?.trim() || `Mesh ${meshCounter}`;
        nextMeshInfos.push({ id: mesh.uuid, name: defaultName });
        meshCounter += 1;

        if (mesh.geometry && !preserveAuthoredShading) {
          const geometry = mesh.geometry as THREE.BufferGeometry;
          const hasNormals = !!geometry.attributes.normal;

          // On low-end devices, aggressively merge vertices to reduce vertex count
          if (shouldSimplifyGeometry || !hasNormals) {
            try {
              // Use a larger tolerance for low-detail to merge more vertices
              const tolerance = geometryDetail === "low" ? 1e-2 : 1e-4;
              const merged = mergeVertices(geometry, tolerance);
              merged.computeVertexNormals();

              // On ultra-low devices, remove unused geometry attributes to save GPU memory
              if (geometryDetail === "low") {
                if (merged.attributes.tangent)
                  merged.deleteAttribute("tangent");
                if (merged.attributes.color) merged.deleteAttribute("color");
              }

              if (merged !== geometry) {
                geometry.dispose();
                mesh.geometry = merged;
              }
            } catch (e) {
              console.warn("Failed to simplify geometry:", e);
            }
          }

          // Disable frustum culling for small scenes (avoids per-frame bounding box calc)
          mesh.frustumCulled = false;
        }

        if (mesh.material && !Array.isArray(mesh.material)) {
          const sourceMat = mesh.material as THREE.MeshStandardMaterial;
          if (sourceMat && typeof sourceMat.clone === "function") {
            const cloned = sourceMat.clone();

            // Force smooth shading to fix faceted look
            cloned.flatShading = false;

            // Adjust material properties based on device tier
            if (geometryDetail === "low") {
              // On ultra-low: disable expensive material features
              cloned.envMapIntensity = 0.4;
              (cloned as any).clearcoat = 0;
              (cloned as any).clearcoatRoughness = 0;
              (cloned as any).sheen = 0;
            } else {
              cloned.envMapIntensity = 1.2;
            }
            cloned.needsUpdate = true;

            mesh.material = cloned;
            originalMaterialsRef.current[mesh.uuid] = sourceMat;
          }
        }
      }
    });

    setMeshes(meshMap);
    setMeshInfos(nextMeshInfos);
  }, [normalizedScene, preserveAuthoredShading]);

  useEffect(() => {
    onMeshesReady?.(meshInfos);
  }, [onMeshesReady, meshInfos]);

  const applyMeshMaterialOverrides = useCallback(() => {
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
        mat.envMapIntensity = 0.85;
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
        mat.envMapIntensity = 0.85;
        mat.needsUpdate = true;
        return;
      }

      const original = originalMaterialsRef.current[mesh.uuid];
      if (original) {
        mat.copy(original);
        if (!preserveAuthoredShading) {
          mat.flatShading = false;
        }
        mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1, 0.95);
        mat.needsUpdate = true;
      }
    });
  }, [
    meshes,
    meshColorOverrides,
    customization.color,
    customization.roughness,
    customization.metalness,
    globalMaterialOverride,
    preserveAuthoredShading,
  ]);

  // Update colors and material properties when customization changes
  useEffect(() => {
    applyMeshMaterialOverrides();
  }, [applyMeshMaterialOverrides]);

  // Release generated UV overlay when it isn't needed (saves memory).
  useEffect(() => {
    if (requestUvOverlay) return;
    if (!uvOverlayUrlRef.current) return;
    revokeObjectUrl(uvOverlayUrlRef.current);
    uvOverlayUrlRef.current = null;
    uvOverlayGenerationRef.current = null;
  }, [requestUvOverlay, revokeObjectUrl]);

  // Cleanup GPU resources on unmount.
  useEffect(() => {
    return () => {
      revokeObjectUrl(uvOverlayUrlRef.current);
      uvOverlayUrlRef.current = null;
      uvOverlayGenerationRef.current = null;

      spotMaskRef.current?.dispose();
      spotInverseMaskRef.current?.dispose();
      spotMaskRef.current = null;
      spotInverseMaskRef.current = null;
      spotMaskCanvasRef.current = null;
      spotInverseCanvasRef.current = null;
    };
  }, [revokeObjectUrl]);

  const isCapMeshName = useCallback((name?: string) => {
    const n = (name ?? "").toLowerCase().trim();
    // More forgiving: allow common cap/top variants
    return (
      n === "circle001" ||
      n === "circle.001" ||
      n === "circle 001" ||
      n.includes("cap") ||
      n.includes("top")
    );
  }, []);

  useEffect(() => {
    if (!normalizedScene) return;
    normalizedScene.traverse((child: any) => {
      if (!child?.isMesh) return;
      if (isCapMeshName(child.name)) {
        child.visible = !disableCap;
      }
    });
  }, [normalizedScene, isCapMeshName, disableCap]);

  // Determine target mesh (Plane or largest)
  const targetMesh = useMemo((): THREE.Mesh | null => {
    let target: THREE.Mesh | null = null;
    let maxVolume = 0;

    let namedPrintArea: THREE.Mesh | null = null;
    let namedPlane: THREE.Mesh | null = null;
    let namedCylinder: THREE.Mesh | null = null;
    let namedCgab: THREE.Mesh | null = null;
    let largestPlane: THREE.Mesh | null = null;
    let maxPlaneVol = 0;

    normalizedScene.traverse((child: any) => {
      if (child.isMesh) {
        if (isCapMeshName(child.name)) {
          return;
        }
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

            const meshName = child.name?.toLowerCase();

            // Check for explicit print area override FIRST
            if (
              printAreaMeshName &&
              meshName === printAreaMeshName.toLowerCase()
            ) {
              namedPrintArea = child;
            }

            // Preferred targets in order
            const preferredTargets = [
              { key: "plane001", type: "exact" as const },
              { key: "plane", type: "contains" as const },
              { key: "cgab1-10mlv3002", type: "contains" as const },
              { key: "cylinder001", type: "exact" as const },
              { key: "cylinder", type: "exact" as const },
            ];

            if (meshName) {
              for (const targetDef of preferredTargets) {
                const isMatch =
                  targetDef.type === "exact"
                    ? meshName === targetDef.key
                    : meshName.includes(targetDef.key);

                if (!isMatch) continue;

                if (targetDef.key === "plane001" && !namedPlane) {
                  namedPlane = child;
                  break;
                }
                if (targetDef.key === "plane" && !namedPlane) {
                  namedPlane = child;
                  break;
                }
                if (targetDef.key === "cgab1-10mlv3002" && !namedCgab) {
                  namedCgab = child;
                  break;
                }
                if (targetDef.key === "cylinder001" && !namedCylinder) {
                  namedCylinder = child;
                  break;
                }
                if (targetDef.key === "cylinder" && !namedCylinder) {
                  namedCylinder = child;
                  break;
                }
              }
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
    return (
      namedPrintArea ||
      namedPlane ||
      namedCgab ||
      namedCylinder ||
      largestPlane ||
      target
    );
  }, [normalizedScene, isCapMeshName, printAreaMeshName]);

  // Find Cap Mesh (Circle001)
  const capMesh = useMemo((): THREE.Mesh | null => {
    if (disableCap) return null;
    let namedCircle: THREE.Mesh | null = null;
    const candidates: Array<{
      mesh: THREE.Mesh;
      score: number;
      volume: number;
    }> = [];

    normalizedScene.traverse((child: any) => {
      if (!child.isMesh || !isCapMeshName(child.name)) return;

      const name = (child.name as string | undefined)?.toLowerCase() ?? "";

      if (!namedCircle) {
        const isExactCircle = name === "circle001";
        if (isExactCircle) {
          namedCircle = child;
        }
      }

      // Heuristic: prefer explicit circle/top names, then fall back to largest cap-like mesh
      let score = 0;
      if (name === "circle001") score += 6;

      let volume = 0;
      if (child.geometry) {
        child.geometry.computeBoundingBox();
        const box = child.geometry.boundingBox;
        if (box) {
          const size = new THREE.Vector3();
          box.getSize(size);
          volume = size.x * size.y * size.z;
        }
      }

      candidates.push({ mesh: child, score, volume });
    });

    if (namedCircle) return namedCircle;
    if (!candidates.length) return null;

    candidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.volume - a.volume;
    });

    return candidates[0]?.mesh ?? null;
  }, [normalizedScene, isCapMeshName, disableCap]);

  useEffect(() => {
    onCapPresenceChange?.(disableCap ? false : Boolean(capMesh));
  }, [capMesh, onCapPresenceChange, disableCap]);

  // Apply cap rotation angle (open/close animation)
  const capOriginalRotationRef = useRef<THREE.Euler | null>(null);
  useEffect(() => {
    if (!capMesh || capRotationAngle === undefined) return;
    if (!capOriginalRotationRef.current) {
      capOriginalRotationRef.current = capMesh.rotation.clone();
    }
    const original = capOriginalRotationRef.current;
    const radians = (capRotationAngle * Math.PI) / 180;
    capMesh.rotation.set(original.x, original.y + radians, original.z);
    invalidate();
  }, [capMesh, capRotationAngle, invalidate]);

  // Cap Shell Lifecycle
  useEffect(() => {
    if (!capMesh) return;

    let existingShell = capMesh.children.find((c) => c.name === "CapShell") as
      | THREE.Mesh
      | undefined;
    if (existingShell) return;

    const shellGeometry = capMesh.geometry.clone();
    applyPlanarUVAuto(shellGeometry);

    const shell = new THREE.Mesh(
      shellGeometry,
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        color: new THREE.Color("#ffffff"),
        side: THREE.DoubleSide,
      }),
    );
    shell.name = "CapShell";
    shell.scale.setScalar(1.001);
    shell.renderOrder = 1;
    capMesh.add(shell);

    return () => {
      if (capMesh && shell) {
        capMesh.remove(shell);
        shell.geometry.dispose();
        if (shell.material) {
          const m = shell.material as THREE.MeshBasicMaterial;
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    };
  }, [capMesh]);

  const lastCapTextureLogRef = useRef<string>("");

  // Cap Texture Update
  useEffect(() => {
    if (!capMesh || !capTextureCanvas) return;

    const applyMap = (mat: THREE.Material) => {
      const targetMat = mat as THREE.MeshBasicMaterial;
      targetMat.transparent = true;
      targetMat.opacity = 1;
      targetMat.side = THREE.DoubleSide;
      targetMat.toneMapped = false;
      targetMat.depthTest = true;
      targetMat.depthWrite = false;
      targetMat.color = new THREE.Color("#ffffff");
      if (!targetMat.map) {
        targetMat.map = new THREE.CanvasTexture(capTextureCanvas);
        targetMat.map.colorSpace = THREE.SRGBColorSpace;
        targetMat.map.center.set(0.5, 0.5);
        targetMat.map.rotation = -Math.PI / 2;
        configureCanvasTextureSampling(targetMat.map);
      } else {
        targetMat.map.image = capTextureCanvas;
        targetMat.map.center.set(0.5, 0.5);
        targetMat.map.rotation = -Math.PI / 2;
        configureCanvasTextureSampling(targetMat.map);
      }
      targetMat.map.needsUpdate = true;
      targetMat.needsUpdate = true;
    };

    const logSig = `${capMesh.uuid}-${capTextureCanvas.width}x${capTextureCanvas.height}`;
    if (lastCapTextureLogRef.current !== logSig) {
      lastCapTextureLogRef.current = logSig;
      console.log("[CAP] Applying cap texture", {
        mesh: capMesh.name,
        hasShell: Boolean(capMesh.children.find((c) => c.name === "CapShell")),
        canvasSize: {
          w: capTextureCanvas.width,
          h: capTextureCanvas.height,
        },
      });
    }

    const shell = capMesh.children.find(
      (c) => c.name === "CapShell",
    ) as THREE.Mesh;

    if (shell && shell.material) {
      if (Array.isArray(shell.material)) {
        shell.material.forEach(applyMap);
      } else {
        applyMap(shell.material as THREE.Material);
      }
    } else if (capMesh.material) {
      if (Array.isArray(capMesh.material)) {
        capMesh.material.forEach(applyMap);
      } else {
        applyMap(capMesh.material as THREE.Material);
      }
    }
  }, [capMesh, capTextureCanvas, configureCanvasTextureSampling]);

  const applyPlanarUV = useCallback((geometry: THREE.BufferGeometry) => {
    if (!geometry.attributes.position) return;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) return;

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const count = positions.count;
    const uvArray = new Float32Array(count * 2);
    const spanX = Math.max(1e-5, box.max.x - box.min.x);
    const spanZ = Math.max(1e-5, box.max.z - box.min.z);

    for (let i = 0; i < count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      uvArray[i * 2] = (x - box.min.x) / spanX;
      uvArray[i * 2 + 1] = 1 - (z - box.min.z) / spanZ; // Flip V to match canvas
    }

    geometry.setAttribute("uv", new THREE.BufferAttribute(uvArray, 2));
    geometry.attributes.uv.needsUpdate = true;
  }, []);

  const ensureGeometryUVs = useCallback(
    (geometry: THREE.BufferGeometry) => {
      if (geometry.attributes.uv) return;
      applyPlanarUV(geometry);
    },
    [applyPlanarUV],
  );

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

  const updateSpotMaskTextures = useCallback(
    (sourceCanvas: HTMLCanvasElement) => {
      const width = sourceCanvas.width;
      const height = sourceCanvas.height;
      if (!width || !height) return;

      let maskCanvas = spotMaskCanvasRef.current;
      let inverseCanvas = spotInverseCanvasRef.current;

      if (
        !maskCanvas ||
        maskCanvas.width !== width ||
        maskCanvas.height !== height
      ) {
        maskCanvas = document.createElement("canvas");
        maskCanvas.width = width;
        maskCanvas.height = height;
        spotMaskCanvasRef.current = maskCanvas;
      }

      if (
        !inverseCanvas ||
        inverseCanvas.width !== width ||
        inverseCanvas.height !== height
      ) {
        inverseCanvas = document.createElement("canvas");
        inverseCanvas.width = width;
        inverseCanvas.height = height;
        spotInverseCanvasRef.current = inverseCanvas;
      }

      const maskCtx = maskCanvas.getContext("2d");
      const inverseCtx = inverseCanvas.getContext("2d");
      if (!maskCtx || !inverseCtx) return;

      maskCtx.clearRect(0, 0, width, height);
      inverseCtx.clearRect(0, 0, width, height);

      maskCtx.drawImage(sourceCanvas, 0, 0, width, height);
      const imageData = maskCtx.getImageData(0, 0, width, height);
      const data = imageData.data;
      const inverseData = new Uint8ClampedArray(data.length);

      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        const value = Math.round(alpha * 255);
        const invValue = 255 - value;
        data[i] = value;
        data[i + 1] = value;
        data[i + 2] = value;
        data[i + 3] = 255;

        inverseData[i] = invValue;
        inverseData[i + 1] = invValue;
        inverseData[i + 2] = invValue;
        inverseData[i + 3] = 255;
      }

      maskCtx.putImageData(imageData, 0, 0);
      inverseCtx.putImageData(new ImageData(inverseData, width, height), 0, 0);

      if (!spotMaskRef.current) {
        spotMaskRef.current = new THREE.CanvasTexture(maskCanvas);
        spotMaskRef.current.colorSpace = THREE.NoColorSpace;
        configureCanvasTextureSampling(spotMaskRef.current);
      } else {
        spotMaskRef.current.image = maskCanvas;
        configureCanvasTextureSampling(spotMaskRef.current);
      }

      if (!spotInverseMaskRef.current) {
        spotInverseMaskRef.current = new THREE.CanvasTexture(inverseCanvas);
        spotInverseMaskRef.current.colorSpace = THREE.NoColorSpace;
        configureCanvasTextureSampling(spotInverseMaskRef.current);
      } else {
        spotInverseMaskRef.current.image = inverseCanvas;
        configureCanvasTextureSampling(spotInverseMaskRef.current);
      }

      spotMaskRef.current.needsUpdate = true;
      spotInverseMaskRef.current.needsUpdate = true;
    },
    [configureCanvasTextureSampling],
  );

  const lastCapTargetLogRef = useRef<string>("");

  useEffect(() => {
    if (!capMesh) return;

    if (!capMesh.geometry.boundingBox) {
      capMesh.geometry.computeBoundingBox();
    }
    const box = capMesh.geometry.boundingBox;
    const size = box ? new THREE.Vector3() : undefined;
    const center = box ? new THREE.Vector3() : undefined;
    if (box && size && center) {
      box.getSize(size);
      box.getCenter(center);
    }
    if (capMesh.userData.uvBounds === undefined) {
      try {
        const tempGeometry = capMesh.geometry.clone();
        applyPlanarUVAuto(tempGeometry);
        const tempMesh = new THREE.Mesh(tempGeometry, undefined as any);
        capMesh.userData.uvBounds = computeUvBounds(tempMesh);
        tempGeometry.dispose();
      } catch {
        capMesh.userData.uvBounds = null;
      }
    }

    const logSig = JSON.stringify({
      modelUrl,
      uvBounds: capMesh.userData.uvBounds,
      size: size ? { x: size.x, y: size.y, z: size.z } : null,
    });
    if (lastCapTargetLogRef.current !== logSig) {
      lastCapTargetLogRef.current = logSig;
      console.log("[CAP] Cap target found", {
        name: capMesh.name,
        uvBounds: capMesh.userData.uvBounds,
        size,
        center,
        modelUrl,
      });
    }

    onCapTargetFound?.({
      uvBounds: capMesh.userData.uvBounds ?? undefined,
      size,
      center,
      modelUrl,
      meshId: capMesh.uuid,
      meshName: capMesh.name,
      meshColor: getMeshColorHex(capMesh),
    });
  }, [capMesh, onCapTargetFound, modelUrl, getMeshColorHex]);

  // Split Effect: Shell Lifecycle (Stable & Idempotent)
  useEffect(() => {
    if (!targetMesh) return;

    let existingShell = targetMesh.children.find(
      (c) => c.name === "DecalShell",
    ) as THREE.Mesh | undefined;
    if (existingShell) {
      return () => {};
    }

    const sourceGeometry = targetMesh.geometry;
    ensureGeometryUVs(sourceGeometry);

    const shell = new THREE.Mesh(
      sourceGeometry.clone(),
      new THREE.MeshPhysicalMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        roughness: DEFAULT_LABEL_FINISH_MATERIAL.roughness,
        metalness: DEFAULT_LABEL_FINISH_MATERIAL.metalness,
        clearcoat: DEFAULT_LABEL_FINISH_MATERIAL.clearcoat,
        clearcoatRoughness: DEFAULT_LABEL_FINISH_MATERIAL.clearcoatRoughness,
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
          const m = shell.material as THREE.MeshPhysicalMaterial;
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    };
  }, [targetMesh, ensureGeometryUVs]);

  // Split Effect: Texture Update (Dynamic)
  useEffect(() => {
    if (!targetMesh || !textureCanvas) return;

    const shell = targetMesh.children.find(
      (c) => c.name === "DecalShell",
    ) as THREE.Mesh;
    if (shell && shell.material) {
      const mat = shell.material as THREE.MeshStandardMaterial;
      mat.side = THREE.FrontSide;
      mat.transparent = true;
      mat.depthWrite = false;
      if (!mat.map) {
        mat.map = new THREE.CanvasTexture(textureCanvas);
        mat.map.colorSpace = THREE.SRGBColorSpace;
        configureCanvasTextureSampling(mat.map);
      } else {
        mat.map.image = textureCanvas;
        configureCanvasTextureSampling(mat.map);
      }
      mat.map.needsUpdate = true;
      mat.needsUpdate = true;
      invalidate();
    }
  }, [targetMesh, textureCanvas, invalidate, configureCanvasTextureSampling]);

  useEffect(() => {
    if (!targetMesh) return;
    const shell = targetMesh.children.find((c) => c.name === "DecalShell") as
      | THREE.Mesh
      | undefined;
    if (!shell || !shell.material) return;

    const mat = shell.material as THREE.MeshPhysicalMaterial;
    const hasSpotGloss =
      customization.labelFinish.finishes.includes("Spot Gloss");
    const hasSpotFoil =
      customization.labelFinish.extraFinishes.includes("Spot Foil");
    const hasRaisedUV =
      customization.labelFinish.extraFinishes.includes("3D Raised UV");

    if (!textureCanvas || (!hasSpotGloss && !hasSpotFoil && !hasRaisedUV)) {
      mat.clearcoatMap = null;
      mat.metalnessMap = null;
      mat.roughnessMap = null;
      mat.bumpMap = null;
      mat.bumpScale = 0;
      mat.needsUpdate = true;
      return;
    }

    updateSpotMaskTextures(textureCanvas);
    const spotMask = spotMaskRef.current ?? null;
    const spotInverse = spotInverseMaskRef.current ?? null;

    if (hasSpotGloss) {
      mat.clearcoat = Math.max(mat.clearcoat ?? 0, 0.9);
      mat.clearcoatRoughness = Math.min(mat.clearcoatRoughness ?? 0.2, 0.15);
      mat.clearcoatMap = spotMask;
    } else {
      mat.clearcoatMap = null;
    }

    if (hasSpotFoil) {
      mat.metalness = Math.max(mat.metalness ?? 0, 0.9);
      mat.metalnessMap = spotMask;
      mat.roughnessMap = spotInverse;
      mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.2);
    } else {
      mat.metalnessMap = null;
      mat.roughnessMap = null;
    }

    if (hasRaisedUV) {
      mat.bumpMap = spotMask;
      mat.bumpScale = 0.06;
    } else {
      mat.bumpMap = null;
      mat.bumpScale = 0;
    }

    mat.needsUpdate = true;
  }, [
    targetMesh,
    textureCanvas,
    customization.labelFinish.finishes,
    customization.labelFinish.extraFinishes,
    updateSpotMaskTextures,
  ]);

  useEffect(() => {
    if (!targetMesh) return;

    const shell = targetMesh.children.find((c) => c.name === "DecalShell") as
      | THREE.Mesh
      | undefined;
    if (!shell || !shell.material) return;

    const mat = shell.material as THREE.MeshPhysicalMaterial;
    const finishProps = getLabelFinishMaterialProps(
      customization.labelFinish.finishes,
    );
    const stickerProps =
      STICKER_MATERIAL_PRESETS[customization.labelFinish.stickerMaterial] ??
      null;

    mat.roughness = stickerProps?.roughness ?? finishProps.roughness;
    mat.metalness = stickerProps?.metalness ?? finishProps.metalness;
    mat.clearcoat = stickerProps?.clearcoat ?? finishProps.clearcoat;
    mat.clearcoatRoughness =
      stickerProps?.clearcoatRoughness ?? finishProps.clearcoatRoughness;
    mat.envMapIntensity =
      stickerProps?.envMapIntensity ?? finishProps.envMapIntensity;
    mat.needsUpdate = true;
  }, [
    customization.labelFinish.finishes,
    customization.labelFinish.stickerMaterial,
    targetMesh,
  ]);

  // Lightweight UV overlay: draw UV bounds rectangle (fast + low memory).
  const renderUvOverlayCanvas = (
    mesh: THREE.Mesh,
    size: number = 512,
  ): HTMLCanvasElement | null => {
    const geom = mesh.geometry;
    const uvs = geom?.attributes?.uv as THREE.BufferAttribute | undefined;
    if (!geom || !uvs) return null;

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
    ) {
      return null;
    }

    minU = Math.max(0, Math.min(1, minU));
    minV = Math.max(0, Math.min(1, minV));
    maxU = Math.max(0, Math.min(1, maxU));
    maxV = Math.max(0, Math.min(1, maxV));

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const x = minU * size;
    const y = (1 - maxV) * size;
    const w = (maxU - minU) * size;
    const h = (maxV - minV) * size;

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(100, 100, 255, 0.85)";
    ctx.lineWidth = Math.max(2, Math.round(size * 0.004));
    ctx.setLineDash([Math.max(8, size * 0.02), Math.max(6, size * 0.015)]);
    ctx.strokeRect(x, y, w, h);

    // Center marker for quick visual alignment
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(1, Math.round(size * 0.002));
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.02, cy);
    ctx.lineTo(cx + size * 0.02, cy);
    ctx.moveTo(cx, cy - size * 0.02);
    ctx.lineTo(cx, cy + size * 0.02);
    ctx.stroke();

    return canvas;
  };

  const generateDielineEdges = (mesh: THREE.Mesh, size: number = 1024) => {
    const geom = mesh.geometry;
    if (!geom) {
      return generateFallbackDieline(size);
    }

    geom.computeBoundingBox();
    const box = geom.boundingBox;
    if (!box) {
      return generateFallbackDieline(size);
    }

    const dims = new THREE.Vector3();
    box.getSize(dims);
    const axes = [dims.x, dims.y, dims.z];
    const normalAxis = axes.indexOf(Math.min(...axes));
    const axisA = (normalAxis + 1) % 3;
    const axisB = (normalAxis + 2) % 3;

    const edges = new THREE.EdgesGeometry(geom, 10);
    const pos = edges.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos || pos.count < 2) {
      return generateBoundingBoxDieline(mesh, size);
    }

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

    if (!Number.isFinite(minA) || !Number.isFinite(minB)) {
      return generateBoundingBoxDieline(mesh, size);
    }

    const width = Math.max(0.00001, maxA - minA);
    const height = Math.max(0.00001, maxB - minB);
    const pad = size * 0.06;
    const usable = size - pad * 2;
    const scl = Math.min(usable / width, usable / height);
    const drawW = width * scl;
    const drawH = height * scl;
    const offsetX = (size - drawW) / 2;
    const offsetY = (size - drawH) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return generateFallbackDieline(size);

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

      const px1 = (a1 - minA) * scl + offsetX;
      const py1 = (maxB - b1) * scl + offsetY;
      const px2 = (a2 - minA) * scl + offsetX;
      const py2 = (maxB - b2) * scl + offsetY;

      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
    }

    ctx.stroke();
    return canvas.toDataURL("image/png");
  };

  // Fallback: simple rectangular dieline when edge extraction fails
  const generateFallbackDieline = (size: number = 1024) => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const pad = size * 0.08;
    const rectW = size - pad * 2;
    const rectH = size - pad * 2;

    ctx.clearRect(0, 0, size, size);

    // Bleed line (outer)
    ctx.strokeStyle = "#ff3ea5";
    ctx.lineWidth = 3;
    ctx.strokeRect(pad - 10, pad - 10, rectW + 20, rectH + 20);

    // Trim line (middle)
    ctx.strokeStyle = "#00a7ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, rectW, rectH);

    // Safe line (inner, dashed)
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(pad + 20, pad + 20, rectW - 40, rectH - 40);

    return canvas.toDataURL("image/png");
  };

  // Generate dieline from mesh bounding box
  const generateBoundingBoxDieline = (
    mesh: THREE.Mesh,
    size: number = 1024,
  ) => {
    const geom = mesh.geometry;
    if (!geom) return generateFallbackDieline(size);

    geom.computeBoundingBox();
    const box = geom.boundingBox;
    if (!box) return generateFallbackDieline(size);

    const dims = new THREE.Vector3();
    box.getSize(dims);

    const axes = [dims.x, dims.y, dims.z];
    const normalAxis = axes.indexOf(Math.min(...axes));
    const axisA = (normalAxis + 1) % 3;
    const axisB = (normalAxis + 2) % 3;
    const meshWidth = axes[axisA];
    const meshHeight = axes[axisB];
    const aspect = meshWidth / Math.max(0.001, meshHeight);

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return generateFallbackDieline(size);

    const pad = size * 0.08;
    const usable = size - pad * 2;

    let rectW, rectH;
    if (aspect >= 1) {
      rectW = usable;
      rectH = usable / aspect;
    } else {
      rectH = usable;
      rectW = usable * aspect;
    }

    const offsetX = (size - rectW) / 2;
    const offsetY = (size - rectH) / 2;

    ctx.clearRect(0, 0, size, size);

    // Bleed line (outer)
    ctx.strokeStyle = "#ff3ea5";
    ctx.lineWidth = 3;
    ctx.strokeRect(offsetX - 10, offsetY - 10, rectW + 20, rectH + 20);

    // Trim line (middle)
    ctx.strokeStyle = "#00a7ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(offsetX, offsetY, rectW, rectH);

    // Safe line (inner, dashed)
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    const safeInset = Math.min(rectW, rectH) * 0.08;
    ctx.strokeRect(
      offsetX + safeInset,
      offsetY + safeInset,
      rectW - safeInset * 2,
      rectH - safeInset * 2,
    );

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
      const width = aspect >= 1 ? base : base * aspect;
      const height = aspect >= 1 ? base / aspect : base;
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

    const canvasX = uv.x * TEXTURE_WIDTH;
    const canvasY = uv.y * TEXTURE_HEIGHT;

    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      const { width: layerWidth, height: layerHeight } = getLayerSize(layer);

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
    if (activeTool !== "select") return;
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

    if (layer.locked) {
      if (selectedLayerId === layer.id) onLayerSelect(null);
      return;
    }

    const canvasX = e.uv.x * TEXTURE_WIDTH;
    const canvasY = e.uv.y * TEXTURE_HEIGHT;

    const { width, height } = getLayerSize(layer);
    const halfW = width / 2;
    const halfH = height / 2;

    const dx = canvasX - layer.x;
    const dy = canvasY - layer.y;
    const angleRad = (-layer.rotation * Math.PI) / 180;
    const rx = dx * Math.cos(angleRad) - dy * Math.sin(angleRad);
    const ry = dx * Math.sin(angleRad) + dy * Math.cos(angleRad);

    const isLayerSelected = selectedLayerId === layer.id;
    const hitR = 35;

    if (isLayerSelected) {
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

    const dragPadding = 30;
    if (
      Math.abs(rx) < halfW + dragPadding &&
      Math.abs(ry) < halfH + dragPadding
    ) {
      dragStartRef.current = {
        initialLayerX: layer.x,
        initialLayerY: layer.y,
        initialMouseX: canvasX,
        initialMouseY: canvasY,
      };
      dragLastUpdateRef.current = null;
      onLayerSelect(layerId);
      isDraggingRef.current = true;
      dragLayerIdRef.current = layerId;
      onDragStateChange(true);
      if (controls) (controls as any).enabled = false;
      document.body.style.cursor = "grabbing";
      const target = (e.target || e.nativeEvent?.target) as Element | null;
      if (target?.setPointerCapture) {
        target.setPointerCapture(e.pointerId);
        pointerCaptureTargetRef.current = target;
        pointerIdRef.current = e.pointerId;
      }
      invalidate();
    } else {
      onLayerSelect(null);
    }
  };

  // Handle pointer move for cursor feedback
  const handleShellPointerMove = (e: any) => {
    if (activeTool !== "select") return;
    const isDecalHit =
      e.object?.name === "DecalShell" || e.object === targetMesh;
    if (!isDecalHit) return;
    if (!layers || layers.length === 0 || !e.uv) return;
    if (isDraggingRef.current) return;
    if (!selectedLayerId) {
      document.body.style.cursor = "default";
      return;
    }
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

    const canvasX = e.uv.x * TEXTURE_WIDTH;
    const canvasY = e.uv.y * TEXTURE_HEIGHT;
    const { width, height } = getLayerSize(layer);
    const halfW = width / 2;
    const halfH = height / 2;
    const dx = canvasX - layer.x;
    const dy = canvasY - layer.y;
    const angleRad = (-layer.rotation * Math.PI) / 180;
    const rx = dx * Math.cos(angleRad) - dy * Math.sin(angleRad);
    const ry = dx * Math.sin(angleRad) + dy * Math.cos(angleRad);
    const hitR = 50;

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
    if (activeTool !== "select") return;
    const draggingLayerId = dragLayerIdRef.current;
    if (!isDraggingRef.current || !draggingLayerId || !targetMesh) return;

    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(targetMesh, false)[0];
    if (!hit?.uv || !dragStartRef.current) return;

    const currentMouseX = hit.uv.x * TEXTURE_WIDTH;
    const currentMouseY = hit.uv.y * TEXTURE_HEIGHT;
    const deltaX = currentMouseX - dragStartRef.current.initialMouseX;
    const deltaY = currentMouseY - dragStartRef.current.initialMouseY;
    const newX = dragStartRef.current.initialLayerX + deltaX;
    const newY = dragStartRef.current.initialLayerY + deltaY;

    const now = performance.now();
    const last = dragLastUpdateRef.current;
    if (last) {
      const movedX = Math.abs(newX - last.x);
      const movedY = Math.abs(newY - last.y);
      const elapsed = now - last.time;

      const minMovement = cachedDeviceProfile.tier === "ultra-low" ? 3 : 1;
      const minInterval =
        cachedDeviceProfile.tier === "ultra-low"
          ? 66
          : cachedDeviceProfile.tier === "low"
            ? 50
            : 33;
      if (movedX < minMovement && movedY < minMovement) return;
      if (elapsed < minInterval) return;
    }

    dragLastUpdateRef.current = { x: newX, y: newY, time: now };
    onLayerUpdateRef.current(draggingLayerId, { x: newX, y: newY });
    invalidate();
  });

  // Handle pointer up globally
  useEffect(() => {
    const handlePointerUp = (event?: PointerEvent) => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        dragStartRef.current = null;
        dragLayerIdRef.current = null;
        dragLastUpdateRef.current = null;
        onDragStateChange(false);
        if (controls) (controls as any).enabled = true;
        document.body.style.cursor = "default";
      }
      const target = pointerCaptureTargetRef.current as Element | null;
      const pointerId = pointerIdRef.current ?? event?.pointerId;
      if (target?.releasePointerCapture && typeof pointerId === "number") {
        target.releasePointerCapture(pointerId);
      }
      pointerCaptureTargetRef.current = null;
      pointerIdRef.current = null;
    };

    window.addEventListener("pointerup", handlePointerUp);
    return () => window.removeEventListener("pointerup", handlePointerUp);
  }, [onDragStateChange, controls]);

  // Report target dims & UV bounds (and generate overlays on demand).
  useEffect(() => {
    if (!targetMesh?.geometry) return;

    targetMesh.geometry.computeBoundingBox();
    const box = targetMesh.geometry.boundingBox;
    if (!box) return;

    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);

    ensureGeometryUVs(targetMesh.geometry);

    let bounds = targetMesh.userData.uvBounds as UvBounds | null | undefined;
    if (bounds === undefined) {
      try {
        bounds = computeUvBounds(targetMesh);
      } catch {
        bounds = null;
      }
      targetMesh.userData.uvBounds = bounds;
    }

    onTargetFound?.({
      center,
      size,
      uvMapUrl: requestUvOverlay
        ? (uvOverlayUrlRef.current ?? undefined)
        : undefined,
      uvBounds: bounds ?? undefined,
      modelSize: originalSize,
      modelUrl,
      meshId: targetMesh.uuid,
      meshName: targetMesh.name,
      meshColor: getMeshColorHex(targetMesh),
    });

    if (!requestUvOverlay) return;
    if (uvOverlayUrlRef.current) return;

    const generation = uvOverlayGenerationRef.current;
    if (generation?.modelUrl === modelUrl && generation.inFlight) return;
    uvOverlayGenerationRef.current = { modelUrl, inFlight: true };

    let cancelled = false;
    const win = window as any;

    const run = async () => {
      try {
        const overlayCanvas = renderUvOverlayCanvas(targetMesh, 512);
        if (!overlayCanvas) return;

        const url = await canvasToObjectUrl(overlayCanvas, "image/png");
        if (cancelled || !url) {
          if (cancelled) revokeObjectUrl(url);
          return;
        }

        uvOverlayUrlRef.current = url;
        onTargetFound?.({
          center,
          size,
          uvMapUrl: url,
          uvBounds: bounds ?? undefined,
          modelSize: originalSize,
          modelUrl,
          meshId: targetMesh.uuid,
          meshName: targetMesh.name,
          meshColor: getMeshColorHex(targetMesh),
        });
      } finally {
        if (uvOverlayGenerationRef.current?.modelUrl === modelUrl) {
          uvOverlayGenerationRef.current.inFlight = false;
        }
      }
    };

    const handle: number =
      typeof win.requestIdleCallback === "function"
        ? win.requestIdleCallback(run, { timeout: 800 })
        : window.setTimeout(run, 0);

    return () => {
      cancelled = true;
      if (typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(handle);
      } else {
        window.clearTimeout(handle);
      }
    };
  }, [
    targetMesh,
    onTargetFound,
    originalSize,
    getMeshColorHex,
    modelUrl,
    ensureGeometryUVs,
    requestUvOverlay,
    canvasToObjectUrl,
    revokeObjectUrl,
  ]);

  const handlePointerMissed = useCallback(
    (e: any) => {
      onMeshSelect(null);
      document.body.style.cursor = "default";
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        dragLayerIdRef.current = null;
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
        onPointerDown={
          activeTool === "select" ? handleShellPointerDown : undefined
        }
        onPointerMove={
          activeTool === "select" ? handleShellPointerMove : undefined
        }
      />
    </group>
  );
});

// Standalone helper (not a hook, used inside effects)
function applyPlanarUVAuto(geometry: THREE.BufferGeometry) {
  if (!geometry.attributes.position) return;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) return;

  const span = new THREE.Vector3();
  box.getSize(span);
  const axes = [span.x, span.y, span.z];
  const normalAxis = axes.indexOf(Math.min(...axes));
  const axisA = (normalAxis + 1) % 3;
  const axisB = (normalAxis + 2) % 3;

  const positions = geometry.attributes.position as THREE.BufferAttribute;
  const count = positions.count;
  const uvArray = new Float32Array(count * 2);

  const minA = [box.min.x, box.min.y, box.min.z][axisA];
  const minB = [box.min.x, box.min.y, box.min.z][axisB];
  const maxA = [box.max.x, box.max.y, box.max.z][axisA];
  const maxB = [box.max.x, box.max.y, box.max.z][axisB];
  const spanA = Math.max(1e-5, maxA - minA);
  const spanB = Math.max(1e-5, maxB - minB);

  for (let i = 0; i < count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const coords = [x, y, z];
    const a = coords[axisA];
    const b = coords[axisB];
    uvArray[i * 2] = (a - minA) / spanA;
    uvArray[i * 2 + 1] = 1 - (b - minB) / spanB;
  }

  geometry.setAttribute("uv", new THREE.BufferAttribute(uvArray, 2));
  geometry.attributes.uv.needsUpdate = true;
}
