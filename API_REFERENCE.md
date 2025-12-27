# API Reference - Enterprise 3D Product Customizer

## Table of Contents

1. [Server Actions](#server-actions)
2. [3D Utilities](#3d-utilities)
3. [Export System](#export-system)
4. [Currency & Localization](#currency--localization)
5. [Shopify Integration](#shopify-integration)
6. [Types & Interfaces](#types--interfaces)

---

## Server Actions

### Cart Actions

#### `addToCart(item: CartItem): Promise<CartResponse>`

Adds a customized product to the Shopify cart with all customization data.

**Parameters:**
```typescript
interface CartItem {
  productId: string          // Product ID
  variantId: string          // Product variant ID
  quantity: number           // Quantity to add
  title: string              // Product title
  customization: CustomizationData
  modelCategory: string      // Model category name
  modelName: string          // Model file name
  basePrice: number          // Base price before customization
  currency: string           // Currency code (USD, EUR, etc)
}
```

**Returns:**
```typescript
interface CartResponse {
  success: boolean
  message?: string
  cartData?: {
    itemId: string
    variantId: string
    quantity: number
    originalPrice: number
    finalPrice: number
    customizationSurcharge: number
    attributes: Array<{
      key: string
      value: string
    }>
  }
  error?: string
  details?: string
}
```

**Example:**
```typescript
import { addToCart } from "@/app/actions/cart"

const response = await addToCart({
  productId: "gid://shopify/Product/123",
  variantId: "gid://shopify/ProductVariant/456",
  quantity: 1,
  title: "Custom DRAM Bottle",
  customization: {
    color: "#FF0000",
    material: "metallic",
    roughness: 0.3,
    metalness: 0.95,
    decals: [
      {
        type: "text",
        content: "My Custom Text",
        position: [0, 0, 0.5],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: "#FFFFFF",
        font: "Arial"
      }
    ]
  },
  modelCategory: "6 DRAM GLB",
  modelName: "model1.glb",
  basePrice: 299.99,
  currency: "USD"
})

if (response.success) {
  console.log("Product added!", response.cartData)
}
```

---

## 3D Utilities

### Model Utilities

#### `normalizeModel(object: THREE.Object3D): { scale: number; center: THREE.Vector3 }`

Normalizes a 3D model to standard size and centers it at the origin.

**Example:**
```typescript
import { normalizeModel } from "@/lib/3d-utils"
import { useGLTF } from "@react-three/drei"

function MyModel({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  const { scale, center } = normalizeModel(scene)
  
  return <primitive object={scene} scale={scale} />
}
```

#### `applyColorToMesh(mesh: THREE.Mesh, color: string): void`

Applies a color to a mesh with proper material handling.

**Example:**
```typescript
import { applyColorToMesh } from "@/lib/3d-utils"

applyColorToMesh(myMesh, "#FF0000")
```

#### `applyMaterialProperties(mesh: THREE.Mesh, properties: MaterialProperties): void`

Applies material properties to a mesh.

**Parameters:**
```typescript
interface MaterialProperties {
  roughness?: number        // 0-1
  metalness?: number        // 0-1
  envMapIntensity?: number  // 0-1
}
```

**Example:**
```typescript
import { applyMaterialProperties } from "@/lib/3d-utils"

applyMaterialProperties(myMesh, {
  roughness: 0.5,
  metalness: 0.8,
  envMapIntensity: 0.9
})
```

#### `extractMeshes(object: THREE.Object3D): MeshInfo[]`

Extracts all meshes from a 3D scene.

**Returns:**
```typescript
interface MeshInfo {
  mesh: THREE.Mesh
  id: string
  name: string
  geometry: THREE.BufferGeometry
}
```

#### `calculateBoundingSphere(mesh: THREE.Mesh): THREE.Sphere`

Calculates the bounding sphere of a mesh for camera framing.

---

## Export System

### Image Export

#### `exportHighResolutionImage(canvas: HTMLCanvasElement, options?: ExportOptions): Promise<Blob>`

Exports a high-resolution image from the canvas.

**Parameters:**
```typescript
interface ExportOptions {
  width?: number              // Default: 4096
  height?: number             // Default: 4096
  pixelRatio?: number         // Default: 1
  transparent?: boolean       // Default: true
  quality?: number            // Default: 0.95 (0-1)
  format?: "png" | "jpeg" | "webp"  // Default: "png"
}
```

**Example:**
```typescript
import { exportHighResolutionImage, downloadBlob } from "@/lib/export-system"

const blob = await exportHighResolutionImage(canvasRef.current, {
  width: 4096,
  height: 4096,
  format: "png"
})

downloadBlob(blob, "my-custom-product.png")
```

### Video Export

#### `capture360Video(canvas: HTMLCanvasElement, duration?: number, fps?: number): Promise<Blob>`

Captures a 360-degree rotation video from the canvas.

**Parameters:**
- `canvas`: HTMLCanvasElement - The canvas to capture
- `duration`: number - Duration in milliseconds (default: 6000)
- `fps`: number - Frames per second (default: 30)

**Example:**
```typescript
import { capture360Video, downloadBlob } from "@/lib/export-system"

const blob = await capture360Video(canvasRef.current, 6000, 30)
downloadBlob(blob, "product-rotation.webm")
```

### Multi-Angle Rendering

#### `renderMultiAnglePreview(scene: THREE.Scene, camera: THREE.Camera, renderer: THREE.WebGLRenderer, angles?: number): Promise<Blob[]>`

Renders multiple angles of the product.

**Example:**
```typescript
import { renderMultiAnglePreview } from "@/lib/export-system"

const angleImages = await renderMultiAnglePreview(scene, camera, renderer, 8)
// angleImages is an array of 8 Blob objects
```

### File Utilities

#### `downloadBlob(blob: Blob, filename: string): void`

Downloads a blob as a file.

**Example:**
```typescript
import { downloadBlob } from "@/lib/export-system"

downloadBlob(blob, "export.png")
```

#### `uploadExportToCloud(blob: Blob, filename: string, uploadEndpoint: string): Promise<string>`

Uploads an export to cloud storage.

**Example:**
```typescript
import { uploadExportToCloud } from "@/lib/export-system"

const url = await uploadExportToCloud(
  blob,
  "export.png",
  "/api/upload"
)
```

---

## Currency & Localization

### Locale Detection

#### `detectUserLocale(): string`

Detects the user's locale from the browser.

**Returns:** Locale string (e.g., "en-US", "de-DE")

**Example:**
```typescript
import { detectUserLocale } from "@/lib/currency"

const locale = detectUserLocale()
console.log(locale) // "en-US"
```

### Currency Formatting

#### `formatPrice(price: number, locale?: string): string`

Formats a price in the user's local currency.

**Parameters:**
- `price`: number - Price in USD
- `locale`: string - Optional locale (auto-detected if not provided)

**Example:**
```typescript
import { formatPrice } from "@/lib/currency"

console.log(formatPrice(299.99))        // "$299.99" or "€275.00" etc
console.log(formatPrice(299.99, "ja-JP")) // "¥46,249"
```

### Currency Data

#### `getCurrencyData(locale?: string): CurrencyInfo`

Gets currency information for a locale.

**Returns:**
```typescript
interface CurrencyInfo {
  code: string        // e.g., "USD"
  symbol: string      // e.g., "$"
  name: string        // e.g., "US Dollar"
  exchangeRate: number // Exchange rate from USD
}
```

**Example:**
```typescript
import { getCurrencyData } from "@/lib/currency"

const currency = getCurrencyData("de-DE")
console.log(currency)
// { code: "EUR", symbol: "€", name: "Euro", exchangeRate: 0.92 }
```

#### `getLocaleInfo(locale?: string): LocaleInfo`

Gets complete locale information.

**Returns:**
```typescript
interface LocaleInfo {
  locale: string
  currency: CurrencyInfo
  region: string
  flag: string
}
```

#### `getSupportedLocales(): LocaleInfo[]`

Gets all supported locales.

#### `convertCurrency(amount: number, fromCurrency: string, toCurrency: string): number`

Converts between currencies.

**Example:**
```typescript
import { convertCurrency } from "@/lib/currency"

const euroAmount = convertCurrency(100, "USD", "EUR")
console.log(euroAmount) // ~92
```

---

## Shopify Integration

### Customization Data Validation

#### `validateCustomizationData(data: CustomizationData): { valid: boolean; errors: string[] }`

Validates customization data before sending to Shopify.

**Example:**
```typescript
import { validateCustomizationData } from "@/lib/shopify-integration"

const validation = validateCustomizationData(customization)
if (!validation.valid) {
  console.error(validation.errors)
}
```

### Pricing

#### `calculateCustomizationPrice(basePrice: number, customization: CustomizationData): number`

Calculates the final price including customization surcharges.

**Surcharges:**
- Metallic material: +15%
- Matte material: +8%
- Each text decal: +$5
- Each image decal: +$10

**Example:**
```typescript
import { calculateCustomizationPrice } from "@/lib/shopify-integration"

const finalPrice = calculateCustomizationPrice(299.99, customization)
```

### Format for Shopify

#### `formatCustomizationForShopify(data: CustomizationData): Array<{ key: string; value: string }>`

Formats customization data as Shopify cart attributes.

**Example:**
```typescript
import { formatCustomizationForShopify } from "@/lib/shopify-integration"

const attributes = formatCustomizationForShopify(customization)
// [
//   { key: "primary_color", value: "#FF0000" },
//   { key: "material_type", value: "metallic" },
//   ...
// ]
```

---

## Types & Interfaces

### Customization Data

```typescript
interface CustomizationData {
  // Material customization
  color: string
  material: "standard" | "metallic" | "matte"
  roughness: number        // 0-1
  metalness: number        // 0-1
  
  // Mesh-specific colors
  meshColors: Record<string, string>
  
  // Decals (text and images)
  decals: Array<{
    type: "text" | "image"
    content: string
    position: [number, number, number]
    rotation: [number, number, number]
    scale: [number, number, number]
    color?: string
    font?: string
  }>
  
  // Export data
  exports?: {
    imageUrl?: string
    videoUrl?: string
    timestamp: number
  }
}
```

### Model Configuration

```typescript
interface ModelConfig {
  id: string
  name: string
  path: string
  category: string
  lighting: LightingPreset
  camera: CameraPreset
  materials: MaterialPreset[]
  tags: string[]
}

interface LightingPreset {
  ambient: {
    intensity: number
    color: string
  }
  directional: {
    intensity: number
    color: string
    position: [number, number, number]
    castShadow: boolean
  }
  spotlights?: Array<{
    intensity: number
    color: string
    position: [number, number, number]
    target: [number, number, number]
  }>
  environment?: {
    intensity: number
    blur: number
  }
}

interface CameraPreset {
  fov: number
  position: [number, number, number]
  target: [number, number, number]
  distance: number
  autoRotate: boolean
  autoRotateSpeed: number
}
```

---

## Error Handling

All async functions may throw errors. Always use try-catch:

```typescript
try {
  const response = await addToCart(item)
  if (response.success) {
    // Handle success
  } else {
    console.error(response.error)
  }
} catch (error) {
  console.error("Fatal error:", error)
}
```

---

## Rate Limiting

For Shopify API calls, consider rate limiting:

```typescript
const RateLimiter = {
  cart: new Map<string, number[]>(),
  
  check(key: string): boolean {
    const now = Date.now()
    const times = this.cart.get(key) || []
    const recentTimes = times.filter(t => now - t < 60000)
    
    if (recentTimes.length >= 10) return false // Max 10 requests/minute
    
    recentTimes.push(now)
    this.cart.set(key, recentTimes)
    return true
  }
}
```

---

## Best Practices

1. **Always validate customization data** before sending to cart
2. **Use formatPrice** for all currency displays
3. **Preload models** for better performance
4. **Cache exports** to avoid regenerating
5. **Handle errors gracefully** with user-friendly messages
6. **Use TypeScript** for type safety
7. **Monitor export sizes** to prevent memory issues
8. **Implement retry logic** for API calls
