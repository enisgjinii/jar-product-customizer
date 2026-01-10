"use client"

import React, { useEffect, useRef, forwardRef, useImperativeHandle, useState, useCallback } from 'react'
import { Stage, Layer, Image as KonvaImage, Text as KonvaText, Rect as KonvaRect, Circle as KonvaCircle, Group as KonvaGroup, Path as KonvaPath } from 'react-konva'
import useImage from 'use-image'
import type Konva from 'konva'

interface DesignLayer {
    id: string
    type: 'text' | 'image'
    content: string
    x: number
    y: number
    rotation: number
    scale: number
    color?: string
    fontSize?: number
    fontFamily?: string
}

interface TextureEditorProps {
    width: number
    height: number
    layers: DesignLayer[]
    selectedLayerId: string | null
    onLayerSelect: (id: string | null) => void
    onLayerUpdate: (id: string, newAttrs: Partial<DesignLayer>) => void
    onTextureUpdate: (canvas: HTMLCanvasElement) => void
    uvOverlayUrl?: string
    watermarkText?: string
    watermarkOpacity?: number
    showWatermarkOverlay?: boolean
}

const URLImage = ({ src, onLoadCallback, ...props }: any) => {
    const [image, status] = useImage(src, 'anonymous')

    useEffect(() => {
        // When image loads, notify parent to refresh canvas
        if (status === 'loaded' && image && onLoadCallback) {
            onLoadCallback()
        }
    }, [status, image, onLoadCallback])

    // Only render when image is actually loaded
    if (status !== 'loaded' || !image) {
        return null
    }

    return <KonvaImage image={image} {...props} />
}

export const TextureEditor = forwardRef<{
    getCanvas: () => HTMLCanvasElement | null
}, TextureEditorProps>(({
    width,
    height,
    layers,
    selectedLayerId,
    onLayerSelect,
    onLayerUpdate,
    onTextureUpdate,
    uvOverlayUrl,
    watermarkText = "Upload your images",
    watermarkOpacity = 0.12,
    showWatermarkOverlay = false,
}, ref) => {
    const stageRef = useRef<Konva.Stage>(null)
    const contentLayerRef = useRef<Konva.Layer>(null)
    const controlsLayerRef = useRef<Konva.Layer>(null)
    const uvLayerRef = useRef<Konva.Layer>(null)
    const watermarkLayerRef = useRef<Konva.Layer>(null)
    const IMAGE_BASE_SIZE = width

    const watermarkItems = React.useMemo(() => {
        const items: Array<{ x: number; y: number }> = []
        const stepX = 260
        const stepY = 220

        for (let y = -height; y <= height * 2; y += stepY) {
            for (let x = -width; x <= width * 2; x += stepX) {
                items.push({ x, y })
            }
        }
        return items
    }, [width, height])

    // Counter to trigger canvas re-export when images finish loading
    const [imageLoadCounter, setImageLoadCounter] = useState(0)
    const handleImageLoaded = useCallback(() => {
        setImageLoadCounter(c => c + 1)
    }, [])

    useImperativeHandle(ref, () => ({
        getCanvas: () => stageRef.current?.toCanvas() || null
    }))

    // Debug: Log uvOverlayUrl once when it changes
    useEffect(() => {
        if (uvOverlayUrl) {
            console.log('[UV DEBUG] TextureEditor uvOverlayUrl received, length:', uvOverlayUrl.length)
        }
    }, [uvOverlayUrl])

    // Debug: Log layers
    useEffect(() => {
        console.log('[LAYER DEBUG] TextureEditor layers:', layers.length)
    }, [layers])

    useEffect(() => {
        if (stageRef.current && contentLayerRef.current) {
            // Use requestAnimationFrame for instant updates during drag
            const rafId = requestAnimationFrame(() => {
                if (stageRef.current && contentLayerRef.current) {
                    const uvLayer = uvLayerRef.current
                    const controlsLayer = controlsLayerRef.current
                    const watermarkLayer = watermarkLayerRef.current
                    if (uvLayer) uvLayer.visible(false)
                    if (controlsLayer) controlsLayer.visible(false)
                    if (watermarkLayer) watermarkLayer.visible(false)

                    // Export the stage (now including controls)
                    const canvas = stageRef.current.toCanvas({
                        pixelRatio: 1,
                        mimeType: 'image/png'
                    } as any)
                    if (uvLayer) uvLayer.visible(true)
                    if (controlsLayer) controlsLayer.visible(true)
                    if (watermarkLayer) watermarkLayer.visible(true)
                    onTextureUpdate(canvas)
                }
            })
            return () => cancelAnimationFrame(rafId)
        }
    }, [layers, imageLoadCounter, onTextureUpdate])

    const checkDeselect = (e: any) => {
        // deselect when clicked on empty area
        const clickedOnEmpty = e.target === e.target.getStage()
        if (clickedOnEmpty) {
            onLayerSelect(null)
        }
    }

    return (
        <div style={{ width, height, overflow: 'hidden', backgroundColor: 'white', position: 'relative' }}>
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
                <Layer ref={contentLayerRef} scaleX={width / 1024} scaleY={height / 1024}>

                    {layers.map((layer, i) => {
                        const isSelected = layer.id === selectedLayerId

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
                        }

                        if (layer.type === 'image') {
                            return (
                                <URLImage
                                    key={layer.id}
                                    src={layer.content}
                                    width={IMAGE_BASE_SIZE}
                                    height={IMAGE_BASE_SIZE}
                                    offsetX={IMAGE_BASE_SIZE / 2}
                                    offsetY={IMAGE_BASE_SIZE / 2}
                                    shadowColor="rgba(0,0,0,0.5)"
                                    shadowBlur={8}
                                    shadowOffset={{ x: 2, y: 2 }}
                                    shadowOpacity={0.4}
                                    cornerRadius={8}
                                    onLoadCallback={handleImageLoaded}
                                    {...sharedProps}
                                />
                            )
                        } else {
                            return (
                                <KonvaText
                                    key={layer.id}
                                    text={layer.content}
                                    fontSize={layer.fontSize || 24}
                                    fontFamily={layer.fontFamily || 'Arial'}
                                    fontStyle="bold"
                                    fill={layer.color || 'black'}
                                    align="center"
                                    verticalAlign="middle"
                                    offsetX={(layer.fontSize || 24) * (layer.content.length * 0.3)}
                                    offsetY={(layer.fontSize || 24) / 2}
                                    shadowColor="rgba(0,0,0,0.6)"
                                    shadowBlur={6}
                                    shadowOffset={{ x: 2, y: 2 }}
                                    shadowOpacity={0.5}
                                    {...sharedProps}
                                />
                            )
                        }
                    })}

                </Layer>

                {/* Watermark Overlay (exported into texture) */}
                {showWatermarkOverlay && watermarkText && (
                    <Layer ref={watermarkLayerRef} listening={false} scaleX={width / 1024} scaleY={height / 1024}>
                        <KonvaGroup rotation={-25} opacity={watermarkOpacity}>
                            {watermarkItems.map((pos, idx) => (
                                <KonvaText
                                    key={`wm-${idx}`}
                                    text={watermarkText}
                                    x={pos.x}
                                    y={pos.y}
                                    fontSize={28}
                                    fontFamily="Arial"
                                    fontStyle="bold"
                                    fill="#000000"
                                    align="left"
                                />
                            ))}
                        </KonvaGroup>
                    </Layer>
                )}

                {/* Separate Controls Layer - NOT exported to texture */}
                <Layer ref={controlsLayerRef} scaleX={width / 1024} scaleY={height / 1024} listening={true}>
                    {layers.map((layer) => {
                        if (layer.id !== selectedLayerId) return null

                        // Calculate dimensions
                        const width = layer.type === 'image' ? IMAGE_BASE_SIZE * layer.scale : (layer.fontSize || 48) * layer.content.length * 0.6 * layer.scale
                        const height = layer.type === 'image' ? IMAGE_BASE_SIZE * layer.scale : (layer.fontSize || 48) * layer.scale

                        const halfW = width / 2
                        const halfH = height / 2
                        const controlRadius = 28 // Smaller controls for tighter UI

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
                        )
                    })}
                </Layer>
            </Stage>
        </div>
    )
})

TextureEditor.displayName = "TextureEditor"
