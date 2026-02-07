"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import type Konva from "konva";
import {
  Circle as KonvaCircle,
  Group as KonvaGroup,
  Image as KonvaImage,
  Path as KonvaPath,
  Rect as KonvaRect,
  Text as KonvaText,
  Layer,
  Stage,
} from "react-konva";
import useImage from "use-image";

interface DesignLayer {
  id: string;
  type: "text" | "image";
  content: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  imageAspect?: number;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  visible?: boolean;
  opacity?: number;
  locked?: boolean;
  name?: string;
}

interface TextureEditorProps {
  width: number;
  height: number;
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
  stickerMaterial?: string;
  labelFinishes?: string[];
  extraFinishes?: string[];
}

const URLImage = ({ src, onLoadCallback, ...props }: any) => {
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
  {
    getCanvas: () => HTMLCanvasElement | null;
  },
  TextureEditorProps
>(
  (
    {
      width,
      height,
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
      watermarkUrl = "/PackTHC Logo (1).png",
      watermarkOpacity = 0.15,
      showWatermarkOverlay = false,
      placeholderTextColor,
      stickerMaterial,
      labelFinishes = [],
      extraFinishes = [],
    },
    ref,
  ) => {
    const stageRef = useRef<Konva.Stage>(null);
    const contentLayerRef = useRef<Konva.Layer>(null);
    const controlsLayerRef = useRef<Konva.Layer>(null);
    const uvLayerRef = useRef<Konva.Layer>(null);
    const watermarkLayerRef = useRef<Konva.Layer>(null);
    const [watermarkImage] = useImage(watermarkUrl, "anonymous");
    const IMAGE_BASE_SIZE = width;
    const isBrowser = typeof document !== "undefined";

    // Refs for drag operations
    const isDraggingRef = useRef(false);
    const isRotatingRef = useRef(false);
    const isScalingRef = useRef(false);
    const dragStartRef = useRef<{ x: number; y: number } | null>(null);
    const rotateStartRef = useRef<{
      angle: number;
      layerRotation: number;
    } | null>(null);
    const scaleStartRef = useRef<{
      distance: number;
      layerScale: number;
    } | null>(null);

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

    // Calculate central text position - always center in canvas
    const textLayout = React.useMemo(() => {
      return {
        x: width / 2,
        y: height / 2,
        width: width,
        fontSizeMain: Math.round(width * 0.04),
        fontSizeSub: Math.round(width * 0.02),
      };
    }, [width, height]);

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

      if (uvBounds) {
        const uvW = Math.max(0, uvBounds.max[0] - uvBounds.min[0]);
        const uvH = Math.max(0, uvBounds.max[1] - uvBounds.min[1]);
        const areaW = Math.round(uvW * width);
        const areaH = Math.round(uvH * height);
        if (areaW > 0 && areaH > 0) return `${areaW} x ${areaH} px`;
      }

      return `${width} x ${height} px`;
    }, [uvBounds, targetSize, width, height]);

    useEffect(() => {
      if (process.env.NEXT_PUBLIC_DEBUG_UV !== "true") return;
      console.log("[UV DEBUG] Placeholder computed", {
        placeholderSizeText,
        uvBounds,
        targetSize,
        canvas: { width, height },
      });
    }, [placeholderSizeText, uvBounds, targetSize, width, height]);

    useEffect(() => {
      return;
    }, [uvBounds, width, height, placeholderSizeText, targetSize]);

    const getImageBaseSize = useCallback(
      (layer: DesignLayer) => {
        const aspect = layer.imageAspect ?? 1;
        const base = IMAGE_BASE_SIZE;
        const width = aspect >= 1 ? base / aspect : base;
        const height = aspect >= 1 ? base : base * aspect;
        return { width, height };
      },
      [IMAGE_BASE_SIZE],
    );

    const watermarkItems = React.useMemo(() => {
      const items: Array<{ x: number; y: number; flipped: boolean }> = [];
      // Scale step sizes proportionally to canvas size
      const stepX = Math.round(width * 0.16);
      const stepY = Math.round(height * 0.12);
      let rowIndex = 0;

      for (let y = -height * 0.5; y <= height * 1.5; y += stepY) {
        for (let x = -width * 0.5; x <= width * 1.5; x += stepX) {
          items.push({
            x: x + (rowIndex % 2 === 1 ? stepX * 0.5 : 0),
            y,
            flipped: false,
          });
        }
        rowIndex++;
      }
      return items;
    }, [width, height]);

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

    useImperativeHandle(ref, () => ({
      getCanvas: () => stageRef.current?.toCanvas() || null,
    }));

    useEffect(() => {
      return;
    }, [uvOverlayUrl, layers]);

    // Use a ref for the callback to prevent infinite loops if the function identity changes
    const onUpdateRef = useRef(onTextureUpdate);
    onUpdateRef.current = onTextureUpdate;

    const lastSignatureRef = useRef<string>("");

    useEffect(() => {
      const signature = JSON.stringify({
        layers,
        imageLoadCounter,
        showWatermarkOverlay,
        uvBounds,
        targetSize,
        placeholderSizeText,
        labelFinishes,
        extraFinishes,
        stickerMaterial,
      });

      if (signature === lastSignatureRef.current) {
        return;
      }

      lastSignatureRef.current = signature;

      if (stageRef.current && contentLayerRef.current) {
        // Use requestAnimationFrame for instant updates during drag
        const rafId = requestAnimationFrame(() => {
          if (stageRef.current && contentLayerRef.current) {
            const uvLayer = uvLayerRef.current;
            const controlsLayer = controlsLayerRef.current;
            const watermarkLayer = watermarkLayerRef.current;
            if (uvLayer) uvLayer.visible(false);
            if (controlsLayer) controlsLayer.visible(false);
            // Watemark should be visible in 3D model if active

            // Export the stage (excluding controls)
            const canvas = stageRef.current.toCanvas({
              pixelRatio: 1,
              mimeType: "image/png",
            } as any);
            if (uvLayer) uvLayer.visible(true);
            if (controlsLayer) controlsLayer.visible(true);
            onUpdateRef.current(canvas);
          }
        });
        return () => cancelAnimationFrame(rafId);
      }
    }, [
      layers,
      imageLoadCounter,
      showWatermarkOverlay,
      uvBounds,
      targetSize,
      placeholderSizeText,
      labelFinishes,
      extraFinishes,
      stickerMaterial,
    ]);

    const checkDeselect = (e: any) => {
      // deselect when clicked on empty area
      const clickedOnEmpty = e.target === e.target.getStage();
      if (clickedOnEmpty) {
        onLayerSelect(null);
      }
    };

    return (
      <div
        style={{
          width,
          height,
          overflow: "hidden",
          backgroundColor: "white",
          position: "relative",
        }}
      >
        <Stage
          width={width}
          height={height}
          onMouseDown={checkDeselect}
          onTouchStart={checkDeselect}
          ref={stageRef}
        >
          {uvOverlayUrl && (
            <Layer
              ref={uvLayerRef}
              listening={false}
              scaleX={width / 1024}
              scaleY={-height / 1024}
              y={height}
            >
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
          <Layer ref={contentLayerRef} scaleX={1} scaleY={1}>
            {/* Sticker Background (behind content) */}
            {(() => {
              if (!stickerMaterial) return null;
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

            {layers.map((layer, i) => {
              if (layer.visible === false) return null;
              const isSelected = layer.id === selectedLayerId;

              const applyRaised = extraFinishes.includes("3D Raised UV");
              const applyFoil = extraFinishes.includes("Spot Foil");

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
                scaleX: layer.scale,
                scaleY: layer.scale,
                draggable: !layer.locked,
                onClick: () => onLayerSelect(layer.id),
                onTap: () => onLayerSelect(layer.id),
                onDragStart: () => {
                  onLayerSelect(layer.id);
                  isDraggingRef.current = true;
                },
                onDragEnd: (e: any) => {
                  isDraggingRef.current = false;
                  onLayerUpdate(layer.id, {
                    x: e.target.x(),
                    y: e.target.y(),
                  });
                },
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
                      shadowColor={
                        applyRaised
                          ? raisedShadow.shadowColor
                          : "rgba(0,0,0,0.5)"
                      }
                      shadowBlur={applyRaised ? raisedShadow.shadowBlur : 8}
                      shadowOffset={
                        applyRaised ? raisedShadow.shadowOffset : { x: 2, y: 2 }
                      }
                      shadowOpacity={
                        applyRaised ? raisedShadow.shadowOpacity : 0.4
                      }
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
                        shadowColor={
                          applyFoil
                            ? "rgba(255,255,255,0.5)"
                            : "rgba(0,0,0,0.5)"
                        }
                        shadowBlur={applyFoil ? 10 : 8}
                        shadowOffset={{ x: 0, y: 0 }}
                        shadowOpacity={applyFoil ? 0.5 : 0.35}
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
                      shadowColor={
                        applyRaised
                          ? raisedShadow.shadowColor
                          : "rgba(0,0,0,0.6)"
                      }
                      shadowBlur={applyRaised ? raisedShadow.shadowBlur : 6}
                      shadowOffset={
                        applyRaised ? raisedShadow.shadowOffset : { x: 2, y: 2 }
                      }
                      shadowOpacity={
                        applyRaised ? raisedShadow.shadowOpacity : 0.5
                      }
                    />
                  </KonvaGroup>
                );
              }
            })}
          </Layer>

          {/* Finish Overlays (visual only, no 3D material change) */}
          {(() => {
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
            const hasSoftTouch = labelFinishes.includes("Softouch Lamination");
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
                fillLinearGradientStartPoint: { x: -areaW / 2, y: -areaH / 2 },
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
                fillLinearGradientStartPoint: { x: -areaW / 2, y: -areaH / 2 },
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
                fillLinearGradientStartPoint: { x: -areaW / 2, y: -areaH / 2 },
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
                fillLinearGradientStartPoint: { x: -areaW / 2, y: -areaH / 2 },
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
              <Layer listening={false} scaleX={1} scaleY={1}>
                {overlays.map(({ key, config }) => (
                  <KonvaRect key={key} {...config} />
                ))}
              </Layer>
            );
          })()}

          {/* Watermark Overlay (exported into texture) */}
          {showWatermarkOverlay && (
            <Layer
              ref={watermarkLayerRef}
              listening={false}
              scaleX={1}
              scaleY={1}
            >
              {/* Subtle Repeating Logo Pattern */}
              {watermarkImage && (
                <KonvaGroup rotation={-20} opacity={watermarkOpacity * 0.5}>
                  {watermarkItems.map((pos, idx) => {
                    const wmSize = Math.round(width * 0.08); // Scale watermark to ~8% of canvas width
                    return (
                      <KonvaImage
                        key={`wm-${idx}`}
                        image={watermarkImage}
                        x={pos.x}
                        y={pos.y}
                        width={wmSize}
                        height={
                          wmSize *
                          (watermarkImage.height / watermarkImage.width)
                        }
                        rotation={pos.flipped ? 180 : 0}
                        opacity={0.4}
                      />
                    );
                  })}
                </KonvaGroup>
              )}

              {/* Central Placeholder Text */}
              <KonvaGroup>
                <KonvaText
                  text="Upload your images"
                  x={textLayout.x}
                  y={textLayout.y - textLayout.fontSizeMain * 0.6}
                  offsetX={textLayout.width / 2}
                  width={textLayout.width}
                  fontFamily="Poppins, sans-serif"
                  fontSize={textLayout.fontSizeMain}
                  fontStyle="bold"
                  align="center"
                  fill={placeholderTextColor ?? "#000000"}
                  opacity={0.4}
                />
                <KonvaText
                  text={placeholderSizeText}
                  x={textLayout.x}
                  y={textLayout.y + textLayout.fontSizeMain * 0.6}
                  offsetX={textLayout.width / 2}
                  width={textLayout.width}
                  fontFamily="Poppins, sans-serif"
                  fontSize={textLayout.fontSizeSub}
                  fontStyle="bold"
                  align="center"
                  fill={placeholderTextColor ?? "#000000"}
                  opacity={0.3}
                />
              </KonvaGroup>
            </Layer>
          )}

          {/* Separate Controls Layer - NOT exported to texture */}
          <Layer ref={controlsLayerRef} scaleX={1} scaleY={1} listening={true}>
            {layers.map((layer) => {
              if (layer.id !== selectedLayerId) return null;

              // Calculate dimensions
              const baseImage =
                layer.type === "image" ? getImageBaseSize(layer) : null;
              const width =
                layer.type === "image"
                  ? baseImage!.width * layer.scale
                  : (layer.fontSize || 48) *
                    layer.content.length *
                    0.6 *
                    layer.scale;
              const height =
                layer.type === "image"
                  ? baseImage!.height * layer.scale
                  : (layer.fontSize || 48) * layer.scale;

              const halfW = width / 2;
              const halfH = height / 2;
              const controlRadius = 28; // Smaller controls for tighter UI

              return (
                <KonvaGroup
                  key={`controls-${layer.id}`}
                  x={layer.x}
                  y={layer.y}
                  rotation={layer.rotation}
                >
                  {/* Bounding Box - Draggable for moving */}
                  <KonvaRect
                    x={-halfW}
                    y={-halfH}
                    width={width}
                    height={height}
                    stroke="#3b82f6"
                    strokeWidth={3}
                    dash={[15, 10]}
                    shadowColor="black"
                    shadowBlur={10}
                    shadowOpacity={0.3}
                    draggable
                    onDragStart={() => {
                      isDraggingRef.current = true;
                    }}
                    onDragMove={(e) => {
                      // Update layer position in real-time during drag
                      const node = e.target;
                      const group = node.getParent();
                      if (group) {
                        // Get the delta from the rect's movement
                        const dx = node.x() + halfW;
                        const dy = node.y() + halfH;
                        // Reset rect position and move the actual layer
                        node.x(-halfW);
                        node.y(-halfH);
                        onLayerUpdate(layer.id, {
                          x: layer.x + dx,
                          y: layer.y + dy,
                        });
                      }
                    }}
                    onDragEnd={() => {
                      isDraggingRef.current = false;
                    }}
                  />

                  {/* Top-Left: Duplicate (Purple) */}
                  <KonvaGroup
                    x={-halfW}
                    y={-halfH}
                    onClick={(e) => {
                      e.cancelBubble = true;
                      if (onLayerDuplicate) {
                        onLayerDuplicate(layer.id);
                      }
                    }}
                    onTap={(e) => {
                      e.cancelBubble = true;
                      if (onLayerDuplicate) {
                        onLayerDuplicate(layer.id);
                      }
                    }}
                  >
                    <KonvaCircle
                      radius={controlRadius}
                      fill="#7c3aed"
                      stroke="white"
                      strokeWidth={4}
                      shadowColor="black"
                      shadowBlur={10}
                      shadowOpacity={0.4}
                      shadowOffset={{ x: 2, y: 2 }}
                    />
                    <KonvaPath
                      data="M15 12h-6m3-3v6"
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={4}
                      scaleX={1.5}
                      scaleY={1.5}
                      lineCap="round"
                      lineJoin="round"
                      listening={false}
                    />
                  </KonvaGroup>

                  {/* Top-Right: Rotate (Blue) - Draggable for rotation */}
                  <KonvaGroup
                    x={halfW}
                    y={-halfH}
                    draggable
                    onDragStart={(e) => {
                      e.cancelBubble = true;
                      isRotatingRef.current = true;
                      const stage = e.target.getStage();
                      if (stage) {
                        const pos = stage.getPointerPosition();
                        if (pos) {
                          const dx = pos.x - layer.x;
                          const dy = pos.y - layer.y;
                          const startAngle =
                            Math.atan2(dy, dx) * (180 / Math.PI);
                          rotateStartRef.current = {
                            angle: startAngle,
                            layerRotation: layer.rotation,
                          };
                        }
                      }
                    }}
                    onDragMove={(e) => {
                      if (!rotateStartRef.current) return;
                      const stage = e.target.getStage();
                      if (stage) {
                        const pos = stage.getPointerPosition();
                        if (pos) {
                          const dx = pos.x - layer.x;
                          const dy = pos.y - layer.y;
                          const currentAngle =
                            Math.atan2(dy, dx) * (180 / Math.PI);
                          const deltaAngle =
                            currentAngle - rotateStartRef.current.angle;
                          let newRotation =
                            rotateStartRef.current.layerRotation + deltaAngle;
                          // Normalize to 0-360
                          while (newRotation < 0) newRotation += 360;
                          while (newRotation >= 360) newRotation -= 360;
                          onLayerUpdate(layer.id, { rotation: newRotation });
                        }
                      }
                      // Reset handle position
                      e.target.x(0);
                      e.target.y(0);
                    }}
                    onDragEnd={(e) => {
                      isRotatingRef.current = false;
                      rotateStartRef.current = null;
                      e.target.x(0);
                      e.target.y(0);
                    }}
                  >
                    <KonvaCircle
                      radius={controlRadius}
                      fill="#2563eb"
                      stroke="white"
                      strokeWidth={4}
                      shadowColor="black"
                      shadowBlur={10}
                      shadowOpacity={0.4}
                      shadowOffset={{ x: 2, y: 2 }}
                    />
                    <KonvaPath
                      data="M21 12a9 9 0 1 1-2.74-6.97"
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
                      listening={false}
                    />
                    <KonvaPath
                      data="M21 12v-5h-5"
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
                      listening={false}
                    />
                  </KonvaGroup>

                  {/* Bottom-Left: Delete (Red) */}
                  <KonvaGroup
                    x={-halfW}
                    y={halfH}
                    onClick={(e) => {
                      e.cancelBubble = true;
                      if (onLayerDelete) {
                        onLayerDelete(layer.id);
                      }
                    }}
                    onTap={(e) => {
                      e.cancelBubble = true;
                      if (onLayerDelete) {
                        onLayerDelete(layer.id);
                      }
                    }}
                  >
                    <KonvaCircle
                      radius={controlRadius}
                      fill="#dc2626"
                      stroke="white"
                      strokeWidth={4}
                      shadowColor="black"
                      shadowBlur={10}
                      shadowOpacity={0.4}
                      shadowOffset={{ x: 2, y: 2 }}
                    />
                    <KonvaPath
                      data="M18 6L6 18M6 6l12 12"
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
                      listening={false}
                    />
                  </KonvaGroup>

                  {/* Bottom-Right: Scale (Gray) - Draggable for scaling */}
                  <KonvaGroup
                    x={halfW}
                    y={halfH}
                    draggable
                    onDragStart={(e) => {
                      e.cancelBubble = true;
                      isScalingRef.current = true;
                      const stage = e.target.getStage();
                      if (stage) {
                        const pos = stage.getPointerPosition();
                        if (pos) {
                          const dx = pos.x - layer.x;
                          const dy = pos.y - layer.y;
                          const startDistance = Math.sqrt(dx * dx + dy * dy);
                          scaleStartRef.current = {
                            distance: startDistance,
                            layerScale: layer.scale,
                          };
                        }
                      }
                    }}
                    onDragMove={(e) => {
                      if (!scaleStartRef.current) return;
                      const stage = e.target.getStage();
                      if (stage) {
                        const pos = stage.getPointerPosition();
                        if (pos) {
                          const dx = pos.x - layer.x;
                          const dy = pos.y - layer.y;
                          const currentDistance = Math.sqrt(dx * dx + dy * dy);
                          const scaleFactor =
                            currentDistance / scaleStartRef.current.distance;
                          const newScale = Math.max(
                            0.1,
                            Math.min(
                              5,
                              scaleStartRef.current.layerScale * scaleFactor,
                            ),
                          );
                          onLayerUpdate(layer.id, { scale: newScale });
                        }
                      }
                      // Reset handle position
                      e.target.x(0);
                      e.target.y(0);
                    }}
                    onDragEnd={(e) => {
                      isScalingRef.current = false;
                      scaleStartRef.current = null;
                      e.target.x(0);
                      e.target.y(0);
                    }}
                  >
                    <KonvaCircle
                      radius={controlRadius}
                      fill="#4b5563"
                      stroke="white"
                      strokeWidth={4}
                      shadowColor="black"
                      shadowBlur={10}
                      shadowOpacity={0.4}
                      shadowOffset={{ x: 2, y: 2 }}
                    />
                    <KonvaPath
                      data="M15 3h6v6M14 10l6.1-6.1M9 21H3v-6M10 14l-6.1 6.1"
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
                      listening={false}
                    />
                  </KonvaGroup>
                </KonvaGroup>
              );
            })}
          </Layer>
        </Stage>
      </div>
    );
  },
);

TextureEditor.displayName = "TextureEditor";
