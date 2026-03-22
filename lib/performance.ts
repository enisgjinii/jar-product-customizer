/**
 * Performance Testing & Optimization Guide
 * Enterprise-level monitoring and optimization strategies
 */

// Performance Monitoring
export class PerformanceMonitor {
  private metrics: Map<string, number[]> = new Map();

  /**
   * Start measuring performance for a specific operation
   */
  start(label: string): () => void {
    const startTime = performance.now();
    return () => {
      const endTime = performance.now();
      const duration = endTime - startTime;

      if (!this.metrics.has(label)) {
        this.metrics.set(label, []);
      }

      this.metrics.get(label)!.push(duration);

      console.debug(`[Performance] ${label}: ${duration.toFixed(2)}ms`);
    };
  }

  /**
   * Get average time for an operation
   */
  getAverage(label: string): number {
    const times = this.metrics.get(label) || [];
    if (times.length === 0) return 0;
    return times.reduce((a, b) => a + b, 0) / times.length;
  }

  /**
   * Generate performance report
   */
  report(): Record<
    string,
    { average: number; min: number; max: number; count: number }
  > {
    const report: Record<string, any> = {};

    this.metrics.forEach((times, label) => {
      report[label] = {
        average: this.getAverage(label),
        min: Math.min(...times),
        max: Math.max(...times),
        count: times.length,
      };
    });

    return report;
  }
}

// Web Vitals Monitoring
export function setupWebVitals(): void {
  if (typeof window === "undefined") return;

  // Largest Contentful Paint
  if ("PerformanceObserver" in window) {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          console.debug("[Web Vitals] LCP:", entry.startTime);
        }
      });
      observer.observe({ type: "largest-contentful-paint", buffered: true });
    } catch (e) {
      // Observer not supported
    }
  }

  // First Input Delay
  if ("PerformanceObserver" in window) {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          console.debug("[Web Vitals] FID:", (entry as any).processingDuration);
        }
      });
      observer.observe({ type: "first-input", buffered: true });
    } catch (e) {
      // Observer not supported
    }
  }
}

// Memory Usage Monitoring
export function monitorMemoryUsage(): void {
  if (!("memory" in performance)) {
    console.warn("Memory monitoring not supported in this browser");
    return;
  }

  const memory = (performance as any).memory;
  console.debug("[Memory]", {
    usedJSHeapSize: `${(memory.usedJSHeapSize / 1048576).toFixed(2)} MB`,
    totalJSHeapSize: `${(memory.totalJSHeapSize / 1048576).toFixed(2)} MB`,
    jsHeapSizeLimit: `${(memory.jsHeapSizeLimit / 1048576).toFixed(2)} MB`,
    percentageUsed:
      ((memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100).toFixed(2) + "%",
  });
}

// Canvas Performance Test
export class CanvasPerformanceTest {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private frameCount = 0;
  private fps = 0;
  private lastTime = 0;

  constructor(canvasSelector: string) {
    this.canvas = document.querySelector(canvasSelector) as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
  }

  /**
   * Start FPS counter
   */
  startFPSCounter(): void {
    const update = (currentTime: number) => {
      if (this.lastTime === 0) {
        this.lastTime = currentTime;
      }

      const deltaTime = currentTime - this.lastTime;
      this.lastTime = currentTime;
      this.frameCount++;

      if (deltaTime >= 1000) {
        this.fps = this.frameCount;
        this.frameCount = 0;
        this.lastTime = currentTime;
      }

      requestAnimationFrame(update);
    };

    requestAnimationFrame(update);
  }

  /**
   * Get current FPS
   */
  getFPS(): number {
    return this.fps;
  }

  /**
   * Draw FPS counter on canvas
   */
  drawFPSCounter(): void {
    this.ctx.fillStyle = "#000000";
    this.ctx.font = "16px Arial";
    this.ctx.fillText(`FPS: ${this.fps}`, 10, 30);
  }
}

// Three.js Performance Optimization
export const THREE_OPTIMIZATION_TIPS = `
1. **Geometry Optimization**
   - Merge geometries when possible
   - Remove unused attributes
   - Use BufferGeometry instead of Geometry
   - Implement frustum culling

2. **Material Optimization**
   - Share materials between objects
   - Use lower precision textures (RGBA instead of RGB)
   - Implement LOD (Level of Detail)
   - Cache compiled materials

3. **Texture Optimization**
   - Use power-of-two dimensions (1024, 2048, 4096)
   - Compress textures (WebP format)
   - Implement texture atlasing
   - Use mipmapping

4. **Rendering Optimization**
   - Enable frustum culling
   - Use InstancedMesh for repeated objects
   - Implement viewport culling
   - Use requestAnimationFrame

5. **Memory Management**
   - Dispose of objects when done
   - Use object pooling for temporary objects
   - Monitor memory with Chrome DevTools
   - Implement garbage collection hints

6. **Lighting Optimization**
   - Limit number of lights (max 3-4)
   - Use baked lighting when possible
   - Implement shadow map optimization
   - Use lower shadow resolution

7. **Camera Optimization**
   - Optimize near and far clipping planes
   - Use appropriate FOV
   - Implement camera culling
   - Cache projection matrix
`;

// Bundle Size Analysis
export const BUNDLE_SIZE_TARGETS = {
  "3d-libraries": {
    "three.js": "500KB",
    "@react-three/fiber": "50KB",
    "@react-three/drei": "100KB",
  },
  "ui-components": {
    "radix-ui": "150KB",
    tailwindcss: "50KB",
  },
  utilities: {
    "all-other": "200KB",
  },
  total: "1.1MB (gzipped: ~300KB)",
};

// Performance Checklist
export const PERFORMANCE_CHECKLIST = `
PRE-PRODUCTION CHECKLIST:
- [ ] Bundle size < 300KB gzipped
- [ ] First paint < 2.5s
- [ ] Time to interactive < 3.5s
- [ ] FPS > 60 in viewport
- [ ] Model loading < 2s
- [ ] Export rendering < 5s
- [ ] Memory usage < 500MB
- [ ] No memory leaks detected
- [ ] Images optimized (WebP)
- [ ] CSS minified
- [ ] JavaScript minified and split
- [ ] Lazy loading implemented
- [ ] Cache headers configured
- [ ] CDN enabled for assets
- [ ] Service worker configured
`;

// Load Testing Scenarios
export const LOAD_TEST_SCENARIOS = [
  {
    name: "Light Load",
    description: "1-10 concurrent users",
    expectedResponse: "< 200ms",
  },
  {
    name: "Medium Load",
    description: "10-100 concurrent users",
    expectedResponse: "< 500ms",
  },
  {
    name: "High Load",
    description: "100-1000 concurrent users",
    expectedResponse: "< 1000ms",
  },
  {
    name: "Peak Load",
    description: "1000+ concurrent users",
    expectedResponse: "< 2000ms",
  },
];

// Performance Budget
export const PERFORMANCE_BUDGET = {
  JavaScript: {
    target: "150KB",
    critical: true,
  },
  CSS: {
    target: "50KB",
    critical: true,
  },
  Images: {
    target: "500KB",
    critical: false,
  },
  Fonts: {
    target: "100KB",
    critical: false,
  },
  Total: {
    target: "800KB",
    critical: true,
  },
};

// Network Performance Simulation
export async function simulateSlowNetwork(
  fn: () => Promise<any>,
): Promise<any> {
  const start = performance.now();

  // Simulate 3G speed (1.6 Mbps)
  const delay = Math.random() * 500 + 200;

  await new Promise((resolve) => setTimeout(resolve, delay));

  const result = await fn();

  const elapsed = performance.now() - start;
  console.debug(`[Network Simulation] Elapsed: ${elapsed.toFixed(2)}ms`);

  return result;
}

// CPU Profiling Helper
export function profileCPU(fn: () => void, label: string): void {
  console.profile(label);
  fn();
  console.profileEnd(label);
}

// Real-time FPS and frame time monitoring
export class RealTimePerformanceMonitor {
  private rafId: number | null = null;
  private lastTime = 0;
  private frames = 0;
  private fps = 0;
  private frameTime = 0;
  private callbacks: Array<(fps: number, frameTime: number) => void> = [];
  private running = false;

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.loop();
  }

  stop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.running = false;
  }

  private loop = (currentTime = performance.now()): void => {
    const deltaTime = currentTime - this.lastTime;
    this.frameTime = deltaTime;
    this.frames++;

    // Calculate FPS every second
    if (deltaTime >= 1000) {
      this.fps = Math.round((this.frames * 1000) / deltaTime);
      this.frames = 0;
      this.lastTime = currentTime;

      // Notify callbacks
      this.callbacks.forEach((callback) => callback(this.fps, this.frameTime));
    }

    if (this.running) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  onUpdate(callback: (fps: number, frameTime: number) => void): () => void {
    this.callbacks.push(callback);
    return () => {
      const index = this.callbacks.indexOf(callback);
      if (index > -1) {
        this.callbacks.splice(index, 1);
      }
    };
  }

  getFPS(): number {
    return this.fps;
  }

  getFrameTime(): number {
    return this.frameTime;
  }
}

// Enhanced memory monitoring with leak detection
export class MemoryMonitor {
  private measurements: Array<{ timestamp: number; usage: number }> = [];
  private intervalId: number | null = null;
  private leakThreshold = 10 * 1024 * 1024; // 10MB growth
  private monitoringInterval = 5000; // 5 seconds

  start(): void {
    if (this.intervalId) return;

    this.intervalId = window.setInterval(() => {
      this.takeMeasurement();
    }, this.monitoringInterval);

    this.takeMeasurement(); // Initial measurement
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private takeMeasurement(): void {
    if (!("memory" in performance)) return;

    const memory = (performance as any).memory;
    const usage = memory.usedJSHeapSize;
    const timestamp = Date.now();

    this.measurements.push({ timestamp, usage });

    // Keep only last 20 measurements (100 seconds of data)
    if (this.measurements.length > 20) {
      this.measurements.shift();
    }

    // Check for memory leaks
    this.checkForLeaks();
  }

  private checkForLeaks(): void {
    if (this.measurements.length < 5) return;

    const recent = this.measurements.slice(-5);
    const oldest = recent[0];
    const newest = recent[recent.length - 1];
    const growth = newest.usage - oldest.usage;
    const timeSpan = newest.timestamp - oldest.timestamp;

    if (growth > this.leakThreshold && timeSpan > 20000) {
      console.warn("[MemoryMonitor] Potential memory leak detected:", {
        growth: `${(growth / 1024 / 1024).toFixed(2)} MB`,
        timeSpan: `${(timeSpan / 1000).toFixed(1)} seconds`,
        currentUsage: `${(newest.usage / 1024 / 1024).toFixed(2)} MB`,
      });
    }
  }

  getCurrentUsage(): number {
    if (!("memory" in performance)) return 0;
    return (performance as any).memory.usedJSHeapSize;
  }

  getUsageHistory(): Array<{ timestamp: number; usage: number }> {
    return [...this.measurements];
  }

  getMemoryStats() {
    if (!("memory" in performance)) return null;

    const memory = (performance as any).memory;
    return {
      used: memory.usedJSHeapSize,
      total: memory.totalJSHeapSize,
      limit: memory.jsHeapSizeLimit,
      usagePercent: (memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100,
    };
  }
}

// Thermal state monitoring for mobile devices
export class ThermalStateMonitor {
  private callbacks: Array<(state: string) => void> = [];
  private currentState = "nominal";

  start(): void {
    if ("onthermalstatechange" in navigator) {
      (navigator as any).onthermalstatechange = (event: any) => {
        this.currentState = event.state;
        this.callbacks.forEach((callback) => callback(event.state));
      };
    }

    // Fallback: monitor CPU usage as a proxy
    this.monitorCPUUsage();
  }

  private monitorCPUUsage(): void {
    let lastIdle = 0;
    let highCPUCount = 0;

    const checkCPU = () => {
      const start = performance.now();
      setTimeout(() => {
        const end = performance.now();
        const actualDelay = end - start;
        const expectedDelay = 100;
        const cpuUsage = Math.max(
          0,
          (actualDelay - expectedDelay) / expectedDelay,
        );

        if (cpuUsage > 0.5) {
          highCPUCount++;
        } else {
          highCPUCount = Math.max(0, highCPUCount - 1);
        }

        // Estimate thermal state based on sustained high CPU
        let estimatedState = "nominal";
        if (highCPUCount > 10) estimatedState = "fair";
        if (highCPUCount > 20) estimatedState = "serious";
        if (highCPUCount > 30) estimatedState = "critical";

        if (estimatedState !== this.currentState) {
          this.currentState = estimatedState;
          this.callbacks.forEach((callback) => callback(estimatedState));
        }

        setTimeout(checkCPU, 1000);
      }, 100);
    };

    checkCPU();
  }

  onStateChange(callback: (state: string) => void): () => void {
    this.callbacks.push(callback);
    return () => {
      const index = this.callbacks.indexOf(callback);
      if (index > -1) {
        this.callbacks.splice(index, 1);
      }
    };
  }

  getCurrentState(): string {
    return this.currentState;
  }
}

// Integrated performance dashboard
export class PerformanceDashboard {
  private fpsMonitor = new RealTimePerformanceMonitor();
  private memoryMonitor = new MemoryMonitor();
  private thermalMonitor = new ThermalStateMonitor();
  private isRunning = false;

  start(): void {
    if (this.isRunning) return;

    this.fpsMonitor.start();
    this.memoryMonitor.start();
    this.thermalMonitor.start();
    this.isRunning = true;

    console.debug("[PerformanceDashboard] Monitoring started");
  }

  stop(): void {
    this.fpsMonitor.stop();
    this.memoryMonitor.stop();
    this.isRunning = false;

    console.debug("[PerformanceDashboard] Monitoring stopped");
  }

  getSnapshot() {
    return {
      fps: this.fpsMonitor.getFPS(),
      frameTime: this.fpsMonitor.getFrameTime(),
      memory: this.memoryMonitor.getMemoryStats(),
      thermal: this.thermalMonitor.getCurrentState(),
      timestamp: Date.now(),
    };
  }

  onPerformanceChange(callback: (snapshot: any) => void): () => void {
    const unsubscribeFPS = this.fpsMonitor.onUpdate(() => {
      callback(this.getSnapshot());
    });

    const unsubscribeThermal = this.thermalMonitor.onStateChange(() => {
      callback(this.getSnapshot());
    });

    return () => {
      unsubscribeFPS();
      unsubscribeThermal();
    };
  }
}

// Battery-aware performance optimization
export class BatteryAwarePerformance {
  private batteryInfo: any = null;
  private callbacks: Array<(level: number, charging: boolean) => void> = [];

  async init(): Promise<void> {
    if ("getBattery" in navigator) {
      try {
        this.batteryInfo = await (navigator as any).getBattery();
        this.setupBatteryListeners();
      } catch (error) {
        console.debug("[BatteryMonitor] Battery API not available");
      }
    }
  }

  private setupBatteryListeners(): void {
    if (!this.batteryInfo) return;

    this.batteryInfo.addEventListener("levelchange", () => {
      this.notifyCallbacks();
    });

    this.batteryInfo.addEventListener("chargingchange", () => {
      this.notifyCallbacks();
    });
  }

  private notifyCallbacks(): void {
    if (!this.batteryInfo) return;

    this.callbacks.forEach((callback) => {
      callback(this.batteryInfo.level, this.batteryInfo.charging);
    });
  }

  onBatteryChange(
    callback: (level: number, charging: boolean) => void,
  ): () => void {
    this.callbacks.push(callback);

    // Call immediately with current values
    if (this.batteryInfo) {
      callback(this.batteryInfo.level, this.batteryInfo.charging);
    }

    return () => {
      const index = this.callbacks.indexOf(callback);
      if (index > -1) {
        this.callbacks.splice(index, 1);
      }
    };
  }

  getBatteryLevel(): number | null {
    return this.batteryInfo?.level ?? null;
  }

  isCharging(): boolean | null {
    return this.batteryInfo?.charging ?? null;
  }

  shouldReducePerformance(): boolean {
    if (!this.batteryInfo) return false;
    return this.batteryInfo.level < 0.2 && !this.batteryInfo.charging;
  }
}

// Export all monitoring utilities
export const PerformanceTools = {
  monitor: new PerformanceMonitor(),
  setupWebVitals,
  monitorMemoryUsage,
  CanvasPerformanceTest,
  simulateSlowNetwork,
  profileCPU,
  RealTimePerformanceMonitor,
  MemoryMonitor,
  ThermalStateMonitor,
  PerformanceDashboard,
  BatteryAwarePerformance,
};

// Global performance dashboard instance
export const performanceDashboard = new PerformanceDashboard();

// Initialize battery monitoring
export const batteryMonitor = new BatteryAwarePerformance();
batteryMonitor.init();
