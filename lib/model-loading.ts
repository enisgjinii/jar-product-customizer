/**
 * Performance-aware model preload queue for the R3F migration.
 *
 * The queue only warms the network/browser cache. Actual scene creation still
 * happens inside the viewer through `useGLTF`.
 */
import {
  detectBrowser,
  detectDeviceCapabilities,
} from "@/lib/browser-detection";
import { preloadModelAsset } from "@/lib/model-preload-cache";

const modelLoadAttempts = new Map<string, number>();
const modelCache = new Map<string, { loadedAt: number }>();
const MAX_LOAD_RETRIES = 3;

interface LoadingStrategy {
  maxConcurrent: number;
  prioritizeVisible: boolean;
  useCompression: boolean;
  enableLOD: boolean;
  textureQuality: "low" | "medium" | "high";
}

const getLoadingStrategy = async (): Promise<LoadingStrategy> => {
  const browser = detectBrowser();
  const capabilities = await detectDeviceCapabilities();

  if (
    browser.isMobile ||
    capabilities.isLowMemory ||
    browser.connectionSpeed === "slow"
  ) {
    return {
      maxConcurrent: 1,
      prioritizeVisible: true,
      useCompression: true,
      enableLOD: true,
      textureQuality: "low",
    };
  }

  if (browser.isTablet || browser.connectionSpeed === "medium") {
    return {
      maxConcurrent: 2,
      prioritizeVisible: true,
      useCompression: true,
      enableLOD: true,
      textureQuality: "medium",
    };
  }

  return {
    maxConcurrent: 3,
    prioritizeVisible: false,
    useCompression: false,
    enableLOD: false,
    textureQuality: "high",
  };
};

class ModelLoadingQueue {
  private queue: Array<{
    url: string;
    priority: number;
    callback?: () => void;
  }> = [];

  private loading = new Set<string>();

  async add(url: string, priority = 0, callback?: () => void) {
    if (this.loading.has(url) || modelCache.has(url)) {
      callback?.();
      return;
    }

    this.queue.push({ url, priority, callback });
    this.queue.sort((left, right) => right.priority - left.priority);
    await this.processQueue();
  }

  private async processQueue() {
    const strategy = await getLoadingStrategy();

    while (
      this.queue.length > 0 &&
      this.loading.size < strategy.maxConcurrent
    ) {
      const next = this.queue.shift();
      if (!next) return;

      this.loading.add(next.url);
      void this.loadModel(next.url, next.callback);
    }
  }

  private async loadModel(url: string, callback?: () => void) {
    try {
      await preloadModelAsset(url);
      modelCache.set(url, { loadedAt: Date.now() });
      callback?.();
    } catch (error) {
      console.warn(`[ModelQueue] Failed to load: ${url}`, error);
    } finally {
      this.loading.delete(url);
      modelLoadAttempts.delete(url);
      await this.processQueue();
    }
  }

  clear() {
    this.queue.length = 0;
  }

  getQueueStatus() {
    return {
      queued: this.queue.length,
      loading: this.loading.size,
      cached: modelCache.size,
    };
  }
}

const queue = new ModelLoadingQueue();

export const preloadWithRetry = (url: string, priority = 0) => {
  const attempts = modelLoadAttempts.get(url) || 0;
  if (attempts >= MAX_LOAD_RETRIES) return;

  modelLoadAttempts.set(url, attempts + 1);
  void queue.add(url, priority);
};

export const preloadModels = async (urls: string[], priorities?: number[]) => {
  const strategy = await getLoadingStrategy();

  urls.forEach((url, index) => {
    preloadWithRetry(url, priorities?.[index] ?? 0);
  });

  console.debug(
    `[Preload] Queued ${urls.length} models with strategy:`,
    strategy,
  );
};

export const preloadCritical = (url: string) => {
  preloadWithRetry(url, 10);
};

export const preloadBackground = (url: string) => {
  preloadWithRetry(url, -10);
};

export const isModelCached = (url: string): boolean => modelCache.has(url);

export const getCachedModel = (url: string) => modelCache.get(url);

export const clearModelCache = () => {
  modelCache.clear();
  queue.clear();
};

export const getLoadingStatus = () => queue.getQueueStatus();

export const loadModelWithOptimization = async (url: string) => {
  if (modelCache.has(url)) {
    return modelCache.get(url);
  }

  await queue.add(url, 5);
  const cached = modelCache.get(url);
  if (!cached) {
    throw new Error(`Failed to preload model: ${url}`);
  }
  return cached;
};
