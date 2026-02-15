"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { DeviceRenderProfile } from "@/types/customizer";

import { detectDeviceRenderProfile } from "@/lib/device-profile";

export function useDeviceProfile() {
  const initialRenderProfileRef = useRef<DeviceRenderProfile>(
    detectDeviceRenderProfile(),
  );
  const [deviceTier] = useState(() => initialRenderProfileRef.current.tier);
  const [modelPreloadCount, setModelPreloadCount] = useState(
    () => initialRenderProfileRef.current.preloadCount,
  );
  const [enableBvh, setEnableBvh] = useState(
    () => initialRenderProfileRef.current.enableBvh,
  );
  const [enableShadows, setEnableShadows] = useState(
    () => initialRenderProfileRef.current.enableShadows,
  );
  const [renderDpr, setRenderDpr] = useState(
    () => initialRenderProfileRef.current.mainDpr,
  );
  const [minRenderDpr, setMinRenderDpr] = useState(
    () => initialRenderProfileRef.current.minMainDpr,
  );
  const [maxRenderDpr, setMaxRenderDpr] = useState(
    () => initialRenderProfileRef.current.maxMainDpr,
  );
  const [previewDpr, setPreviewDpr] = useState(
    () => initialRenderProfileRef.current.previewDpr,
  );
  const [mainAntialias, setMainAntialias] = useState(
    () => initialRenderProfileRef.current.mainAntialias,
  );
  const [mainPrecision, setMainPrecision] = useState<"highp" | "mediump">(
    () => initialRenderProfileRef.current.mainPrecision,
  );
  const [useReducedEffects, setUseReducedEffects] = useState(
    () => initialRenderProfileRef.current.preferReducedEffects,
  );

  const pipPreviewDpr = useMemo(
    () => Math.min(1.2, Math.max(previewDpr, 0.55)),
    [previewDpr],
  );

  const TEXTURE_SIZE = useMemo(
    () => initialRenderProfileRef.current.textureSize,
    [],
  );

  useEffect(() => {
    const profile = detectDeviceRenderProfile();
    console.info(
      `[Device] Tier: ${profile.tier} | DPR: ${profile.mainDpr} | Texture: ${profile.textureSize} | Shadows: ${profile.enableShadows}`,
    );
    setModelPreloadCount(profile.preloadCount);
    setEnableBvh(profile.enableBvh);
    setEnableShadows(profile.enableShadows);
    setRenderDpr(profile.mainDpr);
    setMinRenderDpr(profile.minMainDpr);
    setMaxRenderDpr(profile.maxMainDpr);
    setPreviewDpr(profile.previewDpr);
    setMainAntialias(profile.mainAntialias);
    setMainPrecision(profile.mainPrecision);
    setUseReducedEffects(profile.preferReducedEffects);
  }, []);

  const mainViewerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const getMainViewerCanvas = useCallback((): HTMLCanvasElement | null => {
    const current = mainViewerCanvasRef.current;
    if (current && current.isConnected) return current;

    const tagged = document.querySelector('canvas[data-viewer-role="main"]');
    if (tagged instanceof HTMLCanvasElement) {
      mainViewerCanvasRef.current = tagged;
      return tagged;
    }

    const fallback = document.querySelector("canvas");
    return fallback instanceof HTMLCanvasElement ? fallback : null;
  }, []);

  const scheduleIdleTask = useCallback((task: () => void, timeout = 1200) => {
    const win = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout?: number },
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(task, { timeout });
      return () => win.cancelIdleCallback?.(id);
    }

    const id = window.setTimeout(task, 0);
    return () => window.clearTimeout(id);
  }, []);

  return {
    deviceTier,
    modelPreloadCount,
    enableBvh,
    enableShadows,
    renderDpr,
    setRenderDpr,
    minRenderDpr,
    maxRenderDpr,
    previewDpr,
    mainAntialias,
    mainPrecision,
    useReducedEffects,
    pipPreviewDpr,
    TEXTURE_SIZE,
    getMainViewerCanvas,
    scheduleIdleTask,
  };
}
