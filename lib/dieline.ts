export type DielineRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DielineStyle = {
  /** Outer (bleed) line */
  bleedColor: string;
  /** Inner (trim/cut) line */
  trimColor: string;
  /** Innermost (safe) line */
  safeColor: string;

  /** Thickness for bleed/trim/safe lines, in pixels (auto-scaled if omitted) */
  bleedLineWidth?: number;
  trimLineWidth?: number;
  safeLineWidth?: number;

  /** Insets for trim/safe from the bleed rect, as a fraction of the rect's min dimension */
  trimInsetRatio: number;
  safeInsetRatio: number;

  /** Rounded corner radius as a fraction of the rect's min dimension */
  cornerRadiusRatio: number;

  /** Safe line dashes (px). Set to [] for solid. */
  safeDash: [number, number];
};

export type UvBounds = {
  min: [number, number];
  max: [number, number];
};

export type ModelSize3 = {
  x: number;
  y: number;
  z: number;
};

const DEFAULT_STYLE: DielineStyle = {
  bleedColor: "#ff3ea5",
  trimColor: "#00a7ff",
  safeColor: "rgba(0,0,0,0.55)",

  trimInsetRatio: 0.04,
  safeInsetRatio: 0.085,
  cornerRadiusRatio: 0.06,

  safeDash: [18, 14],
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = clamp(r, 0, Math.min(w, h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  rect: DielineRect,
  radius: number,
) {
  roundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, radius);
  ctx.stroke();
}

function insetRect(rect: DielineRect, inset: number): DielineRect {
  return {
    x: rect.x + inset,
    y: rect.y + inset,
    width: Math.max(0, rect.width - inset * 2),
    height: Math.max(0, rect.height - inset * 2),
  };
}

function computeAutoLineWidth(minDim: number): number {
  // Scales reasonably from 512-6000 textures.
  return clamp(minDim * 0.004, 2, 14);
}

export function drawDieline(
  ctx: CanvasRenderingContext2D,
  rect: DielineRect,
  style: DielineStyle = DEFAULT_STYLE,
) {
  const minDim = Math.max(1, Math.min(rect.width, rect.height));

  const bleedW = style.bleedLineWidth ?? computeAutoLineWidth(minDim);
  const trimW = style.trimLineWidth ?? computeAutoLineWidth(minDim);
  const safeW = style.safeLineWidth ?? Math.max(1, trimW * 0.9);

  const cornerRadius = minDim * style.cornerRadiusRatio;
  const trimInset = minDim * style.trimInsetRatio;
  const safeInset = minDim * style.safeInsetRatio;

  const bleedRect = rect;
  const trimRect = insetRect(rect, trimInset);
  const safeRect = insetRect(rect, safeInset);

  ctx.save();
  ctx.globalCompositeOperation = "source-over";

  // Bleed
  ctx.setLineDash([]);
  ctx.strokeStyle = style.bleedColor;
  ctx.lineWidth = bleedW;
  strokeRoundedRect(ctx, bleedRect, cornerRadius);

  // Trim
  ctx.setLineDash([]);
  ctx.strokeStyle = style.trimColor;
  ctx.lineWidth = trimW;
  strokeRoundedRect(ctx, trimRect, Math.max(0, cornerRadius - trimInset * 0.6));

  // Safe
  ctx.setLineDash(style.safeDash);
  ctx.strokeStyle = style.safeColor;
  ctx.lineWidth = safeW;
  strokeRoundedRect(ctx, safeRect, Math.max(0, cornerRadius - safeInset * 0.6));

  ctx.restore();
}

function uvBoundsToRect(
  uvBounds: UvBounds,
  canvasWidth: number,
  canvasHeight: number,
): DielineRect {
  const x0 = uvBounds.min[0] * canvasWidth;
  const y0 = uvBounds.min[1] * canvasHeight;
  const x1 = uvBounds.max[0] * canvasWidth;
  const y1 = uvBounds.max[1] * canvasHeight;

  const x = Math.min(x0, x1);
  const y = Math.min(y0, y1);
  const width = Math.abs(x1 - x0);
  const height = Math.abs(y1 - y0);

  return { x, y, width, height };
}

export function applyDielineOverlay(
  sourceCanvas: HTMLCanvasElement,
  uvBounds?: UvBounds | null,
  style?: Partial<DielineStyle>,
  sizes?: {
    modelSize?: ModelSize3 | null;
    targetSize?: ModelSize3 | null;
  },
): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;

  const ctx = out.getContext("2d");
  if (!ctx) return sourceCanvas;

  ctx.clearRect(0, 0, out.width, out.height);
  ctx.drawImage(sourceCanvas, 0, 0);

  const mergedStyle: DielineStyle = { ...DEFAULT_STYLE, ...(style ?? {}) };

  let rect: DielineRect | null = null;

  if (uvBounds) {
    rect = uvBoundsToRect(uvBounds, out.width, out.height);
  } else if (sizes?.targetSize) {
    // Cylindrical assumption for label: width = circumference, height = label height
    const diameter =
      (Math.abs(sizes.targetSize.x) + Math.abs(sizes.targetSize.z)) / 2;
    const height = Math.abs(sizes.targetSize.y);
    const circumference = Math.PI * Math.max(diameter, 0.00001);

    const aspect = clamp(circumference / Math.max(height, 0.00001), 0.2, 5);

    const padRatio = 0.06;
    const maxWidth = out.width * (1 - padRatio * 2);
    const maxHeight = out.height * (1 - padRatio * 2);

    let width = maxWidth;
    let scaledHeight = width / aspect;
    if (scaledHeight > maxHeight) {
      scaledHeight = maxHeight;
      width = scaledHeight * aspect;
    }

    rect = {
      x: (out.width - width) / 2,
      y: (out.height - scaledHeight) / 2,
      width,
      height: scaledHeight,
    };
  } else if (sizes?.modelSize) {
    const modelW = Math.max(0.00001, sizes.modelSize.x);
    const modelH = Math.max(0.00001, sizes.modelSize.y);

    const ratioW = clamp(modelW / Math.max(modelW, modelH), 0.2, 1);
    const ratioH = clamp(modelH / Math.max(modelW, modelH), 0.2, 1);

    const width = out.width * ratioW;
    const height = out.height * ratioH;
    rect = {
      x: (out.width - width) / 2,
      y: (out.height - height) / 2,
      width,
      height,
    };
  }

  if (!rect) {
    rect = { x: 0, y: 0, width: out.width, height: out.height };
  }

  // Keep the stroke inside the available rect.
  const pad = Math.max(1, Math.min(rect.width, rect.height) * 0.01);
  const paddedRect = insetRect(rect, pad);

  drawDieline(ctx, paddedRect, mergedStyle);

  return out;
}
