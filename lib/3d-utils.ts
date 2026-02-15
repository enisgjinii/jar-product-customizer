/**
 * Advanced 3D Product Customization Utilities – Babylon.js edition
 * Handles mesh manipulation, material application, and transformations
 */
import type { Vec3 } from "@/types/customizer";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";

/**
 * Apply color to a specific mesh with proper material handling
 */
export function applyColorToMesh(mesh: AbstractMesh, color: string): void {
  const mat = mesh.material;
  if (!mat) return;

  const c = Color3.FromHexString(color);

  if (mat instanceof PBRMaterial) {
    mat.albedoColor = c;
  } else if (mat instanceof StandardMaterial) {
    mat.diffuseColor = c;
  }
}

/**
 * Apply material properties to a mesh
 */
export function applyMaterialProperties(
  mesh: AbstractMesh,
  properties: {
    roughness?: number;
    metalness?: number;
    envMapIntensity?: number;
  },
): void {
  const mat = mesh.material;
  if (!mat) return;

  if (mat instanceof PBRMaterial) {
    if (properties.roughness !== undefined)
      mat.roughness = properties.roughness;
    if (properties.metalness !== undefined) mat.metallic = properties.metalness;
    if (properties.envMapIntensity !== undefined)
      mat.environmentIntensity = properties.envMapIntensity;
  }
}

/**
 * Normalize 3D model to standard size and position.
 * Returns the computed scale and world-space centre.
 */
export function normalizeModel(rootMeshes: AbstractMesh[]): {
  scale: number;
  center: Vec3;
} {
  let min = new Vector3(Infinity, Infinity, Infinity);
  let max = new Vector3(-Infinity, -Infinity, -Infinity);

  rootMeshes.forEach((m) => {
    if (m instanceof Mesh && m.getBoundingInfo()) {
      const bi = m.getBoundingInfo();
      min = Vector3.Minimize(min, bi.boundingBox.minimumWorld);
      max = Vector3.Maximize(max, bi.boundingBox.maximumWorld);
    }
  });

  const size = max.subtract(min);
  const center = min.add(max).scale(0.5);

  const maxDim = Math.max(size.x, size.y, size.z);
  const targetSize = 2;
  const scale = maxDim > 0 ? targetSize / maxDim : 1;

  return { scale, center: { x: center.x, y: center.y, z: center.z } };
}

/**
 * Get the pick point on a mesh for decal placement using scene.pick()
 */
export function getDecalPlacement(
  scene: Scene,
  screenX: number,
  screenY: number,
): { point: Vec3; normal: Vec3; u: number; v: number } | null {
  const pickResult = scene.pick(screenX, screenY);
  if (!pickResult?.hit || !pickResult.pickedPoint) return null;

  const point = pickResult.pickedPoint;
  const normal = pickResult.getNormal(true) || new Vector3(0, 0, 1);
  const uv = pickResult.getTextureCoordinates();

  return {
    point: { x: point.x, y: point.y, z: point.z },
    normal: { x: normal.x, y: normal.y, z: normal.z },
    u: uv?.x ?? 0.5,
    v: uv?.y ?? 0.5,
  };
}

/**
 * Extract all meshes from a container
 */
export function extractMeshes(meshes: AbstractMesh[]): Array<{
  mesh: AbstractMesh;
  id: string;
  name: string;
}> {
  return meshes
    .filter((m) => m instanceof Mesh)
    .map((m, i) => ({
      mesh: m,
      id: m.uniqueId.toString(),
      name: m.name || `Mesh_${i + 1}`,
    }));
}

/**
 * Clone material to avoid shared references
 */
export function cloneMaterial(mesh: AbstractMesh, scene: Scene): void {
  if (!mesh.material) return;
  mesh.material = mesh.material.clone(mesh.material.name + "_clone");
}

/**
 * Calculate mesh bounding sphere for camera framing
 */
export function calculateBoundingSphere(mesh: AbstractMesh): {
  center: Vec3;
  radius: number;
} {
  const bi = mesh.getBoundingInfo();
  const sphere = bi.boundingSphere;
  return {
    center: {
      x: sphere.centerWorld.x,
      y: sphere.centerWorld.y,
      z: sphere.centerWorld.z,
    },
    radius: sphere.radiusWorld,
  };
}

/**
 * Export mesh – placeholder returning an empty Blob for now.
 */
export async function exportMesh(
  _mesh: AbstractMesh,
  _format: "glb" | "gltf" | "obj" | "fbx" = "glb",
): Promise<Blob> {
  return new Blob([], { type: "application/octet-stream" });
}

/**
 * Setup shadows on the scene's first directional light.
 * (Babylon configures shadows via ShadowGenerator, which is set up in BabylonViewer.)
 */
export function setupShadows(_scene: Scene): void {
  // No-op: shadow setup is handled inside BabylonViewer.
}
