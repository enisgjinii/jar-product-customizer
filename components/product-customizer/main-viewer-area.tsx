"use client";

import { memo, useCallback, useMemo } from "react";

import {
  Box,
  Hand,
  Loader2,
  MousePointer2,
  Plus,
  Redo2,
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
  } = props;

  const hiddenEditorTargetSize = useMemo(() => {
    const size = targetDims?.size ?? modelDims;
    return size ? { x: size.x, y: size.y, z: size.z } : null;
  }, [modelDims, targetDims]);
  const showViewerChrome = false;
  const showStudioViewportBackdrop = useMemo(() => {
    if (!backgroundSettings || backgroundSettings.type !== "solid")
      return false;
    const value = String(backgroundSettings.value || "")
      .trim()
      .toLowerCase();
    return [
      "#fff",
      "#ffffff",
      "#f8fafc",
      "#f5f5f5",
      "white",
      "rgb(255,255,255)",
    ].includes(value);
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
            preserveDrawingBuffer={false}
            viewerRole="main"
            onCanvasReady={handleMainCanvasReady}
            onError={handleViewerError}
          />
        </ModelErrorBoundary>

        {isModelLoading && (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm transition-opacity duration-300">
            <div className="flex flex-col items-center gap-3">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
              <span className="text-sm font-medium text-gray-600">
                Loading Model…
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

        {showViewerChrome && (
          <div className="pointer-events-none absolute right-4 bottom-4 z-[61] hidden xl:block">
            <div className="pointer-events-auto relative">
              {isCameraDockOpen && (
                <div className="border-border/80 bg-background/95 absolute right-0 bottom-16 w-[280px] overflow-hidden rounded-2xl border shadow-[0_16px_34px_rgba(15,23,42,0.2)] backdrop-blur-sm">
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
                className={`group relative flex h-14 w-14 items-center justify-center rounded-full border shadow-[0_12px_24px_rgba(15,23,42,0.25)] transition-all ${
                  isCameraDockOpen
                    ? "border-foreground/20 bg-foreground text-background"
                    : "border-border bg-background/95 text-foreground hover:bg-muted/50"
                }`}
                title={isCameraDockOpen ? "Hide views" : "Show views"}
              >
                <Box className="h-5 w-5 transition-transform group-hover:scale-110" />
                {savedCameraViews.length > 0 && (
                  <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-[10px] font-bold">
                    {savedCameraViews.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        {isUploading && (
          <div className="bg-background/80 absolute inset-0 flex items-center justify-center">
            <Loader2 className="text-primary h-8 w-8 animate-spin" />
          </div>
        )}

        {showViewerChrome && (
          <div className="absolute top-20 right-4 z-20 hidden flex-col rounded-2xl bg-white p-2 shadow-lg md:flex">
            <button
              onClick={() => setActiveTool("select")}
              className={`rounded-xl p-3 transition-colors ${
                activeTool === "select"
                  ? "bg-gray-100 text-gray-900"
                  : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
              }`}
              title="Select Tool (V)"
            >
              <MousePointer2 className="h-5 w-5" />
            </button>

            <button
              onClick={() => setActiveTool("hand")}
              className={`rounded-xl p-3 transition-colors ${
                activeTool === "hand"
                  ? "bg-gray-100 text-gray-900"
                  : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
              }`}
              title="Hand Tool (H)"
            >
              <Hand className="h-5 w-5" />
            </button>

            <div className="mx-2 my-1 border-t border-gray-200" />

            <button
              onClick={handleUndoLayerHistory}
              disabled={!canUndoLayerHistory}
              className="rounded-xl p-3 text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              title="Undo (Cmd+Z)"
            >
              <Undo2 className="h-5 w-5" />
            </button>

            <button
              onClick={handleRedoLayerHistory}
              disabled={!canRedoLayerHistory}
              className="rounded-xl p-3 text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              title="Redo (Cmd+Shift+Z)"
            >
              <Redo2 className="h-5 w-5" />
            </button>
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
      </div>
    </>
  );
}

export const ProductCustomizerMainViewerArea = memo(
  ProductCustomizerMainViewerAreaComponent,
);
ProductCustomizerMainViewerArea.displayName = "ProductCustomizerMainViewerArea";
