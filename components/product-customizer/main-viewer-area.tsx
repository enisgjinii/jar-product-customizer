"use client";

import {
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
  memo,
  useCallback,
  useMemo,
} from "react";

import type {
  CustomizationState,
  DesignLayer,
  DeviceTier,
  SavedCameraView,
  UvBounds,
  Vec3,
  ViewerTool,
  ViewerZoomAction,
} from "@/types/customizer";
import {
  Box,
  Copy,
  Hand,
  Loader2,
  MousePointer2,
  Move,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from "lucide-react";

import type { AnimationType } from "@/components/animation-controller";
import type { BackgroundSettings } from "@/components/mockup-layout";
import { ModelErrorBoundary } from "@/components/model-error-boundary";
import { PerfDebugHud } from "@/components/product-customizer/perf-debug-hud";
import {
  TextureEditor,
  type TextureEditorHandle,
} from "@/components/texture-editor";
import {
  Product3DViewer,
  type Product3DViewerHandle,
  type Product3DViewerProps,
} from "@/components/three/product-3d-viewer";

import { CAMERA_VIEW_PRESETS } from "@/lib/constants";
import { toast } from "@/lib/texture-utils";

import type { PerfDebugStats } from "@/hooks/use-product-customizer-perf-debug";

type ViewerTargetDimensions = {
  center: Vec3;
  size: Vec3;
};

type StepSummary = {
  id: string;
  label: string;
};

interface ProductCustomizerMainViewerAreaProps {
  modelUrl: string;
  setModelUrl: Dispatch<SetStateAction<string>>;
  mainViewerRef: RefObject<Product3DViewerHandle | null>;
  activePrintAreaMeshName?: string | null;
  isCapDisabled: boolean;
  customization: CustomizationState;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas: HTMLCanvasElement | null;
  setHasCap: Dispatch<SetStateAction<boolean>>;
  setHasCapMesh: Dispatch<SetStateAction<boolean>>;
  handleCapTargetFound: NonNullable<Product3DViewerProps["onCapTargetFound"]>;
  handleTargetFound: NonNullable<Product3DViewerProps["onTargetFound"]>;
  currentStep: StepSummary;
  meshColorOverrides: Record<string, string>;
  handleMeshSelection: Product3DViewerProps["onMeshSelect"];
  handleMeshesDetected: NonNullable<Product3DViewerProps["onMeshesReady"]>;
  currentCategory: string;
  autoRotate: boolean;
  layers: DesignLayer[];
  selectedLayerId: string | null;
  handleLayerUpdate: Product3DViewerProps["onLayerUpdate"];
  removeLayer: Product3DViewerProps["onLayerDelete"];
  duplicateLayer: Product3DViewerProps["onLayerDuplicate"];
  setSelectedLayerId: Product3DViewerProps["onLayerSelect"];
  handleRotateLayer?: Product3DViewerProps["onLayerRotate"];
  canUndoLayerHistory: boolean;
  canRedoLayerHistory: boolean;
  handleUndoLayerHistory: () => void;
  handleRedoLayerHistory: () => void;
  isGlobalMaterialOverrideActive: boolean;
  activeTool: ViewerTool;
  setActiveTool: Dispatch<SetStateAction<ViewerTool>>;
  activeAnimation: AnimationType;
  isRecording: boolean;
  zoomAction: ViewerZoomAction | null;
  cameraViewAction: Product3DViewerProps["cameraViewAction"];
  handleCameraPoseChange?: Product3DViewerProps["onCameraPoseChange"];
  capRotationAngle: number;
  useReducedEffects: boolean;
  backgroundSettings: BackgroundSettings;
  enableShadows: boolean;
  deviceTier: DeviceTier;
  renderDpr: number;
  isModelLoading: boolean;
  clearModelLoadingState?: () => void;
  showPerfHud: boolean;
  perfStats: PerfDebugStats;
  debugClientInfo: string;
  isCameraDockOpen: boolean;
  setIsCameraDockOpen: Dispatch<SetStateAction<boolean>>;
  activeCameraViewKey: string;
  savedCameraViews: SavedCameraView[];
  applyCameraPreset: (
    presetId: (typeof CAMERA_VIEW_PRESETS)[number]["id"],
  ) => void;
  applySavedCameraView: (viewId: string) => void;
  handleSaveCameraView: () => void;
  isUploading: boolean;
  TEXTURE_SIZE: number;
  handleTextureUpdate: (canvas: HTMLCanvasElement) => void;
  showWatermarkOverlay: boolean;
  mainAutoTextColor: string;
  mainWatermarkLogo: string;
  uvBounds: UvBounds | null;
  targetDims: ViewerTargetDimensions | null;
  modelDims: Vec3 | null;
  hasCap: boolean;
  capLayers: DesignLayer[];
  handleCapLayerUpdate: Product3DViewerProps["onLayerUpdate"];
  handleCapTextureUpdate: (canvas: HTMLCanvasElement) => void;
  capTextureEditorRef: RefObject<TextureEditorHandle | null>;
  capShowWatermarkOverlay: boolean;
  capUvBounds: UvBounds | null;
  capTargetDims: ViewerTargetDimensions | null;
  capEffectiveColor?: string;
}

interface ViewerToolbarButtonProps {
  title: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  active?: boolean;
  sizeClassName?: string;
  inactiveClassName?: string;
  hoverClassName?: string;
  activeClassName?: string;
  disabledClassName?: string;
  className?: string;
}

interface CameraViewsDockProps {
  isOpen: boolean;
  setIsOpen: Dispatch<SetStateAction<boolean>>;
  activeCameraViewKey: string;
  savedCameraViews: SavedCameraView[];
  applyCameraPreset: (
    presetId: (typeof CAMERA_VIEW_PRESETS)[number]["id"],
  ) => void;
  applySavedCameraView: (viewId: string) => void;
  handleSaveCameraView: () => void;
}

interface SelectionActionToolbarProps {
  activeTool: ViewerTool;
  setActiveTool: Dispatch<SetStateAction<ViewerTool>>;
  selectedLayerId: string | null;
  duplicateLayer: Product3DViewerProps["onLayerDuplicate"];
  removeLayer: Product3DViewerProps["onLayerDelete"];
}

interface HiddenTextureEditorsProps {
  modelUrl: string;
  TEXTURE_SIZE: number;
  layers: DesignLayer[];
  handleLayerUpdate: Product3DViewerProps["onLayerUpdate"];
  handleTextureUpdate: (canvas: HTMLCanvasElement) => void;
  showWatermarkOverlay: boolean;
  mainAutoTextColor: string;
  customization: CustomizationState;
  mainWatermarkLogo: string;
  uvBounds: UvBounds | null;
  hiddenEditorTargetSize: { x: number; y: number; z: number } | null;
  hasCap: boolean;
  capTextureEditorRef: RefObject<TextureEditorHandle | null>;
  capLayers: DesignLayer[];
  handleCapLayerUpdate: Product3DViewerProps["onLayerUpdate"];
  handleCapTextureUpdate: (canvas: HTMLCanvasElement) => void;
  capShowWatermarkOverlay: boolean;
  capEffectiveColor?: string;
  capUvBounds: UvBounds | null;
  hiddenCapEditorTargetSize: { x: number; y: number; z: number } | null;
}

function ViewerToolbarDivider({ vertical = false }: { vertical?: boolean }) {
  return vertical ? (
    <div className="mx-0.5 h-5 w-px bg-neutral-200" />
  ) : (
    <div className="mx-1.5 my-0.5 w-5 border-t border-neutral-200" />
  );
}

function ViewerToolbarButton({
  title,
  onClick,
  children,
  disabled = false,
  active = false,
  sizeClassName = "h-9 w-9",
  inactiveClassName = "text-neutral-500",
  hoverClassName = "hover:bg-neutral-100 hover:text-neutral-800",
  activeClassName = "bg-neutral-900 text-white shadow-sm",
  disabledClassName = "disabled:pointer-events-none disabled:opacity-30",
  className = "",
}: ViewerToolbarButtonProps) {
  const stateClasses = active
    ? activeClassName
    : `${inactiveClassName} ${hoverClassName}`;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group relative flex ${sizeClassName} items-center justify-center rounded-lg transition-all ${stateClasses} ${disabledClassName} ${className}`}
      title={title}
    >
      {children}
    </button>
  );
}

function CameraViewsDock({
  isOpen,
  setIsOpen,
  activeCameraViewKey,
  savedCameraViews,
  applyCameraPreset,
  applySavedCameraView,
  handleSaveCameraView,
}: CameraViewsDockProps) {
  return (
    <div className="relative">
      {isOpen && (
        <div className="border-border/80 bg-background/95 absolute right-full bottom-0 mr-3 w-[280px] overflow-hidden rounded-2xl border shadow-[var(--surface-shadow-lg)] backdrop-blur-sm">
          <div className="border-border/70 flex items-center justify-between border-b px-3 py-2.5">
            <span className="text-foreground text-xs font-semibold tracking-wide">
              Camera Views
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-muted-foreground hover:text-foreground rounded-md p-1 transition-colors"
              title="Close views"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="max-h-[46vh] overflow-y-auto p-3">
            <div className="grid grid-cols-2 gap-2">
              {CAMERA_VIEW_PRESETS.map((preset) => {
                const isActive = activeCameraViewKey === `preset:${preset.id}`;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyCameraPreset(preset.id)}
                    className={`flex h-10 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold transition-all ${
                      isActive
                        ? "border-foreground/15 bg-foreground text-background shadow-sm"
                        : "border-border bg-muted/20 text-foreground/80 hover:bg-muted/35 hover:text-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {savedCameraViews.length > 0 && (
              <>
                <div className="border-border/70 my-3 border-t" />
                <p className="text-muted-foreground mb-2 text-[10px] font-semibold tracking-wider uppercase">
                  Saved
                </p>
                <div className="space-y-1.5">
                  {savedCameraViews.map((view) => {
                    const isActive = activeCameraViewKey === `saved:${view.id}`;
                    return (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => applySavedCameraView(view.id)}
                        className={`flex h-9 w-full items-center justify-between rounded-lg border px-2.5 text-xs transition-colors ${
                          isActive
                            ? "border-foreground/20 bg-foreground text-background"
                            : "border-border bg-muted/15 text-foreground/80 hover:bg-muted/35 hover:text-foreground"
                        }`}
                      >
                        <span className="truncate font-medium">
                          {view.label}
                        </span>
                        <Box className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={handleSaveCameraView}
              className="bg-foreground text-background hover:bg-foreground/90 mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Current View
            </button>
          </div>
        </div>
      )}

      <ViewerToolbarButton
        title={isOpen ? "Hide views" : "Camera views"}
        onClick={() => setIsOpen((prev) => !prev)}
        active={isOpen}
      >
        <Box className="h-4 w-4 transition-transform group-hover:scale-105" />
        {savedCameraViews.length > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-neutral-900 px-1 text-[9px] font-bold text-white">
            {savedCameraViews.length}
          </span>
        )}
      </ViewerToolbarButton>
    </div>
  );
}

function SelectionActionToolbar({
  activeTool,
  setActiveTool,
  selectedLayerId,
  duplicateLayer,
  removeLayer,
}: SelectionActionToolbarProps) {
  if (!selectedLayerId) return null;

  return (
    <div className="absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 md:flex">
      <div className="flex items-center gap-1 rounded-xl border border-neutral-200/60 bg-white/95 px-2 py-1.5 shadow-[var(--surface-shadow-md)] backdrop-blur-md">
        <ViewerToolbarButton
          title="Move"
          onClick={() => setActiveTool("select")}
          active={activeTool === "select"}
          sizeClassName="h-8 w-8"
          className="group"
        >
          <Move className="h-4 w-4" />
        </ViewerToolbarButton>

        <ViewerToolbarDivider vertical />

        <ViewerToolbarButton
          title="Duplicate"
          onClick={() => duplicateLayer(selectedLayerId)}
          sizeClassName="h-8 w-8"
          inactiveClassName="text-neutral-400"
          hoverClassName="hover:bg-neutral-100 hover:text-neutral-700"
        >
          <Copy className="h-4 w-4" />
        </ViewerToolbarButton>

        <ViewerToolbarButton
          title="Delete"
          onClick={() => removeLayer(selectedLayerId)}
          sizeClassName="h-8 w-8"
          inactiveClassName="text-neutral-400"
          hoverClassName="hover:bg-red-500/20 hover:text-red-400"
        >
          <Trash2 className="h-4 w-4" />
        </ViewerToolbarButton>
      </div>
    </div>
  );
}

const NOOP_LAYER_SELECT = () => {};

const HiddenTextureEditors = memo(function HiddenTextureEditors({
  modelUrl,
  TEXTURE_SIZE,
  layers,
  handleLayerUpdate,
  handleTextureUpdate,
  showWatermarkOverlay,
  mainAutoTextColor,
  customization,
  mainWatermarkLogo,
  uvBounds,
  hiddenEditorTargetSize,
  hasCap,
  capTextureEditorRef,
  capLayers,
  handleCapLayerUpdate,
  handleCapTextureUpdate,
  capShowWatermarkOverlay,
  capEffectiveColor,
  capUvBounds,
  hiddenCapEditorTargetSize,
}: HiddenTextureEditorsProps) {
  const forceLightWatermarkTheme = useMemo(() => {
    const lowerModelUrl = String(modelUrl || "").toLowerCase();
    const modelLooksBlack = lowerModelUrl.includes("black");
    const textContrastIsLight =
      String(mainAutoTextColor || "").toLowerCase() === "#ffffff" ||
      String(mainAutoTextColor || "").toLowerCase() === "white";
    return modelLooksBlack || textContrastIsLight;
  }, [mainAutoTextColor, modelUrl]);

  return (
    <div className="pointer-events-none absolute top-0 left-0 h-0 w-0 overflow-hidden opacity-0">
      <TextureEditor
        width={TEXTURE_SIZE}
        height={TEXTURE_SIZE}
        layers={layers}
        selectedLayerId={null}
        onLayerSelect={NOOP_LAYER_SELECT}
        onLayerUpdate={handleLayerUpdate}
        onTextureUpdate={handleTextureUpdate}
        uvOverlayUrl={undefined}
        showWatermarkOverlay={showWatermarkOverlay}
        watermarkOpacity={0.36}
        placeholderTextColor={mainAutoTextColor}
        surfaceColorHint={customization.color}
        forceLightWatermarkTheme={forceLightWatermarkTheme}
        watermarkUrl={mainWatermarkLogo}
        uvBounds={uvBounds}
        targetSize={hiddenEditorTargetSize}
        stickerMaterial={customization.labelFinish.stickerMaterial}
        labelFinishes={customization.labelFinish.finishes}
        extraFinishes={customization.labelFinish.extraFinishes}
        interactive={false}
      />
      {hasCap && (
        <TextureEditor
          ref={capTextureEditorRef}
          width={512}
          height={512}
          layers={capLayers}
          selectedLayerId={null}
          onLayerSelect={NOOP_LAYER_SELECT}
          onLayerUpdate={handleCapLayerUpdate}
          onTextureUpdate={handleCapTextureUpdate}
          uvOverlayUrl={undefined}
          showWatermarkOverlay={capShowWatermarkOverlay}
          watermarkOpacity={0.36}
          surfaceColorHint={capEffectiveColor ?? customization.color}
          uvBounds={capUvBounds ?? undefined}
          targetSize={hiddenCapEditorTargetSize}
          interactive={false}
        />
      )}
    </div>
  );
});
HiddenTextureEditors.displayName = "HiddenTextureEditors";

function ProductCustomizerMainViewerAreaComponent(
  props: ProductCustomizerMainViewerAreaProps,
) {
  const {
    modelUrl,
    setModelUrl,
    mainViewerRef,
    activePrintAreaMeshName,
    isCapDisabled,
    customization,
    textureCanvas,
    capTextureCanvas,
    setHasCap,
    setHasCapMesh,
    handleCapTargetFound,
    handleTargetFound,
    currentStep,
    meshColorOverrides,
    handleMeshSelection,
    handleMeshesDetected,
    currentCategory,
    autoRotate,
    layers,
    selectedLayerId,
    handleLayerUpdate,
    removeLayer,
    duplicateLayer,
    setSelectedLayerId,
    handleRotateLayer,
    canUndoLayerHistory,
    canRedoLayerHistory,
    handleUndoLayerHistory,
    handleRedoLayerHistory,
    isGlobalMaterialOverrideActive,
    activeTool,
    setActiveTool,
    activeAnimation,
    isRecording,
    zoomAction,
    cameraViewAction,
    handleCameraPoseChange,
    capRotationAngle,
    useReducedEffects,
    backgroundSettings,
    enableShadows,
    deviceTier,
    renderDpr,
    isModelLoading,
    clearModelLoadingState,
    showPerfHud,
    perfStats,
    debugClientInfo,
    isCameraDockOpen,
    setIsCameraDockOpen,
    activeCameraViewKey,
    savedCameraViews,
    applyCameraPreset,
    applySavedCameraView,
    handleSaveCameraView,
    isUploading,
    TEXTURE_SIZE,
    handleTextureUpdate,
    showWatermarkOverlay,
    mainAutoTextColor,
    mainWatermarkLogo,
    uvBounds,
    targetDims,
    modelDims,
    // Cap-related props for hidden cap TextureEditor
    hasCap,
    capLayers,
    handleCapLayerUpdate,
    handleCapTextureUpdate,
    capTextureEditorRef,
    capShowWatermarkOverlay,
    capUvBounds,
    capTargetDims,
    capEffectiveColor,
  } = props;

  const hiddenEditorTargetSize = useMemo(() => {
    const size = targetDims?.size ?? modelDims;
    return size ? { x: size.x, y: size.y, z: size.z } : null;
  }, [modelDims, targetDims]);

  const hiddenCapEditorTargetSize = useMemo(() => {
    const size = capTargetDims?.size;
    return size ? { x: size.x, y: size.y, z: size.z } : null;
  }, [capTargetDims]);
  const showViewerChrome = true;
  const showStudioViewportBackdrop = useMemo(
    () =>
      Boolean(
        backgroundSettings &&
          (backgroundSettings.type === "gradient" ||
            backgroundSettings.type === "image"),
      ),
    [backgroundSettings],
  );

  const handleViewerRetry = useCallback(() => {
    const currentUrl = modelUrl;
    setModelUrl("");
    setTimeout(() => setModelUrl(currentUrl), 100);
  }, [modelUrl, setModelUrl]);

  const handleViewerError = useCallback(
    (error: unknown) => {
      console.error("[3D Viewer] Error:", error);
      clearModelLoadingState?.();
      toast.error("Failed to load 3D model. Retrying...", {
        duration: 3000,
      });
    },
    [clearModelLoadingState],
  );

  const handleViewerModelReady = useCallback(() => {
    clearModelLoadingState?.();
  }, [clearModelLoadingState]);

  const handleMainCanvasReady = useCallback((canvas: HTMLCanvasElement) => {
    canvas.dataset.viewerRole = "main";
  }, []);

  return (
    <>
      <div className="relative h-full w-full">
        {showStudioViewportBackdrop && (
          <div className="pointer-events-none absolute inset-0 z-0">
            <div className="absolute inset-0 bg-[linear-gradient(180deg,#f3f4f6_0%,#eceff2_44%,#e6e9ee_100%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(120%_60%_at_50%_8%,rgba(255,255,255,0.95),rgba(255,255,255,0)_62%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(80%_55%_at_50%_100%,rgba(15,23,42,0.045),rgba(15,23,42,0)_60%)]" />
          </div>
        )}
        <ModelErrorBoundary
          onRetry={handleViewerRetry}
          onError={handleViewerError}
        >
          <Product3DViewer
            ref={mainViewerRef}
            className="absolute inset-0 z-10 h-full w-full"
            modelUrl={modelUrl}
            printAreaMeshName={activePrintAreaMeshName ?? undefined}
            disableCap={isCapDisabled}
            customization={customization}
            textureCanvas={textureCanvas}
            capTextureCanvas={capTextureCanvas}
            capLayers={capLayers}
            onCapMeshPresenceChange={setHasCapMesh}
            onCapPresenceChange={setHasCap}
            onCapTargetFound={handleCapTargetFound}
            onTargetFound={handleTargetFound}
            requestUvOverlay={currentStep.id === "upload"}
            meshColorOverrides={meshColorOverrides}
            onMeshSelect={handleMeshSelection}
            onMeshesReady={handleMeshesDetected}
            currentCategory={currentCategory}
            autoRotate={autoRotate}
            layers={layers}
            selectedLayerId={selectedLayerId}
            onLayerUpdate={handleLayerUpdate}
            onLayerDelete={removeLayer}
            onLayerDuplicate={duplicateLayer}
            onLayerSelect={setSelectedLayerId}
            onLayerRotate={handleRotateLayer}
            globalMaterialOverride={isGlobalMaterialOverrideActive}
            activeTool={activeTool}
            activeAnimation={activeAnimation}
            isRecording={isRecording}
            zoomAction={zoomAction}
            cameraViewAction={cameraViewAction}
            onCameraPoseChange={handleCameraPoseChange}
            capRotationAngle={capRotationAngle}
            renderQuality="full"
            lowPerformanceMode={useReducedEffects}
            backgroundSettings={backgroundSettings}
            enableShadows={
              enableShadows ||
              (isRecording &&
                (deviceTier === "mid" || deviceTier === "high") &&
                !useReducedEffects)
            }
            deviceTier={deviceTier}
            dpr={renderDpr}
            preserveDrawingBuffer={true}
            viewerRole="main"
            onCanvasReady={handleMainCanvasReady}
            onModelReady={handleViewerModelReady}
            onError={handleViewerError}
          />
        </ModelErrorBoundary>

        {isModelLoading && (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-white/70 backdrop-blur-sm transition-opacity duration-300">
            <div className="flex flex-col items-center gap-2.5">
              <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-neutral-200 border-t-neutral-600" />
              <span className="text-xs font-medium tracking-wide text-neutral-500">
                Loading model…
              </span>
            </div>
          </div>
        )}

        <PerfDebugHud
          visible={showPerfHud}
          perfStats={perfStats}
          debugClientInfo={debugClientInfo}
          deviceTier={String(deviceTier)}
          renderDpr={renderDpr}
        />

        {isUploading && (
          <div className="bg-background/80 absolute inset-0 flex items-center justify-center">
            <Loader2 className="text-primary h-8 w-8 animate-spin" />
          </div>
        )}

        {showViewerChrome && (
          <div className="absolute top-1/2 right-3 z-20 hidden -translate-y-1/2 flex-col items-center gap-0.5 rounded-xl border border-neutral-200/60 bg-white/95 p-1 shadow-[var(--surface-shadow-sm)] backdrop-blur-md md:flex">
            <ViewerToolbarButton
              title="Select Tool (V)"
              onClick={() => setActiveTool("select")}
              active={activeTool === "select"}
            >
              <MousePointer2 className="h-4 w-4" />
            </ViewerToolbarButton>

            <ViewerToolbarButton
              title="Hand / Pan (H)"
              onClick={() => setActiveTool("hand")}
              active={activeTool === "hand"}
            >
              <Hand className="h-4 w-4" />
            </ViewerToolbarButton>

            <ViewerToolbarDivider />

            <ViewerToolbarButton
              title="Undo (Cmd+Z)"
              onClick={handleUndoLayerHistory}
              disabled={!canUndoLayerHistory}
              inactiveClassName="text-neutral-400"
              hoverClassName="hover:bg-neutral-100 hover:text-neutral-700"
            >
              <Undo2 className="h-4 w-4" />
            </ViewerToolbarButton>

            <ViewerToolbarButton
              title="Redo (Cmd+Shift+Z)"
              onClick={handleRedoLayerHistory}
              disabled={!canRedoLayerHistory}
              inactiveClassName="text-neutral-400"
              hoverClassName="hover:bg-neutral-100 hover:text-neutral-700"
            >
              <Redo2 className="h-4 w-4" />
            </ViewerToolbarButton>

            <ViewerToolbarDivider />

            <ViewerToolbarButton
              title="Reset Camera"
              onClick={() => mainViewerRef.current?.resetCamera?.()}
              inactiveClassName="text-neutral-400"
              hoverClassName="hover:bg-neutral-100 hover:text-neutral-700"
            >
              <RotateCcw className="h-4 w-4" />
            </ViewerToolbarButton>

            <ViewerToolbarDivider />

            <CameraViewsDock
              isOpen={isCameraDockOpen}
              setIsOpen={setIsCameraDockOpen}
              activeCameraViewKey={activeCameraViewKey}
              savedCameraViews={savedCameraViews}
              applyCameraPreset={applyCameraPreset}
              applySavedCameraView={applySavedCameraView}
              handleSaveCameraView={handleSaveCameraView}
            />
          </div>
        )}

        {showViewerChrome && (
          <SelectionActionToolbar
            activeTool={activeTool}
            setActiveTool={setActiveTool}
            selectedLayerId={selectedLayerId}
            duplicateLayer={duplicateLayer}
            removeLayer={removeLayer}
          />
        )}
      </div>

      <HiddenTextureEditors
        modelUrl={modelUrl}
        TEXTURE_SIZE={TEXTURE_SIZE}
        layers={layers}
        handleLayerUpdate={handleLayerUpdate}
        handleTextureUpdate={handleTextureUpdate}
        showWatermarkOverlay={showWatermarkOverlay}
        mainAutoTextColor={mainAutoTextColor}
        customization={customization}
        mainWatermarkLogo={mainWatermarkLogo}
        uvBounds={uvBounds}
        hiddenEditorTargetSize={hiddenEditorTargetSize}
        hasCap={hasCap}
        capTextureEditorRef={capTextureEditorRef}
        capLayers={capLayers}
        handleCapLayerUpdate={handleCapLayerUpdate}
        handleCapTextureUpdate={handleCapTextureUpdate}
        capShowWatermarkOverlay={capShowWatermarkOverlay}
        capEffectiveColor={capEffectiveColor}
        capUvBounds={capUvBounds}
        hiddenCapEditorTargetSize={hiddenCapEditorTargetSize}
      />
    </>
  );
}

export const ProductCustomizerMainViewerArea = memo(
  ProductCustomizerMainViewerAreaComponent,
);
ProductCustomizerMainViewerArea.displayName = "ProductCustomizerMainViewerArea";
