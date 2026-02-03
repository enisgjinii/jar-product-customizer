/**
 * Advanced Model Loading System with Retry Logic and Caching
 * Provides faster model loading with progressive loading and error recovery
 */
import * as THREE from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Global cache for loaded models
const modelCache = new Map<string, GLTF>();
const loadingPromises = new Map<string, Promise<GLTF>>();
const failedAttempts = new Map<string, number>();

// Shared DRACO loader instance (singleton for performance)
let sharedDracoLoader: DRACOLoader | null = null;

function getDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath(
      "https://www.gstatic.com/draco/versioned/decoders/1.5.7/",
    );
    sharedDracoLoader.preload();
  }
  return sharedDracoLoader;
}

// Shared GLTF loader instance
let sharedGLTFLoader: GLTFLoader | null = null;

function getGLTFLoader(): GLTFLoader {
  if (!sharedGLTFLoader) {
    sharedGLTFLoader = new GLTFLoader();
    sharedGLTFLoader.setDRACOLoader(getDracoLoader());
  }
  return sharedGLTFLoader;
}

export interface LoadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface LoadResult {
  gltf: GLTF;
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
 * Load a GLTF/GLB model with retry logic and caching
 */
export async function loadModel(
  url: string,
  options: LoadOptions = {},
  onProgress?: (progress: LoadProgress) => void,
): Promise<LoadResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const startTime = performance.now();

  // Check cache first
  if (opts.useCache && modelCache.has(url)) {
    const cached = modelCache.get(url)!;
    return {
      gltf: cloneGLTF(cached),
      fromCache: true,
      loadTime: performance.now() - startTime,
    };
  }

  // Check if already loading
  if (loadingPromises.has(url)) {
    const gltf = await loadingPromises.get(url)!;
    return {
      gltf: cloneGLTF(gltf),
      fromCache: true,
      loadTime: performance.now() - startTime,
    };
  }

  // Create loading promise with retry logic
  const loadPromise = loadWithRetry(url, opts, onProgress);
  loadingPromises.set(url, loadPromise);

  try {
    const gltf = await loadPromise;

    // Cache the result
    if (opts.useCache) {
      modelCache.set(url, gltf);
    }

    // Clear from loading promises
    loadingPromises.delete(url);
    failedAttempts.delete(url);

    return {
      gltf: cloneGLTF(gltf),
      fromCache: false,
      loadTime: performance.now() - startTime,
    };
  } catch (error) {
    loadingPromises.delete(url);
    throw error;
  }
}

/**
 * Load model with retry logic
 */
async function loadWithRetry(
  url: string,
  options: Required<LoadOptions>,
  onProgress?: (progress: LoadProgress) => void,
): Promise<GLTF> {
  const loader = getGLTFLoader();
  let lastError: Error | null = null;
  let attempts = failedAttempts.get(url) || 0;

  for (let i = 0; i < options.maxRetries; i++) {
    attempts++;
    failedAttempts.set(url, attempts);

    try {
      const gltf = await loadWithTimeout(
        loader,
        url,
        options.timeout,
        onProgress,
      );
      return gltf;
    } catch (error) {
      lastError = error as Error;
      console.warn(
        `[ModelLoader] Attempt ${attempts} failed for ${url}:`,
        error,
      );

      // Don't wait on the last attempt
      if (i < options.maxRetries - 1) {
        // Exponential backoff
        const delay = options.retryDelay * Math.pow(2, i);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  const loadError: LoadError = {
    url,
    error: lastError || new Error("Unknown error"),
    attempts,
    canRetry: true,
  };

  throw loadError;
}

/**
 * Load model with timeout
 */
function loadWithTimeout(
  loader: GLTFLoader,
  url: string,
  timeout: number,
  onProgress?: (progress: LoadProgress) => void,
): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error(`Loading timeout after ${timeout}ms`));
    }, timeout);

    loader.load(
      url,
      (gltf: GLTF) => {
        clearTimeout(timeoutId);
        resolve(gltf);
      },
      (event: ProgressEvent) => {
        if (onProgress && event.lengthComputable) {
          onProgress({
            loaded: event.loaded,
            total: event.total,
            percentage: Math.round((event.loaded / event.total) * 100),
          });
        }
      },
      (err: unknown) => {
        clearTimeout(timeoutId);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

/**
 * Clone a GLTF result to avoid shared state issues
 */
function cloneGLTF(gltf: GLTF): GLTF {
  return {
    ...gltf,
    scene: gltf.scene.clone(true),
  };
}

/**
 * Preload multiple models in parallel
 */
export async function preloadModels(
  urls: string[],
  options: LoadOptions = {},
  onProgress?: (completed: number, total: number) => void,
): Promise<void> {
  let completed = 0;
  const total = urls.length;

  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        await loadModel(url, options);
        completed++;
        onProgress?.(completed, total);
      } catch (error) {
        completed++;
        onProgress?.(completed, total);
        console.warn(`[ModelLoader] Failed to preload ${url}:`, error);
      }
    }),
  );
}

/**
 * Preload a single model (fire and forget)
 */
export function preloadModel(url: string, options: LoadOptions = {}): void {
  // Only preload if not already cached or loading
  if (!modelCache.has(url) && !loadingPromises.has(url)) {
    loadModel(url, options).catch((error) => {
      console.warn(`[ModelLoader] Failed to preload ${url}:`, error);
    });
  }
}

/**
 * Clear model from cache
 */
export function clearModelCache(url?: string): void {
  if (url) {
    const gltf = modelCache.get(url);
    if (gltf) {
      disposeGLTF(gltf);
      modelCache.delete(url);
    }
    failedAttempts.delete(url);
  } else {
    modelCache.forEach((gltf) => disposeGLTF(gltf));
    modelCache.clear();
    failedAttempts.clear();
  }
}

/**
 * Dispose GLTF resources to free memory
 */
function disposeGLTF(gltf: GLTF): void {
  gltf.scene.traverse((object: THREE.Object3D) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((mat) => disposeMaterial(mat));
      } else if (mesh.material) {
        disposeMaterial(mesh.material);
      }
    }
  });
}

function disposeMaterial(material: THREE.Material): void {
  const mat = material as THREE.MeshStandardMaterial;
  mat.map?.dispose();
  mat.normalMap?.dispose();
  mat.roughnessMap?.dispose();
  mat.metalnessMap?.dispose();
  mat.aoMap?.dispose();
  mat.emissiveMap?.dispose();
  material.dispose();
}

/**
 * Get cache statistics
 */
export function getCacheStats(): {
  cachedCount: number;
  loadingCount: number;
  failedAttempts: [string, number][];
} {
  return {
    cachedCount: modelCache.size,
    loadingCount: loadingPromises.size,
    failedAttempts: Array.from(failedAttempts.entries()),
  };
}

/**
 * Check if a model is cached
 */
export function isModelCached(url: string): boolean {
  return modelCache.has(url);
}

/**
 * Check if a model is currently loading
 */
export function isModelLoading(url: string): boolean {
  return loadingPromises.has(url);
}
