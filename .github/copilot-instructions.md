# Copilot instructions (jar-product-customizer)

## Big picture

- Next.js App Router app. Entry is `app/page.tsx` which renders the client component `components/product-customizer.tsx` inside a `<Suspense>`.
- Most UI + state lives in `components/product-customizer.tsx` (large, client-only). It drives:
  - 3D rendering via `@react-three/fiber` + `@react-three/drei` and `three`.
  - 2D decal/layer composition via Konva in `components/texture-editor.tsx`.
  - Server Actions in `app/actions/*` for models, currency, location, cart.

## Commands / workflows

- Install: `pnpm install`
- Dev: `pnpm dev`
- Build: `pnpm build`
- Lint: `pnpm lint`

## Key conventions & patterns

- Path alias: use `@/…` (see `tsconfig.json` paths).
- Client vs server:
  - UI components use `"use client"` (e.g. `components/product-customizer.tsx`, `components/texture-editor.tsx`).
  - Server Actions use `"use server"` and live in `app/actions/*`.
- 3D model loading:
  - 631 Draco-compressed GLB models in `public/models/<category>/` (47 categories, 201 MB total).
  - `scripts/generate-models-json.js` scans `public/models/` and generates `lib/models-data.json` (run at build time).
  - `app/actions/models.ts` returns the static JSON manifest. URLs are like `/models/13 DRAM GLB/Aqua Blue.glb`.
  - `hooks/use-model-categories.ts` handles fetching, filtering, grouping, and preloading.
  - The customizer loads models with `useGLTF()` and configures Draco via `DRACOLoader` (decoder at `public/draco/`).
- Decal/layer system:
  - 2D “design layers” are stored as `{id,type,content,x,y,rotation,scale,…}` and rendered in Konva (`components/texture-editor.tsx`).
  - The 3D scene consumes the generated canvas as a `THREE.CanvasTexture` and applies it to a target mesh (“DecalShell” pattern exists in `components/product-customizer.tsx`).
  - If you change the `DesignLayer` shape, update both `components/product-customizer.tsx` and `components/texture-editor.tsx`.
- 3D layer affordances:
  - `components/layer-3d-controls.tsx` renders in-scene controls via `<Html>` overlay (move/rotate/duplicate/delete callbacks).

## Integrations / config

- Shopify cart integration:
  - Server action `app/actions/cart.ts` formats customization payloads using `lib/shopify-integration.ts`.
  - Live Shopify calls are conditional on `SHOPIFY_STORE_DOMAIN` + `SHOPIFY_STOREFRONT_TOKEN` being set; otherwise it logs and returns a “demo” success response.
- Currency/localization:
  - `app/actions/location.ts` uses `ipapi.co` for currency detection.
  - `app/actions/currency.ts` and `lib/currency.ts` call `api.exconvert.com`.
  - Prefer wiring keys through environment variables when touching this area; don’t introduce new committed secrets.

## Repo-specific gotchas

- `next.config.mjs` sets `reactStrictMode: false` (to avoid double-mount behavior in 3D) and `typescript.ignoreBuildErrors: true`.
  - Don’t rely on `next build` to catch type errors; keep TypeScript changes conservative and check editor diagnostics.
- Asset caching headers are configured for `/assets/3d/*.(glb|gltf)`; models are served from `/models/...`.
