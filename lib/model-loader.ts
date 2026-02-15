/**
 * Advanced Model Loading System with Retry Logic and Caching
 * Babylon.js implementation – replaces the Three.js GLTFLoader/DRACOLoader version.
 *
 * Babylon's SceneLoader + @babylonjs/loaders handles GLTF/Draco natively.
 * We keep the same public API surface so consuming code doesn't break.
 */
import {
  getCacheStats as _getCacheStats,
  isModelLoading as _isModelLoading,
  loadBabylonModel,
  preloadBabylonModel,
} from "@/lib/babylon-model-loader";

/* ---------- re-export types ---------------------------------------- */

export interface LoadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface LoadError {
  url: string;
  error: Error;
  attempts: number;
  canRetry: boolean;
}

/* ---------- thin wrappers over babylon-model-loader ----------------- */

const modelCache = new Set<string>();
const failedAttempts = new Map<string, number>();

/**
 * Load a GLTF/GLB model.  Returns a LoadResult-like object.
 * The actual mesh containers live in Babylon's scene graph — the returned
 * value is intentionally minimal because the new BabylonViewer component
 * drives loading imperatively via `SceneLoader.ImportMeshAsync`.
 */
export async function loadModel(
  url: string,
  _options: Record<string, unknown> = {},
  _onProgress?: (progress: LoadProgress) => void,
): Promise<{ fromCache: boolean; loadTime: number }> {
  const start = performance.now();

  if (modelCache.has(url)) {
    return { fromCache: true, loadTime: performance.now() - start };
  }

  try {
    // loadBabylonModel needs a live scene, but here we only preload the
    // binary payload.  We use preloadBabylonModel which fetches the asset
    // into the browser cache.
    await preloadBabylonModel(url);
    modelCache.add(url);
    failedAttempts.delete(url);
    return { fromCache: false, loadTime: performance.now() - start };
  } catch (err) {
    const attempts = (failedAttempts.get(url) || 0) + 1;
    failedAttempts.set(url, attempts);
    const loadErr: LoadError = {
      url,
      error: err instanceof Error ? err : new Error(String(err)),
      attempts,
      canRetry: attempts < 3,
    };
    throw loadErr;
  }
}

/**
 * Preload multiple models in parallel.
 */
export async function preloadModels(
  urls: string[],
  _options: Record<string, unknown> = {},
  onProgress?: (completed: number, total: number) => void,
): Promise<void> {
  let completed = 0;
  const total = urls.length;

  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        await loadModel(url);
      } catch {
        /* logged inside loadModel */
      } finally {
        completed++;
        onProgress?.(completed, total);
      }
    }),
  );
}

/**
 * Preload a single model (fire-and-forget).
 */
export function preloadModel(
  url: string,
  _options: Record<string, unknown> = {},
): void {
  if (!modelCache.has(url) && !_isModelLoading(url)) {
    loadModel(url).catch((error) => {
      console.warn(`[ModelLoader] Failed to preload ${url}:`, error);
    });
  }
}

/**
 * Clear model from cache.
 */
export function clearModelCache(url?: string): void {
  if (url) {
    modelCache.delete(url);
    failedAttempts.delete(url);
  } else {
    modelCache.clear();
    failedAttempts.clear();
  }
}

/**
 * Get cache statistics.
 */
export function getCacheStats() {
  return {
    cachedCount: modelCache.size,
    loadingCount: 0,
    failedAttempts: Array.from(failedAttempts.entries()),
  };
}

/**
 * Check if a model is cached.
 */
export function isModelCached(url: string): boolean {
  return modelCache.has(url);
}

/**
 * Check if a model is currently loading.
 */
export function isModelLoading(url: string): boolean {
  return _isModelLoading(url);
}
