/**
 * Babylon.js Model Loading System
 * Replaces the Three.js GLTFLoader + DRACOLoader with Babylon's SceneLoader.
 * Babylon.js has built-in Draco support via its GLTF2 loader.
 */
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import "@babylonjs/loaders/glTF";

// Track in-flight loads to prevent duplicates
const loadingPromises = new Map<string, Promise<AbstractMesh[]>>();
const failedAttempts = new Map<string, number>();

export interface LoadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface LoadResult {
  meshes: AbstractMesh[];
  fromCache: boolean;
  loadTime: number;
}

export interface LoadError {
  url: string;
  error: Error;
  attempts: number;
  canRetry: boolean;
}

const DEFAULT_OPTIONS = {
  maxRetries: 3,
  retryDelay: 1000,
  timeout: 30000,
  useCache: true,
};

export type LoadOptions = Partial<typeof DEFAULT_OPTIONS>;

/**
 * Load a GLTF/GLB model into a Babylon.js scene with retry logic
 */
export async function loadBabylonModel(
  scene: Scene,
  url: string,
  options: LoadOptions = {},
  onProgress?: (progress: LoadProgress) => void,
): Promise<LoadResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const startTime = performance.now();

  const lastSlash = url.lastIndexOf("/");
  const rootUrl = url.substring(0, lastSlash + 1);
  const fileName = url.substring(lastSlash + 1);

  const loadPromise = loadWithRetry(
    scene,
    rootUrl,
    fileName,
    url,
    opts,
    onProgress,
  );
  loadingPromises.set(url, loadPromise);

  try {
    const meshes = await loadPromise;
    loadingPromises.delete(url);
    failedAttempts.delete(url);

    return {
      meshes,
      fromCache: false,
      loadTime: performance.now() - startTime,
    };
  } catch (error) {
    loadingPromises.delete(url);
    throw error;
  }
}

async function loadWithRetry(
  scene: Scene,
  rootUrl: string,
  fileName: string,
  fullUrl: string,
  options: Required<LoadOptions>,
  onProgress?: (progress: LoadProgress) => void,
): Promise<AbstractMesh[]> {
  let lastError: Error | null = null;
  let attempts = failedAttempts.get(fullUrl) || 0;

  for (let i = 0; i < options.maxRetries; i++) {
    attempts++;
    failedAttempts.set(fullUrl, attempts);

    try {
      const result = await SceneLoader.ImportMeshAsync(
        "",
        rootUrl,
        fileName,
        scene,
        (event) => {
          if (onProgress && event.lengthComputable) {
            onProgress({
              loaded: event.loaded,
              total: event.total,
              percentage: Math.round((event.loaded / event.total) * 100),
            });
          }
        },
      );

      // Force double-sided rendering for all models
      result.meshes.forEach((mesh) => {
        if (mesh.material) {
          mesh.material.backFaceCulling = false;
        }
      });

      return result.meshes;
    } catch (error) {
      lastError = error as Error;
      console.warn(
        `[ModelLoader] Attempt ${attempts} failed for ${fullUrl}:`,
        error,
      );

      if (i < options.maxRetries - 1) {
        const delay = options.retryDelay * Math.pow(2, i);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw {
    url: fullUrl,
    error: lastError || new Error("Unknown error"),
    attempts,
    canRetry: true,
  } as LoadError;
}

export function preloadBabylonModel(url: string): Promise<void> {
  if (loadingPromises.has(url)) {
    return loadingPromises.get(url)!.then(() => {});
  }
  // Warm the browser HTTP cache with a simple fetch — no Scene needed
  return fetch(url, { mode: "cors", credentials: "omit" })
    .then(() => {})
    .catch((error) => {
      console.warn(`[ModelLoader] Failed to preload ${url}:`, error);
    });
}

export function isModelLoading(url: string): boolean {
  return loadingPromises.has(url);
}

export function getCacheStats() {
  return {
    loadingCount: loadingPromises.size,
    failedAttempts: Array.from(failedAttempts.entries()),
  };
}
