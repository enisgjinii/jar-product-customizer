"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  type LoadError,
  type LoadProgress,
  clearModelCache,
  isModelCached,
  isModelLoading,
  loadModel,
  preloadModel,
} from "@/lib/model-loader";

export interface UseModelLoaderOptions {
  maxRetries?: number;
  retryDelay?: number;
  timeout?: number;
  useCache?: boolean;
  preload?: boolean;
}

export interface UseModelLoaderResult {
  isLoading: boolean;
  error: LoadError | null;
  progress: LoadProgress | null;
  retry: () => void;
  loadTime: number | null;
  fromCache: boolean;
}

/**
 * Custom hook for triggering model preload with retry logic and progress tracking.
 *
 * With Babylon.js, actual mesh loading happens imperatively inside the
 * BabylonViewer component via SceneLoader.ImportMeshAsync. This hook only
 * warms the browser fetch cache so the Viewer load is faster.
 */
export function useModelLoader(
  url: string,
  _options: UseModelLoaderOptions = {},
): UseModelLoaderResult {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<LoadError | null>(null);
  const [progress, setProgress] = useState<LoadProgress | null>(null);
  const [loadTime, setLoadTime] = useState<number | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    setIsLoading(true);
    setError(null);

    loadModel(url)
      .then((result) => {
        if (!mountedRef.current) return;
        setIsLoading(false);
        setFromCache(result.fromCache);
        setLoadTime(result.loadTime);
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        setIsLoading(false);
        setError(err as LoadError);
      });

    return () => {
      mountedRef.current = false;
    };
  }, [url, retryCount]);

  const retry = useCallback(() => {
    setRetryCount((c) => c + 1);
    setError(null);
    setIsLoading(true);
    clearModelCache(url);
  }, [url]);

  return {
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
