import { useGLTF } from "@react-three/drei";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

// Shared DRACO loader instance - reuse across all models for better performance
export const sharedDracoLoader = new DRACOLoader();
sharedDracoLoader.setDecoderPath("/draco/");
if (typeof window !== "undefined") {
  sharedDracoLoader.preload();
}

// Model loading state tracking for retry functionality
const modelLoadAttempts = new Map<string, number>();
const MAX_LOAD_RETRIES = 3;

/** Preload a GLB model with shared DRACO loader, with retry logic on failure. */
export const preloadWithRetry = (url: string) => {
  const attempts = modelLoadAttempts.get(url) || 0;
  if (attempts < MAX_LOAD_RETRIES) {
    try {
      (useGLTF.preload as any)(url, true, true, (loader: any) => {
        loader.setDRACOLoader(sharedDracoLoader);
      });
      modelLoadAttempts.delete(url);
    } catch (e) {
      modelLoadAttempts.set(url, attempts + 1);
      console.warn(`[Preload] Failed attempt ${attempts + 1} for ${url}`);
    }
  }
};
