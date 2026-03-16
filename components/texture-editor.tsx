"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import type { DesignLayer } from "@/types/customizer";
import type Konva from "konva";
import {
  Group as KonvaGroup,
  Image as KonvaImage,
  Line as KonvaLine,
  Rect as KonvaRect,
  Text as KonvaText,
  Transformer as KonvaTransformer,
  Layer,
  Stage,
} from "react-konva";
import useImage from "use-image";

interface TextureEditorProps {
  width: number;
  height: number;
  matchContainerSize?: boolean;
  fitMode?: "contain" | "fill" | "fit-width";
  layers: DesignLayer[];
  selectedLayerId: string | null;
  onLayerSelect: (id: string | null) => void;
  onLayerUpdate: (id: string, newAttrs: Partial<DesignLayer>) => void;
  onLayerDelete?: (id: string) => void;
  onLayerDuplicate?: (id: string) => void;
  onTextureUpdate: (canvas: HTMLCanvasElement) => void;
  uvOverlayUrl?: string;
  uvBounds?: {
    min: [number, number];
    max: [number, number];
    center: [number, number];
  } | null;
  targetSize?: { x: number; y: number; z: number } | null;
  watermarkUrl?: string;
  watermarkOpacity?: number;
  showWatermarkOverlay?: boolean;
  placeholderTextColor?: string;
  surfaceColorHint?: string;
  forceLightWatermarkTheme?: boolean;
  stickerMaterial?: string;
  labelFinishes?: string[];
  extraFinishes?: string[];
  interactive?: boolean;
}

export interface TextureEditorHandle {
  getCanvas: () => HTMLCanvasElement | null;
}

type RgbColor = { r: number; g: number; b: number };

function parseCssColor(color?: string): RgbColor | null {
  if (!color) return null;
  const value = color.trim().toLowerCase();

  if (value === "black") return { r: 0, g: 0, b: 0 };
  if (value === "white") return { r: 255, g: 255, b: 255 };

  if (value.startsWith("#")) {
    const hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const [r, g, b] = hex.split("");
      if (!r || !g || !b) return null;
      return {
        r: Number.parseInt(r + r, 16),
        g: Number.parseInt(g + g, 16),
        b: Number.parseInt(b + b, 16),
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].some((v) => Number.isNaN(v))) return null;
      return { r, g, b };
    }
    return null;
  }

  const rgbMatch = value.match(
    /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/,
  );
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if ([r, g, b].some((v) => !Number.isFinite(v))) return null;
    return {
      r: Math.max(0, Math.min(255, r)),
      g: Math.max(0, Math.min(255, g)),
      b: Math.max(0, Math.min(255, b)),
    };
  }

  return null;
}

function relativeLuminance({ r, g, b }: RgbColor) {
  const toLinear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const rl = toLinear(r);
  const gl = toLinear(g);
  const bl = toLinear(b);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

function isDarkColor(color?: string, threshold = 0.24) {
  const rgb = parseCssColor(color);
  if (!rgb) return false;
  return relativeLuminance(rgb) <= threshold;
}

function isLightColor(color?: string, threshold = 0.68) {
  const rgb = parseCssColor(color);
  if (!rgb) return false;
  return relativeLuminance(rgb) >= threshold;
}

function resolveWatermarkVariantUrl(baseUrl: string, useLight: boolean) {
  if (!useLight) return baseUrl;
  if (/dark/i.test(baseUrl)) return baseUrl.replace(/dark/gi, "WHITE");
  if (/\.webp$/i.test(baseUrl)) return "/PackTHC Logo - WHITE.png";
  return baseUrl;
}

type URLImageProps = Omit<React.ComponentProps<typeof KonvaImage>, "image"> & {
  src: string;
  onLoadCallback?: () => void;
};

const MIN_ABS_LAYER_SCALE = 0.05;
const MAX_ABS_LAYER_SCALE = 20;

/**
 * Measure text width using an offscreen canvas context.
 * Returns { width, height } in pixels (unscaled).
 */
const _measureCanvas =
  typeof document !== "undefined" ? document.createElement("canvas") : null;
function measureTextSize(
  text: string,
  fontSize: number,
  fontFamily: string,
  fontStyle = "bold",
): { width: number; height: number } {
  if (!_measureCanvas)
    return { width: fontSize * text.length * 0.6, height: fontSize };
  const ctx = _measureCanvas.getContext("2d");
  if (!ctx) return { width: fontSize * text.length * 0.6, height: fontSize };
  ctx.font = `${fontStyle} ${fontSize}px ${fontFamily}`;
  const metrics = ctx.measureText(text);
  const width = metrics.width;
  const height =
    metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent ||
    fontSize;
  return { width, height };
}

function clampSignedScale(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const numeric = Number.isFinite(value) ? Math.abs(value) : 1;
  const clamped = Math.min(
    MAX_ABS_LAYER_SCALE,
    Math.max(MIN_ABS_LAYER_SCALE, numeric),
  );
  return sign * clamped;
}

type EditorPointerEvent = Konva.KonvaEventObject<MouseEvent | TouchEvent>;
type EditorTransformEvent = Konva.KonvaEventObject<Event>;
type ClipFuncContext = Parameters<
  NonNullable<React.ComponentProps<typeof KonvaGroup>["clipFunc"]>
>[0];
type StageCanvasOptions = Parameters<Konva.Stage["toCanvas"]>[0];

const URLImage = ({ src, onLoadCallback, ...props }: URLImageProps) => {
  const [image, status] = useImage(src, "anonymous");

  useEffect(() => {
    // When image loads, notify parent to refresh canvas
    if (status === "loaded" && image && onLoadCallback) {
      onLoadCallback();
    }
  }, [status, image, onLoadCallback]);

  // Only render when image is actually loaded
  if (status !== "loaded" || !image) {
    return null;
  }

  return <KonvaImage image={image} {...props} />;
};

export const TextureEditor = forwardRef<
  TextureEditorHandle,
  TextureEditorProps
>(
  (
    {
      width,
      height,
      matchContainerSize = false,
      fitMode = "contain",
      layers,
      selectedLayerId,
      onLayerSelect,
      onLayerUpdate,
      onLayerDelete,
      onLayerDuplicate,
      onTextureUpdate,
      uvOverlayUrl,
      uvBounds,
      targetSize,
      watermarkUrl = "/PackTHC Logo.webp",
      watermarkOpacity = 0.2,
      showWatermarkOverlay = false,
      placeholderTextColor,
      surfaceColorHint,
      forceLightWatermarkTheme = false,
      stickerMaterial,
      labelFinishes = [],
      extraFinishes = [],
      interactive = true,
    },
    ref,
  ) => {
    const stageRef = useRef<Konva.Stage>(null);
    const contentLayerRef = useRef<Konva.Layer>(null);
    const controlsLayerRef = useRef<Konva.Layer>(null);
    const uvLayerRef = useRef<Konva.Layer>(null);
    const watermarkLayerRef = useRef<Konva.Layer>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const hasVisibleDarkTextLayer = React.useMemo(
      () =>
        layers.some((layer) => {
          if (layer.type !== "text") return false;
          if (layer.visible === false || (layer.opacity ?? 1) <= 0)
            return false;
          if (!layer.content.trim()) return false;
          return isDarkColor(layer.color ?? "#000000");
        }),
      [layers],
    );
    const useLightWatermarkTheme = React.useMemo(() => {
      // Apply auto-contrast guide colors only for the hidden non-interactive
      // texture renderer used by the 3D model preview.
      if (interactive) return false;
      if (forceLightWatermarkTheme) return true;
      return (
        isDarkColor(surfaceColorHint) ||
        isLightColor(placeholderTextColor) ||
        hasVisibleDarkTextLayer
      );
    }, [
      interactive,
      forceLightWatermarkTheme,
      surfaceColorHint,
      placeholderTextColor,
      hasVisibleDarkTextLayer,
    ]);
    const resolvedWatermarkUrl = React.useMemo(
      () => resolveWatermarkVariantUrl(watermarkUrl, useLightWatermarkTheme),
      [watermarkUrl, useLightWatermarkTheme],
    );
    const [watermarkImage] = useImage(resolvedWatermarkUrl, "anonymous");
    const rotateAnchorIconSrc = React.useMemo(
      () =>
        `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 0 1 13.3-4.7" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round"/><polyline points="17 2.5 18 7.5 13 7.5" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M19.5 12a7.5 7.5 0 0 1-13.3 4.7" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round"/><polyline points="7 21.5 6 16.5 11 16.5" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>')}`,
      [],
    );
    const [rotateAnchorIconImage] = useImage(rotateAnchorIconSrc, "anonymous");
    const IMAGE_BASE_SIZE = width;
    const isBrowser = typeof document !== "undefined";

    /**
     * Clamp a node's centre position so that its axis-aligned bounding box
     * (after rotation) stays within (0, 0) – (canvasW, canvasH).
     */
    const clampNodePosition = useCallback(
      (
        cx: number,
        cy: number,
        nodeW: number,
        nodeH: number,
        rotDeg: number,
      ) => {
        const rad = (rotDeg * Math.PI) / 180;
        const absCos = Math.abs(Math.cos(rad));
        const absSin = Math.abs(Math.sin(rad));
        const halfW = (nodeW * absCos + nodeH * absSin) / 2;
        const halfH = (nodeW * absSin + nodeH * absCos) / 2;
        const minX = Math.min(halfW, width / 2);
        const maxX = Math.max(width - halfW, width / 2);
        const minY = Math.min(halfH, height / 2);
        const maxY = Math.max(height - halfH, height / 2);
        return {
          x: Math.min(Math.max(cx, minX), maxX),
          y: Math.min(Math.max(cy, minY), maxY),
        };
      },
      [width, height],
    );

    // Refs for Konva Transformer
    const transformerRef = useRef<Konva.Transformer>(null);
    const layerNodesRef = useRef<Map<string, Konva.Node>>(new Map());
    const [stageSize, setStageSize] = useState({ width, height });

    const syncStageSize = useCallback(() => {
      if (!matchContainerSize) return;
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const nextWidth = Math.max(
        1,
        Math.round(rect.width || container.clientWidth || width),
      );
      const nextHeight = Math.max(
        1,
        Math.round(rect.height || container.clientHeight || height),
      );
      setStageSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    }, [height, matchContainerSize, width]);

    useEffect(() => {
      if (!matchContainerSize) {
        setStageSize({ width, height });
        return;
      }
      syncStageSize();
      const container = containerRef.current;
      if (!container || !isBrowser) return;

      const observer =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver(() => syncStageSize())
          : null;
      observer?.observe(container);
      window.addEventListener("resize", syncStageSize);
      return () => {
        observer?.disconnect();
        window.removeEventListener("resize", syncStageSize);
      };
    }, [height, isBrowser, matchContainerSize, syncStageSize, width]);

    const stageWidth = matchContainerSize ? stageSize.width : width;
    const stageHeight = matchContainerSize ? stageSize.height : height;
    const containScale = matchContainerSize
      ? Math.min(stageWidth / width, stageHeight / height)
      : 1;
    // fit-width: uniform scale based on width, vertically center on UV area
    const fitWidthScale = matchContainerSize ? stageWidth / width : 1;
    const viewportScaleX = matchContainerSize
      ? fitMode === "fill"
        ? stageWidth / width
        : fitMode === "fit-width"
          ? fitWidthScale
          : containScale
      : 1;
    const viewportScaleY = matchContainerSize
      ? fitMode === "fill"
        ? stageHeight / height
        : fitMode === "fit-width"
          ? fitWidthScale
          : containScale
      : 1;
    const fitWidthCenterY = uvBounds ? uvBounds.center[1] * height : height / 2;
    const viewportOffsetX = matchContainerSize
      ? fitMode === "fill" || fitMode === "fit-width"
        ? 0
        : (stageWidth - width * containScale) / 2
      : 0;
    const viewportOffsetY = matchContainerSize
      ? fitMode === "fill"
        ? 0
        : fitMode === "fit-width"
          ? stageHeight / 2 - fitWidthCenterY * fitWidthScale
          : (stageHeight - height * containScale) / 2
      : 0;

    const noisePattern = React.useMemo(() => {
      if (!isBrowser || !stickerMaterial) return null;
      const mat = stickerMaterial.toLowerCase();
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      // Base neutral noise
      ctx.fillStyle = "rgba(255,255,255,0.02)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 400; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const alpha = 0.02 + Math.random() * 0.04;
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.fillRect(x, y, 1, 1);
      }

      if (mat === "holographic") {
        const grad = ctx.createLinearGradient(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        grad.addColorStop(0, "rgba(255,0,150,0.12)");
        grad.addColorStop(0.5, "rgba(0,200,255,0.12)");
        grad.addColorStop(1, "rgba(255,255,0,0.12)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else if (mat === "silver" || mat === "foil") {
        const grad = ctx.createLinearGradient(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        grad.addColorStop(0, "rgba(255,255,255,0.14)");
        grad.addColorStop(1, "rgba(0,0,0,0.08)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else if (mat === "gold") {
        const grad = ctx.createLinearGradient(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        grad.addColorStop(0, "rgba(255,215,0,0.18)");
        grad.addColorStop(1, "rgba(160,120,0,0.12)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      return canvas;
    }, [isBrowser, stickerMaterial]);

    const microNoisePattern = React.useMemo(() => {
      if (!isBrowser) return null;
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.fillStyle = "rgba(255,255,255,0.01)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 250; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const alpha = 0.01 + Math.random() * 0.03;
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.fillRect(x, y, 1, 1);
      }
      return canvas;
    }, [isBrowser]);

    const foilLinePattern = React.useMemo(() => {
      if (!isBrowser) return null;
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "rgba(255,255,255,0)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0);
      gradient.addColorStop(0, "rgba(255,255,255,0)");
      gradient.addColorStop(0.4, "rgba(255,255,255,0.35)");
      gradient.addColorStop(0.5, "rgba(255,255,255,0)");
      gradient.addColorStop(0.9, "rgba(255,255,255,0.28)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");

      ctx.fillStyle = gradient;
      ctx.rotate((15 * Math.PI) / 180);
      for (let x = -canvas.width; x < canvas.width * 2; x += 18) {
        ctx.fillRect(x, 0, 8, canvas.height * 2);
      }
      return canvas;
    }, [isBrowser]);

    const sparklePattern = React.useMemo(() => {
      if (!isBrowser) return null;
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.fillStyle = "rgba(255,255,255,0)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < 40; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const r = 0.6 + Math.random() * 1.8;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        const hue = Math.floor(Math.random() * 360);
        g.addColorStop(0, `hsla(${hue}, 80%, 70%, 0.8)`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      return canvas;
    }, [isBrowser]);

    // Derived finish area (falls back to full canvas when UV bounds missing)
    const finishArea = React.useMemo(() => {
      const baseSize = width; // Use actual canvas size
      if (!uvBounds) {
        return {
          x: baseSize / 2,
          y: baseSize / 2,
          width: baseSize,
          height: baseSize,
        };
      }

      const uvW = uvBounds.max[0] - uvBounds.min[0];
      const uvH = uvBounds.max[1] - uvBounds.min[1];
      const uvCenterX = uvBounds.center[0];
      const uvCenterY = uvBounds.center[1];

      return {
        x: uvCenterX * baseSize,
        y: (1 - uvCenterY) * baseSize,
        width: uvW * baseSize,
        height: uvH * baseSize,
      };
    }, [uvBounds, width]);

    const foilGradientStops = React.useMemo(
      () => [
        0,
        "#c08f2f",
        0.2,
        "#e0c674",
        0.45,
        "#fff3c6",
        0.55,
        "#e0c674",
        1,
        "#c08f2f",
      ],
      [],
    );

    const raisedShadow = React.useMemo(
      () => ({
        shadowColor: "rgba(0,0,0,0.55)",
        shadowBlur: 18,
        shadowOpacity: 0.5,
        shadowOffset: { x: 0, y: 4 },
      }),
      [],
    );

    // Calculate central text position - center in UV/label area if available
    const textLayout = React.useMemo(() => {
      if (uvBounds) {
        const cx = uvBounds.center[0] * width;
        const cy = uvBounds.center[1] * height;
        const uvW = (uvBounds.max[0] - uvBounds.min[0]) * width;
        return {
          x: cx,
          y: cy,
          width: uvW,
          fontSizeMain: Math.round(uvW * 0.06),
          fontSizeSub: Math.round(uvW * 0.03),
        };
      }
      return {
        x: width / 2,
        y: height / 2,
        width: width,
        fontSizeMain: Math.round(width * 0.04),
        fontSizeSub: Math.round(width * 0.02),
      };
    }, [width, height, uvBounds]);

    const renderFor3DTexture = !interactive;

    const placeholderSizeText = React.useMemo(() => {
      const computeFromTargetSize = () => {
        if (!targetSize) return null;
        const padRatio = 0.06;
        const canvasW = width;
        const canvasH = height;
        const diameter = (Math.abs(targetSize.x) + Math.abs(targetSize.z)) / 2;
        const labelHeight = Math.abs(targetSize.y);
        const circumference = Math.PI * Math.max(diameter, 1e-5);
        const aspect = Math.min(
          8,
          Math.max(0.3, circumference / Math.max(labelHeight, 1e-5)),
        );
        const maxW = canvasW * (1 - padRatio * 2);
        const maxH = canvasH * (1 - padRatio * 2);
        let drawW = maxW;
        let drawH = drawW / aspect;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = drawH * aspect;
        }
        return {
          w: Math.max(1, Math.round(drawW)),
          h: Math.max(1, Math.round(drawH)),
        };
      };

      const fromTarget = computeFromTargetSize();
      if (fromTarget) return `${fromTarget.w} x ${fromTarget.h} px`;

      // Fallback to UV-derived size only when mesh dimensions are unavailable.
      if (uvBounds) {
        const uvW = Math.max(0, uvBounds.max[0] - uvBounds.min[0]);
        const uvH = Math.max(0, uvBounds.max[1] - uvBounds.min[1]);
        const areaW = Math.round(uvW * width);
        const areaH = Math.round(uvH * height);

        if (areaW > 0 && areaH > 0) return `${areaW} x ${areaH} px`;
      }

      // Avoid misleading "full texture" placeholder sizes in hidden 3D mode
      // while target bounds are still resolving.
      return renderFor3DTexture ? "" : `${width} x ${height} px`;
    }, [renderFor3DTexture, uvBounds, targetSize, width, height]);

    const placeholderLayout = React.useMemo(() => {
      if (!renderFor3DTexture) return textLayout;
      // In the 3D preview, UV centers can be seam-shifted across models.
      // For wrap-around labels, prefer canvas-centered placeholder placement so
      // the text stays on the front-facing region and does not clip off-screen.
      const uvWNorm = uvBounds
        ? Math.max(0, uvBounds.max[0] - uvBounds.min[0])
        : 1;
      const uvHNorm = uvBounds
        ? Math.max(0, uvBounds.max[1] - uvBounds.min[1])
        : 0.34;
      const wrapsAround = uvWNorm >= 0.72;
      const maxLabelWidth = Math.max(160, textLayout.width);
      const safeWidth = wrapsAround
        ? Math.min(maxLabelWidth * 0.5, width * 0.56)
        : Math.min(maxLabelWidth * 0.7, width * 0.62);
      const resolvedWidth = Math.max(200, Math.round(safeWidth));
      const edgePad = Math.max(18, Math.round(width * 0.03));
      const preferredX = wrapsAround ? width / 2 : textLayout.x;
      const x = Math.min(
        width - edgePad - resolvedWidth / 2,
        Math.max(edgePad + resolvedWidth / 2, preferredX),
      );
      const labelHeightPx = Math.max(120, Math.round(uvHNorm * height));
      const mainFromWidth = Math.round(
        textLayout.fontSizeMain * (wrapsAround ? 0.72 : 0.76),
      );
      const subFromWidth = Math.round(
        textLayout.fontSizeSub * (wrapsAround ? 0.78 : 0.82),
      );
      const maxMainByHeight = Math.max(18, Math.round(labelHeightPx * 0.14));
      const maxSubByHeight = Math.max(10, Math.round(labelHeightPx * 0.07));
      return {
        ...textLayout,
        x,
        width: resolvedWidth,
        fontSizeMain: Math.max(18, Math.min(mainFromWidth, maxMainByHeight)),
        fontSizeSub: Math.max(10, Math.min(subFromWidth, maxSubByHeight)),
      };
    }, [height, renderFor3DTexture, textLayout, uvBounds, width]);

    const placeholderTextMetrics = React.useMemo(() => {
      const mainLineHeight = 1.08;
      const subLineHeight = 1.02;
      const gap = placeholderSizeText
        ? Math.max(6, Math.round(placeholderLayout.fontSizeMain * 0.1))
        : 0;
      const mainHeight = placeholderLayout.fontSizeMain * mainLineHeight;
      const subHeight = placeholderSizeText
        ? placeholderLayout.fontSizeSub * subLineHeight
        : 0;
      const blockHeight = mainHeight + subHeight + gap;
      const blockTop = placeholderLayout.y - blockHeight / 2;

      return {
        mainLineHeight,
        subLineHeight,
        mainY: blockTop,
        subY: blockTop + mainHeight + gap,
      };
    }, [placeholderLayout, placeholderSizeText]);

    useEffect(() => {
      if (process.env.NEXT_PUBLIC_DEBUG_UV !== "true") return;
      console.log("[UV DEBUG] Placeholder computed", {
        placeholderSizeText,
        uvBounds,
        targetSize,
        canvas: { width, height },
      });
    }, [placeholderSizeText, uvBounds, targetSize, width, height]);

    const getImageBaseSize = useCallback(
      (layer: DesignLayer) => {
        const aspect = layer.imageAspect ?? 1;
        const base = IMAGE_BASE_SIZE;
        // imageAspect is width / height. Preserve proportions without stretching.
        const width = aspect >= 1 ? base : base * aspect;
        const height = aspect >= 1 ? base / aspect : base;
        return { width, height };
      },
      [IMAGE_BASE_SIZE],
    );

    const watermarkItems = React.useMemo(() => {
      const items: Array<{ x: number; y: number; flipped: boolean }> = [];
      // Constrain watermark to label area when UV bounds are known
      const startX = uvBounds
        ? uvBounds.min[0] * width - width * 0.15
        : -width * 0.5;
      const endX = uvBounds
        ? uvBounds.max[0] * width + width * 0.15
        : width * 1.5;
      const startY = uvBounds
        ? uvBounds.min[1] * height - height * 0.15
        : -height * 0.5;
      const endY = uvBounds
        ? uvBounds.max[1] * height + height * 0.15
        : height * 1.5;
      const rangeW = endX - startX;
      const rangeH = endY - startY;
      // Hidden 3D texture uses larger/fewer marks so they survive filtering
      // on curved meshes while also reducing draw cost.
      const density = renderFor3DTexture ? 0.34 : 0.18;
      const cellW = Math.max(
        renderFor3DTexture ? 120 : 48,
        Math.round(rangeW * density),
      );
      const cellH = Math.max(
        renderFor3DTexture ? 76 : 34,
        Math.round(rangeH * density),
      );
      for (let row = -1; row * cellH + startY <= endY + cellH; row++) {
        const rowOffsetX = row % 2 === 0 ? 0 : cellW * 0.5;
        for (let col = -1; col * cellW + startX <= endX + cellW; col++) {
          items.push({
            x: startX + col * cellW + rowOffsetX + cellW / 2,
            y: startY + row * cellH + cellH / 2,
            flipped: (row + col) % 2 !== 0,
          });
        }
      }
      return items;
    }, [width, height, uvBounds, renderFor3DTexture]);

    // Diamond cross-hatch lines (Pacdora style)
    const crossHatchLines = React.useMemo(() => {
      const lines: Array<{ points: number[] }> = [];
      const startX = uvBounds ? uvBounds.min[0] * width : 0;
      const endX = uvBounds ? uvBounds.max[0] * width : width;
      const startY = uvBounds ? uvBounds.min[1] * height : 0;
      const endY = uvBounds ? uvBounds.max[1] * height : height;
      const rangeW = endX - startX;
      const rangeH = endY - startY;
      // Hidden 3D texture uses a larger grid so lines remain visible after
      // texture filtering and perspective distortion on the model.
      const density = renderFor3DTexture ? 0.34 : 0.18;
      const cellW = Math.max(
        renderFor3DTexture ? 120 : 48,
        Math.round(rangeW * density),
      );
      const cellH = Math.max(
        renderFor3DTexture ? 76 : 34,
        Math.round(rangeH * density),
      );

      // Diagonal lines going top-left to bottom-right ( \ )
      for (
        let offset = -(rangeW + rangeH);
        offset <= rangeW + rangeH;
        offset += cellW
      ) {
        const x0 = startX + offset;
        const x1 = startX + offset + (cellW * rangeH) / cellH;
        lines.push({
          points: [x0, startY, x1, endY],
        });
      }
      // Diagonal lines going top-right to bottom-left ( / )
      for (
        let offset = -(rangeW + rangeH);
        offset <= rangeW + rangeH;
        offset += cellW
      ) {
        const x0 = endX - offset;
        const x1 = endX - offset - (cellW * rangeH) / cellH;
        lines.push({
          points: [x0, startY, x1, endY],
        });
      }
      return lines;
    }, [width, height, uvBounds, renderFor3DTexture]);

    const guideBoundsRect = React.useMemo(() => {
      const startX = uvBounds ? uvBounds.min[0] * width : 0;
      const endX = uvBounds ? uvBounds.max[0] * width : width;
      const startY = uvBounds ? uvBounds.min[1] * height : 0;
      const endY = uvBounds ? uvBounds.max[1] * height : height;
      return {
        x: startX,
        y: startY,
        width: Math.max(1, endX - startX),
        height: Math.max(1, endY - startY),
        endY,
      };
    }, [height, uvBounds, width]);

    const renderedCrossHatchLines = React.useMemo(() => {
      if (renderFor3DTexture) return crossHatchLines;
      // Editor mode: show a curated subset for a cleaner, more premium look.
      return crossHatchLines.filter((_, idx) => idx % 3 === 0);
    }, [crossHatchLines, renderFor3DTexture]);

    const guideWatermarkItems = React.useMemo(() => {
      if (renderFor3DTexture) return watermarkItems;
      const centerExclusionX = Math.max(placeholderLayout.width * 0.7, 180);
      const centerExclusionY = Math.max(
        placeholderLayout.fontSizeMain * 2.2,
        72,
      );
      const picks = new Map<
        string,
        { x: number; y: number; flipped: boolean }
      >();
      for (let idx = 0; idx < watermarkItems.length; idx++) {
        const pos = watermarkItems[idx];
        if (!pos || idx % 6 !== 0) continue;
        const dx = Math.abs(pos.x - placeholderLayout.x);
        const dy = Math.abs(pos.y - placeholderLayout.y);
        if (!(dx > centerExclusionX || dy > centerExclusionY)) continue;
        const key = `${pos.x < placeholderLayout.x ? "l" : "r"}${pos.y < placeholderLayout.y ? "t" : "b"}`;
        if (!picks.has(key)) picks.set(key, pos);
        if (picks.size >= 4) break;
      }
      return Array.from(picks.values());
    }, [placeholderLayout, renderFor3DTexture, watermarkItems]);

    // Counter to trigger canvas re-export when images finish loading
    const [imageLoadCounter, setImageLoadCounter] = useState(0);
    const handleImageLoaded = useCallback(() => {
      setImageLoadCounter((c) => c + 1);
    }, []);

    useEffect(() => {
      if (showWatermarkOverlay && watermarkImage) {
        setImageLoadCounter((c) => c + 1);
      }
    }, [showWatermarkOverlay, watermarkImage]);

    const getExportCanvas = useCallback(() => {
      if (!stageRef.current) return null;
      const safeScaleX = Math.max(viewportScaleX, 1e-6);
      const safeScaleY = Math.max(viewportScaleY, 1e-6);
      const sourceCanvas = stageRef.current.toCanvas({
        x: viewportOffsetX,
        y: viewportOffsetY,
        width: width * safeScaleX,
        height: height * safeScaleY,
        pixelRatio: 1,
        mimeType: "image/png",
      } as StageCanvasOptions);
      const out = document.createElement("canvas");
      out.width = Math.max(1, Math.round(width));
      out.height = Math.max(1, Math.round(height));
      const ctx = out.getContext("2d");
      if (!ctx) return sourceCanvas;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
      return out;
    }, [
      height,
      viewportOffsetX,
      viewportOffsetY,
      viewportScaleX,
      viewportScaleY,
      width,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        getCanvas: () => getExportCanvas(),
      }),
      [getExportCanvas],
    );

    // Use a ref for the callback to prevent infinite loops if the function identity changes
    const onUpdateRef = useRef(onTextureUpdate);
    onUpdateRef.current = onTextureUpdate;
    const labelFinishesKey = React.useMemo(
      () => labelFinishes.join("|"),
      [labelFinishes],
    );
    const extraFinishesKey = React.useMemo(
      () => extraFinishes.join("|"),
      [extraFinishes],
    );

    const exportRafRef = useRef<number | null>(null);
    const exportTimeoutRef = useRef<number | null>(null);
    const lastExportAtRef = useRef(0);
    const forceNextExportRef = useRef(false);
    const interactionActiveRef = useRef(false);
    const [isInteracting, setIsInteracting] = useState(false);
    const interactionStateRef = useRef<
      Map<
        string,
        { time: number; x: number; y: number; rotation: number; scale: number }
      >
    >(new Map());
    const transformSessionRef = useRef<{
      layerId: string;
      startScaleX: number;
      startScaleY: number;
      aspectRatio: number;
      activeAnchor: string | null;
    } | null>(null);

    // Reusable export function
    const exportTexture = useCallback(() => {
      if (!stageRef.current || !contentLayerRef.current) return;
      const uvLayer = uvLayerRef.current;
      const controlsLayer = controlsLayerRef.current;
      if (uvLayer) uvLayer.visible(false);
      if (controlsLayer) controlsLayer.visible(false);

      const canvas = getExportCanvas();
      if (uvLayer) uvLayer.visible(true);
      if (controlsLayer) controlsLayer.visible(true);
      if (!canvas) return;
      onUpdateRef.current(canvas);
    }, [getExportCanvas]);

    const clearScheduledExport = useCallback(() => {
      if (!isBrowser) return;
      if (exportRafRef.current !== null) {
        cancelAnimationFrame(exportRafRef.current);
        exportRafRef.current = null;
      }
      if (exportTimeoutRef.current !== null) {
        window.clearTimeout(exportTimeoutRef.current);
        exportTimeoutRef.current = null;
      }
    }, [isBrowser]);

    const scheduleTextureExport = useCallback(
      (immediate = false) => {
        if (!isBrowser) return;
        if (immediate) {
          forceNextExportRef.current = true;
        }
        if (
          exportRafRef.current !== null ||
          exportTimeoutRef.current !== null
        ) {
          return;
        }

        const run = () => {
          exportRafRef.current = null;
          const now = performance.now();
          // Adaptive throttling: longer intervals on low-end devices to avoid frame drops
          const isMobileDevice =
            typeof window !== "undefined" &&
            window.matchMedia("(max-width: 767px)").matches;
          const minInterval = forceNextExportRef.current
            ? 0
            : interactionActiveRef.current
              ? isMobileDevice
                ? 200
                : 130
              : isMobileDevice
                ? 120
                : 80;
          const elapsed = now - lastExportAtRef.current;

          if (elapsed < minInterval) {
            exportTimeoutRef.current = window.setTimeout(
              () => {
                exportTimeoutRef.current = null;
                exportRafRef.current = requestAnimationFrame(run);
              },
              Math.ceil(minInterval - elapsed),
            );
            return;
          }

          lastExportAtRef.current = now;
          forceNextExportRef.current = false;
          exportTexture();
        };

        exportRafRef.current = requestAnimationFrame(run);
      },
      [exportTexture, isBrowser],
    );

    useEffect(() => {
      scheduleTextureExport();
    }, [
      layers,
      imageLoadCounter,
      showWatermarkOverlay,
      uvBounds,
      targetSize,
      placeholderSizeText,
      placeholderTextColor,
      surfaceColorHint,
      forceLightWatermarkTheme,
      watermarkOpacity,
      resolvedWatermarkUrl,
      useLightWatermarkTheme,
      labelFinishesKey,
      extraFinishesKey,
      stickerMaterial,
      scheduleTextureExport,
    ]);

    useEffect(() => {
      return () => {
        clearScheduledExport();
      };
    }, [clearScheduledExport]);

    const checkDeselect = (e: EditorPointerEvent) => {
      // deselect when clicked on empty area
      const clickedOnEmpty = e.target === e.target.getStage();
      if (clickedOnEmpty) {
        onLayerSelect(null);
      }
    };

    // Attach Transformer to selected node
    useEffect(() => {
      const tr = transformerRef.current;
      if (!tr) return;
      if (!interactive) {
        tr.nodes([]);
        tr.getLayer()?.batchDraw();
        return;
      }
      if (selectedLayerId) {
        const node = layerNodesRef.current.get(selectedLayerId);
        if (node) {
          tr.nodes([node]);
          tr.forceUpdate();
          tr.getLayer()?.batchDraw();
          return;
        }
      }
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
    }, [selectedLayerId, layers, interactive, imageLoadCounter]);

    const shouldEmitInteractionUpdate = useCallback(
      (key: string, updates: Partial<DesignLayer>) => {
        const now = performance.now();
        const prev = interactionStateRef.current.get(key);
        const nextX =
          typeof updates.x === "number" ? updates.x : (prev?.x ?? 0);
        const nextY =
          typeof updates.y === "number" ? updates.y : (prev?.y ?? 0);
        const nextRotation =
          typeof updates.rotation === "number"
            ? updates.rotation
            : (prev?.rotation ?? 0);
        const nextScale =
          typeof updates.scale === "number"
            ? updates.scale
            : (prev?.scale ?? 1);

        if (prev) {
          const moved =
            Math.abs(nextX - prev.x) >
              (interactionActiveRef.current ? 2 : 1.1) ||
            Math.abs(nextY - prev.y) > (interactionActiveRef.current ? 2 : 1.1);
          const rotated = Math.abs(nextRotation - prev.rotation) > 0.3;
          const scaled = Math.abs(nextScale - prev.scale) > 0.006;
          if (!moved && !rotated && !scaled) return false;
          if (now - prev.time < (interactionActiveRef.current ? 110 : 75)) {
            return false;
          }
        }

        interactionStateRef.current.set(key, {
          time: now,
          x: nextX,
          y: nextY,
          rotation: nextRotation,
          scale: nextScale,
        });
        return true;
      },
      [],
    );

    const clearInteractionUpdateState = useCallback((key: string) => {
      interactionStateRef.current.delete(key);
    }, []);

    const setInteractionMode = useCallback((active: boolean) => {
      interactionActiveRef.current = active;
      setIsInteracting(active);
    }, []);

    const showEnhancedEffects = !interactive || !isInteracting;
    const visibleLayers = React.useMemo(
      () => layers.filter((layer) => layer.visible !== false),
      [layers],
    );
    const hasVisibleTextLayer = React.useMemo(
      () =>
        visibleLayers.some(
          (layer) => layer.type === "text" && layer.content.trim().length > 0,
        ),
      [visibleLayers],
    );
    const hasVisibleImageLayer = React.useMemo(
      () =>
        visibleLayers.some(
          (layer) => layer.type === "image" && layer.content.trim().length > 0,
        ),
      [visibleLayers],
    );
    const hasVisibleDesignContent = hasVisibleTextLayer || hasVisibleImageLayer;
    const shouldRenderFinishOverlays =
      showEnhancedEffects && visibleLayers.length <= 18;
    const guideLineColor = renderFor3DTexture
      ? useLightWatermarkTheme
        ? "#ffffff"
        : "#000000"
      : useLightWatermarkTheme
        ? "#f8fafc"
        : "#8f98a3";
    const guideLineOpacity = useLightWatermarkTheme
      ? Math.max(0.48, Math.min(0.82, watermarkOpacity * 1.95))
      : Math.max(0.34, Math.min(0.68, watermarkOpacity * 1.6));
    const guideLogoOpacity = useLightWatermarkTheme
      ? Math.max(0.36, Math.min(0.85, watermarkOpacity * 2.2))
      : Math.max(0.24, Math.min(0.7, watermarkOpacity * 1.8));
    const guideLineOpacityFinal = renderFor3DTexture
      ? Math.min(0.38, Math.max(0.14, guideLineOpacity * 0.42))
      : Math.min(0.22, Math.max(0.08, watermarkOpacity * 0.72));
    const guideLogoOpacityFinal = renderFor3DTexture
      ? Math.min(0.32, Math.max(0.1, guideLogoOpacity * 0.38))
      : Math.min(0.16, Math.max(0.05, watermarkOpacity * 0.56));
    const guideLineStrokeWidth = renderFor3DTexture
      ? Math.max(2, Math.round(width * 0.0012))
      : Math.max(2.5, Math.round(width * 0.0016));
    const placeholderGuideColor =
      placeholderTextColor || (useLightWatermarkTheme ? "#f8fafc" : "#111827");
    const placeholderMainOpacity = renderFor3DTexture ? 0.96 : 1;
    const placeholderSubOpacity = renderFor3DTexture ? 0.86 : 0.92;
    const canRenderGuideField = !renderFor3DTexture || Boolean(uvBounds);
    const layerViewportProps = React.useMemo(
      () => ({
        x: viewportOffsetX,
        y: viewportOffsetY,
        scaleX: viewportScaleX,
        scaleY: viewportScaleY,
      }),
      [viewportOffsetX, viewportOffsetY, viewportScaleX, viewportScaleY],
    );
    const uvLayerViewportProps = React.useMemo(
      () => ({
        x: viewportOffsetX,
        y: viewportOffsetY + height * viewportScaleY,
        scaleX: (width / 1024) * viewportScaleX,
        scaleY: (-height / 1024) * viewportScaleY,
      }),
      [
        viewportOffsetX,
        viewportOffsetY,
        viewportScaleX,
        viewportScaleY,
        width,
        height,
      ],
    );
    const selectedLayer = React.useMemo(
      () => layers.find((layer) => layer.id === selectedLayerId) ?? null,
      [layers, selectedLayerId],
    );
    const isSelectedImageLayer = selectedLayer?.type === "image";
    const transformerPadding = 0;
    const transformerRotateOffset = isSelectedImageLayer
      ? 50
      : selectedLayer
        ? 52
        : 48;
    const transformerAnchorSize = isSelectedImageLayer
      ? 16
      : selectedLayer
        ? 14
        : 12;
    const transformerEnabledAnchors = [
      "top-left",
      "top-right",
      "middle-left",
      "middle-right",
      "bottom-left",
      "bottom-right",
    ] as const;

    return (
      <div
        ref={containerRef}
        suppressHydrationWarning
        style={{
          width: matchContainerSize ? "100%" : `${width}px`,
          height: matchContainerSize ? "100%" : `${height}px`,
          overflow: "hidden",
          backgroundColor: "white",
          position: "relative",
        }}
      >
        <Stage
          width={stageWidth}
          height={stageHeight}
          onMouseDown={interactive ? checkDeselect : undefined}
          onTouchStart={interactive ? checkDeselect : undefined}
          ref={stageRef}
        >
          {uvOverlayUrl && (
            <Layer ref={uvLayerRef} listening={false} {...uvLayerViewportProps}>
              <URLImage
                src={uvOverlayUrl}
                x={0}
                y={0}
                width={1024}
                height={1024}
                opacity={0.35}
              />
            </Layer>
          )}
          <Layer
            ref={contentLayerRef}
            {...layerViewportProps}
            clipX={0}
            clipY={0}
            clipWidth={width}
            clipHeight={height}
          >
            {/* Sticker Background (behind content) */}
            {(() => {
              if (!stickerMaterial) return null;
              // Keep the 3D model clean before the user adds real content.
              // The editor can still show guides/placeholders separately.
              if (renderFor3DTexture && !hasVisibleDesignContent) return null;
              // Map materials to background colors
              // "Clear" means transparent (no rect)
              const mat = stickerMaterial.toLowerCase();
              if (mat === "clear" || mat === "transparent") return null;

              let fill = "#ffffff"; // Default White
              if (mat === "silver" || mat === "foil") fill = "#e2e2e2";
              if (mat === "gold") fill = "#ffd700"; // Simple gold approximation
              if (mat === "black" || mat === "vinyl") fill = "#202020";
              if (mat === "kraft") fill = "#d2b48c";
              if (mat === "holographic") fill = "#f0f0f0"; // Hard to simulate in 2D, use light grey

              // If we have UV bounds, use them; otherwise full size
              if (uvBounds) {
                // Calculate position and size using actual canvas dimensions
                const uvW = uvBounds.max[0] - uvBounds.min[0];
                const uvH = uvBounds.max[1] - uvBounds.min[1];
                const uvCenterX = uvBounds.center[0];
                const uvCenterY = uvBounds.center[1];

                const w = uvW * width;
                const h = uvH * height;
                const x = uvCenterX * width;
                const y = (1 - uvCenterY) * height; // Flip Y

                return (
                  <KonvaRect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    offsetX={w / 2}
                    offsetY={h / 2}
                    fill={fill}
                    fillPatternImage={
                      noisePattern
                        ? (noisePattern as unknown as HTMLImageElement)
                        : undefined
                    }
                    fillPatternScale={{ x: 1, y: 1 }}
                  />
                );
              } else {
                // Fallback: Fill whole area if no bounds known (unlikely if target found)
                return (
                  <KonvaRect
                    width={width}
                    height={height}
                    fill={fill}
                    fillPatternImage={
                      noisePattern
                        ? (noisePattern as unknown as HTMLImageElement)
                        : undefined
                    }
                    fillPatternScale={{ x: 1, y: 1 }}
                  />
                );
              }
            })()}

            {visibleLayers.map((layer, i) => {
              const isSelected = layer.id === selectedLayerId;

              // Compute unscaled bounding size for position clamping.
              const layerScaleX = layer.scaleX ?? layer.scale;
              const layerScaleY = layer.scaleY ?? layer.scale;
              let layerNodeW: number;
              let layerNodeH: number;
              if (layer.type === "image") {
                const { width: bw, height: bh } = getImageBaseSize(layer);
                layerNodeW = bw * Math.abs(layerScaleX);
                layerNodeH = bh * Math.abs(layerScaleY);
              } else {
                const fs = layer.fontSize || 24;
                layerNodeW =
                  fs * (layer.content.length * 0.6) * Math.abs(layerScaleX);
                layerNodeH = fs * Math.abs(layerScaleY);
              }

              const applyRaised =
                showEnhancedEffects && extraFinishes.includes("3D Raised UV");
              const applyFoil =
                showEnhancedEffects && extraFinishes.includes("Spot Foil");

              const getTextFillProps = () => {
                if (!applyFoil) {
                  return { fill: layer.color || "black" };
                }

                return {
                  fillLinearGradientStartPoint: { x: -200, y: 0 },
                  fillLinearGradientEndPoint: { x: 200, y: 0 },
                  fillLinearGradientColorStops: foilGradientStops,
                  fillAfterStrokeEnabled: true,
                } as const;
              };

              // Layer props - Enable dragging in 2D editor
              const sharedProps = {
                id: layer.id,
                x: layer.x,
                y: layer.y,
                rotation: layer.rotation,
                scaleX: layer.scaleX ?? layer.scale,
                scaleY: layer.scaleY ?? layer.scale,
                draggable: interactive && !layer.locked,
                ref: (node: Konva.Node | null) => {
                  if (node) {
                    layerNodesRef.current.set(layer.id, node);
                  } else {
                    layerNodesRef.current.delete(layer.id);
                  }
                },
                onClick: interactive
                  ? () => onLayerSelect(layer.id)
                  : undefined,
                onTap: interactive ? () => onLayerSelect(layer.id) : undefined,
                onDragMove: interactive
                  ? (e: EditorTransformEvent) => {
                      const node = e.target;
                      const clamped = clampNodePosition(
                        node.x(),
                        node.y(),
                        layerNodeW,
                        layerNodeH,
                        node.rotation(),
                      );
                      node.x(clamped.x);
                      node.y(clamped.y);
                      const key = `drag:${layer.id}`;
                      const updates = {
                        x: clamped.x,
                        y: clamped.y,
                        rotation: layer.rotation,
                        scale: layer.scale,
                      };
                      if (!shouldEmitInteractionUpdate(key, updates)) return;
                      onLayerUpdate(layer.id, {
                        x: clamped.x,
                        y: clamped.y,
                      });
                    }
                  : undefined,
                onDragStart: interactive
                  ? () => {
                      setInteractionMode(true);
                    }
                  : undefined,
                onDragEnd: interactive
                  ? (e: EditorTransformEvent) => {
                      setInteractionMode(false);
                      clearInteractionUpdateState(`drag:${layer.id}`);
                      const node = e.target;
                      const clamped = clampNodePosition(
                        node.x(),
                        node.y(),
                        layerNodeW,
                        layerNodeH,
                        node.rotation(),
                      );
                      node.x(clamped.x);
                      node.y(clamped.y);
                      onLayerUpdate(layer.id, {
                        x: clamped.x,
                        y: clamped.y,
                      });
                      scheduleTextureExport(true);
                    }
                  : undefined,
                onTransform: interactive
                  ? (e: EditorTransformEvent) => {
                      const node = e.target;
                      let liveScaleX = clampSignedScale(node.scaleX());
                      let liveScaleY = clampSignedScale(node.scaleY());

                      if (layer.type === "image") {
                        const tr = transformerRef.current;
                        const activeAnchor =
                          tr?.getActiveAnchor?.() ??
                          transformSessionRef.current?.activeAnchor ??
                          null;
                        const existingSession =
                          transformSessionRef.current?.layerId === layer.id
                            ? transformSessionRef.current
                            : null;
                        const startScaleX =
                          existingSession?.startScaleX ?? liveScaleX;
                        const startScaleY =
                          existingSession?.startScaleY ?? liveScaleY;
                        const aspectRatio =
                          existingSession?.aspectRatio ??
                          Math.max(
                            1e-6,
                            Math.abs(startScaleX) /
                              Math.max(Math.abs(startScaleY), 1e-6),
                          );

                        if (
                          activeAnchor === "middle-left" ||
                          activeAnchor === "middle-right"
                        ) {
                          liveScaleY = clampSignedScale(startScaleY);
                          node.scaleY(liveScaleY);
                        } else if (
                          activeAnchor === "top-left" ||
                          activeAnchor === "top-right" ||
                          activeAnchor === "bottom-left" ||
                          activeAnchor === "bottom-right"
                        ) {
                          const ySign = liveScaleY < 0 ? -1 : 1;
                          const constrainedAbsY =
                            Math.max(Math.abs(liveScaleX), 1e-6) / aspectRatio;
                          liveScaleY = clampSignedScale(
                            ySign * constrainedAbsY,
                          );
                          node.scaleY(liveScaleY);
                        }

                        transformSessionRef.current = {
                          layerId: layer.id,
                          startScaleX,
                          startScaleY,
                          aspectRatio,
                          activeAnchor,
                        };
                      }

                      // Geometric mean as the legacy uniform-scale value
                      const newScale = Math.sqrt(
                        Math.abs(liveScaleX) * Math.abs(liveScaleY),
                      );
                      // Recompute effective node size with live scales
                      let curNodeW: number;
                      let curNodeH: number;
                      if (layer.type === "image") {
                        const { width: bw, height: bh } =
                          getImageBaseSize(layer);
                        curNodeW = bw * Math.abs(liveScaleX);
                        curNodeH = bh * Math.abs(liveScaleY);
                      } else {
                        const fs = layer.fontSize || 24;
                        curNodeW =
                          fs *
                          (layer.content.length * 0.6) *
                          Math.abs(liveScaleX);
                        curNodeH = fs * Math.abs(liveScaleY);
                      }
                      const clamped = clampNodePosition(
                        node.x(),
                        node.y(),
                        curNodeW,
                        curNodeH,
                        node.rotation(),
                      );
                      node.x(clamped.x);
                      node.y(clamped.y);
                      const updates = {
                        x: clamped.x,
                        y: clamped.y,
                        rotation: node.rotation(),
                        scale: newScale,
                      };
                      if (
                        !shouldEmitInteractionUpdate(
                          `transform:${layer.id}`,
                          updates,
                        )
                      ) {
                        return;
                      }
                      onLayerUpdate(layer.id, {
                        ...updates,
                        scaleX: liveScaleX,
                        scaleY: liveScaleY,
                      });
                    }
                  : undefined,
                onTransformStart: interactive
                  ? (e: EditorTransformEvent) => {
                      setInteractionMode(true);
                      if (layer.type === "image") {
                        const node = e.target;
                        const startScaleX = node.scaleX();
                        const startScaleY = node.scaleY();
                        transformSessionRef.current = {
                          layerId: layer.id,
                          startScaleX,
                          startScaleY,
                          aspectRatio:
                            Math.max(1e-6, Math.abs(startScaleX)) /
                            Math.max(1e-6, Math.abs(startScaleY)),
                          activeAnchor:
                            transformerRef.current?.getActiveAnchor?.() ?? null,
                        };
                      } else {
                        transformSessionRef.current = null;
                      }
                    }
                  : undefined,
                onTransformEnd: interactive
                  ? (e: EditorTransformEvent) => {
                      setInteractionMode(false);
                      const node = e.target;
                      let finalScaleX = clampSignedScale(node.scaleX());
                      let finalScaleY = clampSignedScale(node.scaleY());

                      if (layer.type === "image") {
                        const activeAnchor =
                          transformerRef.current?.getActiveAnchor?.() ??
                          transformSessionRef.current?.activeAnchor ??
                          null;
                        const session =
                          transformSessionRef.current?.layerId === layer.id
                            ? transformSessionRef.current
                            : null;
                        const startScaleY = session?.startScaleY ?? finalScaleY;
                        const aspectRatio =
                          session?.aspectRatio ??
                          Math.max(
                            1e-6,
                            Math.abs(finalScaleX) /
                              Math.max(Math.abs(finalScaleY), 1e-6),
                          );

                        if (
                          activeAnchor === "middle-left" ||
                          activeAnchor === "middle-right"
                        ) {
                          finalScaleY = clampSignedScale(startScaleY);
                        } else if (
                          activeAnchor === "top-left" ||
                          activeAnchor === "top-right" ||
                          activeAnchor === "bottom-left" ||
                          activeAnchor === "bottom-right"
                        ) {
                          const ySign = finalScaleY < 0 ? -1 : 1;
                          finalScaleY = clampSignedScale(
                            ySign *
                              (Math.max(Math.abs(finalScaleX), 1e-6) /
                                aspectRatio),
                          );
                        }

                        node.scaleY(finalScaleY);
                      }

                      // Geometric mean for backward-compat uniform scale
                      const finalScale = Math.sqrt(
                        Math.abs(finalScaleX) * Math.abs(finalScaleY),
                      );
                      // Clamp position after final transform
                      let endNodeW: number;
                      let endNodeH: number;
                      if (layer.type === "image") {
                        const { width: bw, height: bh } =
                          getImageBaseSize(layer);
                        endNodeW = bw * Math.abs(finalScaleX);
                        endNodeH = bh * Math.abs(finalScaleY);
                      } else {
                        const fs = layer.fontSize || 24;
                        endNodeW =
                          fs *
                          (layer.content.length * 0.6) *
                          Math.abs(finalScaleX);
                        endNodeH = fs * Math.abs(finalScaleY);
                      }
                      const endClamped = clampNodePosition(
                        node.x(),
                        node.y(),
                        endNodeW,
                        endNodeH,
                        node.rotation(),
                      );
                      node.x(endClamped.x);
                      node.y(endClamped.y);
                      onLayerUpdate(layer.id, {
                        x: endClamped.x,
                        y: endClamped.y,
                        rotation: node.rotation(),
                        scale: finalScale,
                        scaleX: finalScaleX,
                        scaleY: finalScaleY,
                      });
                      // Keep node in sync so no flicker on re-render
                      node.scaleX(finalScaleX);
                      node.scaleY(finalScaleY);
                      transformSessionRef.current = null;
                      clearInteractionUpdateState(`transform:${layer.id}`);
                      scheduleTextureExport(true);
                    }
                  : undefined,
              };

              if (layer.type === "image") {
                const { width: baseW, height: baseH } = getImageBaseSize(layer);
                return (
                  <KonvaGroup key={layer.id} {...sharedProps}>
                    <URLImage
                      src={layer.content}
                      width={baseW}
                      height={baseH}
                      offsetX={baseW / 2}
                      offsetY={baseH / 2}
                      opacity={layer.opacity ?? 1}
                      shadowColor="rgba(0,0,0,0)"
                      shadowBlur={0}
                      shadowOffset={{ x: 0, y: 0 }}
                      shadowOpacity={0}
                      cornerRadius={8}
                      onLoadCallback={handleImageLoaded}
                    />
                    {(applyFoil || applyRaised) && (
                      <KonvaRect
                        width={baseW}
                        height={baseH}
                        offsetX={baseW / 2}
                        offsetY={baseH / 2}
                        fillLinearGradientStartPoint={{ x: -baseW / 2, y: 0 }}
                        fillLinearGradientEndPoint={{
                          x: baseW / 2,
                          y: baseH / 2,
                        }}
                        fillLinearGradientColorStops={[
                          0,
                          "rgba(0,0,0,0.18)",
                          0.5,
                          "rgba(0,0,0,0)",
                          1,
                          "rgba(255,255,255,0.18)",
                        ]}
                        opacity={applyFoil ? 0.28 : 0.18}
                        globalCompositeOperation="overlay"
                      />
                    )}
                    {!applyFoil && (
                      <KonvaRect
                        width={baseW}
                        height={baseH}
                        offsetX={baseW / 2}
                        offsetY={baseH / 2}
                        fillLinearGradientStartPoint={{
                          x: -baseW / 2,
                          y: -baseH / 2,
                        }}
                        fillLinearGradientEndPoint={{
                          x: baseW / 2,
                          y: baseH / 2,
                        }}
                        fillLinearGradientColorStops={[
                          0,
                          "rgba(255,255,255,0.08)",
                          0.5,
                          "rgba(255,255,255,0)",
                          1,
                          "rgba(0,0,0,0.12)",
                        ]}
                        opacity={0.4}
                        globalCompositeOperation="overlay"
                      />
                    )}
                    {applyRaised && (
                      <KonvaRect
                        width={baseW * 1.02}
                        height={baseH * 1.02}
                        offsetX={(baseW * 1.02) / 2}
                        offsetY={(baseH * 1.02) / 2}
                        stroke="rgba(255,255,255,0.35)"
                        strokeWidth={2}
                        opacity={0.4}
                      />
                    )}
                    {applyFoil && (
                      <KonvaRect
                        width={baseW}
                        height={baseH}
                        offsetX={baseW / 2}
                        offsetY={baseH / 2}
                        fillLinearGradientStartPoint={{ x: -baseW / 2, y: 0 }}
                        fillLinearGradientEndPoint={{ x: baseW / 2, y: 0 }}
                        fillLinearGradientColorStops={foilGradientStops}
                        opacity={0.3}
                        globalCompositeOperation="soft-light"
                      />
                    )}
                    {applyFoil && foilLinePattern && (
                      <KonvaRect
                        width={baseW}
                        height={baseH}
                        offsetX={baseW / 2}
                        offsetY={baseH / 2}
                        fillPatternImage={
                          foilLinePattern as unknown as HTMLImageElement
                        }
                        fillPatternScale={{ x: 0.6, y: 0.6 }}
                        rotation={12}
                        opacity={0.25}
                        globalCompositeOperation="screen"
                      />
                    )}
                  </KonvaGroup>
                );
              } else {
                return (
                  <KonvaGroup key={layer.id} {...sharedProps}>
                    {(applyFoil || applyRaised) && (
                      <KonvaText
                        text={layer.content}
                        fontSize={layer.fontSize || 24}
                        fontFamily={layer.fontFamily || "Poppins, sans-serif"}
                        fontStyle="bold"
                        fill={
                          applyFoil
                            ? "rgba(255,255,255,0.3)"
                            : "rgba(0,0,0,0.35)"
                        }
                        opacity={0.6}
                        offsetX={
                          (layer.fontSize || 24) * (layer.content.length * 0.3)
                        }
                        offsetY={(layer.fontSize || 24) / 2}
                        x={2}
                        y={-2}
                        shadowColor="rgba(0,0,0,0)"
                        shadowBlur={0}
                        shadowOffset={{ x: 0, y: 0 }}
                        shadowOpacity={0}
                      />
                    )}
                    <KonvaText
                      text={layer.content}
                      fontSize={layer.fontSize || 24}
                      fontFamily={layer.fontFamily || "Poppins, sans-serif"}
                      fontStyle="bold"
                      {...getTextFillProps()}
                      stroke={
                        applyFoil ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.35)"
                      }
                      strokeWidth={applyFoil ? 2 : applyRaised ? 1.5 : 0.8}
                      opacity={layer.opacity ?? 1}
                      align="center"
                      verticalAlign="middle"
                      offsetX={
                        (layer.fontSize || 24) * (layer.content.length * 0.3)
                      }
                      offsetY={(layer.fontSize || 24) / 2}
                      shadowColor="rgba(0,0,0,0)"
                      shadowBlur={0}
                      shadowOffset={{ x: 0, y: 0 }}
                      shadowOpacity={0}
                    />
                  </KonvaGroup>
                );
              }
            })}
          </Layer>

          {/* Finish Overlays (visual only, no 3D material change) */}
          {shouldRenderFinishOverlays &&
            (() => {
              const overlays: Array<{
                key: string;
                config: React.ComponentProps<typeof KonvaRect>;
              }> = [];

              const areaX = finishArea.x;
              const areaY = finishArea.y;
              const areaW = finishArea.width;
              const areaH = finishArea.height;

              const addOverlay = (
                key: string,
                config: React.ComponentProps<typeof KonvaRect>,
              ) => overlays.push({ key, config });

              const hasGloss = labelFinishes.some((f) =>
                ["Gloss UV", "Gloss Laminated", "Gloss"].includes(f),
              );
              const hasSpotGloss = labelFinishes.includes("Spot Gloss");
              const hasMatte = labelFinishes.includes("Matte Lamination");
              const hasSoftTouch = labelFinishes.includes(
                "Softouch Lamination",
              );
              const hasDrip = labelFinishes.includes("Drip Off");
              const hasSatin = labelFinishes.includes("Satin");
              const isHolographic =
                (stickerMaterial || "").toLowerCase() === "holographic";

              if (hasGloss || hasSatin) {
                addOverlay("gloss", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: {
                    x: -areaW / 2,
                    y: -areaH / 2,
                  },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0.35)",
                    0.5,
                    "rgba(255,255,255,0.1)",
                    1,
                    "rgba(255,255,255,0.45)",
                  ],
                  opacity: hasSatin ? 0.2 : 0.35,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
                addOverlay("gloss-spec", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: {
                    x: -areaW / 3,
                    y: -areaH / 1.5,
                  },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: areaH / 3 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0)",
                    0.15,
                    "rgba(255,255,255,0.55)",
                    0.3,
                    "rgba(255,255,255,0)",
                    0.45,
                    "rgba(255,255,255,0.35)",
                    1,
                    "rgba(255,255,255,0)",
                  ],
                  rotation: 12,
                  opacity: hasSatin ? 0.12 : 0.2,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
              }

              if (hasSpotGloss) {
                addOverlay("spot-gloss", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: { x: -areaW / 2, y: 0 },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: 0 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0)",
                    0.15,
                    "rgba(255,255,255,0.35)",
                    0.3,
                    "rgba(255,255,255,0)",
                    0.45,
                    "rgba(255,255,255,0.35)",
                    0.6,
                    "rgba(255,255,255,0)",
                    0.75,
                    "rgba(255,255,255,0.35)",
                    1,
                    "rgba(255,255,255,0)",
                  ],
                  opacity: 0.22,
                  rotation: 18,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
                addOverlay("spot-gloss-bands", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: {
                    x: -areaW / 2,
                    y: -areaH / 2,
                  },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0)",
                    0.1,
                    "rgba(255,255,255,0.28)",
                    0.2,
                    "rgba(255,255,255,0)",
                    0.3,
                    "rgba(255,255,255,0.24)",
                    0.4,
                    "rgba(255,255,255,0)",
                    0.5,
                    "rgba(255,255,255,0.2)",
                    1,
                    "rgba(255,255,255,0)",
                  ],
                  rotation: -10,
                  opacity: 0.18,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
              }

              if (hasMatte) {
                addOverlay("matte", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fill: "rgba(0,0,0,0.08)",
                  globalCompositeOperation: "multiply",
                  listening: false,
                });
                addOverlay("matte-vignette", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: { x: 0, y: -areaH / 2 },
                  fillLinearGradientEndPoint: { x: 0, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(0,0,0,0.12)",
                    0.5,
                    "rgba(0,0,0,0.02)",
                    1,
                    "rgba(0,0,0,0.12)",
                  ],
                  opacity: 0.22,
                  globalCompositeOperation: "multiply",
                  listening: false,
                });
              }

              if (hasSoftTouch) {
                addOverlay("soft-touch", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: { x: 0, y: -areaH / 2 },
                  fillLinearGradientEndPoint: { x: 0, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,236,240,0.24)",
                    1,
                    "rgba(228,228,255,0.24)",
                  ],
                  opacity: 0.35,
                  listening: false,
                });
                addOverlay("soft-touch-sheen", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: { x: -areaW / 2, y: 0 },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: 0 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0.08)",
                    0.5,
                    "rgba(255,255,255,0.18)",
                    1,
                    "rgba(255,255,255,0.08)",
                  ],
                  opacity: 0.25,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
              }

              if (hasDrip) {
                addOverlay("drip-off", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: { x: -areaW / 2, y: 0 },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0.18)",
                    0.5,
                    "rgba(255,255,255,0)",
                    1,
                    "rgba(0,0,0,0.08)",
                  ],
                  opacity: 0.4,
                  listening: false,
                });
                addOverlay("drip-off-edge", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: { x: areaW / 2, y: -areaH / 2 },
                  fillLinearGradientEndPoint: { x: -areaW / 2, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0.2)",
                    0.4,
                    "rgba(255,255,255,0)",
                    1,
                    "rgba(0,0,0,0.12)",
                  ],
                  opacity: 0.32,
                  globalCompositeOperation: "overlay",
                  listening: false,
                });
              }

              if (isHolographic) {
                addOverlay("holo", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: {
                    x: -areaW / 2,
                    y: -areaH / 2,
                  },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,0,138,0.25)",
                    0.25,
                    "rgba(0,200,255,0.25)",
                    0.5,
                    "rgba(148,0,255,0.25)",
                    0.75,
                    "rgba(255,255,0,0.25)",
                    1,
                    "rgba(0,255,200,0.25)",
                  ],
                  opacity: 0.28,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
                addOverlay("holo-bands", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillLinearGradientStartPoint: {
                    x: -areaW / 2,
                    y: -areaH / 2,
                  },
                  fillLinearGradientEndPoint: { x: areaW / 2, y: areaH / 2 },
                  fillLinearGradientColorStops: [
                    0,
                    "rgba(255,255,255,0.15)",
                    0.25,
                    "rgba(0,0,0,0)",
                    0.35,
                    "rgba(255,255,255,0.2)",
                    0.45,
                    "rgba(0,0,0,0)",
                    0.6,
                    "rgba(255,255,255,0.18)",
                    1,
                    "rgba(0,0,0,0)",
                  ],
                  rotation: 15,
                  opacity: 0.35,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
                if (sparklePattern) {
                  addOverlay("holo-sparkle", {
                    x: areaX,
                    y: areaY,
                    width: areaW,
                    height: areaH,
                    offsetX: areaW / 2,
                    offsetY: areaH / 2,
                    fillPatternImage:
                      sparklePattern as unknown as HTMLImageElement,
                    fillPatternScale: { x: 0.9, y: 0.9 },
                    opacity: 0.28,
                    globalCompositeOperation: "screen",
                    listening: false,
                  });
                }
              }

              if (
                (hasSpotGloss || hasGloss || hasSatin || isHolographic) &&
                foilLinePattern
              ) {
                addOverlay("foil-lines", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillPatternImage:
                    foilLinePattern as unknown as HTMLImageElement,
                  fillPatternScale: { x: 0.8, y: 0.8 },
                  rotation: 18,
                  opacity: 0.14,
                  globalCompositeOperation: "screen",
                  listening: false,
                });
              }

              if (microNoisePattern) {
                addOverlay("micro-noise", {
                  x: areaX,
                  y: areaY,
                  width: areaW,
                  height: areaH,
                  offsetX: areaW / 2,
                  offsetY: areaH / 2,
                  fillPatternImage:
                    microNoisePattern as unknown as HTMLImageElement,
                  opacity: 0.18,
                  globalCompositeOperation: "overlay",
                  listening: false,
                });
              }

              if (!overlays.length) return null;

              return (
                <Layer listening={false} {...layerViewportProps}>
                  {overlays.map(({ key, config }) => (
                    <KonvaRect key={key} {...config} />
                  ))}
                </Layer>
              );
            })()}

          {/* Watermark Overlay (exported into texture) */}
          {showWatermarkOverlay &&
            showEnhancedEffects &&
            !hasVisibleDesignContent && (
              <Layer
                ref={watermarkLayerRef}
                listening={false}
                {...layerViewportProps}
              >
                {/* Diamond Cross-Hatch Lines (Pacdora-style visible guide pattern) */}
                <KonvaGroup
                  opacity={1}
                  clipFunc={(ctx: ClipFuncContext) => {
                    // Outer boundary + reserved holes for logos and placeholder text
                    // so guide lines don't collide with the visual marks/content.
                    ctx.moveTo(0, 0);
                    ctx.lineTo(width, 0);
                    ctx.lineTo(width, height);
                    ctx.lineTo(0, height);
                    ctx.closePath();

                    // In hidden 3D texture renders we keep line visibility high.
                    // Dense logo holes can erase almost all lines on short labels.
                    if (!renderFor3DTexture) {
                      const wmSize = Math.round(width * 0.055);
                      const ratio = watermarkImage
                        ? watermarkImage.height / watermarkImage.width
                        : 0.5;
                      const wmH = Math.round(wmSize * ratio);
                      const logoPad = Math.round(wmSize * 0.12);
                      for (const pos of guideWatermarkItems) {
                        const lx = pos.x - wmSize / 2 - logoPad;
                        const ly = pos.y - wmH / 2 - logoPad;
                        const lw = wmSize + logoPad * 2;
                        const lh = wmH + logoPad * 2;
                        // Counter-clockwise rect = exclusion hole
                        ctx.moveTo(lx, ly);
                        ctx.lineTo(lx, ly + lh);
                        ctx.lineTo(lx + lw, ly + lh);
                        ctx.lineTo(lx + lw, ly);
                        ctx.closePath();
                      }
                    }

                    const textHoleW = Math.min(
                      Math.max(placeholderLayout.width * 0.82, 220),
                      width * 0.92,
                    );
                    const textHoleH = Math.max(
                      placeholderLayout.fontSizeMain *
                        (placeholderSizeText ? 2.9 : 2.2),
                      placeholderLayout.fontSizeSub *
                        (placeholderSizeText ? 3.6 : 1.6),
                      placeholderSizeText ? 80 : 58,
                    );
                    const tx = placeholderLayout.x - textHoleW / 2;
                    const ty = placeholderLayout.y - textHoleH / 2;
                    ctx.moveTo(tx, ty);
                    ctx.lineTo(tx, ty + textHoleH);
                    ctx.lineTo(tx + textHoleW, ty + textHoleH);
                    ctx.lineTo(tx + textHoleW, ty);
                    ctx.closePath();
                  }}
                >
                  {canRenderGuideField &&
                    renderedCrossHatchLines.map((line, idx) => (
                      <KonvaLine
                        key={`xh-${idx}`}
                        points={line.points}
                        stroke={guideLineColor}
                        strokeWidth={guideLineStrokeWidth}
                        lineCap={renderFor3DTexture ? "butt" : "round"}
                        lineJoin={renderFor3DTexture ? "miter" : "round"}
                        dash={renderFor3DTexture ? undefined : [16, 12]}
                        opacity={guideLineOpacityFinal}
                      />
                    ))}
                </KonvaGroup>

                {/* Repeating Logo Pattern (on top of lines) */}
                {canRenderGuideField && watermarkImage && (
                  <KonvaGroup opacity={1}>
                    {guideWatermarkItems.map((pos, idx) => {
                      const wmSize = Math.round(width * 0.055);
                      const wmScale = renderFor3DTexture
                        ? 1.25
                        : 0.88 + (idx % 3) * 0.08;
                      const finalWmSize = Math.round(wmSize * wmScale);
                      const wmH =
                        finalWmSize *
                        (watermarkImage.height / watermarkImage.width);
                      const shouldFlipLogo = false;
                      const logoOpacity = renderFor3DTexture
                        ? guideLogoOpacityFinal
                        : guideLogoOpacityFinal * (idx % 2 === 0 ? 0.9 : 0.68);
                      return (
                        <KonvaImage
                          key={`wm-${idx}`}
                          image={watermarkImage}
                          x={
                            shouldFlipLogo
                              ? pos.x + finalWmSize / 2
                              : pos.x - finalWmSize / 2
                          }
                          y={pos.y - wmH / 2}
                          width={finalWmSize}
                          height={wmH}
                          rotation={0}
                          scaleX={shouldFlipLogo ? -1 : 1}
                          opacity={logoOpacity}
                        />
                      );
                    })}
                  </KonvaGroup>
                )}

                {/* Soft polish wash for editor mode to reduce visual harshness */}
                {!renderFor3DTexture && canRenderGuideField && (
                  <KonvaRect
                    x={guideBoundsRect.x}
                    y={guideBoundsRect.y}
                    width={guideBoundsRect.width}
                    height={guideBoundsRect.height}
                    listening={false}
                    fillLinearGradientStartPoint={{
                      x: guideBoundsRect.x,
                      y: guideBoundsRect.y,
                    }}
                    fillLinearGradientEndPoint={{
                      x: guideBoundsRect.x,
                      y: guideBoundsRect.endY,
                    }}
                    fillLinearGradientColorStops={[
                      0,
                      "rgba(255,255,255,0.62)",
                      0.14,
                      "rgba(255,255,255,0.18)",
                      0.5,
                      "rgba(255,255,255,0.03)",
                      0.86,
                      "rgba(255,255,255,0.18)",
                      1,
                      "rgba(255,255,255,0.62)",
                    ]}
                  />
                )}

                {/* Central Placeholder Text */}
                <KonvaGroup>
                  <KonvaText
                    text="Upload your images"
                    x={placeholderLayout.x}
                    y={placeholderTextMetrics.mainY}
                    offsetX={placeholderLayout.width / 2}
                    width={placeholderLayout.width}
                    fontFamily="Poppins, sans-serif"
                    fontSize={placeholderLayout.fontSizeMain}
                    fontStyle="bold"
                    align="center"
                    lineHeight={placeholderTextMetrics.mainLineHeight}
                    fill={placeholderGuideColor}
                    opacity={placeholderMainOpacity}
                    strokeEnabled={false}
                    shadowOpacity={0}
                  />
                  {placeholderSizeText ? (
                    <KonvaText
                      text={placeholderSizeText}
                      x={placeholderLayout.x}
                      y={placeholderTextMetrics.subY}
                      offsetX={placeholderLayout.width / 2}
                      width={placeholderLayout.width}
                      fontFamily="Poppins, sans-serif"
                      fontSize={placeholderLayout.fontSizeSub}
                      fontStyle="bold"
                      align="center"
                      lineHeight={placeholderTextMetrics.subLineHeight}
                      fill={placeholderGuideColor}
                      opacity={placeholderSubOpacity}
                      strokeEnabled={false}
                      shadowOpacity={0}
                    />
                  ) : null}
                </KonvaGroup>
              </Layer>
            )}

          {/* Transformer Layer - NOT exported to texture */}
          {interactive && (
            <Layer
              ref={controlsLayerRef}
              listening={true}
              {...layerViewportProps}
            >
              <KonvaTransformer
                ref={transformerRef}
                rotateEnabled={true}
                // Reference-image controls:
                // 6 resize anchors (4 corners + middle-left + middle-right)
                // + 1 rotation anchor at top-center.
                // Corners → proportional scaling; middle L/R → horizontal stretch.
                // We enforce anchor-specific behavior in onTransform:
                // corners => proportional, middle left/right => horizontal stretch.
                keepRatio={false}
                centeredScaling={false}
                enabledAnchors={[...transformerEnabledAnchors]}
                anchorSize={transformerAnchorSize}
                anchorCornerRadius={0}
                anchorStroke="#4da3ff"
                anchorFill="#ffffff"
                anchorStrokeWidth={2}
                borderStroke="#4da3ff"
                borderStrokeWidth={2}
                borderDash={[10, 6]}
                rotateAnchorOffset={transformerRotateOffset}
                rotateAnchorCursor="grab"
                rotateLineVisible={true}
                padding={transformerPadding}
                flipEnabled={false}
                ignoreStroke={true}
                shouldOverdrawWholeArea={false}
                useSingleNodeRotation={true}
                anchorStyleFunc={(anchor: Konva.Shape) => {
                  const rect = anchor as unknown as Konva.Rect;
                  if (anchor.hasName("rotater")) {
                    rect.cornerRadius(999);
                    anchor.fill("#0b84ff");
                    anchor.stroke("#0b84ff");
                    anchor.strokeWidth(2.5);
                    anchor.width(30);
                    anchor.height(30);
                    anchor.offsetX(15);
                    anchor.offsetY(15);
                    if (
                      typeof (anchor as Konva.Shape).fillPatternImage ===
                      "function"
                    ) {
                      if (
                        typeof (anchor as Konva.Shape).fillPriority ===
                        "function"
                      ) {
                        (anchor as Konva.Shape).fillPriority("pattern");
                      }
                      (anchor as Konva.Shape).fillPatternImage(
                        (rotateAnchorIconImage as unknown as HTMLImageElement) ||
                          null,
                      );
                      if (
                        typeof (anchor as Konva.Shape).fillPatternScale ===
                        "function"
                      ) {
                        (anchor as Konva.Shape).fillPatternScale({
                          x: 0.96,
                          y: 0.96,
                        });
                      }
                      if (
                        typeof (anchor as Konva.Shape).fillPatternOffset ===
                        "function"
                      ) {
                        (anchor as Konva.Shape).fillPatternOffset({
                          x: 12.5,
                          y: 12.5,
                        });
                      }
                      (anchor as Konva.Shape).fillPatternRepeat("no-repeat");
                    }
                    anchor.shadowColor("rgba(11,132,255,0.30)");
                    anchor.shadowBlur(10);
                    anchor.shadowOpacity(0.9);
                    anchor.shadowOffset({ x: 0, y: 2 });
                  } else {
                    rect.cornerRadius(3);
                    anchor.fill("#ffffff");
                    anchor.stroke("#4da3ff");
                    anchor.strokeWidth(2);
                    anchor.width(13);
                    anchor.height(13);
                    anchor.offsetX(6.5);
                    anchor.offsetY(6.5);
                    if (
                      typeof (anchor as Konva.Shape).fillPatternImage ===
                      "function"
                    ) {
                      (anchor as Konva.Shape).fillPatternImage(null);
                    }
                    if (
                      typeof (anchor as Konva.Shape).fillPriority === "function"
                    ) {
                      (anchor as Konva.Shape).fillPriority("color");
                    }
                    anchor.shadowColor("rgba(77,163,255,0.18)");
                    anchor.shadowBlur(4);
                    anchor.shadowOpacity(0.75);
                    anchor.shadowOffset({ x: 0, y: 1 });
                  }
                }}
                boundBoxFunc={(oldBox, newBox) => {
                  // Limit minimum size
                  if (
                    Math.abs(newBox.width) < 10 ||
                    Math.abs(newBox.height) < 10
                  ) {
                    return oldBox;
                  }
                  return newBox;
                }}
              />
            </Layer>
          )}
        </Stage>
      </div>
    );
  },
);

TextureEditor.displayName = "TextureEditor";
