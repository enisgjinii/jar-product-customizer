/**
 * Model preloading utilities for Babylon.js.
 *
 * Babylon's SceneLoader handles Draco internally when @babylonjs/loaders is
 * imported, so we don't need a shared DRACOLoader or useGLTF.
 */
import { preloadBabylonModel } from "@/lib/babylon-model-loader";

// Model loading state tracking for retry functionality
const modelLoadAttempts = new Map<string, number>();
const MAX_LOAD_RETRIES = 3;

/**
 * Preload a GLB model via the Babylon model loader with retry logic.
 * Fire-and-forget — errors are logged, not thrown.
 */
export const preloadWithRetry = (url: string) => {
  const attempts = modelLoadAttempts.get(url) || 0;
  if (attempts < MAX_LOAD_RETRIES) {
    preloadBabylonModel(url)
      .then(() => {
        modelLoadAttempts.delete(url);
      })
      .catch(() => {
        modelLoadAttempts.set(url, attempts + 1);
        console.warn(`[Preload] Failed attempt ${attempts + 1} for ${url}`);
      });
  }
};
