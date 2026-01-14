# Enterprise-Level 3D Product Customization Platform

## Overview

This is a complete, production-ready 3D product customization platform built with Next.js, Three.js, and React. It provides a full-stack solution for dynamic product visualization, real-time customization, and seamless e-commerce integration.

## Features

### Core Features

#### 1. **3D Model Visualization**

- Real-time rendering of 250+ unique GLB product models
- Automatic model normalization and optimization
- Interactive orbit controls with smooth animations
- Auto-rotation with adjustable speed
- Advanced lighting system with environment maps

#### 2. **Material & Color Customization**

- Dynamic color picker with preset options
- Advanced material system (Standard, Metallic, Matte, Glossy)
- Per-mesh color customization
- Real-time roughness and metalness adjustments
- Environment map intensity control
- Material presets for quick styling

#### 3. **Image Upload & Layering**

- Drag-and-drop image upload
- Multiple image layers support
- Transform controls (position, rotation, scale)
- Decal texture application
- Layer management and ordering
- PNG/JPG format support

#### 4. **Text Placement & Customization**

- Dynamic text input
- Custom font selection (Arial, Helvetica, Serif, Monospace)
- Adjustable text size
- Custom color picker
- 3D text positioning on product
- Font family and styling options

#### 5. **High-Resolution Image Export**

- 4K image rendering (4096x4096)
- Multiple export presets (preview, standard, hi-res, print-ready)
- PNG, JPEG, WebP format support
- Transparent background option
- Anti-aliasing and quality optimization

#### 6. **360° Video Generation**

- Real-time video capture of 360-degree rotation
- Configurable FPS and duration
- WebM format with VP9 codec
- Bitrate optimization
- Automatic video download

#### 7. **Currency Localization**

- Real-time currency detection from user location
- Support for 15+ major global currencies
- Automatic price conversion
- Currency symbol display
- Locale-specific formatting

#### 8. **Shopify Integration**

- Seamless cart integration
- Comprehensive customization data capture
- Custom attributes for fulfillment
- Pricing with customization surcharges
- Order metadata preservation

## Project Structure

```
jar-product-customizer/
├── app/
│   ├── actions/
│   │   ├── cart.ts                 # Shopify cart integration
│   │   └── models.ts               # Model loading and caching
│   ├── layout.tsx                  # Root layout
│   └── page.tsx                    # Home page
├── components/
│   ├── product-customizer.tsx      # Main component
│   ├── theme-provider.tsx          # Theme context
│   └── ui/                         # UI components (Radix UI)
├── lib/
│   ├── 3d-utils.ts                # 3D manipulation utilities
│   ├── currency.ts                # Locale and currency system
│   ├── export-system.ts           # Image/video export
│   ├── model-registry.ts          # Model configuration database
│   ├── shopify-integration.ts     # Shopify API helpers
│   ├── utils.ts                   # General utilities
│   └── use-toast.ts               # Toast notifications
├── public/
│   └── DRAM Download Dec 27 2025/ # 250+ GLB models organized by size
└── styles/
    └── globals.css                 # Global styles
```

## Technology Stack

### Frontend

- **React 19** - UI framework
- **Next.js 16** - Full-stack framework
- **Three.js** - 3D rendering
- **React Three Fiber** - React Three.js wrapper
- **React Three Drei** - Three.js utilities
- **Tailwind CSS** - Styling
- **Radix UI** - UI components
- **TypeScript** - Type safety

### Backend

- **Next.js Server Actions** - Backend logic
- **Node.js File System** - File operations
- **GraphQL Ready** - Shopify integration

### DevOps & Tools

- **pnpm** - Package manager
- **TypeScript** - Type checking
- **ESLint** - Code linting
- **PostCSS** - CSS processing

## Setup Instructions

### Prerequisites

- Node.js 18+
- pnpm or npm
- Shopify Store (optional, for full integration)

### Installation

```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Build for production
pnpm build

# Start production server
pnpm start
```

Visit `http://localhost:3000` to access the platform.

## Configuration

### Environment Variables

Create a `.env.local` file in the project root:

```env
# Shopify Integration (Optional)
NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN=your_token_here

# Cloud Storage (Optional, for export uploads)
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Analytics (Optional)
NEXT_PUBLIC_GA_ID=your_ga_id
```

### Model Configuration

Models are organized in `/public/DRAM Download Dec 27 2025/` by size categories:

- 6 DRAM GLB
- 13 DRAM GLB
- 19 DRAM GLB
- 30 DRAM GLB
- 60 DRAM GLB
- 90 DRAM GLB

Each category can have model-specific presets configured in `lib/model-registry.ts`.

## Usage Guide

### For End Users

1. **Select Product**: Choose from the model browser on the left
2. **Customize Colors**: Select primary color and adjust per-mesh colors
3. **Apply Materials**: Choose material type and adjust roughness/metalness
4. **Add Decorations**: Upload images or add text with custom fonts
5. **Export**: Generate 4K images or 360° videos
6. **Purchase**: Add to Shopify cart with all customizations preserved

### For Developers

#### Adding New Models

1. Place GLB files in appropriate category folder
2. Update model registry in `lib/model-registry.ts` with lighting/camera presets
3. Models auto-load on next app restart

#### Custom Material Presets

Edit `lib/model-registry.ts`:

```typescript
export const MATERIAL_LIBRARY: Record<string, MaterialPreset> = {
  customMaterial: {
    name: "My Custom Material",
    type: "metallic",
    properties: {
      roughness: 0.4,
      metalness: 0.85,
      envMapIntensity: 0.9,
    },
  },
};
```

#### Shopify Integration

Update `app/actions/cart.ts` with your Shopify credentials:

```typescript
const shopifyResponse = await fetch(
  `https://${process.env.SHOPIFY_STORE_DOMAIN}/api/2024-01/graphql.json`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token":
        process.env.SHOPIFY_STOREFRONT_TOKEN!,
    },
    body: JSON.stringify({ query, variables }),
  },
);
```

## Performance Optimization

### Rendering

- Model normalization for consistent LOD
- Automatic geometry optimization
- Shadow map caching
- Texture atlasing support

### Network

- GLB model compression
- Image lazy loading
- Code splitting by route
- Asset CDN ready

### Memory

- Material cloning to prevent memory leaks
- Automatic garbage collection
- Texture memory management
- Instance pooling for decals

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+
- Mobile browsers (iOS Safari, Chrome Mobile)

## Mobile Responsiveness

The platform is fully mobile-responsive:

- Touch-friendly controls
- Vertical layout on small screens
- Optimized viewport
- Touch gesture support for model rotation

## API Reference

### Cart Action

```typescript
addToCart({
  productId: string
  variantId: string
  quantity: number
  title: string
  customization: CustomizationData
  modelCategory: string
  modelName: string
  basePrice: number
  currency: string
}): Promise<{
  success: boolean
  cartData?: CartData
  error?: string
}>
```

### Export Functions

```typescript
// Image export
exportHighResolutionImage(canvas, options): Promise<Blob>

// Video export
capture360Video(canvas, duration, fps): Promise<Blob>

// File download
downloadBlob(blob, filename): void
```

### Currency Functions

```typescript
// Get user's locale
detectUserLocale(): string

// Format price
formatPrice(price, locale): string

// Get currency info
getCurrencyData(locale): CurrencyInfo
```

## Troubleshooting

### Models Not Loading

1. Check console for CORS errors
2. Verify model files are in correct folder
3. Clear browser cache
4. Check file permissions

### Performance Issues

1. Reduce shadow map resolution in Scene
2. Disable auto-rotate when not needed
3. Optimize model geometry
4. Check GPU memory usage

### Export Not Working

1. Check browser allows canvas capture
2. Verify sufficient disk space
3. Check MediaRecorder support
4. Try different browser

## Contributing

For contributions, please:

1. Fork the repository
2. Create a feature branch
3. Submit a pull request
4. Ensure all tests pass

## License

This project is proprietary software.

## Support

For issues or questions, please contact support@example.com

## Changelog

### v1.0.0 (Current)

- Initial release
- 250+ model support
- Full customization suite
- Shopify integration
- Mobile responsive

## Roadmap

- [ ] AR visualization
- [ ] Multi-language support
- [ ] Real-time collaboration
- [ ] Advanced physics simulation
- [ ] WebGL2 optimizations
- [ ] Progressive Web App
- [ ] Advanced post-processing
