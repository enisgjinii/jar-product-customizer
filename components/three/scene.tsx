"use client";

import {
  Suspense,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  CameraPose,
  CameraViewAction,
  CustomizationState,
  DesignLayer,
  MeshInfo,
  TargetFoundData,
  UvBounds,
} from "@/types/customizer";
import {
  Bounds,
  Center,
  ContactShadows,
  Environment,
  OrbitControls,
  PerspectiveCamera,
} from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import {
  AnimationController,
  type AnimationType,
} from "@/components/animation-controller";
import {
  AdaptiveZoomLimits,
  FitOnMount,
} from "@/components/three/camera-helpers";
import { Model } from "@/components/three/model";

import { CAMERA_VIEW_PRESETS, MODEL_PRESETS } from "@/lib/constants";
import { cachedDeviceProfile } from "@/lib/device-profile";

export const Scene = memo(function Scene({
  modelUrl,
  customization,
  textureCanvas,
  capTextureCanvas,
  disableCap,
  onCapPresenceChange,
  onCapTargetFound,
  onTargetFound,
  requestUvOverlay,
  meshColorOverrides,
  onMeshSelect,
  onMeshesReady,
  currentCategory,
  autoRotate,
  layers,
  selectedLayerId,
  onLayerUpdate,
  onLayerDelete,
  onLayerDuplicate,
  onLayerSelect,
  onLayerRotate,
  globalMaterialOverride,
  activeTool,
  activeAnimation,
  isRecording,
  zoomAction,
  cameraViewAction,
  onCameraPoseChange,
  printAreaMeshName,
  capRotationAngle,
  renderQuality = "full",
  lowPerformanceMode = false,
}: {
  modelUrl: string;
  printAreaMeshName?: string;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas?: HTMLCanvasElement | null;
  disableCap?: boolean;
  onCapPresenceChange?: (hasCap: boolean) => void;
  onCapTargetFound?: (data: {
    uvBounds?: UvBounds;
    size?: THREE.Vector3;
    center?: THREE.Vector3;
    modelUrl?: string;
  }) => void;
  onTargetFound?: (data: {
    center: THREE.Vector3;
    size: THREE.Vector3;
    uvMapUrl?: string;
    uvBounds?: UvBounds;
    modelSize?: THREE.Vector3;
    dielineEdgesUrl?: string | null;
  }) => void;
  requestUvOverlay?: boolean;
  meshColorOverrides: Record<string, string>;
  onMeshSelect: (id: string | null) => void;
  onMeshesReady?: (meshes: MeshInfo[]) => void;
  currentCategory: string;
  autoRotate: boolean;
  layers: DesignLayer[];
  selectedLayerId: string | null;
  onLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  onLayerDelete: (id: string) => void;
  onLayerDuplicate: (id: string) => void;
  onLayerSelect: (id: string | null) => void;
  onLayerRotate: (id: string) => void;
  globalMaterialOverride: boolean;
  activeTool: "select" | "hand";
  activeAnimation: AnimationType;
  isRecording: boolean;
  zoomAction: { type: "in" | "out" | "reset"; timestamp: number } | null;
  cameraViewAction: CameraViewAction | null;
  onCameraPoseChange?: (pose: CameraPose) => void;
  capRotationAngle?: number;
  renderQuality?: "full" | "preview";
  lowPerformanceMode?: boolean;
}) {
  const preset = MODEL_PRESETS[currentCategory] || MODEL_PRESETS.default;
  const { size } = useThree();
  const isMobile = size.width < 768;
  const modelYOffset = isMobile ? 0.25 : 0;
  const isPreviewQuality = renderQuality === "preview";
  const shouldReduceEffects = lowPerformanceMode && !isRecording;
  const useHighQualityLighting = !isPreviewQuality && !shouldReduceEffects;
  const shouldRenderShadows =
    !isPreviewQuality && (!shouldReduceEffects || isRecording);
  const controlsRef = useRef<any>(null);
  const animationGroupRef = useRef<THREE.Group>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastPoseSignatureRef = useRef("");

  const captureCurrentPose = useCallback((): CameraPose | null => {
    const controls = controlsRef.current;
    if (!controls?.object || !controls?.target) return null;
    const cam = controls.object as THREE.PerspectiveCamera;
    const target = controls.target as THREE.Vector3;
    return {
      position: [cam.position.x, cam.position.y, cam.position.z],
      target: [target.x, target.y, target.z],
    };
  }, []);

  const applyPose = useCallback((pose: CameraPose) => {
    const controls = controlsRef.current;
    if (!controls?.object || !controls?.target) return;
    const cam = controls.object as THREE.PerspectiveCamera;
    controls.target.set(...pose.target);
    cam.position.set(...pose.position);
    cam.lookAt(controls.target);
    controls.update();
  }, []);

  // Handle Zoom Actions
  useEffect(() => {
    if (controlsRef.current && zoomAction) {
      const controls = controlsRef.current;
      switch (zoomAction.type) {
        case "in":
          controls.dollyOut(1.2);
          controls.update();
          break;
        case "out":
          controls.dollyIn(1.2);
          controls.update();
          break;
        case "reset":
          controls.reset();
          controls.update();
          break;
      }
    }
  }, [zoomAction]);

  useEffect(() => {
    if (!cameraViewAction) return;

    if (cameraViewAction.kind === "saved") {
      applyPose(cameraViewAction.pose);
      return;
    }

    const controls = controlsRef.current;
    if (!controls?.object || !controls?.target) return;
    const presetEntry = CAMERA_VIEW_PRESETS.find(
      (entry) => entry.id === cameraViewAction.preset,
    );
    if (!presetEntry) return;

    const target = (controls.target as THREE.Vector3).clone();
    const camera = controls.object as THREE.PerspectiveCamera;
    const currentDistance = camera.position.distanceTo(target);
    const distance = Math.max(2.6, currentDistance || 4);
    const nextPos = new THREE.Vector3()
      .setFromSpherical(
        new THREE.Spherical(distance, presetEntry.polar, presetEntry.azimuth),
      )
      .add(target);

    camera.position.copy(nextPos);
    camera.lookAt(target);
    controls.update();
  }, [cameraViewAction, applyPose]);

  useEffect(() => {
    if (!onCameraPoseChange) return;
    let frame = 0;
    const emitWhenReady = () => {
      const pose = captureCurrentPose();
      if (pose) {
        onCameraPoseChange(pose);
        return;
      }
      frame = requestAnimationFrame(emitWhenReady);
    };
    emitWhenReady();
    return () => {
      if (frame) cancelAnimationFrame(frame);
    };
  }, [captureCurrentPose, onCameraPoseChange, modelUrl]);

  const cameraPoseThrottleRef = useRef(0);
  useFrame(() => {
    if (!onCameraPoseChange) return;
    const now = performance.now();
    const interval =
      cachedDeviceProfile.tier === "ultra-low"
        ? 250
        : cachedDeviceProfile.tier === "low"
          ? 150
          : 100;
    if (now - cameraPoseThrottleRef.current < interval) return;
    cameraPoseThrottleRef.current = now;
    const pose = captureCurrentPose();
    if (!pose) return;

    const signature = `${pose.position.map((n) => n.toFixed(3)).join(",")}|${pose.target.map((n) => n.toFixed(3)).join(",")}`;
    if (signature === lastPoseSignatureRef.current) return;
    lastPoseSignatureRef.current = signature;
    onCameraPoseChange(pose);
  });

  // Disable controls when dragging
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled = !isDragging;
    }
  }, [isDragging]);

  return (
    <>
      <PerspectiveCamera makeDefault position={preset.cameraPos} fov={40} />
      <OrbitControls
        ref={controlsRef}
        enablePan={activeTool === "hand"}
        enableZoom={true}
        enableRotate={activeTool === "select"}
        enableDamping={
          !isPreviewQuality &&
          !shouldReduceEffects &&
          !cachedDeviceProfile.disableDamping
        }
        dampingFactor={0.08}
        minPolarAngle={0}
        maxPolarAngle={Math.PI}
        mouseButtons={{
          LEFT: activeTool === "hand" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: activeTool === "hand" ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
        }}
        touches={{
          ONE: activeTool === "hand" ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_ROTATE,
        }}
        autoRotate={autoRotate}
        autoRotateSpeed={cachedDeviceProfile.tier === "ultra-low" ? 1 : 2}
        target={[0, 0, 0]}
        makeDefault
      />
      {/* Adaptive lighting: reduce light count on weak GPUs */}
      <ambientLight
        intensity={isPreviewQuality ? 0.24 : shouldReduceEffects ? 0.35 : 0.2}
      />
      {cachedDeviceProfile.maxLights >= 3 && (
        <hemisphereLight
          color="#ffffff"
          groundColor="#d4dbe3"
          intensity={isPreviewQuality ? 0.2 : 0.24}
        />
      )}
      <directionalLight
        position={[3.5, 5.2, 5]}
        intensity={isPreviewQuality ? 0.5 : shouldReduceEffects ? 0.6 : 0.72}
        castShadow={shouldRenderShadows}
        shadow-mapSize-width={shouldReduceEffects ? 256 : 1024}
        shadow-mapSize-height={shouldReduceEffects ? 256 : 1024}
        shadow-normalBias={0.02}
      />
      {cachedDeviceProfile.maxLights >= 4 && (
        <directionalLight
          position={[-4, 2, -3]}
          intensity={isPreviewQuality ? 0.12 : 0.16}
          color="#cfe4ff"
        />
      )}
      {useHighQualityLighting && !cachedDeviceProfile.disableEnvironmentMap && (
        <>
          <Environment preset="studio" background={false} />
          <ContactShadows
            position={[0, -1.15 + modelYOffset, 0]}
            opacity={0.3}
            scale={6}
            blur={2}
            far={2.6}
            resolution={256}
            frames={1}
          />
        </>
      )}

      <Suspense fallback={null}>
        <group ref={animationGroupRef}>
          <AnimationController
            activeAnimation={activeAnimation}
            modelGroup={animationGroupRef}
            isPlaying={isRecording}
          />
          <Bounds key={modelUrl} clip margin={1.6}>
            <FitOnMount />
            <AdaptiveZoomLimits />
            <Center>
              <group position={[0, modelYOffset, 0]}>
                <Model
                  modelUrl={modelUrl}
                  printAreaMeshName={printAreaMeshName}
                  customization={customization}
                  textureCanvas={textureCanvas}
                  capTextureCanvas={capTextureCanvas}
                  disableCap={disableCap}
                  onTargetFound={onTargetFound}
                  onCapTargetFound={onCapTargetFound}
                  requestUvOverlay={requestUvOverlay}
                  meshColorOverrides={meshColorOverrides}
                  onMeshSelect={onMeshSelect}
                  onMeshesReady={onMeshesReady}
                  onCapPresenceChange={onCapPresenceChange}
                  layers={layers}
                  selectedLayerId={selectedLayerId}
                  onLayerUpdate={onLayerUpdate}
                  onDragStateChange={setIsDragging}
                  onLayerDelete={onLayerDelete}
                  onLayerDuplicate={onLayerDuplicate}
                  onLayerSelect={onLayerSelect}
                  globalMaterialOverride={globalMaterialOverride}
                  activeTool={activeTool}
                  activeAnimation={activeAnimation}
                  isRecording={isRecording}
                  capRotationAngle={capRotationAngle}
                />
              </group>
            </Center>
          </Bounds>
        </group>
      </Suspense>
    </>
  );
});
