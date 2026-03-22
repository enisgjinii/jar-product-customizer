/**
 * Enhanced browser and device detection utilities
 * Auto-detects device capabilities for optimal performance
 */

export interface BrowserInfo {
  name: string;
  version: string;
  isChrome: boolean;
  isSafari: boolean;
  isFirefox: boolean;
  isEdge: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  supportsWebGL2: boolean;
  supportsWebP: boolean;
  supportsAvif: boolean;
  isLowPowerMode: boolean;
  connectionSpeed: "slow" | "medium" | "fast" | "unknown";
}

export interface DeviceCapabilities {
  isTouchDevice: boolean;
  supportsHover: boolean;
  prefersTouchInteraction: boolean;
  isLowMemory: boolean;
  cpuCores: number;
  memoryGB: number | null;
  isLowPowerDevice: boolean;
  batteryLevel: number | null;
  isCharging: boolean | null;
  orientation: "portrait" | "landscape";
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
}

// Browser detection
export function detectBrowser(): BrowserInfo {
  if (typeof window === "undefined") {
    return {
      name: "unknown",
      version: "0",
      isChrome: false,
      isSafari: false,
      isFirefox: false,
      isEdge: false,
      isMobile: false,
      isTablet: false,
      isDesktop: false,
      supportsWebGL2: false,
      supportsWebP: false,
      supportsAvif: false,
      isLowPowerMode: false,
      connectionSpeed: "unknown",
    };
  }

  const userAgent = navigator.userAgent;
  const vendor = navigator.vendor || "";

  // Browser detection
  const isChrome = /Chrome/.test(userAgent) && /Google Inc/.test(vendor);
  const isSafari =
    /Safari/.test(userAgent) &&
    /Apple Computer/.test(vendor) &&
    !/Chrome/.test(userAgent);
  const isFirefox = /Firefox/.test(userAgent);
  const isEdge = /Edg/.test(userAgent);

  // Device type detection
  const isMobile =
    /Mobi|Android|iPhone|iPad/i.test(userAgent) ||
    (window.matchMedia("(max-width: 767px)").matches &&
      "ontouchstart" in window);
  const isTablet =
    /iPad|Tablet/i.test(userAgent) ||
    (window.matchMedia("(min-width: 768px) and (max-width: 1024px)").matches &&
      "ontouchstart" in window);
  const isDesktop = !isMobile && !isTablet;

  // Feature detection
  const canvas = document.createElement("canvas");
  const gl2 = canvas.getContext("webgl2");
  const supportsWebGL2 = !!gl2;

  // Format support detection
  const supportsWebP = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL("image/webp").indexOf("data:image/webp") === 0;
  })();

  const supportsAvif = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL("image/avif").indexOf("data:image/avif") === 0;
  })();

  // Power mode detection (heuristic)
  const isLowPowerMode =
    /CPU OS 9_[0-2]|CPU iPhone OS 9_[0-2]/.test(userAgent) || // Old iOS
    (navigator as any).webkitBatteryManager?.level < 0.2 || // Low battery
    window.matchMedia("(prefers-reduced-motion: reduce)").matches; // Accessibility preference

  // Connection speed
  const connection =
    (navigator as any).connection ||
    (navigator as any).mozConnection ||
    (navigator as any).webkitConnection;
  let connectionSpeed: "slow" | "medium" | "fast" | "unknown" = "unknown";

  if (connection) {
    const effectiveType = connection.effectiveType;
    if (effectiveType === "2g" || effectiveType === "slow-2g") {
      connectionSpeed = "slow";
    } else if (effectiveType === "3g") {
      connectionSpeed = "medium";
    } else if (effectiveType === "4g") {
      connectionSpeed = "fast";
    }
  }

  // Browser version extraction
  let version = "0";
  if (isChrome) {
    const match = userAgent.match(/Chrome\/(\d+)/);
    version = match ? match[1] : "0";
  } else if (isSafari) {
    const match = userAgent.match(/Version\/(\d+)/);
    version = match ? match[1] : "0";
  } else if (isFirefox) {
    const match = userAgent.match(/Firefox\/(\d+)/);
    version = match ? match[1] : "0";
  } else if (isEdge) {
    const match = userAgent.match(/Edg\/(\d+)/);
    version = match ? match[1] : "0";
  }

  const name = isChrome
    ? "chrome"
    : isSafari
      ? "safari"
      : isFirefox
        ? "firefox"
        : isEdge
          ? "edge"
          : "unknown";

  return {
    name,
    version,
    isChrome,
    isSafari,
    isFirefox,
    isEdge,
    isMobile,
    isTablet,
    isDesktop,
    supportsWebGL2,
    supportsWebP,
    supportsAvif,
    isLowPowerMode,
    connectionSpeed,
  };
}

// Device capabilities detection
export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  if (typeof window === "undefined") {
    return {
      isTouchDevice: false,
      supportsHover: false,
      prefersTouchInteraction: false,
      isLowMemory: false,
      cpuCores: 1,
      memoryGB: null,
      isLowPowerDevice: false,
      batteryLevel: null,
      isCharging: null,
      orientation: "portrait",
      viewportWidth: 1024,
      viewportHeight: 768,
      devicePixelRatio: 1,
    };
  }

  const nav = navigator as any;

  // Touch detection
  const isTouchDevice =
    "ontouchstart" in window || navigator.maxTouchPoints > 0;
  const supportsHover = window.matchMedia("(hover: hover)").matches;
  const prefersTouchInteraction = isTouchDevice && !supportsHover;

  // Memory and CPU
  const memoryGB = nav.deviceMemory || null;
  const cpuCores = nav.hardwareConcurrency || 1;
  const isLowMemory = memoryGB ? memoryGB <= 2 : cpuCores <= 2;
  const isLowPowerDevice = isLowMemory || cpuCores <= 2;

  // Battery status
  let batteryLevel: number | null = null;
  let isCharging: boolean | null = null;

  try {
    if ("getBattery" in navigator) {
      const battery = await (navigator as any).getBattery();
      batteryLevel = battery.level;
      isCharging = battery.charging;
    }
  } catch {
    // Battery API not supported or blocked
  }

  // Orientation and viewport
  const orientation = window.matchMedia("(orientation: landscape)").matches
    ? "landscape"
    : "portrait";
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const devicePixelRatio = window.devicePixelRatio || 1;

  return {
    isTouchDevice,
    supportsHover,
    prefersTouchInteraction,
    isLowMemory,
    cpuCores,
    memoryGB,
    isLowPowerDevice,
    batteryLevel,
    isCharging,
    orientation,
    viewportWidth,
    viewportHeight,
    devicePixelRatio,
  };
}

// Auto-apply optimal settings based on detection
export function applyDeviceOptimizations(element: HTMLElement) {
  const browser = detectBrowser();

  // Add browser-specific classes
  element.setAttribute("data-browser", browser.name);
  element.setAttribute(
    "data-device-type",
    browser.isMobile ? "mobile" : browser.isTablet ? "tablet" : "desktop",
  );

  // Apply performance optimizations
  if (browser.isLowPowerMode || browser.connectionSpeed === "slow") {
    element.setAttribute("data-performance-mode", "low");
    element.classList.add("reduce-motion");
  }

  // Apply touch optimizations
  detectDeviceCapabilities().then((capabilities) => {
    if (capabilities.prefersTouchInteraction) {
      element.classList.add("touch-optimized");
    }

    if (capabilities.isLowMemory) {
      element.setAttribute("data-memory-mode", "low");
    }

    element.setAttribute("data-orientation", capabilities.orientation);
  });
}

// Export utility for React components
export function useDeviceDetection() {
  const [capabilities, setCapabilities] =
    React.useState<DeviceCapabilities | null>(null);
  const [isLoading, setIsLoading] = React.useState(
    typeof window !== "undefined",
  );
  const browser = React.useMemo(() => detectBrowser(), []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    detectDeviceCapabilities().then((caps) => {
      setCapabilities(caps);
      setIsLoading(false);
    });
  }, []);

  return { browser, capabilities, isLoading };
}

// React import for the hook
declare const React: typeof import("react");
