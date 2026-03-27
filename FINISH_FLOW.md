# Finish Effects

This file explains only how the finish effects work, and how they get applied in the customizer.

## Where the effect comes from

The finish effect is driven by three values stored in:

- `customization.labelFinish.finishes`
- `customization.labelFinish.extraFinishes`
- `customization.labelFinish.stickerMaterial`

These values are selected in the finish UI and then passed into the render system.

## How the app decides which effect is active

The logic lives mainly in:

- `lib/label-finish.ts`
- `components/texture-editor.tsx`
- `components/three/product-3d-viewer.tsx`

### 1. Selected finish names

The app reads finish names such as:

- `Gloss UV`
- `Gloss Laminated`
- `Spot Gloss`
- `Gloss`
- `Drip Off`
- `Softouch Lamination`
- `Matte Lamination`
- `Satin`
- `Spot Foil`

### 2. Finish grouping

In `lib/label-finish.ts`, finishes are grouped into types:

- gloss group
- matte group

When a new finish is selected:

- gloss removes matte
- matte removes gloss

So the system keeps only valid combinations.

### 3. Extra finish behavior

Extra finishes use exclusive selection too.

That means:

- only one extra finish can be active at a time

## How the 2D effect is applied

The 2D finish effect is created in:

- `components/texture-editor.tsx`

Inside the `Finish overlays` section, the app checks the selected values and creates boolean flags like:

- `hasGloss`
- `hasSpotGloss`
- `hasMatte`
- `hasSoftTouch`
- `hasDrip`
- `hasSatin`
- `isHolographic`
- `hasSpotFoil`

These flags are "how the effect is gotten".

Example:

- if `labelFinishes` contains `Gloss UV`, `Gloss Laminated`, or `Gloss`, then `hasGloss` becomes true
- if `labelFinishes` contains `Spot Gloss`, then `hasSpotGloss` becomes true
- if `stickerMaterial` is `Holographic`, then `isHolographic` becomes true
- if `extraFinishes` contains `Spot Foil`, then `hasSpotFoil` becomes true

Once those flags are true, the canvas renderer draws overlay effects on top of the label area using gradients and transparency.

So the effect is not coming from a separate image file.
It is generated in code by drawing visual layers over the label region.

## How the 3D effect is applied

The 3D finish effect is applied in:

- `components/three/product-3d-viewer.tsx`

This file calls:

- `getLabelFinishMaterialProps(finishes)`

That function comes from:

- `lib/label-finish.ts`

It returns material settings for the selected finish, such as:

- `roughness`
- `metalness`
- `clearcoat`
- `clearcoatRoughness`

Those values are then assigned to a `THREE.MeshPhysicalMaterial`.

This is how the finish effect is "gotten" in 3D:

- the selected finish name maps to material properties
- those properties change how light reflects on the label

## How the finish preset is chosen

`getLabelFinishMaterialProps(...)` uses a priority list.

That means:

- if more than one finish exists, the app checks them in a fixed order
- the first match becomes the main 3D material preset

So the 3D viewer does not blend every finish equally.
It picks the main one based on priority.

## Simple flow

1. User selects a finish.
2. The finish name is saved in `customization.labelFinish`.
3. `texture-editor.tsx` reads the finish names and turns them into effect flags.
4. The 2D canvas draws overlays based on those flags.
5. `product-3d-viewer.tsx` reads the finish names and gets the matching material preset.
6. The 3D material is updated with the preset values.

## Main idea

The finish effect is gotten in two ways:

- 2D: by drawing overlay effects in the texture canvas
- 3D: by changing physical material properties on the mesh
