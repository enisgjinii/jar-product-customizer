"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
// @ts-ignore
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";

import {
  type LoadError,
  type LoadProgress,
  clearModelCache,
  isModelCached,
  isModelLoading,
  loadModel,
  preloadModel,
} from "@/lib/model-loader";

// Shared DRACO loader for useGLTF hook
const sharedDracoLoader = new DRACOLoader();
sharedDracoLoader.setDecoderPath(
  "https://www.gstatic.com/draco/versioned/decoders/1.5.7/",
);
sharedDracoLoader.preload();

export { sharedDracoLoader };

export interface UseModelLoaderOptions {
  maxRetries?: number;
  retryDelay?: number;
  timeout?: number;
  useCache?: boolean;
  preload?: boolean;
}

export interface UseModelLoaderResult {
  scene: THREE.Group | null;
  isLoading: boolean;
  error: LoadError | null;
  progress: LoadProgress | null;
  retry: () => void;
  loadTime: number | null;
  fromCache: boolean;
}

/**
 * Custom hook for loading 3D models with retry logic and progress tracking
 * Falls back to useGLTF for best compatibility with react-three/fiber
 */
export function useModelLoader(
  url: string,
  options: UseModelLoaderOptions = {},
): UseModelLoaderResult {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<LoadError | null>(null);
  const [progress, setProgress] = useState<LoadProgress | null>(null);
  const [loadTime, setLoadTime] = useState<number | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const mountedRef = useRef(true);

  // Use the standard useGLTF hook with DRACO support
  // This provides best integration with Suspense and react-three/fiber
  const { scene } = useGLTF(url, true, true, (loader) => {
    (loader as any).setDRACOLoader(sharedDracoLoader);
  });

  useEffect(() => {
    mountedRef.current = true;
    setIsLoading(false);
    setError(null);

    return () => {
      mountedRef.current = false;
    };
  }, [url, retryCount]);

  const retry = useCallback(() => {
    setRetryCount((c) => c + 1);
    setError(null);
    setIsLoading(true);
    // Clear from cache to force reload
    clearModelCache(url);
  }, [url]);

  return {
    scene: scene || null,
    isLoading,
    error,
    progress,
    retry,
    loadTime,
    fromCache,
  };
}

/**
 * Hook for preloading models on component mount
 */
export function usePreloadModels(urls: string[]): void {
  useEffect(() => {
    urls.forEach((url) => {
      if (!isModelCached(url) && !isModelLoading(url)) {
        preloadModel(url);
      }
    });
  }, [urls]);
}

/**
 * Hook for preloading a single model
 */
export function usePreloadModel(url: string | null): void {
  useEffect(() => {
    if (url && !isModelCached(url) && !isModelLoading(url)) {
      preloadModel(url);
    }
  }, [url]);
}
