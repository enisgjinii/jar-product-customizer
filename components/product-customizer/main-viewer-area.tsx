"use client";

import { memo, useCallback, useMemo } from "react";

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

import { ModelErrorBoundary } from "@/components/model-error-boundary";
import { PerfDebugHud } from "@/components/product-customizer/perf-debug-hud";
import { TextureEditor } from "@/components/texture-editor";
import { BabylonViewer } from "@/components/three/babylon-viewer";

import { CAMERA_VIEW_PRESETS } from "@/lib/constants";
import { toast } from "@/lib/texture-utils";

function ProductCustomizerMainViewerAreaComponent(props: any) {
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
    selectedCapLayerId,
    setSelectedCapLayerId,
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
  const showStudioViewportBackdrop = useMemo(() => {
    // Always show the studio backdrop for a professional 3D-studio look
    if (!backgroundSettings) return true;
    if (backgroundSettings.type === "solid") {
      const value = String(backgroundSettings.value || "")
        .trim()
        .toLowerCase();
      // Hide only for dark / custom backgrounds
      const isDark =
        value === "#000" ||
        value === "#000000" ||
        value === "black" ||
        value === "rgb(0,0,0)";
      return !isDark;
    }
    return true;
  }, [backgroundSettings]);

  const forceLightWatermarkTheme = useMemo(() => {
    const lowerModelUrl = String(modelUrl || "").toLowerCase();
    const modelLooksBlack = lowerModelUrl.includes("black");
    const textContrastIsLight =
      String(mainAutoTextColor || "").toLowerCase() === "#ffffff" ||
      String(mainAutoTextColor || "").toLowerCase() === "white";
    return modelLooksBlack || textContrastIsLight;
  }, [modelUrl, mainAutoTextColor]);

  const handleViewerRetry = useCallback(() => {
    const currentUrl = modelUrl;
    setModelUrl("");
    setTimeout(() => setModelUrl(currentUrl), 100);
  }, [modelUrl, setModelUrl]);

  const handleViewerError = useCallback((error: unknown) => {
    console.error("[3D Viewer] Error:", error);
    toast.error("Failed to load 3D model. Retrying...", {
      duration: 3000,
    });
  }, []);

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
          <BabylonViewer
            ref={mainViewerRef}
            className="absolute inset-0 z-10 h-full w-full"
            modelUrl={modelUrl}
            printAreaMeshName={activePrintAreaMeshName}
            disableCap={isCapDisabled}
            customization={customization}
            textureCanvas={textureCanvas}
            capTextureCanvas={capTextureCanvas}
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
            {/* Select */}
            <button
              onClick={() => setActiveTool("select")}
              className={`group relative flex h-9 w-9 items-center justify-center rounded-lg transition-all ${
                activeTool === "select"
                  ? "bg-neutral-900 text-white shadow-sm"
                  : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
              }`}
              title="Select Tool (V)"
            >
              <MousePointer2 className="h-4 w-4" />
            </button>

            {/* Hand / Pan */}
            <button
              onClick={() => setActiveTool("hand")}
              className={`group relative flex h-9 w-9 items-center justify-center rounded-lg transition-all ${
                activeTool === "hand"
                  ? "bg-neutral-900 text-white shadow-sm"
                  : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
              }`}
              title="Hand / Pan (H)"
            >
              <Hand className="h-4 w-4" />
            </button>

            <div className="mx-1.5 my-0.5 w-5 border-t border-neutral-200" />

            {/* Undo */}
            <button
              onClick={handleUndoLayerHistory}
              disabled={!canUndoLayerHistory}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-neutral-100 hover:text-neutral-700 disabled:pointer-events-none disabled:opacity-30"
              title="Undo (Cmd+Z)"
            >
              <Undo2 className="h-4 w-4" />
            </button>

            {/* Redo */}
            <button
              onClick={handleRedoLayerHistory}
              disabled={!canRedoLayerHistory}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-neutral-100 hover:text-neutral-700 disabled:pointer-events-none disabled:opacity-30"
              title="Redo (Cmd+Shift+Z)"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="mx-1.5 my-0.5 w-5 border-t border-neutral-200" />

            {/* Reset Camera */}
            <button
              onClick={() => {
                if (mainViewerRef?.current?.resetCamera) {
                  mainViewerRef.current.resetCamera();
                }
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-neutral-100 hover:text-neutral-700"
              title="Reset Camera"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <div className="mx-1.5 my-0.5 w-5 border-t border-neutral-200" />

            <div className="relative">
              {isCameraDockOpen && (
                <div className="border-border/80 bg-background/95 absolute right-full bottom-0 mr-3 w-[280px] overflow-hidden rounded-2xl border shadow-[var(--surface-shadow-lg)] backdrop-blur-sm">
                  <div className="border-border/70 flex items-center justify-between border-b px-3 py-2.5">
                    <span className="text-foreground text-xs font-semibold tracking-wide">
                      Camera Views
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCameraDockOpen(false)}
                      className="text-muted-foreground hover:text-foreground rounded-md p-1 transition-colors"
                      title="Close views"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="max-h-[46vh] overflow-y-auto p-3">
                    <div className="grid grid-cols-2 gap-2">
                      {CAMERA_VIEW_PRESETS.map((preset) => {
                        const active =
                          activeCameraViewKey === `preset:${preset.id}`;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyCameraPreset(preset.id)}
                            className={`flex h-10 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold transition-all ${
                              active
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
                          {savedCameraViews.map((view: any) => {
                            const active =
                              activeCameraViewKey === `saved:${view.id}`;
                            return (
                              <button
                                key={view.id}
                                type="button"
                                onClick={() => applySavedCameraView(view.id)}
                                className={`flex h-9 w-full items-center justify-between rounded-lg border px-2.5 text-xs transition-colors ${
                                  active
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

              <button
                type="button"
                onClick={() => setIsCameraDockOpen((prev: boolean) => !prev)}
                className={`group relative flex h-9 w-9 items-center justify-center rounded-lg transition-all ${
                  isCameraDockOpen
                    ? "bg-neutral-900 text-white shadow-sm"
                    : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
                }`}
                title={isCameraDockOpen ? "Hide views" : "Camera views"}
              >
                <Box className="h-4 w-4 transition-transform group-hover:scale-105" />
                {savedCameraViews.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-neutral-900 px-1 text-[9px] font-bold text-white">
                    {savedCameraViews.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Pacdora-style bottom floating action toolbar */}
        {showViewerChrome && selectedLayerId && (
          <div className="absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 md:flex">
            <div className="flex items-center gap-1 rounded-xl border border-neutral-200/60 bg-white/95 px-2 py-1.5 shadow-[var(--surface-shadow-md)] backdrop-blur-md">
              {/* Move / Select */}
              <button
                onClick={() => setActiveTool("select")}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                  activeTool === "select"
                    ? "bg-neutral-900 text-white"
                    : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
                }`}
                title="Move"
              >
                <Move className="h-4 w-4" />
              </button>

              <div className="mx-0.5 h-5 w-px bg-neutral-200" />

              {/* Duplicate */}
              <button
                onClick={() => {
                  if (selectedLayerId) duplicateLayer(selectedLayerId);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-neutral-100 hover:text-neutral-700"
                title="Duplicate"
              >
                <Copy className="h-4 w-4" />
              </button>

              {/* Delete */}
              <button
                onClick={() => {
                  if (selectedLayerId) removeLayer(selectedLayerId);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-red-500/20 hover:text-red-400"
                title="Delete"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute top-0 left-0 h-0 w-0 overflow-hidden opacity-0">
        <TextureEditor
          width={TEXTURE_SIZE}
          height={TEXTURE_SIZE}
          layers={layers}
          selectedLayerId={selectedLayerId}
          onLayerSelect={setSelectedLayerId}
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
        {/* Hidden Cap TextureEditor — generates cap texture for the 3D model */}
        {hasCap && (
          <TextureEditor
            ref={capTextureEditorRef}
            width={512}
            height={512}
            layers={capLayers ?? []}
            selectedLayerId={selectedCapLayerId}
            onLayerSelect={setSelectedCapLayerId ?? (() => {})}
            onLayerUpdate={handleCapLayerUpdate ?? (() => {})}
            onTextureUpdate={handleCapTextureUpdate ?? (() => {})}
            uvOverlayUrl={undefined}
            showWatermarkOverlay={capShowWatermarkOverlay ?? true}
            watermarkOpacity={0.36}
            surfaceColorHint={capEffectiveColor ?? customization.color}
            uvBounds={capUvBounds ?? undefined}
            targetSize={hiddenCapEditorTargetSize}
            interactive={false}
          />
        )}
      </div>
    </>
  );
}

export const ProductCustomizerMainViewerArea = memo(
  ProductCustomizerMainViewerAreaComponent,
);
ProductCustomizerMainViewerArea.displayName = "ProductCustomizerMainViewerArea";
