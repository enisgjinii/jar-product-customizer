"use client";

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene as BabylonScene } from "@babylonjs/core/scene";
// Side-effect imports for Babylon.js features
import "@babylonjs/loaders/glTF";

export interface BabylonEngineContext {
  engine: Engine;
  scene: BabylonScene;
  canvas: HTMLCanvasElement;
}

export interface BabylonCanvasProps {
  className?: string;
  /** WebGL options */
  antialias?: boolean;
  preserveDrawingBuffer?: boolean;
  powerPreference?: "high-performance" | "low-power" | "default";
  /** Rendering options */
  hardwareScalingLevel?: number;
  /** Children render prop – receives engine context */
  onSceneReady?: (ctx: BabylonEngineContext) => void;
  /** Called every frame */
  onRender?: (scene: BabylonScene) => void;
  /** Called when context is lost */
  onContextLost?: () => void;
  /** Called when context is restored */
  onContextRestored?: () => void;
}

export interface BabylonCanvasHandle {
  getEngine: () => Engine | null;
  getScene: () => BabylonScene | null;
  getCanvas: () => HTMLCanvasElement | null;
}

/**
 * React wrapper for a Babylon.js Engine + Scene.
 * This replaces the @react-three/fiber <Canvas> component.
 */
export const BabylonCanvas = memo(
  forwardRef<BabylonCanvasHandle, BabylonCanvasProps>(function BabylonCanvas(
    {
      className,
      antialias = true,
      preserveDrawingBuffer = false,
      powerPreference = "high-performance",
      hardwareScalingLevel,
      onSceneReady,
      onRender,
      onContextLost,
      onContextRestored,
    },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const engineRef = useRef<Engine | null>(null);
    const sceneRef = useRef<BabylonScene | null>(null);
    const onRenderRef = useRef(onRender);
    onRenderRef.current = onRender;

    useImperativeHandle(
      ref,
      () => ({
        getEngine: () => engineRef.current,
        getScene: () => sceneRef.current,
        getCanvas: () => canvasRef.current,
      }),
      [],
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      // Create engine
      const engine = new Engine(canvas, antialias, {
        preserveDrawingBuffer,
        powerPreference,
        stencil: false,
        disableWebGL2Support: false,
        failIfMajorPerformanceCaveat: false,
        adaptToDeviceRatio: true,
      });

      if (hardwareScalingLevel !== undefined) {
        engine.setHardwareScalingLevel(hardwareScalingLevel);
      }

      // Create scene
      const scene = new BabylonScene(engine);
      scene.clearColor = new Color4(0, 0, 0, 0);

      engineRef.current = engine;
      sceneRef.current = scene;

      // Notify parent
      onSceneReady?.({ engine, scene, canvas });

      // Render loop
      engine.runRenderLoop(() => {
        if (scene && !scene.isDisposed) {
          onRenderRef.current?.(scene);
          scene.render();
        }
      });

      // Handle resize
      const handleResize = () => {
        engine.resize();
      };
      window.addEventListener("resize", handleResize);

      // Handle context loss
      const handleContextLost = (e: Event) => {
        e.preventDefault();
        console.warn("[BabylonJS] WebGL context lost");
        onContextLost?.();
      };
      const handleContextRestored = () => {
        console.log("[BabylonJS] WebGL context restored");
        onContextRestored?.();
      };
      canvas.addEventListener("webglcontextlost", handleContextLost);
      canvas.addEventListener("webglcontextrestored", handleContextRestored);

      // ResizeObserver for container-based resizing
      const observer = new ResizeObserver(() => {
        engine.resize();
      });
      const parent = canvas.parentElement;
      if (parent) observer.observe(parent);

      return () => {
        window.removeEventListener("resize", handleResize);
        canvas.removeEventListener("webglcontextlost", handleContextLost);
        canvas.removeEventListener(
          "webglcontextrestored",
          handleContextRestored,
        );
        observer.disconnect();
        engine.stopRenderLoop();
        scene.dispose();
        engine.dispose();
        engineRef.current = null;
        sceneRef.current = null;
      };
    }, []); // Only run once on mount

    return (
      <canvas
        ref={canvasRef}
        className={className}
        style={{ width: "100%", height: "100%", outline: "none" }}
        touch-action="none"
      />
    );
  }),
);
