import type { DeviceRenderProfile, DeviceTier } from "@/types/customizer";

export const DEFAULT_DEVICE_RENDER_PROFILE: DeviceRenderProfile = {
  tier: "mid",
  mainDpr: 1.1,
  minMainDpr: 0.95,
  maxMainDpr: 1.5,
  previewDpr: 1,
  preloadCount: 2,
  enableBvh: false,
  mainAntialias: true,
  mainPrecision: "highp",
  preferReducedEffects: false,
  textureSize: 2048,
  maxTextureSize: 4096,
  enableShadows: false,
  maxAnisotropy: 8,
  geometryDetail: "medium",
  maxLights: 4,
  disableEnvironmentMap: false,
  simplifyGeometry: false,
  disableDamping: false,
};

/** Detect GPU tier via WebGL renderer info (runs once). */
const detectGpuTier = (): {
  renderer: string;
  vendor: string;
  tier: number;
} => {
  try {
    const c = document.createElement("canvas");
    const gl =
      (c.getContext("webgl2") as WebGL2RenderingContext | null) ??
      (c.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return { renderer: "unknown", vendor: "unknown", tier: 0 };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = ext
      ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)?.toString() ?? "")
      : "";
    const vendor = ext
      ? (gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)?.toString() ?? "")
      : "";
    const rl = renderer.toLowerCase();
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 4096;

    const isLowGpu =
      /mali-[gt]4|mali-400|adreno 3[0-2]|adreno 200|powervr sgx|sgx5|intel hd [2-4]|vivante|videocore/.test(
        rl,
      );
    const isHighGpu =
      /apple gpu|apple m[1-9]|adreno 7[0-9]|adreno 6[3-9]|mali-g[7-9]|nvidia|geforce|radeon rx|radeon pro|intel iris|intel arc/.test(
        rl,
      );

    const loseExt = gl.getExtension("WEBGL_lose_context");
    loseExt?.loseContext();

    if (isLowGpu || maxTex < 4096) return { renderer, vendor, tier: 0 };
    if (isHighGpu) return { renderer, vendor, tier: 2 };
    return { renderer, vendor, tier: 1 };
  } catch {
    return { renderer: "unknown", vendor: "unknown", tier: 1 };
  }
};

export const detectDeviceRenderProfile = (): DeviceRenderProfile => {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return DEFAULT_DEVICE_RENDER_PROFILE;
  }

  try {
    const nav = navigator as any;
    const deviceMemory =
      typeof nav?.deviceMemory === "number" ? nav.deviceMemory : undefined;
    const hardwareConcurrency =
      typeof nav?.hardwareConcurrency === "number"
        ? nav.hardwareConcurrency
        : undefined;
    const saveData = Boolean(nav?.connection?.saveData);

    // Enhanced device detection with touch support and orientation
    const isMobile =
      window.matchMedia("(max-width: 767px)").matches ||
      ("ontouchstart" in window &&
        window.matchMedia("(max-width: 1024px)").matches) ||
      /Mobi|Android/i.test(navigator.userAgent);

    const isTablet =
      window.matchMedia("(min-width: 768px) and (max-width: 1024px)").matches ||
      ("ontouchstart" in window && !isMobile && window.innerWidth <= 1024);

    const isTouchDevice =
      "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const isLandscape = window.matchMedia("(orientation: landscape)").matches;
    const dpr = window.devicePixelRatio || 1;
    const userAgent = navigator.userAgent.toLowerCase();

    const androidVersionMatch = userAgent.match(/android\s(\d+)/);
    const iosVersionMatch = userAgent.match(/os (\d+)_/);
    const androidMajor = androidVersionMatch
      ? Number.parseInt(androidVersionMatch[1], 10)
      : null;
    const iosMajor = iosVersionMatch
      ? Number.parseInt(iosVersionMatch[1], 10)
      : null;
    const isLegacyMobileOs =
      (typeof androidMajor === "number" &&
        androidMajor > 0 &&
        androidMajor < 10) ||
      (typeof iosMajor === "number" && iosMajor > 0 && iosMajor < 15);
    const isModernMobileOs =
      (typeof androidMajor === "number" && androidMajor >= 13) ||
      (typeof iosMajor === "number" && iosMajor >= 16);

    const connection = nav?.connection;
    const effectiveType = connection?.effectiveType ?? "4g";
    const isSlow = effectiveType === "2g" || effectiveType === "slow-2g";
    const isMediumConnection = effectiveType === "3g";

    const gpu = detectGpuTier();

    let score = 5;

    // Device type scoring with touch and orientation awareness
    if (isMobile) score -= 1;
    if (isTablet) score -= 0.5;
    if (isTouchDevice && !isMobile && !isTablet) score += 0.5; // Touch desktop
    if (isLandscape && isMobile) score += 0.25; // Better mobile experience in landscape

    // Memory scoring
    if (typeof deviceMemory === "number") {
      if (deviceMemory <= 1) score -= 4;
      else if (deviceMemory <= 2) score -= 3;
      else if (deviceMemory <= 4) score -= 1;
      else if (deviceMemory >= 8) score += 1;
      else if (deviceMemory >= 16) score += 2;
    }

    // CPU scoring
    if (typeof hardwareConcurrency === "number") {
      if (hardwareConcurrency <= 2) score -= 2;
      else if (hardwareConcurrency <= 4) score -= 1;
      else if (hardwareConcurrency >= 8) score += 1;
      else if (hardwareConcurrency >= 16) score += 2;
    }

    // OS version scoring
    if (isLegacyMobileOs) score -= 2;
    if (isModernMobileOs) score += 1;

    // GPU tier scoring
    score += gpu.tier - 1;

    // Network and data saver scoring
    if (saveData || isSlow) score -= 2;
    if (isMediumConnection) score -= 1;

    // High DPR penalty on low-end devices
    if (dpr > 2 && (isMobile || (deviceMemory && deviceMemory <= 4)))
      score -= 1;

    // Battery level consideration
    try {
      const nav = navigator as any;
      if (nav.getBattery) {
        nav
          .getBattery()
          .then((battery: any) => {
            if (battery.level < 0.2) score -= 1; // Low battery
            if (!battery.charging) score -= 0.5; // Not charging
          })
          .catch(() => {});
      }
    } catch {}

    let tier: DeviceTier;
    if (score <= 1) tier = "ultra-low";
    else if (score <= 3) tier = "low";
    else if (score <= 6) tier = "mid";
    else tier = "high";

    switch (tier) {
      case "ultra-low":
        return {
          tier,
          mainDpr: Math.min(0.5, dpr),
          minMainDpr: 0.4,
          maxMainDpr: 0.65,
          previewDpr: 0.4,
          preloadCount: 0,
          enableBvh: false,
          mainAntialias: false,
          mainPrecision: "mediump",
          preferReducedEffects: true,
          textureSize: 512,
          maxTextureSize: 1024,
          enableShadows: false,
          maxAnisotropy: 1,
          geometryDetail: "low",
          maxLights: 2,
          disableEnvironmentMap: true,
          simplifyGeometry: true,
          disableDamping: true,
        };
      case "low":
        return {
          tier,
          mainDpr: Math.min(0.65, dpr),
          minMainDpr: 0.6,
          maxMainDpr: 0.8,
          previewDpr: 0.5,
          preloadCount: 1,
          enableBvh: false,
          mainAntialias: false,
          mainPrecision: "highp",
          preferReducedEffects: true,
          textureSize: isMobile ? 768 : 1024,
          maxTextureSize: isMobile ? 1024 : 1536,
          enableShadows: false,
          maxAnisotropy: 2,
          geometryDetail: "medium",
          maxLights: 3,
          disableEnvironmentMap: true,
          simplifyGeometry: true,
          disableDamping: true,
        };
      case "mid":
        return {
          tier,
          mainDpr: Math.min(0.9, dpr),
          minMainDpr: 0.85,
          maxMainDpr: 1.15,
          previewDpr: 0.75,
          preloadCount: 2,
          enableBvh: false,
          mainAntialias: true,
          mainPrecision: "highp",
          preferReducedEffects: false,
          textureSize: isMobile ? 1024 : 1536,
          maxTextureSize: isMobile ? 1536 : 3072,
          enableShadows: !isMobile,
          maxAnisotropy: 8,
          geometryDetail: "medium",
          maxLights: 4,
          disableEnvironmentMap: false,
          simplifyGeometry: false,
          disableDamping: false,
        };
      case "high":
        return {
          tier,
          mainDpr: Math.min(isMobile ? 0.95 : 1.0, dpr),
          minMainDpr: isMobile ? 0.9 : 1.0,
          maxMainDpr: 1.35,
          previewDpr: isMobile ? 0.75 : 0.85,
          preloadCount: 3,
          enableBvh: true,
          mainAntialias: true,
          mainPrecision: "highp",
          preferReducedEffects: false,
          textureSize: isMobile ? 1280 : 2048,
          maxTextureSize: 3072,
          enableShadows: true,
          maxAnisotropy: 8,
          geometryDetail: "high",
          maxLights: 5,
          disableEnvironmentMap: false,
          simplifyGeometry: false,
          disableDamping: false,
        };
    }
  } catch {
    return DEFAULT_DEVICE_RENDER_PROFILE;
  }
};

// Module-level cached device profile (computed once, shared across all components)
export const cachedDeviceProfile: DeviceRenderProfile =
  typeof window !== "undefined"
    ? detectDeviceRenderProfile()
    : DEFAULT_DEVICE_RENDER_PROFILE;
