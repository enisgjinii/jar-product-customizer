/**
 * Shared model preload helpers for the R3F viewer.
 *
 * These utilities warm the browser cache ahead of `useGLTF` so the viewer can
 * resolve model URLs more quickly without being coupled to a specific renderer.
 */
import {
  getModelAssetCacheStats,
  isModelAssetLoading,
  preloadModelAsset,
} from "@/lib/model-preload-cache";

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

const modelCache = new Set<string>();
const failedAttempts = new Map<string, number>();

export async function loadModel(
  url: string,
  _options: Record<string, unknown> = {},
  _onProgress?: (progress: LoadProgress) => void,
): Promise<{ fromCache: boolean; loadTime: number }> {
  const startTime = performance.now();

  if (modelCache.has(url)) {
    return { fromCache: true, loadTime: performance.now() - startTime };
  }

  try {
    await preloadModelAsset(url);
    modelCache.add(url);
    failedAttempts.delete(url);
    return { fromCache: false, loadTime: performance.now() - startTime };
  } catch (error) {
    const attempts = (failedAttempts.get(url) || 0) + 1;
    failedAttempts.set(url, attempts);
    throw {
      url,
      error: error instanceof Error ? error : new Error(String(error)),
      attempts,
      canRetry: attempts < 3,
    } satisfies LoadError;
  }
}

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
      } finally {
        completed += 1;
        onProgress?.(completed, total);
      }
    }),
  );
}

export function preloadModel(
  url: string,
  _options: Record<string, unknown> = {},
): void {
  if (!modelCache.has(url) && !isModelAssetLoading(url)) {
    void loadModel(url).catch((error) => {
      console.warn(`[ModelLoader] Failed to preload ${url}:`, error);
    });
  }
}

export function clearModelCache(url?: string): void {
  if (url) {
    modelCache.delete(url);
    failedAttempts.delete(url);
    return;
  }

  modelCache.clear();
  failedAttempts.clear();
}

export function getCacheStats() {
  return {
    cachedCount: modelCache.size,
    loadingCount: getModelAssetCacheStats().loadingCount,
    failedAttempts: Array.from(failedAttempts.entries()),
  };
}

export function isModelCached(url: string): boolean {
  return modelCache.has(url);
}

export function isModelLoading(url: string): boolean {
  return isModelAssetLoading(url);
}
