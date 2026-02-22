"use client";

import { type RefObject, useEffect, useState } from "react";

import type { BabylonViewerHandle } from "@/components/three/babylon-viewer";

export interface PerfDebugStats {
  uiFps: number | null;
  engineFps: number | null;
  liveRenderDpr: number | null;
  cssWidth: number | null;
  cssHeight: number | null;
  bufferWidth: number | null;
  bufferHeight: number | null;
  meshes: number | null;
  visibleMeshes: number | null;
  materials: number | null;
  textures: number | null;
  heapUsedMb: number | null;
  heapLimitMb: number | null;
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  networkType: string | null;
  timestamp: number;
}

interface SearchParamsLike {
  get(name: string): string | null;
}

interface UseProductCustomizerPerfDebugOptions {
  searchParams?: SearchParamsLike | null;
  mainViewerRef: RefObject<BabylonViewerHandle | null>;
  getMainViewerCanvas: () => HTMLCanvasElement | null | undefined;
}

const INITIAL_PERF_STATS: PerfDebugStats = {
  uiFps: null,
  engineFps: null,
  liveRenderDpr: null,
  cssWidth: null,
  cssHeight: null,
  bufferWidth: null,
  bufferHeight: null,
  meshes: null,
  visibleMeshes: null,
  materials: null,
  textures: null,
  heapUsedMb: null,
  heapLimitMb: null,
  hardwareConcurrency: null,
  deviceMemoryGb: null,
  networkType: null,
  timestamp: Date.now(),
};

export function useProductCustomizerPerfDebug({
  searchParams,
  mainViewerRef,
  getMainViewerCanvas,
}: UseProductCustomizerPerfDebugOptions) {
  const [showPerfHud, setShowPerfHud] = useState(false);
  const [debugClientInfo, setDebugClientInfo] = useState("Unavailable");
  const [perfStats, setPerfStats] =
    useState<PerfDebugStats>(INITIAL_PERF_STATS);

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const platform = navigator.platform || "unknown-platform";
    const ua = navigator.userAgent || "unknown-user-agent";
    setDebugClientInfo(`${platform} | ${ua}`);
  }, []);

  useEffect(() => {
    const query = searchParams?.get("debugPerf");
    const fromQuery = query === "1" || query?.toLowerCase() === "true";
    const fromStorage =
      typeof window !== "undefined" &&
      window.localStorage.getItem("debugPerfHud") === "1";
    const enabled = fromQuery || fromStorage;
    setShowPerfHud(enabled);
    if (fromQuery && typeof window !== "undefined") {
      window.localStorage.setItem("debugPerfHud", "1");
    }
  }, [searchParams]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.key.toLowerCase() !== "d") return;
      event.preventDefault();
      setShowPerfHud((prev) => {
        const next = !prev;
        window.localStorage.setItem("debugPerfHud", next ? "1" : "0");
        return next;
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!showPerfHud || typeof window === "undefined") return;

    let rafId = 0;
    let frameCount = 0;
    let lastFpsAt = performance.now();

    const updateUiFps = (now: number) => {
      frameCount++;
      const elapsed = now - lastFpsAt;
      if (elapsed >= 500) {
        const nextUiFps = Number(((frameCount * 1000) / elapsed).toFixed(1));
        setPerfStats((prev) => ({
          ...prev,
          uiFps: nextUiFps,
          timestamp: Date.now(),
        }));
        frameCount = 0;
        lastFpsAt = now;
      }
      rafId = requestAnimationFrame(updateUiFps);
    };

    const sample = () => {
      const viewer = mainViewerRef.current;
      const canvas = viewer?.getCanvas() ?? getMainViewerCanvas();
      const engine = viewer?.getEngine();
      const scene = viewer?.getScene();
      const perf = performance as Performance & {
        memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
      };
      const nav = navigator as Navigator & {
        deviceMemory?: number;
        connection?: { effectiveType?: string };
      };

      const heapUsedMb = perf.memory
        ? Number((perf.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1))
        : null;
      const heapLimitMb = perf.memory
        ? Number((perf.memory.jsHeapSizeLimit / (1024 * 1024)).toFixed(1))
        : null;
      const visibleMeshes = scene
        ? scene.meshes.reduce(
            (count, mesh) => (mesh.isVisible ? count + 1 : count),
            0,
          )
        : null;

      setPerfStats((prev) => ({
        ...prev,
        engineFps: engine ? Number(engine.getFps().toFixed(1)) : null,
        liveRenderDpr: engine
          ? Number((1 / engine.getHardwareScalingLevel()).toFixed(2))
          : null,
        cssWidth: canvas ? Math.round(canvas.clientWidth) : null,
        cssHeight: canvas ? Math.round(canvas.clientHeight) : null,
        bufferWidth: canvas ? canvas.width : null,
        bufferHeight: canvas ? canvas.height : null,
        meshes: scene?.meshes.length ?? null,
        visibleMeshes,
        materials: scene?.materials.length ?? null,
        textures: scene?.textures.length ?? null,
        heapUsedMb,
        heapLimitMb,
        hardwareConcurrency: navigator.hardwareConcurrency ?? null,
        deviceMemoryGb:
          typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
        networkType: nav.connection?.effectiveType ?? null,
        timestamp: Date.now(),
      }));
    };

    rafId = requestAnimationFrame(updateUiFps);
    sample();
    const intervalId = window.setInterval(sample, 1000);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(intervalId);
    };
  }, [getMainViewerCanvas, mainViewerRef, showPerfHud]);

  return {
    debugClientInfo,
    perfStats,
    setShowPerfHud,
    showPerfHud,
  };
}
