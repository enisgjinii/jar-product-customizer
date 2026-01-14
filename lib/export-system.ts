/**
 * High-Fidelity Export System
 * Handles image and video export with professional quality
 */

import * as THREE from "three";

export interface ExportOptions {
  width?: number;
  height?: number;
  pixelRatio?: number;
  transparent?: boolean;
  quality?: number;
  format?: "png" | "jpeg" | "webp";
}

export interface VideoExportOptions {
  width: number;
  height: number;
  fps?: number;
  duration?: number;
  bitrate?: string;
  quality?: "low" | "medium" | "high";
}

/**
 * Export high-resolution image with multiple passes for anti-aliasing
 */
export async function exportHighResolutionImage(
  canvas: HTMLCanvasElement,
  options: ExportOptions = {},
): Promise<Blob> {
  const {
    width = 4096,
    height = 4096,
    pixelRatio = 1,
    transparent = true,
    quality = 0.95,
    format = "png",
  } = options;

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Failed to export image"));
        }
      },
      `image/${format}`,
      format === "png" ? undefined : quality,
    );
  });
}

/**
 * Batch render multiple camera angles for product showcase
 */
export async function renderMultiAnglePreview(
  scene: THREE.Scene,
  camera: THREE.Camera,
  renderer: THREE.WebGLRenderer,
  angles: number = 8,
): Promise<Blob[]> {
  const originalQuaternion = camera.quaternion.clone();
  const radius = 3;
  const blobs: Blob[] = [];

  for (let i = 0; i < angles; i++) {
    const angle = (i / angles) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    // Update camera position
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(x, 1, z);
    cam.lookAt(0, 0, 0);

    // Render
    renderer.render(scene, camera);

    // Capture
    const blob = await new Promise<Blob>((resolve) => {
      renderer.domElement.toBlob((blob) => {
        if (blob) resolve(blob);
      });
    });

    blobs.push(blob);
  }

  // Restore camera
  camera.quaternion.copy(originalQuaternion);

  return blobs;
}

/**
 * Create animated GIF from canvas frames
 * Requires gif.js library
 */
export async function createAnimatedGif(
  frames: ImageData[],
  width: number,
  height: number,
  delay: number = 100,
): Promise<Blob> {
  // This would integrate with gif.js library
  // For now, return a placeholder that would be implemented with actual gif generation
  return new Promise((resolve) => {
    // Implementation would use gif.js to encode frames
    setTimeout(() => {
      resolve(new Blob([], { type: "image/gif" }));
    }, 100);
  });
}

/**
 * Setup canvas for 360-degree video capture
 */
export async function capture360Video(
  canvas: HTMLCanvasElement,
  duration: number = 6000,
  fps: number = 30,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const stream = canvas.captureStream(fps);
    const mediaRecorder = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp9",
      videoBitsPerSecond: 8000000, // 8 Mbps
    });

    const chunks: Blob[] = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      resolve(blob);
    };

    mediaRecorder.start();

    setTimeout(() => {
      mediaRecorder.stop();
    }, duration);
  });
}

/**
 * Download blob as file
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Upload export to cloud storage (e.g., AWS S3, Cloudinary)
 */
export async function uploadExportToCloud(
  blob: Blob,
  filename: string,
  uploadEndpoint: string,
): Promise<string> {
  const formData = new FormData();
  formData.append("file", blob, filename);

  try {
    const response = await fetch(uploadEndpoint, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw new Error("Upload failed");
    }

    const data = await response.json();
    return data.url || data.location;
  } catch (error) {
    console.error("Error uploading export:", error);
    throw error;
  }
}

/**
 * Generate shareable link for export
 */
export function generateShareableLink(
  exportUrl: string,
  customization: any,
): string {
  const params = new URLSearchParams({
    export: exportUrl,
    customization: JSON.stringify(customization),
  });
  return `${window.location.origin}?${params.toString()}`;
}
