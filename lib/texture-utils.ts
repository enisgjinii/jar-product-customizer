import * as THREE from "three";

import { cachedDeviceProfile } from "@/lib/device-profile";

/** Returns '#000000' or '#ffffff' depending on the luminance of the given color. */
export const getContrastTextColor = (
  baseColor?: string,
  fallback: string = "#ffffff",
) => {
  if (!baseColor) return fallback;
  try {
    const color = new THREE.Color(baseColor);
    const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
    return luminance > 0.5 ? "#000000" : "#ffffff";
  } catch {
    return fallback;
  }
};

/** Renders text to a canvas and returns a data URL (adaptive size based on device tier). */
export const createTextTexture = (
  text: string,
  color: string,
  font: string = "Poppins, sans-serif",
) => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const texSize =
    cachedDeviceProfile.tier === "ultra-low"
      ? 256
      : cachedDeviceProfile.tier === "low"
        ? 512
        : 1024;
  canvas.width = texSize;
  canvas.height = texSize;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const fontSize = Math.round(texSize * 0.195);
  ctx.font = `bold ${fontSize}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  return canvas.toDataURL("image/png");
};

/** No-op toast mock (placeholder for a real toast library). */
const noopToastFn = (() => "") as (
  message?: string,
  options?: Record<string, unknown>,
) => string;

export const toast = Object.assign(noopToastFn, {
  success: noopToastFn,
  error: noopToastFn,
  loading: noopToastFn,
  dismiss: (_id?: string) => undefined,
});
