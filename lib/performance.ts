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

// Export all monitoring utilities
export const PerformanceTools = {
  monitor: new PerformanceMonitor(),
  setupWebVitals,
  monitorMemoryUsage,
  CanvasPerformanceTest,
  simulateSlowNetwork,
  profileCPU,
};
