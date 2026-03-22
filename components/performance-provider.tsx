"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

import { adaptiveQuality } from "@/lib/adaptive-quality";
import { applyDeviceOptimizations } from "@/lib/browser-detection";
import { batteryMonitor, performanceDashboard } from "@/lib/performance";

interface PerformanceContextType {
  isOptimized: boolean;
  performanceMode: "auto" | "performance" | "balanced" | "quality";
  setPerformanceMode: (
    mode: "auto" | "performance" | "balanced" | "quality",
  ) => void;
}

const PerformanceContext = createContext<PerformanceContextType | undefined>(
  undefined,
);

export function usePerformance() {
  const context = useContext(PerformanceContext);
  if (context === undefined) {
    throw new Error("usePerformance must be used within a PerformanceProvider");
  }
  return context;
}

export function PerformanceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isOptimized, setIsOptimized] = useState(false);
  const [performanceMode, setPerformanceMode] = useState<
    "auto" | "performance" | "balanced" | "quality"
  >("auto");

  useEffect(() => {
    // Apply device-specific optimizations to the document body
    if (typeof document !== "undefined") {
      applyDeviceOptimizations(document.body);
      setIsOptimized(true);

      // Start performance monitoring
      performanceDashboard.start();

      // Set up adaptive quality monitoring
      const unsubscribe = performanceDashboard.onPerformanceChange(
        (snapshot) => {
          if (performanceMode === "auto") {
            adaptiveQuality.updatePerformanceMetrics({
              fps: snapshot.fps,
              frameTime: snapshot.frameTime,
              memoryUsage: snapshot.memory?.usagePercent || 0,
              thermalState: snapshot.thermal,
            });
          }
        },
      );

      // Battery-aware optimizations
      const unsubscribeBattery = batteryMonitor.onBatteryChange(
        (level, charging) => {
          if (performanceMode === "auto" && level < 0.2 && !charging) {
            // Switch to performance mode on low battery
            adaptiveQuality.forceQualityLevel("performance");
            console.debug(
              "[PerformanceProvider] Switched to performance mode due to low battery",
            );
          }
        },
      );

      return () => {
        performanceDashboard.stop();
        unsubscribe();
        unsubscribeBattery();
      };
    }
  }, [performanceMode]);

  const handlePerformanceModeChange = (
    mode: "auto" | "performance" | "balanced" | "quality",
  ) => {
    setPerformanceMode(mode);

    if (mode !== "auto") {
      adaptiveQuality.forceQualityLevel(mode);
    } else {
      adaptiveQuality.reset();
    }

    console.debug("[PerformanceProvider] Performance mode changed to:", mode);
  };

  const value = {
    isOptimized,
    performanceMode,
    setPerformanceMode: handlePerformanceModeChange,
  };

  return (
    <PerformanceContext.Provider value={value}>
      {children}
    </PerformanceContext.Provider>
  );
}
