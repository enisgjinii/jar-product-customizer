# Performance & Responsiveness Guide

Your Jar 3D Customizer now includes comprehensive performance optimizations and responsive design improvements that automatically adapt to different devices and browsers.

## 🚀 What's New

### Automatic Device Detection & Optimization

Your app now automatically detects:

- **Device Type**: Mobile, tablet, or desktop with touch/hover capabilities
- **Performance Tier**: Ultra-low, low, mid, or high based on hardware
- **Browser Capabilities**: WebGL2, WebP/AVIF support, memory limits
- **Network Speed**: Slow 2G/3G to fast 4G+ connections
- **Battery Status**: Level and charging state for power-aware optimizations
- **Thermal State**: CPU temperature monitoring on supported devices

### Responsive Design Enhancements

#### Mobile Optimizations (≤767px)

- **GPU Acceleration**: Force hardware compositing for smooth scrolling
- **Touch Optimization**: 44px minimum touch targets, improved gesture handling
- **Viewport Fixes**: Proper handling of iOS safe areas and viewport units
- **Performance Mode**: Automatic quality reduction on low-end devices
- **Memory Management**: Reduced texture sizes and geometry detail

#### Tablet Optimizations (768px-1024px)

- **Balanced Performance**: Medium quality settings optimized for tablet GPUs
- **Touch + Hover**: Hybrid interaction patterns for convertible devices
- **Landscape Support**: Better experience in landscape orientation

#### Desktop Optimizations (≥1025px)

- **Maximum Quality**: Full-resolution textures and advanced effects
- **Hover Effects**: Rich interactions only enabled on hover-capable devices
- **Multi-threading**: Utilizes multiple CPU cores for better performance

## 🎯 Automatic Quality Adaptation

The system continuously monitors performance and adapts quality settings:

### Performance Metrics Monitored

- **FPS**: Target 60fps, minimum 30fps
- **Frame Time**: Sub-16ms for smooth animations
- **Memory Usage**: Prevents out-of-memory crashes
- **GPU Utilization**: Thermal throttling detection
- **Battery Level**: Power-saving mode activation

### Quality Parameters Adjusted

- **Render Scale**: 0.3x to 1.0x resolution scaling
- **Texture Quality**: Low/Medium/High/Ultra texture resolution
- **Shadow Quality**: Disabled/Low/Medium/High shadow resolution
- **Anti-aliasing**: On/Off based on performance budget
- **Post-processing**: Effects disabled on low-end devices
- **Particle Count**: 5-100 particles based on performance
- **Lighting**: 1-5 dynamic lights based on GPU capability

## 📱 Device-Specific Features

### iOS Devices

- **Safe Area Support**: Proper notch and home indicator handling
- **Metal Performance**: Optimized for iOS Metal rendering
- **Touch Interaction**: Native iOS gesture support
- **Battery Awareness**: Automatic low-power mode detection

### Android Devices

- **Fragment Detection**: Support for various screen densities
- **Chrome Optimizations**: Leverages Chrome's GPU acceleration
- **Memory Management**: Handles Android's memory constraints
- **Thermal Throttling**: CPU temperature monitoring

### Desktop Browsers

- **WebGL2 Support**: Advanced rendering features when available
- **High-DPI Displays**: Retina/4K display optimization
- **Keyboard Navigation**: Full keyboard accessibility
- **Multiple Monitor**: Proper handling of different DPI screens

## 🔧 How to Use

### Automatic Mode (Recommended)

```tsx
// The PerformanceProvider handles everything automatically
export default function App() {
  return (
    <PerformanceProvider>
      <YourApp />
    </PerformanceProvider>
  );
}
```

### Manual Performance Control

```tsx
import { usePerformance } from "@/components/performance-provider";

import { useAdaptiveQuality } from "@/lib/adaptive-quality";

function SettingsPanel() {
  const { performanceMode, setPerformanceMode } = usePerformance();
  const { settings, forceQualityLevel } = useAdaptiveQuality();

  return (
    <div>
      <button onClick={() => setPerformanceMode("performance")}>
        Performance Mode
      </button>
      <button onClick={() => setPerformanceMode("balanced")}>
        Balanced Mode
      </button>
      <button onClick={() => setPerformanceMode("quality")}>
        Quality Mode
      </button>
    </div>
  );
}
```

### Device Detection

```tsx
import { useDeviceDetection } from "@/lib/browser-detection";

function MyComponent() {
  const { browser, capabilities, isLoading } = useDeviceDetection();

  if (isLoading) return <div>Detecting device...</div>;

  return (
    <div>
      <p>
        Browser: {browser.name} {browser.version}
      </p>
      <p>
        Device:{" "}
        {browser.isMobile ? "Mobile" : browser.isTablet ? "Tablet" : "Desktop"}
      </p>
      <p>Touch: {capabilities.isTouchDevice ? "Yes" : "No"}</p>
      <p>Memory: {capabilities.memoryGB || "Unknown"} GB</p>
    </div>
  );
}
```

## 📊 Performance Monitoring

### Real-time Monitoring

```tsx
import { performanceDashboard } from "@/lib/performance";

// Start monitoring
performanceDashboard.start();

// Get performance snapshot
const snapshot = performanceDashboard.getSnapshot();
console.log("FPS:", snapshot.fps);
console.log("Memory:", snapshot.memory.usagePercent + "%");
console.log("Thermal:", snapshot.thermal);

// Listen for changes
const unsubscribe = performanceDashboard.onPerformanceChange((snapshot) => {
  if (snapshot.fps < 30) {
    console.warn("Performance degraded");
  }
});
```

### Memory Leak Detection

```tsx
import { MemoryMonitor } from "@/lib/performance";

const memoryMonitor = new MemoryMonitor();
memoryMonitor.start();

// Automatically warns about potential memory leaks
// Check current usage
const usage = memoryMonitor.getCurrentUsage();
console.log("Memory usage:", (usage / 1024 / 1024).toFixed(2) + " MB");
```

## 🎨 CSS Classes for Responsive Design

### Device-Specific Styling

```css
/* Automatically applied classes */
[data-browser="chrome"] {
  /* Chrome-specific styles */
}
[data-device-type="mobile"] {
  /* Mobile-only styles */
}
[data-performance-mode="low"] {
  /* Low-performance optimizations */
}
[data-memory-mode="low"] {
  /* Low-memory optimizations */
}

/* Manual responsive breakpoints */
@media (max-width: 767px) {
  /* Mobile */
}
@media (min-width: 768px) and (max-width: 1024px) {
  /* Tablet */
}
@media (min-width: 1025px) {
  /* Desktop */
}
```

### Performance-Aware Classes

```css
/* Reduce animations on low-end devices */
.reduce-motion *,
[data-device-tier="ultra-low"] *,
[data-device-tier="low"] * {
  animation-duration: 0.01ms !important;
  transition-duration: 0.01ms !important;
}

/* Touch-optimized controls */
.touch-optimized button {
  min-height: 44px;
  min-width: 44px;
}

/* Hover effects only on hover-capable devices */
.hover-enabled:hover {
  transform: translateY(-2px);
  transition: transform 0.2s ease;
}
```

## 🔍 Debugging & Development

### Performance Debug Panel

```tsx
import { useAdaptiveQuality } from "@/lib/adaptive-quality";

function DebugPanel() {
  const { settings, stats } = useAdaptiveQuality();

  return (
    <div className="debug-panel">
      <h3>Performance Stats</h3>
      <p>FPS: {stats?.averageFPS}</p>
      <p>Memory: {stats?.averageMemoryUsage}%</p>
      <p>Device Tier: {stats?.deviceTier}</p>

      <h3>Quality Settings</h3>
      <p>Render Scale: {settings.renderScale}</p>
      <p>Texture Quality: {settings.textureQuality}</p>
      <p>Shadows: {settings.shadowQuality}</p>
    </div>
  );
}
```

### Console Logging

Enable detailed logging:

```javascript
// In browser console or environment variable
localStorage.setItem("debug", "performance,device,quality");
```

## 📈 Performance Targets

### Mobile (< 768px)

- **Target FPS**: 30-60fps depending on device tier
- **Memory Usage**: < 50MB for ultra-low, < 100MB for others
- **Load Time**: First model < 3s, subsequent < 1s
- **Battery Impact**: Minimal on low battery

### Tablet (768px-1024px)

- **Target FPS**: 45-60fps
- **Memory Usage**: < 150MB
- **Load Time**: First model < 2s, subsequent < 0.5s
- **Quality**: Balanced performance and visuals

### Desktop (> 1024px)

- **Target FPS**: 60fps sustained
- **Memory Usage**: < 500MB
- **Load Time**: First model < 1s, subsequent < 0.3s
- **Quality**: Maximum available for hardware

## 🛠️ Customization

### Override Device Detection

```typescript
import { detectDeviceRenderProfile } from "@/lib/device-profile";

// Force specific device tier
const customProfile = {
  ...detectDeviceRenderProfile(),
  tier: "high", // Force high-end settings
};
```

### Custom Performance Thresholds

```typescript
import { adaptiveQuality } from "@/lib/adaptive-quality";

// Custom FPS targets
adaptiveQuality.targetFPS = 45; // Lower target for better battery life
adaptiveQuality.minAcceptableFPS = 25; // Lower minimum before quality reduction
```

## 🔄 Migration Guide

### From Previous Version

1. **Automatic**: Most optimizations are applied automatically via `PerformanceProvider`
2. **CSS Updates**: New responsive breakpoints and device-specific classes are available
3. **Performance**: Remove any manual device detection code - it's now handled automatically
4. **Quality**: Remove manual quality toggles - adaptive quality handles this automatically

### Best Practices

1. **Use semantic HTML**: Screen readers and accessibility tools work better
2. **Test on real devices**: Emulation doesn't capture real performance characteristics
3. **Monitor in production**: Use the performance monitoring tools to track real-world usage
4. **Progressive enhancement**: Start with basic functionality, enhance for capable devices

## 📚 API Reference

### Core Functions

- `detectBrowser()`: Browser and capability detection
- `detectDeviceCapabilities()`: Async device hardware detection
- `applyDeviceOptimizations()`: Apply optimizations to DOM element
- `adaptiveQuality`: Global quality management instance
- `performanceDashboard`: Global performance monitoring instance

### React Hooks

- `usePerformance()`: Performance provider context
- `useAdaptiveQuality()`: Quality settings and monitoring
- `useDeviceDetection()`: Browser and device information

### Performance Classes

- `RealTimePerformanceMonitor`: FPS and frame time tracking
- `MemoryMonitor`: Memory usage and leak detection
- `ThermalStateMonitor`: CPU temperature monitoring
- `BatteryAwarePerformance`: Battery level and charging state

---

Your app now automatically provides the best possible experience on every device, from low-end mobile phones to high-end desktop workstations. The system continuously adapts to ensure smooth performance while maximizing visual quality within each device's capabilities.
