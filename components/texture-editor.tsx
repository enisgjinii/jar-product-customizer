"use client"

import React, { useEffect, useRef, forwardRef, useImperativeHandle } from 'react'
import { Stage, Layer, Image as KonvaImage, Text as KonvaText, Transformer, Rect as KonvaRect } from 'react-konva'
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
    const transformerRef = useRef<Konva.Transformer>(null)

    useImperativeHandle(ref, () => ({
        getCanvas: () => stageRef.current?.toCanvas() || null
    }))

    // Debug: Log uvOverlayUrl once when it changes
    useEffect(() => {
        if (uvOverlayUrl) {
            console.log('[UV DEBUG] TextureEditor uvOverlayUrl received, length:', uvOverlayUrl.length)
        }
    }, [uvOverlayUrl])
    useEffect(() => {
        if (stageRef.current) {
            // Small timeout to ensure render is done
            setTimeout(() => {
                if (stageRef.current) {
                    onTextureUpdate(stageRef.current.toCanvas())
                }
            }, 50)
        }
    }, [layers, onTextureUpdate])

    // Manage transformer selection
    useEffect(() => {
        if (stageRef.current && transformerRef.current) {
            const transformer = transformerRef.current
            const stage = stageRef.current

            if (selectedLayerId) {
                const selectedNode = stage.findOne('#' + selectedLayerId)
                if (selectedNode) {
                    transformer.nodes([selectedNode])
                } else {
                    transformer.nodes([])
                }
            } else {
                transformer.nodes([])
            }
        }
    }, [selectedLayerId, layers])

    const checkDeselect = (e: any) => {
        // deselect when clicked on empty area
        const clickedOnEmpty = e.target === e.target.getStage()
        if (clickedOnEmpty) {
            onLayerSelect(null)
        }
    }

    return (
        <div style={{ width, height, overflow: 'hidden', backgroundColor: '#f0f0f0', position: 'relative' }}>
            {/* UV Overlay as native img behind canvas */}
            {uvOverlayUrl && (
                <img
                    src={uvOverlayUrl}
                    alt="UV Map"
                    style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        opacity: 0.4,
                        pointerEvents: 'none',
                        zIndex: 0
                    }}
                />
            )}
            <Stage
                width={width}
                height={height}
                onMouseDown={checkDeselect}
                onTouchStart={checkDeselect}
                ref={stageRef}
                style={{ backgroundColor: 'transparent', position: 'relative', zIndex: 1 }}
            >
                <Layer>
                    {/* Layers are rendered on top of the UV overlay */}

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
                                    {...sharedProps}
                                />
                            )
                        }
                    })}

                    <Transformer
                        ref={transformerRef}
                        visible={!!selectedLayerId}
                        boundBoxFunc={(oldBox, newBox) => {
                            // limit resize
                            if (newBox.width < 5 || newBox.height < 5) {
                                return oldBox
                            }
                            return newBox
                        }}
                    />
                </Layer>
            </Stage>
        </div>
    )
})

TextureEditor.displayName = "TextureEditor"
