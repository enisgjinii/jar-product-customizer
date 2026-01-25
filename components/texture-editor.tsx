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
  onTextureUpdate: (canvas: HTMLCanvasElement) => void;
  uvOverlayUrl?: string;
  uvBounds?: {
    min: [number, number];
    max: [number, number];
    center: [number, number];
  } | null;
  watermarkUrl?: string;
  watermarkOpacity?: number;
  showWatermarkOverlay?: boolean;
  stickerMaterial?: string;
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
      onTextureUpdate,
      uvOverlayUrl,
      uvBounds,
      watermarkUrl = "/PackTHC Logo (1).png",
      watermarkOpacity = 0.15,
      showWatermarkOverlay = false,
      stickerMaterial,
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

    // Calculate central text position based on UV bounds or fallback to center
    const textLayout = React.useMemo(() => {
      if (!uvBounds) {
        return {
          x: width / 2, // 512
          y: height / 2, // 512
          width: width,
          fontSizeMain: 80,
          fontSizeSub: 40,
        };
      }

      const uvW = uvBounds.max[0] - uvBounds.min[0];
      const uvCenterY = uvBounds.center[1];

      // Convert UV to Canvas coords (Y flipped)
      const cx = uvBounds.center[0] * width;
      const cy = (1 - uvCenterY) * height;
      const zoneW = uvW * width; // Pixel width of zone

      // Scale font based on zone width vs canvas width
      const scaleFactor = Math.min(1, zoneW / width);

      return {
        x: cx,
        y: cy,
        width: zoneW,
        fontSizeMain: Math.max(40, 80 * scaleFactor),
        fontSizeSub: Math.max(20, 40 * scaleFactor),
      };
    }, [uvBounds, width, height]);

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
      const stepX = 200;
      const stepY = 140;
      let rowIndex = 0;

      for (let y = -height; y <= height * 2; y += stepY) {
        for (let x = -width; x <= width * 2; x += stepX) {
          // Alternate flipped text (rotated 180deg) for visual variety
          items.push({ x, y, flipped: rowIndex % 2 === 1 });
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

    // Debug: Log uvOverlayUrl once when it changes
    useEffect(() => {
      if (uvOverlayUrl) {
        console.log(
          "[UV DEBUG] TextureEditor uvOverlayUrl received, length:",
          uvOverlayUrl.length,
        );
      }
    }, [uvOverlayUrl]);

    // Debug: Log layers
    useEffect(() => {
      console.log("[LAYER DEBUG] TextureEditor layers:", layers.length);
    }, [layers]);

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
          <Layer
            ref={contentLayerRef}
            scaleX={width / 1024}
            scaleY={height / 1024}
          >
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
                // Calculate position and size similar to textLayout
                const uvW = uvBounds.max[0] - uvBounds.min[0];
                const uvH = uvBounds.max[1] - uvBounds.min[1];
                const uvCenterX = uvBounds.center[0];
                const uvCenterY = uvBounds.center[1];

                const w = uvW * 1024; // Base size is 1024 internally for Konva
                const h = uvH * 1024;
                const x = uvCenterX * 1024;
                const y = (1 - uvCenterY) * 1024; // Flip Y

                return (
                  <KonvaRect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    offsetX={w / 2}
                    offsetY={h / 2}
                    fill={fill}
                  />
                );
              } else {
                // Fallback: Fill whole area if no bounds known (unlikely if target found)
                return <KonvaRect width={1024} height={1024} fill={fill} />;
              }
            })()}

            {layers.map((layer, i) => {
              if (layer.visible === false) return null;
              const isSelected = layer.id === selectedLayerId;

              // Layer props - NO draggable, we use 3D drag only
              const sharedProps = {
                id: layer.id,
                x: layer.x,
                y: layer.y,
                rotation: layer.rotation,
                scaleX: layer.scale,
                scaleY: layer.scale,
                draggable: false, // Disabled - using 3D drag only
                onClick: () => onLayerSelect(layer.id),
                onTap: () => onLayerSelect(layer.id),
              };

              if (layer.type === "image") {
                const { width: baseW, height: baseH } = getImageBaseSize(layer);
                return (
                  <URLImage
                    key={layer.id}
                    src={layer.content}
                    width={baseW}
                    height={baseH}
                    offsetX={baseW / 2}
                    offsetY={baseH / 2}
                    opacity={layer.opacity ?? 1}
                    shadowColor="rgba(0,0,0,0.5)"
                    shadowBlur={8}
                    shadowOffset={{ x: 2, y: 2 }}
                    shadowOpacity={0.4}
                    cornerRadius={8}
                    onLoadCallback={handleImageLoaded}
                    {...sharedProps}
                  />
                );
              } else {
                return (
                  <KonvaText
                    key={layer.id}
                    text={layer.content}
                    fontSize={layer.fontSize || 24}
                    fontFamily={layer.fontFamily || "Poppins, sans-serif"}
                    fontStyle="bold"
                    fill={layer.color || "black"}
                    opacity={layer.opacity ?? 1}
                    align="center"
                    verticalAlign="middle"
                    offsetX={
                      (layer.fontSize || 24) * (layer.content.length * 0.3)
                    }
                    offsetY={(layer.fontSize || 24) / 2}
                    shadowColor="rgba(0,0,0,0.6)"
                    shadowBlur={6}
                    shadowOffset={{ x: 2, y: 2 }}
                    shadowOpacity={0.5}
                    {...sharedProps}
                  />
                );
              }
            })}
          </Layer>

          {/* Watermark Overlay (exported into texture) */}
          {showWatermarkOverlay && (
            <Layer
              ref={watermarkLayerRef}
              listening={false}
              scaleX={width / 1024}
              scaleY={height / 1024}
            >
              {/* Repeating Logo Pattern */}
              {watermarkImage && (
                <KonvaGroup rotation={-25} opacity={watermarkOpacity}>
                  {watermarkItems.map((pos, idx) => (
                    <KonvaImage
                      key={`wm-${idx}`}
                      image={watermarkImage}
                      x={pos.x}
                      y={pos.y}
                      width={120}
                      height={
                        120 * (watermarkImage.height / watermarkImage.width)
                      }
                      rotation={pos.flipped ? 180 : 0}
                      opacity={0.8}
                    />
                  ))}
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
                  fill="rgba(0,0,0,0.4)"
                />
                <KonvaText
                  text={`${width} x ${height} px`}
                  x={textLayout.x}
                  y={textLayout.y + textLayout.fontSizeMain * 0.6}
                  offsetX={textLayout.width / 2}
                  width={textLayout.width}
                  fontFamily="Poppins, sans-serif"
                  fontSize={textLayout.fontSizeSub}
                  fontStyle="bold"
                  align="center"
                  fill="rgba(0,0,0,0.3)"
                />
              </KonvaGroup>
            </Layer>
          )}

          {/* Separate Controls Layer - NOT exported to texture */}
          <Layer
            ref={controlsLayerRef}
            scaleX={width / 1024}
            scaleY={height / 1024}
            listening={true}
          >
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
                  {/* Bounding Box */}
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
                  />

                  {/* Top-Left: Duplicate (Purple) */}
                  <KonvaGroup x={-halfW} y={-halfH}>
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
                      data="M15 12h-6m3-3v6" // Plus
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={4}
                      scaleX={1.5}
                      scaleY={1.5}
                      lineCap="round"
                      lineJoin="round"
                    />
                  </KonvaGroup>

                  {/* Top-Right: Rotate (Blue) */}
                  <KonvaGroup x={halfW} y={-halfH}>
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
                      data="M21 12a9 9 0 1 1-2.74-6.97" // Rotate arc
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
                    />
                    <KonvaPath
                      data="M21 12v-5h-5" // Arrowhead
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
                    />
                  </KonvaGroup>

                  {/* Bottom-Left: Delete (Red) */}
                  <KonvaGroup x={-halfW} y={halfH}>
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
                      data="M18 6L6 18M6 6l12 12" // X
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
                    />
                  </KonvaGroup>

                  {/* Bottom-Right: Scale (Gray) */}
                  <KonvaGroup x={halfW} y={halfH}>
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
                      data="M15 3h6v6M14 10l6.1-6.1M9 21H3v-6M10 14l-6.1 6.1" // Resize
                      x={-12}
                      y={-12}
                      stroke="white"
                      strokeWidth={3}
                      scaleX={1}
                      scaleY={1}
                      lineCap="round"
                      lineJoin="round"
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
