/**
 * High-Fidelity Export System
 * Handles image and video export with professional quality.
 * Babylon.js edition – rendering context comes from the Engine's canvas.
 */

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
 * Export high-resolution image from a canvas element.
 */
export async function exportHighResolutionImage(
  canvas: HTMLCanvasElement,
  options: ExportOptions = {},
): Promise<Blob> {
  const { quality = 0.95, format = "png" } = options;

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
 * Batch render multiple camera angles for product showcase.
 * Uses the active 3D viewer canvas directly – the Product3DViewer must have
 * `preserveDrawingBuffer: true` for this to work.
 */
export async function renderMultiAnglePreview(
  canvas: HTMLCanvasElement,
  _angles: number = 8,
): Promise<Blob[]> {
  // For Babylon.js, camera rotation is managed outside this function.
  // Consumers should rotate the camera, wait a frame, then call
  // exportHighResolutionImage() per angle.
  // This stub returns an empty array.
  return [];
}

/**
 * Create animated GIF from canvas frames – placeholder.
 */
export async function createAnimatedGif(
  _frames: ImageData[],
  _width: number,
  _height: number,
  _delay: number = 100,
): Promise<Blob> {
  return new Blob([], { type: "image/gif" });
}

/**
 * Setup canvas for 360-degree video capture.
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
      videoBitsPerSecond: 8000000,
    });

    const chunks: Blob[] = [];
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      resolve(new Blob(chunks, { type: "video/webm" }));
    };
    mediaRecorder.start();
    setTimeout(() => mediaRecorder.stop(), duration);
  });
}

/**
 * Download blob as file.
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
 * Upload export to cloud storage.
 */
export async function uploadExportToCloud(
  blob: Blob,
  filename: string,
  uploadEndpoint: string,
): Promise<string> {
  const formData = new FormData();
  formData.append("file", blob, filename);

  const response = await fetch(uploadEndpoint, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) throw new Error("Upload failed");

  const data = await response.json();
  return data.url || data.location;
}

/**
 * Generate shareable link for export.
 */
export function generateShareableLink(
  exportUrl: string,
  customization: unknown,
): string {
  const params = new URLSearchParams({
    export: exportUrl,
    customization: JSON.stringify(customization),
  });
  return `${window.location.origin}?${params.toString()}`;
}
