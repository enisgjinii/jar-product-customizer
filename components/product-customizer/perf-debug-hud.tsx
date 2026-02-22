"use client";

import type { PerfDebugStats } from "@/hooks/use-product-customizer-perf-debug";

interface PerfDebugHudProps {
  visible: boolean;
  perfStats: PerfDebugStats;
  debugClientInfo: string;
  deviceTier: string;
  renderDpr: number;
}

export function PerfDebugHud({
  visible,
  perfStats,
  debugClientInfo,
  deviceTier,
  renderDpr,
}: PerfDebugHudProps) {
  if (!visible) return null;

  return (
    <div className="pointer-events-none absolute top-3 left-3 z-[70] max-w-[min(92vw,360px)] rounded-lg border border-black/15 bg-black/80 p-3 text-[11px] leading-tight text-white backdrop-blur-sm">
      <div className="mb-1 font-semibold">
        Performance Debug (Shift + D to toggle)
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono">
        <span>UI FPS</span>
        <span>{perfStats.uiFps ?? "-"}</span>
        <span>Engine FPS</span>
        <span>{perfStats.engineFps ?? "-"}</span>
        <span>Device Tier</span>
        <span>{deviceTier}</span>
        <span>Target DPR</span>
        <span>{renderDpr.toFixed(2)}</span>
        <span>Live DPR</span>
        <span>{perfStats.liveRenderDpr ?? "-"}</span>
        <span>Canvas CSS</span>
        <span>
          {perfStats.cssWidth ?? "-"}x{perfStats.cssHeight ?? "-"}
        </span>
        <span>Canvas Buffer</span>
        <span>
          {perfStats.bufferWidth ?? "-"}x{perfStats.bufferHeight ?? "-"}
        </span>
        <span>Meshes</span>
        <span>
          {perfStats.visibleMeshes ?? "-"} / {perfStats.meshes ?? "-"}
        </span>
        <span>Materials</span>
        <span>{perfStats.materials ?? "-"}</span>
        <span>Textures</span>
        <span>{perfStats.textures ?? "-"}</span>
        <span>Heap MB</span>
        <span>
          {perfStats.heapUsedMb ?? "-"} / {perfStats.heapLimitMb ?? "-"}
        </span>
        <span>CPU Threads</span>
        <span>{perfStats.hardwareConcurrency ?? "-"}</span>
        <span>RAM (GB)</span>
        <span>{perfStats.deviceMemoryGb ?? "-"}</span>
        <span>Network</span>
        <span>{perfStats.networkType ?? "-"}</span>
      </div>
      <div className="mt-2 text-[10px] break-all text-white/70">
        {debugClientInfo}
      </div>
    </div>
  );
}
