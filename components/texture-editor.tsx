"use client"

import React, { useEffect, useRef, forwardRef, useImperativeHandle } from 'react'
import { Stage, Layer, Image as KonvaImage, Text as KonvaText, Rect as KonvaRect, Circle as KonvaCircle, Group as KonvaGroup } from 'react-konva'
import useImage from 'use-image'
import Konva from 'konva'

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
}

const URLImage = ({ src, ...props }: any) => {
    const [image, status] = useImage(src, 'anonymous')

    useEffect(() => {
        console.log('[UV DEBUG] URLImage status:', status, 'has image:', !!image)
    }, [status, image])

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
    uvOverlayUrl
}, ref) => {
    const stageRef = useRef<Konva.Stage>(null)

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
        if (stageRef.current) {
            // Wait longer for images to load and render
            const timer = setTimeout(() => {
                if (stageRef.current) {
                    const canvas = stageRef.current.toCanvas({
                        pixelRatio: 1,
                        mimeType: 'image/png'
                    } as any)
                    console.log('[CANVAS DEBUG] Canvas generated:', canvas.width, 'x', canvas.height)
                    onTextureUpdate(canvas)
                }
            }, 100)
            return () => clearTimeout(timer)
        }
    }, [layers, onTextureUpdate])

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
                <Layer>

                    {layers.map((layer, i) => {
                        const isSelected = layer.id === selectedLayerId

                        const sharedProps = {
                            id: layer.id,
                            x: layer.x,
                            y: layer.y,
                            rotation: layer.rotation,
                            scaleX: layer.scale,
                            scaleY: layer.scale,
                            draggable: true,
                            onClick: () => onLayerSelect(layer.id),
                            onTap: () => onLayerSelect(layer.id),
                            onDragEnd: (e: any) => {
                                onLayerUpdate(layer.id, {
                                    x: e.target.x(),
                                    y: e.target.y(),
                                })
                            },
                            onTransformEnd: (e: any) => {
                                const node = e.target;
                                const scaleX = node.scaleX();
                                // Reset scale to 1 in store but keep visual size via fontSize/dimensions if possible
                                // For simplicity, we just sync scale here
                                onLayerUpdate(layer.id, {
                                    x: node.x(),
                                    y: node.y(),
                                    rotation: node.rotation(),
                                    scale: scaleX,
                                })
                            }
                        }

                        if (layer.type === 'image') {
                            return (
                                <URLImage
                                    key={layer.id}
                                    src={layer.content}
                                    width={200}
                                    height={200}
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
                                    fill={layer.color || 'black'}
                                    align="center"
                                    verticalAlign="middle"
                                    offsetX={(layer.fontSize || 24) * (layer.content.length * 0.3)}
                                    offsetY={(layer.fontSize || 24) / 2}
                                    {...sharedProps}
                                />
                            )
                        }
                    })}

                    {/* Rendering Custom Controls for Selected Layer */}
                    {layers.map((layer) => {
                        if (layer.id !== selectedLayerId) return null

                        // Calculate dimensions
                        const width = layer.type === 'image' ? 200 * layer.scale : (layer.fontSize || 24) * layer.content.length * 0.6 * layer.scale
                        const height = layer.type === 'image' ? 200 * layer.scale : (layer.fontSize || 24) * layer.scale

                        const halfW = width / 2
                        const halfH = height / 2
                        const controlRadius = 20 // Pixel size for controls on texture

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
                                    strokeWidth={2}
                                    dash={[10, 5]}
                                />

                                {/* Top-Left: Duplicate */}
                                <KonvaGroup x={-halfW} y={-halfH}>
                                    <KonvaCircle radius={controlRadius} fill="#7c3aed" stroke="white" strokeWidth={2} />
                                    <KonvaText
                                        text="+"
                                        fontSize={24}
                                        fill="white"
                                        offsetX={8}
                                        offsetY={12}
                                        fontStyle="bold"
                                    />
                                </KonvaGroup>

                                {/* Top-Right: Rotate */}
                                <KonvaGroup x={halfW} y={-halfH}>
                                    <KonvaCircle radius={controlRadius} fill="#2563eb" stroke="white" strokeWidth={2} />
                                    <KonvaText
                                        text="↻"
                                        fontSize={24}
                                        fill="white"
                                        offsetX={10}
                                        offsetY={12}
                                        fontStyle="bold"
                                    />
                                </KonvaGroup>

                                {/* Bottom-Left: Delete */}
                                <KonvaGroup x={-halfW} y={halfH}>
                                    <KonvaCircle radius={controlRadius} fill="#dc2626" stroke="white" strokeWidth={2} />
                                    <KonvaText
                                        text="×"
                                        fontSize={24}
                                        fill="white"
                                        offsetX={8}
                                        offsetY={12}
                                        fontStyle="bold"
                                    />
                                </KonvaGroup>

                                {/* Bottom-Right: Scale */}
                                <KonvaGroup x={halfW} y={halfH}>
                                    <KonvaCircle radius={controlRadius} fill="#4b5563" stroke="white" strokeWidth={2} />
                                    <KonvaText
                                        text="⤡"
                                        fontSize={24}
                                        fill="white"
                                        offsetX={10}
                                        offsetY={12}
                                        fontStyle="bold"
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
