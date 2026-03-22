/**
 * Adaptive quality system that automatically adjusts rendering settings
 * based on device capabilities and performance monitoring
 */
import type { DeviceRenderProfile, DeviceTier } from "@/types/customizer";

import { detectBrowser, detectDeviceCapabilities } from "./browser-detection";
import { detectDeviceRenderProfile } from "./device-profile";

export interface QualitySettings {
  renderScale: number;
  textureQuality: "low" | "medium" | "high" | "ultra";
  shadowQuality: "disabled" | "low" | "medium" | "high";
  antialiasing: boolean;
  postProcessing: boolean;
  animationQuality: "reduced" | "normal" | "high";
  particleCount: number;
  maxLights: number;
  enableReflections: boolean;
  enableEnvironmentMap: boolean;
  geometryLOD: "low" | "medium" | "high";
}

export interface PerformanceMetrics {
  fps: number;
  frameTime: number;
  memoryUsage: number;
  gpuUtilization?: number;
  thermalState?: "nominal" | "fair" | "serious" | "critical";
}

class AdaptiveQualityManager {
  private currentSettings: QualitySettings;
  private baseProfile: DeviceRenderProfile;
  private performanceHistory: PerformanceMetrics[] = [];
  private lastAdjustment = 0;
  private adjustmentCooldown = 5000; // 5 seconds
  private targetFPS = 60;
  private minAcceptableFPS = 30;

  constructor() {
    this.baseProfile = detectDeviceRenderProfile();
    this.currentSettings = this.getInitialQualitySettings();
  }

  private getInitialQualitySettings(): QualitySettings {
    const tier = this.baseProfile.tier;

    switch (tier) {
      case "ultra-low":
        return {
          renderScale: 0.5,
          textureQuality: "low",
          shadowQuality: "disabled",
          antialiasing: false,
          postProcessing: false,
          animationQuality: "reduced",
          particleCount: 10,
          maxLights: 1,
          enableReflections: false,
          enableEnvironmentMap: false,
          geometryLOD: "low",
        };

      case "low":
        return {
          renderScale: 0.7,
          textureQuality: "low",
          shadowQuality: "disabled",
          antialiasing: false,
          postProcessing: false,
          animationQuality: "reduced",
          particleCount: 25,
          maxLights: 2,
          enableReflections: false,
          enableEnvironmentMap: false,
          geometryLOD: "medium",
        };

      case "mid":
        return {
          renderScale: 0.85,
          textureQuality: "medium",
          shadowQuality: "low",
          antialiasing: true,
          postProcessing: false,
          animationQuality: "normal",
          particleCount: 50,
          maxLights: 3,
          enableReflections: false,
          enableEnvironmentMap: true,
          geometryLOD: "medium",
        };

      case "high":
        return {
          renderScale: 1.0,
          textureQuality: "high",
          shadowQuality: "medium",
          antialiasing: true,
          postProcessing: true,
          animationQuality: "high",
          particleCount: 100,
          maxLights: 5,
          enableReflections: true,
          enableEnvironmentMap: true,
          geometryLOD: "high",
        };

      default:
        return this.getInitialQualitySettings.call({
          baseProfile: { tier: "mid" },
        } as any);
    }
  }

  /**
   * Update performance metrics and potentially adjust quality
   */
  updatePerformanceMetrics(metrics: PerformanceMetrics): boolean {
    this.performanceHistory.push(metrics);

    // Keep only last 30 frames of history
    if (this.performanceHistory.length > 30) {
      this.performanceHistory.shift();
    }

    // Check if adjustment is needed and cooldown has passed
    const now = Date.now();
    if (now - this.lastAdjustment < this.adjustmentCooldown) {
      return false;
    }

    const shouldAdjust = this.shouldAdjustQuality(metrics);
    if (shouldAdjust) {
      this.adjustQuality(metrics);
      this.lastAdjustment = now;
      return true;
    }

    return false;
  }

  private shouldAdjustQuality(current: PerformanceMetrics): boolean {
    // Need at least 10 samples to make decisions
    if (this.performanceHistory.length < 10) return false;

    const recent = this.performanceHistory.slice(-10);
    const avgFPS = recent.reduce((sum, m) => sum + m.fps, 0) / recent.length;

    // Performance is too low
    if (avgFPS < this.minAcceptableFPS) return true;

    // Performance is good, maybe we can increase quality
    if (avgFPS > this.targetFPS * 1.2) return true;

    // Memory pressure
    if (current.memoryUsage > 0.8) return true;

    // Thermal throttling
    if (
      current.thermalState === "serious" ||
      current.thermalState === "critical"
    )
      return true;

    return false;
  }

  private adjustQuality(metrics: PerformanceMetrics): void {
    const recent = this.performanceHistory.slice(-10);
    const avgFPS = recent.reduce((sum, m) => sum + m.fps, 0) / recent.length;

    console.debug("[AdaptiveQuality] Adjusting quality - Current FPS:", avgFPS);

    if (avgFPS < this.minAcceptableFPS || metrics.thermalState === "critical") {
      // Reduce quality aggressively
      this.reduceQuality(true);
    } else if (avgFPS < this.targetFPS * 0.8 || metrics.memoryUsage > 0.8) {
      // Reduce quality moderately
      this.reduceQuality(false);
    } else if (avgFPS > this.targetFPS * 1.2 && metrics.memoryUsage < 0.6) {
      // Increase quality
      this.increaseQuality();
    }

    console.debug("[AdaptiveQuality] New settings:", this.currentSettings);
  }

  private reduceQuality(aggressive = false): void {
    const settings = this.currentSettings;

    if (aggressive) {
      // Aggressive reduction
      settings.renderScale = Math.max(0.3, settings.renderScale - 0.2);
      settings.shadowQuality = "disabled";
      settings.postProcessing = false;
      settings.antialiasing = false;
      settings.particleCount = Math.max(
        5,
        Math.floor(settings.particleCount * 0.5),
      );
      settings.textureQuality = "low";
      settings.enableReflections = false;
      settings.animationQuality = "reduced";
    } else {
      // Moderate reduction
      settings.renderScale = Math.max(0.5, settings.renderScale - 0.1);

      if (settings.shadowQuality === "high") settings.shadowQuality = "medium";
      else if (settings.shadowQuality === "medium")
        settings.shadowQuality = "low";
      else if (settings.shadowQuality === "low")
        settings.shadowQuality = "disabled";

      if (settings.textureQuality === "ultra") settings.textureQuality = "high";
      else if (settings.textureQuality === "high")
        settings.textureQuality = "medium";
      else if (settings.textureQuality === "medium")
        settings.textureQuality = "low";

      settings.particleCount = Math.max(
        10,
        Math.floor(settings.particleCount * 0.8),
      );

      if (settings.maxLights > 1) settings.maxLights--;
    }
  }

  private increaseQuality(): void {
    const settings = this.currentSettings;
    const maxSettings = this.getMaxQualityForDevice();

    // Only increase if we haven't reached the device maximum
    if (settings.renderScale < maxSettings.renderScale) {
      settings.renderScale = Math.min(
        maxSettings.renderScale,
        settings.renderScale + 0.1,
      );
    }

    if (
      settings.textureQuality === "low" &&
      maxSettings.textureQuality !== "low"
    ) {
      settings.textureQuality = "medium";
    } else if (
      settings.textureQuality === "medium" &&
      maxSettings.textureQuality === "high"
    ) {
      settings.textureQuality = "high";
    }

    if (
      settings.shadowQuality === "disabled" &&
      maxSettings.shadowQuality !== "disabled"
    ) {
      settings.shadowQuality = "low";
    } else if (
      settings.shadowQuality === "low" &&
      maxSettings.shadowQuality === "medium"
    ) {
      settings.shadowQuality = "medium";
    }

    if (settings.particleCount < maxSettings.particleCount) {
      settings.particleCount = Math.min(
        maxSettings.particleCount,
        Math.floor(settings.particleCount * 1.2),
      );
    }

    if (settings.maxLights < maxSettings.maxLights) {
      settings.maxLights++;
    }

    if (!settings.antialiasing && maxSettings.antialiasing) {
      settings.antialiasing = true;
    }
  }

  private getMaxQualityForDevice(): QualitySettings {
    // Return the initial settings as the maximum for this device
    const profile = detectDeviceRenderProfile();
    const temp = this.baseProfile;
    this.baseProfile = profile;
    const max = this.getInitialQualitySettings();
    this.baseProfile = temp;
    return max;
  }

  /**
   * Force quality adjustment based on user preference or situation
   */
  forceQualityLevel(level: "performance" | "balanced" | "quality"): void {
    switch (level) {
      case "performance":
        this.currentSettings = {
          renderScale: 0.6,
          textureQuality: "low",
          shadowQuality: "disabled",
          antialiasing: false,
          postProcessing: false,
          animationQuality: "reduced",
          particleCount: 20,
          maxLights: 2,
          enableReflections: false,
          enableEnvironmentMap: false,
          geometryLOD: "low",
        };
        break;

      case "balanced":
        this.currentSettings = {
          renderScale: 0.8,
          textureQuality: "medium",
          shadowQuality: "low",
          antialiasing: true,
          postProcessing: false,
          animationQuality: "normal",
          particleCount: 50,
          maxLights: 3,
          enableReflections: false,
          enableEnvironmentMap: true,
          geometryLOD: "medium",
        };
        break;

      case "quality":
        this.currentSettings = this.getMaxQualityForDevice();
        break;
    }

    console.debug(
      "[AdaptiveQuality] Forced quality level:",
      level,
      this.currentSettings,
    );
  }

  /**
   * Get current quality settings
   */
  getCurrentSettings(): QualitySettings {
    return { ...this.currentSettings };
  }

  /**
   * Reset to initial settings
   */
  reset(): void {
    this.currentSettings = this.getInitialQualitySettings();
    this.performanceHistory = [];
    this.lastAdjustment = 0;
  }

  /**
   * Get performance statistics
   */
  getPerformanceStats() {
    if (this.performanceHistory.length === 0) {
      return null;
    }

    const recent = this.performanceHistory.slice(-30);
    const avgFPS = recent.reduce((sum, m) => sum + m.fps, 0) / recent.length;
    const avgFrameTime =
      recent.reduce((sum, m) => sum + m.frameTime, 0) / recent.length;
    const avgMemory =
      recent.reduce((sum, m) => sum + m.memoryUsage, 0) / recent.length;

    return {
      averageFPS: avgFPS,
      averageFrameTime: avgFrameTime,
      averageMemoryUsage: avgMemory,
      sampleCount: recent.length,
      deviceTier: this.baseProfile.tier,
    };
  }
}

// Singleton instance
export const adaptiveQuality = new AdaptiveQualityManager();

/**
 * React hook for using adaptive quality
 */
export function useAdaptiveQuality() {
  const [settings, setSettings] = React.useState(
    adaptiveQuality.getCurrentSettings(),
  );
  const [stats, setStats] = React.useState(
    adaptiveQuality.getPerformanceStats(),
  );

  const updateMetrics = React.useCallback((metrics: PerformanceMetrics) => {
    const adjusted = adaptiveQuality.updatePerformanceMetrics(metrics);
    if (adjusted) {
      setSettings(adaptiveQuality.getCurrentSettings());
    }
    setStats(adaptiveQuality.getPerformanceStats());
  }, []);

  const forceQualityLevel = React.useCallback(
    (level: "performance" | "balanced" | "quality") => {
      adaptiveQuality.forceQualityLevel(level);
      setSettings(adaptiveQuality.getCurrentSettings());
    },
    [],
  );

  const reset = React.useCallback(() => {
    adaptiveQuality.reset();
    setSettings(adaptiveQuality.getCurrentSettings());
    setStats(null);
  }, []);

  return {
    settings,
    stats,
    updateMetrics,
    forceQualityLevel,
    reset,
  };
}

// React import for the hook
declare const React: typeof import("react");
