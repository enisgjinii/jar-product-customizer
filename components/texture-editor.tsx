"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";

import type { DesignLayer } from "@/types/customizer";
import * as fabric from "fabric";

// ── Interfaces ───────────────────────────────────────────────────────────────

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

// ── Helpers ──────────────────────────────────────────────────────────────────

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
        r: parseInt(r + r, 16),
        g: parseInt(g + g, 16),
        b: parseInt(b + b, 16),
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].some((v) => Number.isNaN(v))) return null;
      return {
        r: Math.max(0, Math.min(255, r)),
        g: Math.max(0, Math.min(255, g)),
        b: Math.max(0, Math.min(255, b)),
      };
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
  const toLinear = (c: number) => {
    const n = c / 255;
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function isDarkColor(color?: string, threshold = 0.24): boolean {
  const rgb = parseCssColor(color);
  return rgb ? relativeLuminance(rgb) <= threshold : false;
}

function isLightColor(color?: string, threshold = 0.68): boolean {
  const rgb = parseCssColor(color);
  return rgb ? relativeLuminance(rgb) >= threshold : false;
}

function resolveWatermarkVariantUrl(baseUrl: string, useLight: boolean) {
  if (!useLight) return baseUrl;
  if (/dark/i.test(baseUrl)) return baseUrl.replace(/dark/gi, "WHITE");
  if (/\.webp$/i.test(baseUrl)) return "/PackTHC Logo - WHITE.png";
  return baseUrl;
}

const MIN_ABS_LAYER_SCALE = 0.05;
const MAX_ABS_LAYER_SCALE = 20;

function clampSignedScale(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const numeric = Number.isFinite(value) ? Math.abs(value) : 1;
  return (
    sign * Math.min(MAX_ABS_LAYER_SCALE, Math.max(MIN_ABS_LAYER_SCALE, numeric))
  );
}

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
  const height =
    metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent ||
    fontSize;
  return { width: metrics.width, height };
}

// ── Fabric.js Custom Controls ─────────────────────────────────────────────────

function renderResizeControl(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
) {
  const size = 12;
  const r = 2.5;
  const x = left - size / 2;
  const y = top - size / 2;

  ctx.save();

  // Drop shadow — drawn before the fill so it appears behind
  ctx.shadowColor = "rgba(11,132,255,0.28)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;

  // White rounded square
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + size - r, y);
  ctx.quadraticCurveTo(x + size, y, x + size, y + r);
  ctx.lineTo(x + size, y + size - r);
  ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
  ctx.lineTo(x + r, y + size);
  ctx.quadraticCurveTo(x, y + size, x, y + size - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Blue border (no shadow on the stroke)
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = "#4d9eff";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.restore();
}

function renderRotateControl(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
) {
  // The icon is a replica of the original SVG (26×26 viewBox, center 13,13).
  // SVG → canvas mapping: canvas_xy = (left + svg_x − 13, top + svg_y − 13)
  const R = 13; // outer circle radius
  const r = 7.5; // inner arc radius (same as the SVG arc radius)

  ctx.save();

  // ── 1. Blue circle with drop-shadow ──────────────────────────────────────
  ctx.shadowColor = "rgba(11,132,255,0.45)";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.5;
  ctx.beginPath();
  ctx.arc(left, top, R, 0, Math.PI * 2);
  ctx.fillStyle = "#0b84ff";
  ctx.fill();

  // Turn off shadow for the arrow drawing
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // ── 2. Top arc: 180° → 321° going counterclockwise (through 270° = top) ──
  // In canvas (Y-down), anticlockwise=true goes through the top half.
  ctx.beginPath();
  ctx.arc(left, top, r, Math.PI, (-39 * Math.PI) / 180, true /* ccw */);
  ctx.stroke();

  // Top arrowhead — SVG polyline (18,3.5)→(19,8.5)→(14,8.5)
  ctx.beginPath();
  ctx.moveTo(left + 5, top - 9.5);
  ctx.lineTo(left + 6, top - 4.5);
  ctx.lineTo(left + 1, top - 4.5);
  ctx.stroke();

  // ── 3. Bottom arc: 0° → 141° going clockwise (through 90° = bottom) ─────
  ctx.beginPath();
  ctx.arc(left, top, r, 0, (141 * Math.PI) / 180, false /* cw */);
  ctx.stroke();

  // Bottom arrowhead — SVG polyline (8,22.5)→(7,17.5)→(12,17.5)
  ctx.beginPath();
  ctx.moveTo(left - 5, top + 9.5);
  ctx.lineTo(left - 6, top + 4.5);
  ctx.lineTo(left - 1, top + 4.5);
  ctx.stroke();

  ctx.restore();
}

// Build custom controls: 6 resize handles + 1 bottom-center rotation handle
function makeLayerControls(): Record<string, fabric.Control> {
  const mkResize = (x: number, y: number, actionHandler: any) =>
    new fabric.Control({
      x,
      y,
      actionHandler,
      cursorStyleHandler: (fabric.controlsUtils as any).scaleCursorStyleHandler,
      render: renderResizeControl as any,
      sizeX: 13,
      sizeY: 13,
      touchSizeX: 20,
      touchSizeY: 20,
    });

  const su = fabric.controlsUtils;

  return {
    tl: mkResize(-0.5, -0.5, su.scalingEqually),
    tr: mkResize(0.5, -0.5, su.scalingEqually),
    bl: mkResize(-0.5, 0.5, su.scalingEqually),
    br: mkResize(0.5, 0.5, su.scalingEqually),
    ml: mkResize(-0.5, 0, su.scalingX),
    mr: mkResize(0.5, 0, su.scalingX),
    mtr: new fabric.Control({
      x: 0,
      y: -0.5,
      offsetY: -28,
      actionHandler: (su as any).rotationWithSnapping ?? (su as any).rotate,
      cursorStyle: "grab",
      render: renderRotateControl as any,
      sizeX: 26,
      sizeY: 26,
      touchSizeX: 32,
      touchSizeY: 32,
      withConnection: true,
      actionName: "rotate",
    }),
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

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
      onLayerDelete: _onLayerDelete,
      onLayerDuplicate: _onLayerDuplicate,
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
    const isBrowser = typeof document !== "undefined";
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasElRef = useRef<HTMLCanvasElement>(null);
    const fabricRef = useRef<fabric.Canvas | null>(null);
    // Incremented each time the Fabric canvas is (re-)initialized so dependent
    // effects know to re-run even when layer/selection props haven't changed.
    const [fabricTick, setFabricTick] = useState(0);
    // Map: layerId → Fabric object
    const layerObjsRef = useRef<Map<string, fabric.FabricObject>>(new Map());
    // UV overlay object (excluded from export)
    const uvObjRef = useRef<fabric.FabricImage | null>(null);
    // Watermark HTML image (for canvas 2D background drawing)
    const wmImgRef = useRef<HTMLImageElement | null>(null);

    // Stable refs for callbacks to avoid stale closure in Fabric events
    const onLayerSelectRef = useRef(onLayerSelect);
    onLayerSelectRef.current = onLayerSelect;
    const onLayerUpdateRef = useRef(onLayerUpdate);
    onLayerUpdateRef.current = onLayerUpdate;
    const onTextureUpdateRef = useRef(onTextureUpdate);
    onTextureUpdateRef.current = onTextureUpdate;
    const layersRef = useRef(layers);
    layersRef.current = layers;
    const interactiveRef = useRef(interactive);
    interactiveRef.current = interactive;
    const selectedLayerIdRef = useRef(selectedLayerId);
    selectedLayerIdRef.current = selectedLayerId;
    const widthRef = useRef(width);
    widthRef.current = width;
    const heightRef = useRef(height);
    heightRef.current = height;

    // Stable ref for clampNodePosition so Fabric event handlers always use current width/height
    const clampNodePositionRef = useRef(
      (_cx: number, _cy: number, _nw: number, _nh: number, _rot: number) => ({
        x: 0,
        y: 0,
      }),
    );

    // ── Container / Stage Sizing ──────────────────────────────────────────────
    const [stageSize, setStageSize] = useState({ width, height });

    const syncStageSize = useCallback(() => {
      if (!matchContainerSize) return;
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const nextW = Math.max(
        1,
        Math.round(rect.width || container.clientWidth || width),
      );
      const nextH = Math.max(
        1,
        Math.round(rect.height || container.clientHeight || height),
      );
      setStageSize((prev) =>
        prev.width === nextW && prev.height === nextH
          ? prev
          : { width: nextW, height: nextH },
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
          ? new ResizeObserver(syncStageSize)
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

    // CSS transform to map content-space (width×height) to display
    const { cssScaleX, cssScaleY, cssTranslateX, cssTranslateY } =
      useMemo(() => {
        if (!matchContainerSize) {
          return {
            cssScaleX: 1,
            cssScaleY: 1,
            cssTranslateX: 0,
            cssTranslateY: 0,
          };
        }
        if (fitMode === "fill") {
          return {
            cssScaleX: stageWidth / width,
            cssScaleY: stageHeight / height,
            cssTranslateX: 0,
            cssTranslateY: 0,
          };
        }
        if (fitMode === "fit-width") {
          const s = stageWidth / width;
          const fitWidthCenterY = uvBounds
            ? uvBounds.center[1] * height
            : height / 2;
          const ty = stageHeight / 2 - fitWidthCenterY * s;
          return {
            cssScaleX: s,
            cssScaleY: s,
            cssTranslateX: 0,
            cssTranslateY: ty,
          };
        }
        // contain
        const s = Math.min(stageWidth / width, stageHeight / height);
        return {
          cssScaleX: s,
          cssScaleY: s,
          cssTranslateX: (stageWidth - width * s) / 2,
          cssTranslateY: (stageHeight - height * s) / 2,
        };
      }, [
        matchContainerSize,
        fitMode,
        stageWidth,
        stageHeight,
        width,
        height,
        uvBounds,
      ]);

    // ── Derived Boolean Flags ─────────────────────────────────────────────────
    const renderFor3DTexture = !interactive;

    const hasVisibleDarkTextLayer = useMemo(
      () =>
        layers.some(
          (l) =>
            l.type === "text" &&
            l.visible !== false &&
            (l.opacity ?? 1) > 0 &&
            l.content.trim() &&
            isDarkColor(l.color ?? "#000000"),
        ),
      [layers],
    );

    const useLightWatermarkTheme = useMemo(() => {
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

    const resolvedWatermarkUrl = useMemo(
      () => resolveWatermarkVariantUrl(watermarkUrl, useLightWatermarkTheme),
      [watermarkUrl, useLightWatermarkTheme],
    );

    const visibleLayers = useMemo(
      () => layers.filter((l) => l.visible !== false),
      [layers],
    );

    const hasVisibleTextLayer = useMemo(
      () =>
        visibleLayers.some(
          (l) => l.type === "text" && l.content.trim().length > 0,
        ),
      [visibleLayers],
    );

    const hasVisibleImageLayer = useMemo(
      () =>
        visibleLayers.some(
          (l) => l.type === "image" && l.content.trim().length > 0,
        ),
      [visibleLayers],
    );

    const hasVisibleDesignContent = hasVisibleTextLayer || hasVisibleImageLayer;
    const showEnhancedEffects = !interactive || true; // always for bg
    const shouldRenderFinishOverlays =
      showEnhancedEffects && visibleLayers.length <= 18;

    // ── Noise Patterns (pure Canvas2D, same as original) ──────────────────────
    const noisePattern = useMemo(() => {
      if (!isBrowser || !stickerMaterial) return null;
      const mat = stickerMaterial.toLowerCase();
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "rgba(255,255,255,0.02)";
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.04})`;
        ctx.fillRect(Math.random() * 128, Math.random() * 128, 1, 1);
      }
      if (mat === "holographic") {
        const g = ctx.createLinearGradient(0, 0, 128, 128);
        g.addColorStop(0, "rgba(255,0,150,0.12)");
        g.addColorStop(0.5, "rgba(0,200,255,0.12)");
        g.addColorStop(1, "rgba(255,255,0,0.12)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      } else if (mat === "silver" || mat === "foil") {
        const g = ctx.createLinearGradient(0, 0, 128, 128);
        g.addColorStop(0, "rgba(255,255,255,0.14)");
        g.addColorStop(1, "rgba(0,0,0,0.08)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      } else if (mat === "gold") {
        const g = ctx.createLinearGradient(0, 0, 128, 128);
        g.addColorStop(0, "rgba(255,215,0,0.18)");
        g.addColorStop(1, "rgba(160,120,0,0.12)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      }
      return c;
    }, [isBrowser, stickerMaterial]);

    const microNoisePattern = useMemo(() => {
      if (!isBrowser) return null;
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "rgba(255,255,255,0.01)";
      ctx.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 250; i++) {
        ctx.fillStyle = `rgba(0,0,0,${0.01 + Math.random() * 0.03})`;
        ctx.fillRect(Math.random() * 64, Math.random() * 64, 1, 1);
      }
      return c;
    }, [isBrowser]);

    const foilLinePattern = useMemo(() => {
      if (!isBrowser) return null;
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "rgba(255,255,255,0)";
      ctx.fillRect(0, 0, 128, 128);
      const gradient = ctx.createLinearGradient(0, 0, 128, 0);
      gradient.addColorStop(0, "rgba(255,255,255,0)");
      gradient.addColorStop(0.4, "rgba(255,255,255,0.35)");
      gradient.addColorStop(0.5, "rgba(255,255,255,0)");
      gradient.addColorStop(0.9, "rgba(255,255,255,0.28)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.rotate((15 * Math.PI) / 180);
      for (let x = -128; x < 256; x += 18) {
        ctx.fillRect(x, 0, 8, 256);
      }
      return c;
    }, [isBrowser]);

    const sparklePattern = useMemo(() => {
      if (!isBrowser) return null;
      const c = document.createElement("canvas");
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "rgba(255,255,255,0)";
      ctx.fillRect(0, 0, 96, 96);
      for (let i = 0; i < 40; i++) {
        const x = Math.random() * 96;
        const y = Math.random() * 96;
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
      return c;
    }, [isBrowser]);

    // ── Layout Computations ────────────────────────────────────────────────────
    const IMAGE_BASE_SIZE = width;

    const finishArea = useMemo(() => {
      if (!uvBounds) {
        return { x: width / 2, y: height / 2, width, height };
      }
      const uvW = uvBounds.max[0] - uvBounds.min[0];
      const uvH = uvBounds.max[1] - uvBounds.min[1];
      return {
        x: uvBounds.center[0] * width,
        y: (1 - uvBounds.center[1]) * height,
        width: uvW * width,
        height: uvH * height,
      };
    }, [uvBounds, width, height]);

    const textLayout = useMemo(() => {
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
        width,
        fontSizeMain: Math.round(width * 0.04),
        fontSizeSub: Math.round(width * 0.02),
      };
    }, [width, height, uvBounds]);

    const placeholderSizeText = useMemo(() => {
      if (targetSize) {
        const diameter = (Math.abs(targetSize.x) + Math.abs(targetSize.z)) / 2;
        const labelHeight = Math.abs(targetSize.y);
        const circumference = Math.PI * Math.max(diameter, 1e-5);
        const aspect = Math.min(
          8,
          Math.max(0.3, circumference / Math.max(labelHeight, 1e-5)),
        );
        const maxW = width * 0.88;
        const maxH = height * 0.88;
        let drawW = maxW;
        let drawH = drawW / aspect;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = drawH * aspect;
        }
        return `${Math.max(1, Math.round(drawW))} x ${Math.max(1, Math.round(drawH))} px`;
      }
      if (uvBounds) {
        const areaW = Math.round((uvBounds.max[0] - uvBounds.min[0]) * width);
        const areaH = Math.round((uvBounds.max[1] - uvBounds.min[1]) * height);
        if (areaW > 0 && areaH > 0) return `${areaW} x ${areaH} px`;
      }
      return renderFor3DTexture ? "" : `${width} x ${height} px`;
    }, [renderFor3DTexture, uvBounds, targetSize, width, height]);

    const placeholderLayout = useMemo(() => {
      if (!renderFor3DTexture) return textLayout;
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
      return {
        ...textLayout,
        x,
        width: resolvedWidth,
        fontSizeMain: Math.max(
          18,
          Math.min(
            mainFromWidth,
            Math.max(18, Math.round(labelHeightPx * 0.14)),
          ),
        ),
        fontSizeSub: Math.max(
          10,
          Math.min(
            subFromWidth,
            Math.max(10, Math.round(labelHeightPx * 0.07)),
          ),
        ),
      };
    }, [height, renderFor3DTexture, textLayout, uvBounds, width]);

    const placeholderTextMetrics = useMemo(() => {
      const gap = placeholderSizeText
        ? Math.max(6, Math.round(placeholderLayout.fontSizeMain * 0.1))
        : 0;
      const mainHeight = placeholderLayout.fontSizeMain * 1.08;
      const subHeight = placeholderSizeText
        ? placeholderLayout.fontSizeSub * 1.02
        : 0;
      const blockHeight = mainHeight + subHeight + gap;
      return {
        mainY: placeholderLayout.y - blockHeight / 2,
        subY: placeholderLayout.y - blockHeight / 2 + mainHeight + gap,
      };
    }, [placeholderLayout, placeholderSizeText]);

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
    const canRenderGuideField = !renderFor3DTexture || Boolean(uvBounds);

    const crossHatchLines = useMemo(() => {
      const lines: number[][] = [];
      const startX = uvBounds ? uvBounds.min[0] * width : 0;
      const endX = uvBounds ? uvBounds.max[0] * width : width;
      const startY = uvBounds ? uvBounds.min[1] * height : 0;
      const endY = uvBounds ? uvBounds.max[1] * height : height;
      const rangeW = endX - startX;
      const rangeH = endY - startY;
      const density = renderFor3DTexture ? 0.34 : 0.18;
      const cellW = Math.max(
        renderFor3DTexture ? 120 : 48,
        Math.round(rangeW * density),
      );
      const cellH = Math.max(
        renderFor3DTexture ? 76 : 34,
        Math.round(rangeH * density),
      );
      for (
        let offset = -(rangeW + rangeH);
        offset <= rangeW + rangeH;
        offset += cellW
      ) {
        lines.push([
          startX + offset,
          startY,
          startX + offset + (cellW * rangeH) / cellH,
          endY,
        ]);
        lines.push([
          endX - offset,
          startY,
          endX - offset - (cellW * rangeH) / cellH,
          endY,
        ]);
      }
      return lines;
    }, [width, height, uvBounds, renderFor3DTexture]);

    const renderedCrossHatchLines = useMemo(
      () =>
        renderFor3DTexture
          ? crossHatchLines
          : crossHatchLines.filter((_, i) => i % 3 === 0),
      [crossHatchLines, renderFor3DTexture],
    );

    const watermarkItems = useMemo(() => {
      const items: Array<{ x: number; y: number; flipped: boolean }> = [];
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

    const guideWatermarkItems = useMemo(() => {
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

    const guideBoundsRect = useMemo(() => {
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

    // ── Position Clamping ──────────────────────────────────────────────────────
    const clampNodePosition = useCallback(
      (
        cx: number,
        cy: number,
        nodeW: number,
        nodeH: number,
        rotDeg: number,
      ) => {
        const w = widthRef.current;
        const h = heightRef.current;
        const rad = (rotDeg * Math.PI) / 180;
        const absCos = Math.abs(Math.cos(rad));
        const absSin = Math.abs(Math.sin(rad));
        const halfW = (nodeW * absCos + nodeH * absSin) / 2;
        const halfH = (nodeW * absSin + nodeH * absCos) / 2;
        const minX = Math.min(halfW, w / 2);
        const maxX = Math.max(w - halfW, w / 2);
        const minY = Math.min(halfH, h / 2);
        const maxY = Math.max(h - halfH, h / 2);
        return {
          x: Math.min(Math.max(cx, minX), maxX),
          y: Math.min(Math.max(cy, minY), maxY),
        };
      },
      // widthRef/heightRef are stable refs — no need to list width/height here
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [],
    );
    // Keep ref in sync so Fabric event handlers (set up once) always use current fn
    clampNodePositionRef.current = clampNodePosition;

    // ── Background Canvas Builder ──────────────────────────────────────────────
    const buildBgCanvas = useCallback(() => {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const ctx = c.getContext("2d");
      if (!ctx) return c;

      // 1. White base (skip for 3D placeholder so the bottle body color shows through)
      if (!(renderFor3DTexture && !hasVisibleDesignContent)) {
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Sticker material background
      if (
        stickerMaterial &&
        !(renderFor3DTexture && !hasVisibleDesignContent)
      ) {
        const mat = stickerMaterial.toLowerCase();
        if (mat !== "clear" && mat !== "transparent") {
          let fill = "#ffffff";
          if (mat === "silver" || mat === "foil") fill = "#e2e2e2";
          if (mat === "gold") fill = "#ffd700";
          if (mat === "black" || mat === "vinyl") fill = "#202020";
          if (mat === "kraft") fill = "#d2b48c";
          if (mat === "holographic") fill = "#f0f0f0";

          let rx = 0,
            ry = 0,
            rw = width,
            rh = height;
          if (uvBounds) {
            const uvW = uvBounds.max[0] - uvBounds.min[0];
            const uvH = uvBounds.max[1] - uvBounds.min[1];
            rw = uvW * width;
            rh = uvH * height;
            rx = uvBounds.center[0] * width - rw / 2;
            ry = (1 - uvBounds.center[1]) * height - rh / 2;
          }

          ctx.fillStyle = fill;
          ctx.fillRect(rx, ry, rw, rh);

          if (noisePattern) {
            const pat = ctx.createPattern(noisePattern, "repeat");
            if (pat) {
              ctx.fillStyle = pat;
              ctx.fillRect(rx, ry, rw, rh);
            }
          }
        }
      }

      // 3. Finish overlays
      if (shouldRenderFinishOverlays) {
        const aX = finishArea.x;
        const aY = finishArea.y;
        const aW = finishArea.width;
        const aH = finishArea.height;
        const x0 = aX - aW / 2;
        const y0 = aY - aH / 2;

        const hasGloss = labelFinishes.some((f) =>
          ["Gloss UV", "Gloss Laminated", "Gloss"].includes(f),
        );
        const hasSpotGloss = labelFinishes.includes("Spot Gloss");
        const hasMatte = labelFinishes.includes("Matte Lamination");
        const hasSoftTouch = labelFinishes.includes("Softouch Lamination");
        const hasDrip = labelFinishes.includes("Drip Off");
        const hasSatin = labelFinishes.includes("Satin");
        const isHolographic =
          (stickerMaterial || "").toLowerCase() === "holographic";
        const hasSpotFoil = extraFinishes.includes("Spot Foil");

        const drawGrad = (
          stops: (string | number)[],
          x1: number,
          y1: number,
          x2: number,
          y2: number,
          opacity: number,
          composite: GlobalCompositeOperation = "source-over",
        ) => {
          const g = ctx.createLinearGradient(x1, y1, x2, y2);
          for (let i = 0; i < stops.length; i += 2) {
            g.addColorStop(stops[i] as number, stops[i + 1] as string);
          }
          ctx.save();
          ctx.globalAlpha = opacity;
          ctx.globalCompositeOperation = composite;
          ctx.fillStyle = g;
          ctx.fillRect(x0, y0, aW, aH);
          ctx.restore();
        };

        if (hasGloss || hasSatin) {
          drawGrad(
            [
              0,
              "rgba(255,255,255,0.35)",
              0.5,
              "rgba(255,255,255,0.1)",
              1,
              "rgba(255,255,255,0.45)",
            ],
            x0,
            y0,
            x0 + aW,
            y0 + aH,
            hasSatin ? 0.2 : 0.35,
            "screen",
          );
        }
        if (hasSpotGloss) {
          drawGrad(
            [
              0,
              "rgba(255,255,255,0)",
              0.15,
              "rgba(255,255,255,0.35)",
              0.3,
              "rgba(255,255,255,0)",
              0.6,
              "rgba(255,255,255,0.35)",
              1,
              "rgba(255,255,255,0)",
            ],
            x0,
            y0,
            x0 + aW,
            y0 + aH,
            0.22,
            "screen",
          );
        }
        if (hasMatte) {
          ctx.save();
          ctx.globalAlpha = 0.08;
          ctx.globalCompositeOperation = "multiply";
          ctx.fillStyle = "rgba(0,0,0,0.08)";
          ctx.fillRect(x0, y0, aW, aH);
          ctx.restore();
        }
        if (hasSoftTouch) {
          drawGrad(
            [0, "rgba(255,236,240,0.24)", 1, "rgba(228,228,255,0.24)"],
            x0,
            y0,
            x0,
            y0 + aH,
            0.35,
          );
        }
        if (hasDrip) {
          drawGrad(
            [
              0,
              "rgba(255,255,255,0.18)",
              0.5,
              "rgba(255,255,255,0)",
              1,
              "rgba(0,0,0,0.08)",
            ],
            x0,
            y0,
            x0 + aW,
            y0 + aH,
            0.4,
          );
        }
        if (isHolographic) {
          drawGrad(
            [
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
            x0,
            y0,
            x0 + aW,
            y0 + aH,
            0.28,
            "screen",
          );
          if (sparklePattern) {
            const pat = ctx.createPattern(sparklePattern, "repeat");
            if (pat) {
              ctx.save();
              ctx.globalAlpha = 0.28;
              ctx.globalCompositeOperation = "screen";
              ctx.fillStyle = pat;
              ctx.fillRect(x0, y0, aW, aH);
              ctx.restore();
            }
          }
        }
        if (hasSpotFoil || hasGloss || hasSatin || isHolographic) {
          if (foilLinePattern) {
            const pat = ctx.createPattern(foilLinePattern, "repeat");
            if (pat) {
              ctx.save();
              ctx.globalAlpha = 0.14;
              ctx.globalCompositeOperation = "screen";
              ctx.fillStyle = pat;
              ctx.fillRect(x0, y0, aW, aH);
              ctx.restore();
            }
          }
        }
        if (microNoisePattern) {
          const pat = ctx.createPattern(microNoisePattern, "repeat");
          if (pat) {
            ctx.save();
            ctx.globalAlpha = 0.18;
            ctx.globalCompositeOperation = "overlay";
            ctx.fillStyle = pat;
            ctx.fillRect(x0, y0, aW, aH);
            ctx.restore();
          }
        }
      }

      // 4. Watermark overlay (crosshatch + logos + placeholder text)
      if (showWatermarkOverlay && !hasVisibleDesignContent) {
        if (canRenderGuideField) {
          // Crosshatch clip region (with holes for logos and text)
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, width, height);
          // Punch holes for logo items
          if (!renderFor3DTexture) {
            const wmSize = Math.round(width * 0.055);
            const wmRatio = wmImgRef.current
              ? wmImgRef.current.height / wmImgRef.current.width
              : 0.5;
            const wmH = Math.round(wmSize * wmRatio);
            const logoPad = Math.round(wmSize * 0.12);
            for (const pos of guideWatermarkItems) {
              const lx = pos.x - wmSize / 2 - logoPad;
              const ly = pos.y - wmH / 2 - logoPad;
              const lw = wmSize + logoPad * 2;
              const lh = wmH + logoPad * 2;
              // Counter-clockwise = hole
              ctx.moveTo(lx, ly);
              ctx.lineTo(lx, ly + lh);
              ctx.lineTo(lx + lw, ly + lh);
              ctx.lineTo(lx + lw, ly);
              ctx.closePath();
            }
          }
          // Punch hole for placeholder text
          const textHoleW = Math.min(
            Math.max(placeholderLayout.width * 0.82, 220),
            width * 0.92,
          );
          const textHoleH = Math.max(
            placeholderLayout.fontSizeMain * (placeholderSizeText ? 2.9 : 2.2),
            placeholderLayout.fontSizeSub * (placeholderSizeText ? 3.6 : 1.6),
            placeholderSizeText ? 80 : 58,
          );
          const tx = placeholderLayout.x - textHoleW / 2;
          const ty = placeholderLayout.y - textHoleH / 2;
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx, ty + textHoleH);
          ctx.lineTo(tx + textHoleW, ty + textHoleH);
          ctx.lineTo(tx + textHoleW, ty);
          ctx.closePath();
          ctx.clip("evenodd");

          // Draw crosshatch lines
          ctx.globalAlpha = guideLineOpacityFinal;
          ctx.strokeStyle = guideLineColor;
          ctx.lineWidth = guideLineStrokeWidth;
          ctx.lineCap = renderFor3DTexture ? "butt" : "round";
          if (!renderFor3DTexture) ctx.setLineDash([16, 12]);
          for (const [x1, y1, x2, y2] of renderedCrossHatchLines) {
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.restore();

          // Draw logo watermarks
          if (wmImgRef.current) {
            for (let idx = 0; idx < guideWatermarkItems.length; idx++) {
              const pos = guideWatermarkItems[idx];
              if (!pos) continue;
              const wmSize = Math.round(width * 0.055);
              const wmScale = renderFor3DTexture
                ? 1.25
                : 0.88 + (idx % 3) * 0.08;
              const finalWmSize = Math.round(wmSize * wmScale);
              const wmH =
                finalWmSize *
                (wmImgRef.current.height / wmImgRef.current.width);
              const logoOpacity = renderFor3DTexture
                ? guideLogoOpacityFinal
                : guideLogoOpacityFinal * (idx % 2 === 0 ? 0.9 : 0.68);
              ctx.save();
              ctx.globalAlpha = logoOpacity;
              ctx.drawImage(
                wmImgRef.current,
                pos.x - finalWmSize / 2,
                pos.y - wmH / 2,
                finalWmSize,
                wmH,
              );
              ctx.restore();
            }
          }

          // Soft wash gradient (editor mode only)
          if (!renderFor3DTexture) {
            const g = ctx.createLinearGradient(
              guideBoundsRect.x,
              guideBoundsRect.y,
              guideBoundsRect.x,
              guideBoundsRect.endY,
            );
            g.addColorStop(0, "rgba(255,255,255,0.62)");
            g.addColorStop(0.14, "rgba(255,255,255,0.18)");
            g.addColorStop(0.5, "rgba(255,255,255,0.03)");
            g.addColorStop(0.86, "rgba(255,255,255,0.18)");
            g.addColorStop(1, "rgba(255,255,255,0.62)");
            ctx.fillStyle = g;
            ctx.fillRect(
              guideBoundsRect.x,
              guideBoundsRect.y,
              guideBoundsRect.width,
              guideBoundsRect.height,
            );
          }
        }

        // Placeholder text
        ctx.save();
        ctx.font = `bold ${placeholderLayout.fontSizeMain}px Poppins, sans-serif`;
        ctx.fillStyle = placeholderGuideColor;
        ctx.globalAlpha = renderFor3DTexture ? 0.96 : 1;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(
          "Upload your images",
          placeholderLayout.x,
          placeholderTextMetrics.mainY,
        );
        if (placeholderSizeText) {
          ctx.font = `bold ${placeholderLayout.fontSizeSub}px Poppins, sans-serif`;
          ctx.globalAlpha = renderFor3DTexture ? 0.86 : 0.92;
          ctx.fillText(
            placeholderSizeText,
            placeholderLayout.x,
            placeholderTextMetrics.subY,
          );
        }
        ctx.restore();
      }

      return c;
    }, [
      width,
      height,
      stickerMaterial,
      renderFor3DTexture,
      hasVisibleDesignContent,
      uvBounds,
      noisePattern,
      shouldRenderFinishOverlays,
      finishArea,
      labelFinishes,
      extraFinishes,
      sparklePattern,
      foilLinePattern,
      microNoisePattern,
      showWatermarkOverlay,
      canRenderGuideField,
      guideWatermarkItems,
      placeholderLayout,
      placeholderSizeText,
      guideLineOpacityFinal,
      guideLineColor,
      guideLineStrokeWidth,
      renderedCrossHatchLines,
      guideLogoOpacityFinal,
      guideBoundsRect,
      placeholderGuideColor,
      placeholderTextMetrics,
    ]);

    // ── Fabric.js Initialization ──────────────────────────────────────────────
    useEffect(() => {
      if (!isBrowser || !canvasElRef.current) return;

      const canvas = new fabric.Canvas(canvasElRef.current, {
        width,
        height,
        selection: false,
        preserveObjectStacking: true,
        enableRetinaScaling: false,
      });

      fabricRef.current = canvas;
      // Signal that the canvas is ready so dependent effects re-run
      setFabricTick((t) => t + 1);

      // Mouse-down on empty → deselect
      canvas.on("mouse:down", (opt) => {
        if (!interactiveRef.current) return;
        if (!opt.target) {
          onLayerSelectRef.current(null);
        }
      });

      // Selection events → sync to React state
      canvas.on("selection:created", (opt) => {
        const obj = opt.selected?.[0];
        if (!obj) return;
        const layerId = (obj as fabric.FabricObject & { _layerId?: string })
          ._layerId;
        if (layerId) onLayerSelectRef.current(layerId);
      });
      canvas.on("selection:updated", (opt) => {
        const obj = opt.selected?.[0];
        if (!obj) return;
        const layerId = (obj as fabric.FabricObject & { _layerId?: string })
          ._layerId;
        if (layerId) onLayerSelectRef.current(layerId);
      });
      canvas.on("selection:cleared", () => {
        onLayerSelectRef.current(null);
      });

      // Clamp while moving
      canvas.on("object:moving", (opt) => {
        if (!interactiveRef.current) return;
        const obj = opt.target;
        if (!obj) return;
        const nodeW = obj.getScaledWidth();
        const nodeH = obj.getScaledHeight();
        const clamped = clampNodePositionRef.current(
          obj.left,
          obj.top,
          nodeW,
          nodeH,
          obj.angle ?? 0,
        );
        obj.set({ left: clamped.x, top: clamped.y });
        obj.setCoords();
      });

      // After any transform/move, save to layer state
      canvas.on("object:modified", (opt) => {
        if (!interactiveRef.current) return;
        const obj = opt.target;
        if (!obj) return;
        const layerId = (obj as fabric.FabricObject & { _layerId?: string })
          ._layerId;
        if (!layerId) return;

        const layer = layersRef.current.find((l) => l.id === layerId);
        if (!layer) return;

        let newScaleX: number, newScaleY: number;
        if (layer.type === "image") {
          const naturalW =
            (obj as fabric.FabricObject & { _naturalW?: number })._naturalW ??
            1;
          const naturalH =
            (obj as fabric.FabricObject & { _naturalH?: number })._naturalH ??
            1;
          const baseW =
            (obj as fabric.FabricObject & { _baseW?: number })._baseW ??
            widthRef.current;
          const baseH =
            (obj as fabric.FabricObject & { _baseH?: number })._baseH ??
            widthRef.current;
          newScaleX = clampSignedScale(((obj.scaleX ?? 1) * naturalW) / baseW);
          newScaleY = clampSignedScale(((obj.scaleY ?? 1) * naturalH) / baseH);
        } else {
          newScaleX = clampSignedScale(obj.scaleX ?? 1);
          newScaleY = clampSignedScale(obj.scaleY ?? 1);
        }

        const nodeW = obj.getScaledWidth();
        const nodeH = obj.getScaledHeight();
        const clamped = clampNodePositionRef.current(
          obj.left,
          obj.top,
          nodeW,
          nodeH,
          obj.angle ?? 0,
        );

        const newScale = Math.sqrt(Math.abs(newScaleX) * Math.abs(newScaleY));
        onLayerUpdateRef.current(layerId, {
          x: clamped.x,
          y: clamped.y,
          rotation: obj.angle ?? 0,
          scale: newScale,
          scaleX: newScaleX,
          scaleY: newScaleY,
        });
        scheduleExportRef.current(true);
      });

      return () => {
        canvas.dispose();
        fabricRef.current = null;
        layerObjsRef.current.clear();
        uvObjRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // Only init once

    // ── Export Logic ──────────────────────────────────────────────────────────
    const getExportCanvas = useCallback(() => {
      const fc = fabricRef.current;
      if (!fc) return null;

      // Temporarily remove UV overlay
      const uvObj = uvObjRef.current;
      if (uvObj) fc.remove(uvObj);

      const exportC = fc.toCanvasElement();

      // Restore UV overlay
      if (uvObj) {
        fc.add(uvObj);
        fc.bringObjectToFront(uvObj);
      }

      return exportC;
    }, []);

    useImperativeHandle(ref, () => ({ getCanvas: () => getExportCanvas() }), [
      getExportCanvas,
    ]);

    // Export scheduling
    const exportRafRef = useRef<number | null>(null);
    const exportTimeoutRef = useRef<number | null>(null);
    const lastExportAtRef = useRef(0);
    const forceNextExportRef = useRef(false);
    const isInteractingRef = useRef(false);

    const scheduleExportRef = useRef((_immediate = false) => {});
    const exportTextureRef = useRef(() => {});

    exportTextureRef.current = () => {
      const canvas = getExportCanvas();
      if (!canvas) return;
      onTextureUpdateRef.current(canvas);
    };

    scheduleExportRef.current = (immediate = false) => {
      if (!isBrowser) return;
      if (immediate) forceNextExportRef.current = true;
      if (exportRafRef.current !== null || exportTimeoutRef.current !== null)
        return;

      const run = () => {
        exportRafRef.current = null;
        const now = performance.now();
        const isMobile =
          typeof window !== "undefined" &&
          window.matchMedia("(max-width: 767px)").matches;
        const minInterval = forceNextExportRef.current
          ? 0
          : isInteractingRef.current
            ? isMobile
              ? 200
              : 130
            : isMobile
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
        exportTextureRef.current();
      };

      exportRafRef.current = requestAnimationFrame(run);
    };

    // ── Sync: Background Canvas ───────────────────────────────────────────────
    useEffect(() => {
      const fc = fabricRef.current;
      if (!fc || !isBrowser) return;
      // Resize internal Fabric canvas when content dimensions change
      if (fc.getWidth() !== width || fc.getHeight() !== height) {
        fc.setDimensions({ width, height });
      }
      const bgCanvas = buildBgCanvas();
      const bgImg = new fabric.FabricImage(
        bgCanvas as unknown as HTMLImageElement,
        {
          selectable: false,
          evented: false,
          left: 0,
          top: 0,
          originX: "left",
          originY: "top",
        },
      );
      fc.backgroundImage = bgImg;
      fc.requestRenderAll();
      scheduleExportRef.current();
    }, [buildBgCanvas, isBrowser, fabricTick]);

    // ── Load watermark image → rebuild background when ready ─────────────────
    useEffect(() => {
      if (!isBrowser || !resolvedWatermarkUrl) return;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        wmImgRef.current = img;
        // Rebuild background with the now-loaded watermark
        const fc = fabricRef.current;
        if (!fc) return;
        const bgCanvas = buildBgCanvas();
        const bgImg = new fabric.FabricImage(
          bgCanvas as unknown as HTMLImageElement,
          {
            selectable: false,
            evented: false,
            left: 0,
            top: 0,
            originX: "left",
            originY: "top",
          },
        );
        fc.backgroundImage = bgImg;
        fc.requestRenderAll();
        scheduleExportRef.current();
      };
      img.src = resolvedWatermarkUrl;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolvedWatermarkUrl, isBrowser]);

    // ── Sync: UV Overlay ──────────────────────────────────────────────────────
    useEffect(() => {
      const fc = fabricRef.current;
      if (!fc || !isBrowser) return;

      // Remove existing UV overlay
      if (uvObjRef.current) {
        fc.remove(uvObjRef.current);
        uvObjRef.current = null;
      }

      if (!uvOverlayUrl) {
        fc.requestRenderAll();
        return;
      }

      let cancelled = false;
      fabric.FabricImage.fromURL(uvOverlayUrl, {
        crossOrigin: "anonymous",
      }).then((img) => {
        if (cancelled || !fabricRef.current) return;
        img.set({
          selectable: false,
          evented: false,
          left: 0,
          top: 0,
          originX: "left",
          originY: "top",
          scaleX: width / (img.width || width),
          scaleY: height / (img.height || height),
          opacity: 0.35,
        });
        uvObjRef.current = img;
        fabricRef.current.add(img);
        fabricRef.current.bringObjectToFront(img);
        fabricRef.current.requestRenderAll();
      });

      return () => {
        cancelled = true;
      };
    }, [uvOverlayUrl, width, height, isBrowser, fabricTick]);

    // ── Sync: Design Layers ───────────────────────────────────────────────────
    useEffect(() => {
      const fc = fabricRef.current;
      if (!fc || !isBrowser) return;

      const existingIds = new Set(layerObjsRef.current.keys());
      const visibleIds = new Set(visibleLayers.map((l) => l.id));

      // Remove objects for deleted/hidden layers
      for (const id of existingIds) {
        if (!visibleIds.has(id)) {
          const obj = layerObjsRef.current.get(id);
          if (obj) fc.remove(obj);
          layerObjsRef.current.delete(id);
        }
      }

      const getImageBaseSize = (layer: DesignLayer) => {
        const aspect = layer.imageAspect ?? 1;
        const base = widthRef.current;
        const bw = aspect >= 1 ? base : base * aspect;
        const bh = aspect >= 1 ? base / aspect : base;
        return { baseW: bw, baseH: bh };
      };

      const applyStyle = (obj: fabric.FabricObject) => {
        obj.set({
          borderColor: "#4da3ff",
          borderDashArray: [8, 5],
          borderScaleFactor: 1.5,
          padding: 2,
          cornerStyle: "rect" as const,
          transparentCorners: false,
        });
        obj.controls = makeLayerControls();
      };

      // Update existing objects and queue new ones
      const toCreate: DesignLayer[] = [];

      for (const layer of visibleLayers) {
        const existing = layerObjsRef.current.get(layer.id);
        if (existing) {
          // Update in place
          const { baseW, baseH } = getImageBaseSize(layer);
          if (layer.type === "image") {
            const naturalW =
              (existing as fabric.FabricObject & { _naturalW?: number })
                ._naturalW ?? 1;
            const naturalH =
              (existing as fabric.FabricObject & { _naturalH?: number })
                ._naturalH ?? 1;
            existing.set({
              left: layer.x,
              top: layer.y,
              angle: layer.rotation,
              scaleX: (baseW / naturalW) * (layer.scaleX ?? layer.scale),
              scaleY: (baseH / naturalH) * (layer.scaleY ?? layer.scale),
              opacity: layer.opacity ?? 1,
              selectable: interactive && !layer.locked,
              evented: interactive,
            });
          } else {
            const textObj = existing as fabric.FabricText;
            textObj.set({
              text: layer.content || "",
              left: layer.x,
              top: layer.y,
              angle: layer.rotation,
              scaleX: layer.scaleX ?? layer.scale,
              scaleY: layer.scaleY ?? layer.scale,
              fontSize: layer.fontSize ?? 24,
              fontFamily: layer.fontFamily ?? "Poppins, sans-serif",
              fill: layer.color ?? "#000000",
              opacity: layer.opacity ?? 1,
              selectable: interactive && !layer.locked,
              evented: interactive,
            });
          }
          existing.setCoords();
        } else {
          toCreate.push(layer);
        }
      }

      // Create new layer objects (async for images)
      const createAsync = async () => {
        for (const layer of toCreate) {
          const { baseW, baseH } = getImageBaseSize(layer);

          if (layer.type === "image" && layer.content.trim()) {
            try {
              const img = await fabric.FabricImage.fromURL(layer.content, {
                crossOrigin: "anonymous",
              });
              if (!fabricRef.current) return;
              const naturalW = img.width || 1;
              const naturalH = img.height || 1;
              img.set({
                left: layer.x,
                top: layer.y,
                originX: "center",
                originY: "center",
                angle: layer.rotation,
                scaleX: (baseW / naturalW) * (layer.scaleX ?? layer.scale),
                scaleY: (baseH / naturalH) * (layer.scaleY ?? layer.scale),
                opacity: layer.opacity ?? 1,
                selectable: interactive && !layer.locked,
                evented: interactive,
              });
              (
                img as fabric.FabricObject & {
                  _layerId?: string;
                  _naturalW?: number;
                  _naturalH?: number;
                  _baseW?: number;
                  _baseH?: number;
                }
              )._layerId = layer.id;
              (img as fabric.FabricObject & { _naturalW?: number })._naturalW =
                naturalW;
              (img as fabric.FabricObject & { _naturalH?: number })._naturalH =
                naturalH;
              (img as fabric.FabricObject & { _baseW?: number })._baseW = baseW;
              (img as fabric.FabricObject & { _baseH?: number })._baseH = baseH;
              applyStyle(img);
              layerObjsRef.current.set(layer.id, img);
              fabricRef.current.add(img);
              // Keep UV overlay on top
              if (uvObjRef.current)
                fabricRef.current.bringObjectToFront(uvObjRef.current);
              scheduleExportRef.current();
            } catch {
              // Image load failed
            }
          } else if (layer.type === "text") {
            const textObj = new fabric.FabricText(layer.content || "", {
              left: layer.x,
              top: layer.y,
              originX: "center",
              originY: "center",
              angle: layer.rotation,
              scaleX: layer.scaleX ?? layer.scale,
              scaleY: layer.scaleY ?? layer.scale,
              fontSize: layer.fontSize ?? 24,
              fontFamily: layer.fontFamily ?? "Poppins, sans-serif",
              fontWeight: "bold",
              fill: layer.color ?? "#000000",
              opacity: layer.opacity ?? 1,
              selectable: interactive && !layer.locked,
              evented: interactive,
              textAlign: "center",
            });
            (textObj as fabric.FabricText & { _layerId?: string })._layerId =
              layer.id;
            applyStyle(textObj);
            layerObjsRef.current.set(layer.id, textObj);
            fc.add(textObj);
            if (uvObjRef.current) fc.bringObjectToFront(uvObjRef.current);
            scheduleExportRef.current();
          }
        }

        // Re-order objects to match layer order
        for (let i = 0; i < visibleLayers.length; i++) {
          const layer = visibleLayers[i];
          if (!layer) continue;
          const obj = layerObjsRef.current.get(layer.id);
          if (obj && fabricRef.current) {
            fabricRef.current.moveObjectTo(obj, i);
          }
        }

        if (fabricRef.current) {
          if (uvObjRef.current)
            fabricRef.current.bringObjectToFront(uvObjRef.current);
          fabricRef.current.requestRenderAll();
        }
      };

      // For non-async updates, immediately re-render
      fc.requestRenderAll();
      scheduleExportRef.current();

      createAsync();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visibleLayers, interactive, isBrowser, fabricTick]);

    // ── Sync: Selection ───────────────────────────────────────────────────────
    useEffect(() => {
      const fc = fabricRef.current;
      if (!fc || !isBrowser) return;

      if (selectedLayerId) {
        const obj = layerObjsRef.current.get(selectedLayerId);
        if (obj && fc.getActiveObject() !== obj) {
          fc.setActiveObject(obj);
          fc.requestRenderAll();
        }
      } else {
        if (fc.getActiveObject()) {
          fc.discardActiveObject();
          fc.requestRenderAll();
        }
      }
    }, [selectedLayerId, isBrowser, fabricTick]);

    // ── Trigger export on relevant prop changes ───────────────────────────────
    const labelFinishesKey = useMemo(
      () => labelFinishes.join("|"),
      [labelFinishes],
    );
    const extraFinishesKey = useMemo(
      () => extraFinishes.join("|"),
      [extraFinishes],
    );

    useEffect(() => {
      scheduleExportRef.current();
    }, [
      layers,
      showWatermarkOverlay,
      uvBounds,
      targetSize,
      placeholderTextColor,
      surfaceColorHint,
      forceLightWatermarkTheme,
      watermarkOpacity,
      resolvedWatermarkUrl,
      labelFinishesKey,
      extraFinishesKey,
      stickerMaterial,
    ]);

    // ── Cleanup on unmount ────────────────────────────────────────────────────
    useEffect(() => {
      return () => {
        if (exportRafRef.current !== null)
          cancelAnimationFrame(exportRafRef.current);
        if (exportTimeoutRef.current !== null)
          clearTimeout(exportTimeoutRef.current);
      };
    }, []);

    // ── Render ─────────────────────────────────────────────────────────────────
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
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: `${width}px`,
            height: `${height}px`,
            transform: `translate(${cssTranslateX}px, ${cssTranslateY}px) scale(${cssScaleX}, ${cssScaleY})`,
            transformOrigin: "top left",
          }}
        >
          <canvas ref={canvasElRef} />
        </div>
      </div>
    );
  },
);

TextureEditor.displayName = "TextureEditor";
