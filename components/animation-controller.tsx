"use client";

/**
 * AnimationType – Shared type definition for animation modes.
 *
 * The actual animation logic is implemented inside Product3DViewer
 * (components/three/product-3d-viewer.tsx). This module only exports
 * the type so other files can reference it.
 */

export type AnimationType =
  | "rotation"
  | "rotation2"
  | "drop"
  | "scale"
  | "emphasis"
  | "entrance"
  | "float"
  | "shake"
  | "swing"
  | "heartbeat"
  | "wobble"
  | "none";
