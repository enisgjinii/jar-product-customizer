"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseModelLoadingStateOptions {
  modelUrl: string;
  isModelVisible?: (() => boolean) | null;
  timeoutMs?: number;
  pollIntervalMs?: number;
}

export function useModelLoadingState({
  modelUrl,
  isModelVisible,
  timeoutMs = 10000,
  pollIntervalMs = 400,
}: UseModelLoadingStateOptions) {
  const [isModelLoading, setIsModelLoading] = useState(false);
  const modelLoadTimeoutRef = useRef<number | null>(null);

  const clearModelLoadingState = useCallback(() => {
    setIsModelLoading(false);
    if (modelLoadTimeoutRef.current !== null) {
      window.clearTimeout(modelLoadTimeoutRef.current);
      modelLoadTimeoutRef.current = null;
    }
  }, []);

  const markModelReady = useCallback(() => {
    clearModelLoadingState();
  }, [clearModelLoadingState]);

  useEffect(() => {
    if (!isModelLoading || !isModelVisible) return;

    const intervalId = window.setInterval(() => {
      if (isModelVisible()) {
        clearModelLoadingState();
      }
    }, pollIntervalMs);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [clearModelLoadingState, isModelLoading, isModelVisible, pollIntervalMs]);

  useEffect(() => {
    if (!modelUrl) {
      clearModelLoadingState();
      return;
    }

    setIsModelLoading(true);
    if (modelLoadTimeoutRef.current !== null) {
      window.clearTimeout(modelLoadTimeoutRef.current);
    }
    modelLoadTimeoutRef.current = window.setTimeout(() => {
      clearModelLoadingState();
    }, timeoutMs);

    return () => {
      if (modelLoadTimeoutRef.current !== null) {
        window.clearTimeout(modelLoadTimeoutRef.current);
        modelLoadTimeoutRef.current = null;
      }
    };
  }, [clearModelLoadingState, modelUrl, timeoutMs]);

  return {
    isModelLoading,
    clearModelLoadingState,
    markModelReady,
  };
}
