/**
 * Compatibility model preload utilities retained during the Babylon -> R3F
 * migration. The public surface stays intact, but the implementation now just
 * warms the browser cache for GLB/GLTF assets instead of loading into Babylon.
 */

const loadingPromises = new Map<string, Promise<void>>();
const failedAttempts = new Map<string, number>();

export interface LoadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface LoadResult {
  meshes: [];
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

async function fetchWithRetry(
  url: string,
  options: Required<LoadOptions>,
  onProgress?: (progress: LoadProgress) => void,
) {
  let lastError: Error | null = null;
  let attempts = failedAttempts.get(url) || 0;

  for (let index = 0; index < options.maxRetries; index += 1) {
    attempts += 1;
    failedAttempts.set(url, attempts);

    try {
      const response = await fetch(url, {
        cache: options.useCache ? "force-cache" : "no-store",
        credentials: "omit",
        signal: AbortSignal.timeout(options.timeout),
      });

      if (!response.ok) {
        throw new Error(`Failed to preload model (${response.status})`);
      }

      const total = Number(response.headers.get("content-length") ?? 0);
      onProgress?.({
        loaded: total,
        total,
        percentage: total > 0 ? 100 : 0,
      });
      return;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (index < options.maxRetries - 1) {
        const delay = options.retryDelay * Math.pow(2, index);
        await new Promise((resolve) => window.setTimeout(resolve, delay));
      }
    }
  }

  throw {
    url,
    error: lastError ?? new Error("Unknown model preload failure"),
    attempts,
    canRetry: true,
  } satisfies LoadError;
}

export async function loadModelAsset(
  _scene: unknown,
  url: string,
  options: LoadOptions = {},
  onProgress?: (progress: LoadProgress) => void,
): Promise<LoadResult> {
  const merged = { ...DEFAULT_OPTIONS, ...options };
  const startTime = performance.now();

  const existing = loadingPromises.get(url);
  if (existing) {
    await existing;
    return {
      meshes: [],
      fromCache: true,
      loadTime: performance.now() - startTime,
    };
  }

  const promise = fetchWithRetry(url, merged, onProgress);
  loadingPromises.set(url, promise);

  try {
    await promise;
    failedAttempts.delete(url);
    return {
      meshes: [],
      fromCache: false,
      loadTime: performance.now() - startTime,
    };
  } finally {
    loadingPromises.delete(url);
  }
}

export function preloadModelAsset(url: string): Promise<void> {
  const existing = loadingPromises.get(url);
  if (existing) return existing;

  const promise = fetchWithRetry(url, DEFAULT_OPTIONS);
  loadingPromises.set(url, promise);

  return promise.finally(() => {
    loadingPromises.delete(url);
  });
}

export function isModelAssetLoading(url: string): boolean {
  return loadingPromises.has(url);
}

export function getModelAssetCacheStats() {
  return {
    loadingCount: loadingPromises.size,
    failedAttempts: Array.from(failedAttempts.entries()),
  };
}
