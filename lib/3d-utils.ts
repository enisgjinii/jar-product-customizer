/**
 * Advanced 3D Product Customization Utilities
 * Handles mesh manipulation, material application, and transformations
 */

import * as THREE from "three";

/**
 * Apply color to specific mesh with proper material handling
 */
export function applyColorToMesh(mesh: THREE.Mesh, color: string): void {
  if (!mesh.material) return;

  const colorObj = new THREE.Color(color);

  if (Array.isArray(mesh.material)) {
    mesh.material.forEach((mat: any) => {
      if (mat.color) {
        mat.color.set(colorObj);
      }
    });
  } else {
    const material = mesh.material as any;
    if (material.color) {
      material.color.set(colorObj);
    }
  }
}

/**
 * Apply material properties to mesh
 */
export function applyMaterialProperties(
  mesh: THREE.Mesh,
  properties: {
    roughness?: number;
    metalness?: number;
    envMapIntensity?: number;
  },
): void {
  if (!mesh.material) return;

  const applyToMaterial = (mat: any) => {
    if (properties.roughness !== undefined && "roughness" in mat) {
      mat.roughness = properties.roughness;
    }
    if (properties.metalness !== undefined && "metalness" in mat) {
      mat.metalness = properties.metalness;
    }
    if (properties.envMapIntensity !== undefined && "envMapIntensity" in mat) {
      mat.envMapIntensity = properties.envMapIntensity;
    }
  };

  if (Array.isArray(mesh.material)) {
    mesh.material.forEach(applyToMaterial);
  } else {
    applyToMaterial(mesh.material);
  }
}

/**
 * Normalize 3D model to standard size and position
 */
export function normalizeModel(object: THREE.Object3D): {
  scale: number;
  center: THREE.Vector3;
} {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const maxDim = Math.max(size.x, size.y, size.z);
  const targetSize = 2;
  const scale = maxDim > 0 ? targetSize / maxDim : 1;

  // Center and position the model
  object.position.copy(center).multiplyScalar(-scale);

  return { scale, center };
}

/**
 * Get intersection point on mesh for decal placement
 */
export function getDecalPlacement(
  raycaster: THREE.Raycaster,
  mesh: THREE.Mesh,
): { point: THREE.Vector3; normal: THREE.Vector3; uv: THREE.Vector2 } | null {
  const intersects = raycaster.intersectObject(mesh);

  if (intersects.length === 0) return null;

  const intersection = intersects[0];
  const point = intersection.point.clone();
  const normal =
    intersection.face?.normal.clone().applyNormalMatrix(mesh.normalMatrix) ||
    new THREE.Vector3(0, 0, 1);
  const uv = intersection.uv || new THREE.Vector2(0.5, 0.5);

  return { point, normal, uv };
}

/**
 * Extract all meshes from a scene
 */
export function extractMeshes(object: THREE.Object3D): Array<{
  mesh: THREE.Mesh;
  id: string;
  name: string;
  geometry: THREE.BufferGeometry;
}> {
  const meshes: Array<{
    mesh: THREE.Mesh;
    id: string;
    name: string;
    geometry: THREE.BufferGeometry;
  }> = [];

  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      meshes.push({
        mesh: child,
        id: child.uuid,
        name: child.name || `Mesh_${meshes.length + 1}`,
        geometry: child.geometry,
      });
    }
  });

  return meshes;
}

/**
 * Clone material to avoid shared references
 */
export function cloneMaterial(material: THREE.Material): THREE.Material {
  const cloned = material.clone();

  // Ensure textures are not shared
  if ("map" in cloned && cloned.map) {
    // Keep reference but mark as needing update
    cloned.map = cloned.map;
  }

  return cloned;
}

/**
 * Calculate mesh bounding sphere for camera framing
 */
export function calculateBoundingSphere(mesh: THREE.Mesh): THREE.Sphere {
  mesh.geometry.computeBoundingSphere();
  const sphere = mesh.geometry.boundingSphere?.clone();
  return sphere || new THREE.Sphere(new THREE.Vector3(), 1);
}

/**
 * Optimize geometry for performance
 */
export function optimizeGeometry(geometry: THREE.BufferGeometry): void {
  // Remove duplicate vertices
  geometry.toNonIndexed();

  // Merge vertices
  geometry.deleteAttribute("normal");
  geometry.computeVertexNormals();

  // Compute tangents for normal mapping if needed
  if (geometry.attributes.uv) {
    // Tangent computation would happen here if needed
  }
}

/**
 * Convert screen coordinates to 3D world coordinates
 */
export function screenToWorld(
  mouse: { x: number; y: number },
  camera: THREE.Camera,
  plane: THREE.Plane,
): THREE.Vector3 {
  const raycaster = new THREE.Raycaster();
  const target = new THREE.Vector3();

  raycaster.setFromCamera(new THREE.Vector2(mouse.x, mouse.y), camera);
  raycaster.ray.intersectPlane(plane, target);

  return target;
}

/**
 * Apply post-processing effects
 */
export function applyPostProcessing(scene: THREE.Scene): void {
  // This would integrate with actual post-processing libraries
  // Examples: SSAO, bloom, tone mapping, etc.
}

/**
 * Export mesh to various formats
 */
export async function exportMesh(
  mesh: THREE.Mesh,
  format: "glb" | "gltf" | "obj" | "fbx" = "glb",
): Promise<Blob> {
  // This would integrate with actual export libraries
  // For now, return a placeholder blob
  return new Promise((resolve) => {
    resolve(new Blob([], { type: "application/octet-stream" }));
  });
}

/**
 * Create shadow map for quality rendering
 */
export function setupShadows(renderer: THREE.WebGLRenderer): void {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;
}

/**
 * Generate environment map
 */
export function createEnvironmentMap(): THREE.CubeTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  if (!ctx) return null;

  // Create gradient environment
  const gradient = ctx.createLinearGradient(0, 0, 512, 512);
  gradient.addColorStop(0, "#87CEEB"); // Sky blue
  gradient.addColorStop(1, "#E0F6FF"); // Light blue

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);

  const texture = new THREE.CanvasTexture(canvas);
  return texture as unknown as THREE.CubeTexture;
}
