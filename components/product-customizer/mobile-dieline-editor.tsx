"use client";

import React, { type RefObject, memo, useMemo, useState } from "react";

import type {
  CustomizationState,
  DesignLayer,
  DeviceTier,
  DielineFeatureAction,
  UvBounds,
  ViewerTool,
  ViewerZoomAction,
} from "@/types/customizer";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  Copy,
  Eye,
  EyeOff,
  Hand,
  Image as ImageIcon,
  Loader2,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  Sparkles,
  Type,
  Undo2,
  Upload,
  Wand2,
  X,
} from "lucide-react";

import { Input } from "@/components/ui/input";

import type { BackgroundSettings } from "@/components/mockup-layout";
import {
  TextureEditor,
  type TextureEditorHandle,
} from "@/components/texture-editor";
import { Product3DViewer } from "@/components/three/product-3d-viewer";

/* ──────────────────────────────────────────────────────────────────────── */
/*  Types                                                                  */
/* ──────────────────────────────────────────────────────────────────────── */

const NOOP = () => {};
const MOBILE_FLOATING_ACTION_IDS = new Set([
  "duplicate",
  "delete",
  "bring-forward",
  "send-backward",
  "center-both",
  "fit-label",
  "scale-up",
  "scale-down",
  "rotate-left",
  "rotate-right",
  "rotate-quarter",
  "lock-toggle",
  "visibility-toggle",
]);
const MOBILE_ACTION_LABEL_IDS = new Set([
  "duplicate",
  "delete",
  "bring-forward",
]);
const MOBILE_SMALL_ACTION_ICON_IDS = new Set(["duplicate", "delete"]);
const TEXT_ACTION_COLOR_MAP: Record<string, string> = {
  "color-black": "#111827",
  "color-white": "#ffffff",
  "color-gold": "#d4a017",
  "color-navy": "#0f172a",
};

export interface MobileDielineEditorProps {
  /* ── Canvas / Editor ── */
  dielineCanvasContainerRef: RefObject<HTMLDivElement | null>;
  dielineCanvasScrollRef: RefObject<HTMLDivElement | null>;
  dielineEditorRef: RefObject<TextureEditorHandle | null>;
  handleDielineCanvasWheel: (e: React.WheelEvent<HTMLDivElement>) => void;

  /* ── Texture editor data ── */
  TEXTURE_SIZE: number;
  uploadEditorLayers: DesignLayer[];
  selectedLayerId: string | null;
  setSelectedLayerId: (id: string | null) => void;
  handleUploadEditorLayerUpdate: (
    id: string,
    updates: Partial<DesignLayer>,
  ) => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  handleTextureUpdate: (canvas: HTMLCanvasElement) => void;
  uvOverlayUrl: string | undefined;
  uvBounds: UvBounds | null;
  dielineEditorTargetSize: { x: number; y: number; z: number } | null;
  mainAutoTextColor: string;
  mainWatermarkLogo: string;
  customization: CustomizationState;

  /* ── Canvas sizing ── */
  mobileDielineDrawWidth: number;
  mobileDielineDrawHeight: number;

  /* ── Editor tool / hand-pan ── */
  dielineEditorTool: ViewerTool;
  setDielineEditorTool: (tool: ViewerTool) => void;
  isDielineCanvasPanning: boolean;
  handleDielinePanPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  handleDielinePanPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  handleDielinePanPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  handleDielinePanPointerCancel: (
    e: React.PointerEvent<HTMLDivElement>,
  ) => void;

  /* ── Zoom ── */
  dielineZoom: number;
  setDielineZoom: (z: number) => void;
  adjustDielineZoom: (delta: number) => void;

  /* ── Undo / Redo ── */
  canUndoLayerHistory: boolean;
  canRedoLayerHistory: boolean;
  handleUndoLayerHistory: () => void;
  handleRedoLayerHistory: () => void;

  /* ── 3D PiP Preview ── */
  showDielinePreview3D: boolean;
  setShowDielinePreview3D: (v: boolean | ((prev: boolean) => boolean)) => void;
  modelUrl: string;
  activePrintAreaMeshName: string | null | undefined;
  isCapDisabled: boolean;
  textureCanvas: HTMLCanvasElement | null;
  capTextureCanvas: HTMLCanvasElement | null;
  meshColorOverrides: Record<string, string>;
  currentCategory: string;
  dielinePreviewAutoRotate: boolean;
  isGlobalMaterialOverrideActive: boolean;
  dielinePreviewEffectiveDpr: number;
  dielinePreviewUseHd: boolean;
  useReducedEffects: boolean;
  backgroundSettings: BackgroundSettings;
  deviceTier: DeviceTier;
  capRotationAngle: number;
  dielinePreviewZoomAction: ViewerZoomAction | null;

  /* ── Dieline info ── */
  currentDielineDims: { width: number; height: number; label?: string };
  setIsDielineEditorOpen: (v: boolean) => void;

  /* ── Editor sidebar tab & panel ── */
  editorSidebarTab: "uploads" | "elements" | "inspirations";
  setEditorSidebarTab: (tab: "uploads" | "elements" | "inspirations") => void;
  mobileEditorPanelOpen: boolean;
  setMobileEditorPanelOpen: (v: boolean) => void;

  /* ── Media tab ── */
  handleAddImageRequest: () => void;
  handlePasteImageFromClipboard: () => void;
  uploadUrlInput: string;
  setUploadUrlInput: (v: string) => void;
  handleAddImageFromUrl: () => void;
  isAddingUploadUrl: boolean;
  dielineEditorImageLayers: DesignLayer[];
  clearUploadedImageLayers: () => void;
  removeUploadedImageLayer: (id: string) => void;

  /* ── Elements tab ── */
  handleAddTextRequest: () => void;
  selectedEditorLayer: DesignLayer | null;
  hasSelectedEditorLayer: boolean;
  selectedEditorLayerIsText: boolean;
  selectedEditorLayerIsImage: boolean;
  quickLayerActions: DielineFeatureAction[];
  textFeatureActions: DielineFeatureAction[];
  dielineEditorTextLayers: DesignLayer[];

  /* ── AI Concepts tab ── */
  aiPrompt: string;
  setAiPrompt: (v: string) => void;
  handleAiGenerate: () => void;
  isAiGenerating: boolean;
  aiGeneratedImage: string | null;
  handleApplyAiImage: () => void;
  handleSaveAiImage: () => void;
  savedAiImages: Array<{ id: string; imageData: string; prompt: string }>;
  addImageLayer: (src: string) => void;
}

export const MobileDielineEditor = memo(MobileDielineEditorComponent);
MobileDielineEditor.displayName = "MobileDielineEditor";

/* ──────────────────────────────────────────────────────────────────────── */
/*  Component                                                              */
/* ──────────────────────────────────────────────────────────────────────── */

function MobileDielineEditorComponent(props: MobileDielineEditorProps) {
  const {
    dielineCanvasContainerRef,
    dielineCanvasScrollRef,
    dielineEditorRef,
    handleDielineCanvasWheel,
    TEXTURE_SIZE,
    uploadEditorLayers,
    selectedLayerId,
    setSelectedLayerId,
    handleUploadEditorLayerUpdate,
    removeLayer,
    duplicateLayer,
    handleTextureUpdate,
    uvOverlayUrl,
    uvBounds,
    dielineEditorTargetSize,
    mainAutoTextColor,
    mainWatermarkLogo,
    customization,
    mobileDielineDrawWidth,
    mobileDielineDrawHeight,
    dielineEditorTool,
    setDielineEditorTool,
    isDielineCanvasPanning,
    handleDielinePanPointerDown,
    handleDielinePanPointerMove,
    handleDielinePanPointerUp,
    handleDielinePanPointerCancel,
    dielineZoom,
    setDielineZoom,
    adjustDielineZoom,
    canUndoLayerHistory,
    canRedoLayerHistory,
    handleUndoLayerHistory,
    handleRedoLayerHistory,
    showDielinePreview3D,
    setShowDielinePreview3D,
    modelUrl,
    activePrintAreaMeshName,
    isCapDisabled,
    textureCanvas,
    capTextureCanvas,
    meshColorOverrides,
    currentCategory,
    dielinePreviewAutoRotate,
    isGlobalMaterialOverrideActive,
    dielinePreviewEffectiveDpr,
    dielinePreviewUseHd,
    useReducedEffects,
    backgroundSettings,
    deviceTier,
    capRotationAngle,
    dielinePreviewZoomAction,
    currentDielineDims,
    setIsDielineEditorOpen,
    editorSidebarTab,
    setEditorSidebarTab,
    mobileEditorPanelOpen,
    setMobileEditorPanelOpen,
    handleAddImageRequest,
    handlePasteImageFromClipboard,
    uploadUrlInput,
    setUploadUrlInput,
    handleAddImageFromUrl,
    isAddingUploadUrl,
    dielineEditorImageLayers,
    clearUploadedImageLayers,
    removeUploadedImageLayer,
    handleAddTextRequest,
    selectedEditorLayer,
    hasSelectedEditorLayer,
    quickLayerActions,
    textFeatureActions,
    selectedEditorLayerIsText,
    selectedEditorLayerIsImage,
    dielineEditorTextLayers,
    aiPrompt,
    setAiPrompt,
    handleAiGenerate,
    isAiGenerating,
    aiGeneratedImage,
    handleApplyAiImage,
    handleSaveAiImage,
    savedAiImages,
    addImageLayer,
  } = props;

  // Track which tab was last tapped (for toggle behavior)
  const [lastTappedTab, setLastTappedTab] = useState<string | null>(null);

  const textFontFamilyActions = useMemo(
    () =>
      textFeatureActions.filter(
        (action) =>
          action.id.startsWith("font-") &&
          !action.id.startsWith("font-plus") &&
          !action.id.startsWith("font-minus"),
      ),
    [textFeatureActions],
  );
  const textColorActions = useMemo(
    () => textFeatureActions.filter((action) => action.id.startsWith("color-")),
    [textFeatureActions],
  );
  const textCaseActions = useMemo(
    () => textFeatureActions.filter((action) => action.id.startsWith("text-")),
    [textFeatureActions],
  );
  const textFontMinusAction = useMemo(
    () =>
      textFeatureActions.find((action) => action.id === "font-minus") ?? null,
    [textFeatureActions],
  );
  const textFontPlusAction = useMemo(
    () =>
      textFeatureActions.find((action) => action.id === "font-plus") ?? null,
    [textFeatureActions],
  );
  const floatingQuickLayerActions = useMemo(
    () =>
      quickLayerActions.filter((action) =>
        MOBILE_FLOATING_ACTION_IDS.has(action.id),
      ),
    [quickLayerActions],
  );
  const visibleSavedAiImages = useMemo(
    () => savedAiImages.slice(0, 9),
    [savedAiImages],
  );

  const handleTabPress = (tabId: "uploads" | "elements" | "inspirations") => {
    if (mobileEditorPanelOpen && editorSidebarTab === tabId) {
      // Same tab tapped → close panel
      setMobileEditorPanelOpen(false);
    } else {
      setEditorSidebarTab(tabId);
      setMobileEditorPanelOpen(true);
    }
    setLastTappedTab(tabId);
  };

  /* ──────────────────────────────────────────────────────────────────── */
  /*  Render                                                              */
  /* ──────────────────────────────────────────────────────────────────── */

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#f5f7fa]">
      {/* ─── 1. Status Bar ─── */}
      <div className="z-30 flex shrink-0 items-center justify-between border-b border-slate-200/50 bg-white/80 px-3.5 py-2 backdrop-blur-sm">
        <button
          type="button"
          onClick={() => setIsDielineEditorOpen(false)}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 transition-colors active:scale-95 active:bg-slate-200"
        >
          <ChevronLeft className="h-4.5 w-4.5 text-slate-700" />
        </button>

        <div className="flex items-center gap-1.5">
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 tabular-nums">
            {currentDielineDims.width}×{currentDielineDims.height}mm
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowDielinePreview3D((prev) => !prev)}
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors active:scale-95 ${
            showDielinePreview3D
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-500"
          }`}
        >
          {showDielinePreview3D ? (
            <Eye className="h-4 w-4" />
          ) : (
            <EyeOff className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* ─── 2. Canvas Area ─── */}
      <div
        ref={dielineCanvasContainerRef}
        className="relative min-h-0 flex-1 overflow-hidden"
        style={{
          background: "#f0f3f8",
          backgroundImage:
            "radial-gradient(circle, #c5ceda 0.5px, transparent 0.5px)",
          backgroundSize: "14px 14px",
        }}
      >
        {/* 3D PiP Preview */}
        {showDielinePreview3D && (
          <div className="absolute top-3 right-3 z-50 w-[90px] overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[var(--surface-shadow-md)] ring-1 ring-black/5">
            <div className="relative aspect-[4/5] w-full">
              <Product3DViewer
                className="absolute inset-0"
                modelUrl={modelUrl}
                printAreaMeshName={activePrintAreaMeshName ?? undefined}
                disableCap={isCapDisabled}
                customization={customization}
                textureCanvas={textureCanvas}
                capTextureCanvas={capTextureCanvas}
                capLayers={[]}
                onCapPresenceChange={NOOP}
                onCapTargetFound={NOOP}
                onTargetFound={NOOP}
                requestUvOverlay={false}
                meshColorOverrides={meshColorOverrides}
                onMeshSelect={NOOP}
                onMeshesReady={NOOP}
                currentCategory={currentCategory}
                autoRotate={dielinePreviewAutoRotate}
                layers={uploadEditorLayers}
                selectedLayerId={null}
                onLayerUpdate={NOOP}
                onLayerDelete={NOOP}
                onLayerDuplicate={NOOP}
                onLayerSelect={NOOP}
                onLayerRotate={NOOP}
                globalMaterialOverride={isGlobalMaterialOverrideActive}
                activeTool="select"
                activeAnimation="none"
                isRecording={false}
                zoomAction={dielinePreviewZoomAction}
                cameraViewAction={null}
                onCameraPoseChange={undefined}
                capRotationAngle={capRotationAngle}
                renderQuality={dielinePreviewUseHd ? "full" : "preview"}
                lowPerformanceMode={useReducedEffects}
                backgroundSettings={backgroundSettings}
                deviceTier={deviceTier}
                dpr={dielinePreviewEffectiveDpr}
                viewerRole="pip"
              />
              <button
                type="button"
                onClick={() => setShowDielinePreview3D(false)}
                className="absolute top-1 right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>
        )}

        {/* Canvas wrapper */}
        <div className="absolute inset-0 flex items-center justify-center p-1">
          <div className="h-full w-full overflow-hidden rounded-2xl border border-white/70 bg-white shadow-[var(--surface-shadow-sm)]">
            <div
              ref={dielineCanvasScrollRef}
              className={`no-scrollbar h-full w-full overflow-x-auto overflow-y-hidden ${
                dielineEditorTool === "hand"
                  ? isDielineCanvasPanning
                    ? "cursor-grabbing"
                    : "cursor-grab"
                  : "cursor-default"
              }`}
            >
              <div className="flex h-full min-w-full items-center justify-center">
                <div
                  className="relative shrink-0"
                  style={{
                    width: mobileDielineDrawWidth,
                    height: mobileDielineDrawHeight,
                  }}
                >
                  <TextureEditor
                    ref={dielineEditorRef}
                    width={TEXTURE_SIZE}
                    height={TEXTURE_SIZE}
                    matchContainerSize
                    fitMode="fit-width"
                    layers={uploadEditorLayers}
                    selectedLayerId={selectedLayerId}
                    onLayerSelect={setSelectedLayerId}
                    onLayerUpdate={handleUploadEditorLayerUpdate}
                    onLayerDelete={removeLayer}
                    onLayerDuplicate={duplicateLayer}
                    onTextureUpdate={handleTextureUpdate}
                    uvOverlayUrl={uvOverlayUrl}
                    uvBounds={uvBounds}
                    targetSize={dielineEditorTargetSize}
                    showWatermarkOverlay
                    placeholderTextColor={mainAutoTextColor}
                    watermarkUrl={mainWatermarkLogo}
                    watermarkOpacity={0.14}
                    stickerMaterial={customization.labelFinish.stickerMaterial}
                    labelFinishes={customization.labelFinish.finishes}
                    extraFinishes={customization.labelFinish.extraFinishes}
                  />
                  {dielineEditorTool === "hand" && (
                    <div
                      className={`absolute inset-0 z-20 touch-none ${
                        isDielineCanvasPanning
                          ? "cursor-grabbing"
                          : "cursor-grab"
                      }`}
                      onPointerDown={handleDielinePanPointerDown}
                      onPointerMove={handleDielinePanPointerMove}
                      onPointerUp={handleDielinePanPointerUp}
                      onPointerCancel={handleDielinePanPointerCancel}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ─── 2b. Floating Selected Layer Controls ─── */}
        <AnimatePresence>
          {hasSelectedEditorLayer && (
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="absolute inset-x-0 bottom-14 z-40 flex flex-col gap-2 px-3 pb-2"
            >
              {/* Text-specific controls — only when text layer is selected */}
              {selectedEditorLayerIsText && (
                <div className="flex flex-col gap-2">
                  {/* Font row */}
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/95 px-2.5 py-2 shadow-[var(--surface-shadow-md)] backdrop-blur-md">
                    <span className="shrink-0 px-1 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                      Font
                    </span>
                    <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
                    {textFontFamilyActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        onClick={action.onClick}
                        disabled={action.disabled}
                        className="shrink-0 rounded-xl border border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-700 transition-colors active:bg-slate-200 disabled:opacity-30"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>

                  {/* Formatting row */}
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/95 px-2.5 py-2 shadow-[var(--surface-shadow-md)] backdrop-blur-md">
                    <span className="shrink-0 px-1 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                      Color
                    </span>
                    <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
                    {textColorActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        onClick={action.onClick}
                        disabled={action.disabled}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-110 disabled:opacity-30 ${
                          action.id === "color-white"
                            ? "border-slate-200"
                            : "border-transparent ring-1 ring-slate-200"
                        }`}
                        title={action.label}
                        style={{
                          backgroundColor:
                            TEXT_ACTION_COLOR_MAP[action.id] || "#888",
                        }}
                      />
                    ))}
                    <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
                    {/* Text case */}
                    {textCaseActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        onClick={action.onClick}
                        disabled={action.disabled}
                        className="shrink-0 rounded-xl border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[10px] font-medium text-slate-600 transition-colors active:bg-slate-200 disabled:opacity-30"
                      >
                        {action.label === "UPPERCASE"
                          ? "AA"
                          : action.label === "lowercase"
                            ? "aa"
                            : "Aa"}
                      </button>
                    ))}
                    <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
                    {/* Font size buttons */}
                    <div className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 p-0.5">
                      {textFontMinusAction && (
                        <button
                          key={textFontMinusAction.id}
                          type="button"
                          onClick={textFontMinusAction.onClick}
                          disabled={textFontMinusAction.disabled}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition-colors active:bg-slate-200 disabled:opacity-30"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <div className="h-3.5 w-px bg-slate-200" />
                      {textFontPlusAction && (
                        <button
                          key={textFontPlusAction.id}
                          type="button"
                          onClick={textFontPlusAction.onClick}
                          disabled={textFontPlusAction.disabled}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition-colors active:bg-slate-200 disabled:opacity-30"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick layer actions row */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/95 px-2.5 py-2 shadow-[var(--surface-shadow-md)] backdrop-blur-md">
                {floatingQuickLayerActions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={action.onClick}
                    disabled={action.disabled}
                    className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-30 ${
                      action.tone === "danger"
                        ? "bg-red-50 text-red-600 active:bg-red-100"
                        : action.id === "duplicate"
                          ? "bg-slate-50 text-slate-700 active:bg-slate-200"
                          : "text-slate-600 active:bg-slate-100"
                    }`}
                    title={action.label}
                  >
                    <action.icon
                      className={`${
                        MOBILE_SMALL_ACTION_ICON_IDS.has(action.id)
                          ? "h-3.5 w-3.5"
                          : "h-4 w-4"
                      }`}
                    />
                    {MOBILE_ACTION_LABEL_IDS.has(action.id) && (
                      <span>{action.label}</span>
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── 3. Floating Mini Toolbar (overlaid at bottom of canvas) ─── */}
        <div className="absolute inset-x-0 bottom-3 z-40 flex justify-center px-5">
          <div className="flex items-center gap-0.5 rounded-full border border-slate-200/60 bg-white/95 px-1.5 py-1 shadow-[var(--surface-shadow-md)] backdrop-blur-md">
            {/* Select tool */}
            <button
              type="button"
              onClick={() => setDielineEditorTool("select")}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                dielineEditorTool === "select"
                  ? "bg-slate-900 text-white"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5" />
            </button>
            {/* Hand tool */}
            <button
              type="button"
              onClick={() => setDielineEditorTool("hand")}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                dielineEditorTool === "hand"
                  ? "bg-slate-900 text-white"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-4 w-px bg-slate-200" />

            {/* Undo */}
            <button
              type="button"
              disabled={!canUndoLayerHistory}
              onClick={handleUndoLayerHistory}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-700 disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            {/* Redo */}
            <button
              type="button"
              disabled={!canRedoLayerHistory}
              onClick={handleRedoLayerHistory}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-700 disabled:opacity-30"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-4 w-px bg-slate-200" />

            {/* Zoom out */}
            <button
              type="button"
              onClick={() => adjustDielineZoom(-0.1)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-700"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            {/* Fit / reset */}
            <button
              type="button"
              onClick={() => setDielineZoom(1)}
              className="px-1.5 text-[10px] font-semibold text-slate-500 tabular-nums hover:text-slate-700"
            >
              Fit
            </button>
            {/* Zoom in */}
            <button
              type="button"
              onClick={() => adjustDielineZoom(0.1)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ─── 4. Bottom Tab Bar ─── */}
      <div
        className="relative z-50 flex shrink-0 items-stretch border-t border-slate-100 bg-white"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {(
          [
            { id: "uploads" as const, icon: Upload, label: "Media" },
            { id: "elements" as const, icon: Type, label: "Layers" },
            {
              id: "inspirations" as const,
              icon: Sparkles,
              label: "Concepts",
            },
          ] as const
        ).map((tab) => {
          const isActive = mobileEditorPanelOpen && editorSidebarTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabPress(tab.id)}
              className={`relative flex flex-1 flex-col items-center justify-center gap-1 py-3 transition-colors ${
                isActive
                  ? "text-slate-900"
                  : "text-slate-400 active:text-slate-600"
              }`}
            >
              {/* Active indicator line */}
              {isActive && (
                <div className="absolute top-0 right-4 left-4 h-0.5 rounded-full bg-slate-900" />
              )}
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
                  isActive
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-transparent"
                }`}
              >
                <tab.icon className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-semibold tracking-wide">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ─── 5. Bottom Sheet ─── */}
      <AnimatePresence>
        {mobileEditorPanelOpen && (
          <>
            {/* Scrim */}
            <motion.button
              type="button"
              aria-label="Close panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setMobileEditorPanelOpen(false)}
              className="fixed inset-0 z-[100000] bg-black/15"
            />

            {/* Sheet */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 400, damping: 34 }}
              className="fixed inset-x-0 bottom-0 z-[100001] flex flex-col"
              style={{ maxHeight: "55svh" }}
            >
              {/* Drag handle + header */}
              <div className="rounded-t-3xl bg-white pt-2.5 shadow-[var(--surface-shadow-up)]">
                {/* Handle */}
                <div className="flex justify-center pb-2">
                  <div className="h-1 w-10 rounded-full bg-slate-200" />
                </div>
                {/* Tab pills */}
                <div className="flex items-center justify-between px-3.5 pb-2.5">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        {
                          id: "uploads" as const,
                          icon: Upload,
                          label: "Media",
                        },
                        {
                          id: "elements" as const,
                          icon: Type,
                          label: "Layers",
                        },
                        {
                          id: "inspirations" as const,
                          icon: Sparkles,
                          label: "Concepts",
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setEditorSidebarTab(tab.id)}
                        className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                          editorSidebarTab === tab.id
                            ? "bg-slate-900 text-white"
                            : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        }`}
                      >
                        <tab.icon className="h-3 w-3" />
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileEditorPanelOpen(false)}
                    className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-slate-100"
                  >
                    <X className="h-4 w-4 text-slate-400" />
                  </button>
                </div>
              </div>

              {/* Content */}
              <div
                className="flex-1 overflow-y-auto bg-white px-3.5 pb-4"
                style={{
                  paddingBottom:
                    "calc(env(safe-area-inset-bottom, 0px) + 1rem)",
                }}
              >
                {/* ── Uploads / Media Tab ── */}
                {editorSidebarTab === "uploads" && (
                  <div className="flex flex-col gap-3 pt-2">
                    {/* Upload actions */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleAddImageRequest}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-[12px] font-semibold text-white transition-colors active:bg-slate-800"
                      >
                        <Upload className="h-4 w-4" />
                        Upload
                      </button>
                      <button
                        type="button"
                        onClick={handlePasteImageFromClipboard}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[12px] font-semibold text-slate-700 transition-colors active:bg-slate-50"
                      >
                        <Copy className="h-4 w-4" />
                        Paste
                      </button>
                    </div>

                    {/* URL input */}
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={uploadUrlInput}
                        onChange={(e) => setUploadUrlInput(e.target.value)}
                        placeholder="Paste image URL"
                        className="h-10 rounded-xl text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={handleAddImageFromUrl}
                        disabled={isAddingUploadUrl || !uploadUrlInput.trim()}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors active:bg-slate-50 disabled:opacity-40"
                      >
                        {isAddingUploadUrl ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {/* Image count */}
                    <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                      <span className="text-[11px] font-medium text-slate-500">
                        Uploaded images
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-sm">
                          {dielineEditorImageLayers.length}
                        </span>
                        <button
                          type="button"
                          onClick={clearUploadedImageLayers}
                          disabled={dielineEditorImageLayers.length === 0}
                          className="text-[11px] font-semibold text-slate-400 transition-colors hover:text-slate-700 disabled:opacity-40"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    {/* Image thumbnails */}
                    {dielineEditorImageLayers.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 py-8 text-center">
                        <ImageIcon className="h-8 w-8 text-slate-300" />
                        <p className="text-[12px] text-slate-400">
                          Upload, paste, or import by URL
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-2">
                        {dielineEditorImageLayers.map((layer) => (
                          <div key={layer.id} className="group relative">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLayerId(layer.id);
                                setMobileEditorPanelOpen(false);
                              }}
                              className={`relative aspect-square w-full overflow-hidden rounded-xl border-2 transition-all ${
                                selectedLayerId === layer.id
                                  ? "border-slate-900 ring-2 ring-slate-200"
                                  : "border-slate-200"
                              }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={layer.content}
                                alt={layer.name || "Layer"}
                                className="h-full w-full object-cover"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeUploadedImageLayer(layer.id);
                              }}
                              className="absolute top-1 right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white shadow-sm"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Elements / Layers Tab ── */}
                {editorSidebarTab === "elements" && (
                  <div className="flex flex-col gap-3 pt-2">
                    {/* Add actions */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          handleAddTextRequest();
                          setMobileEditorPanelOpen(false);
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-[12px] font-semibold text-white transition-colors active:bg-slate-800"
                      >
                        <Type className="h-4 w-4" />
                        Add Text
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleAddImageRequest();
                          setMobileEditorPanelOpen(false);
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[12px] font-semibold text-slate-700 transition-colors active:bg-slate-50"
                      >
                        <ImageIcon className="h-4 w-4" />
                        Add Image
                      </button>
                    </div>

                    {/* Active layer info */}
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                          Active Layer
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {hasSelectedEditorLayer ? "Selected" : "None"}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[12px] font-medium text-slate-700">
                        {selectedEditorLayer
                          ? selectedEditorLayer.name ||
                            selectedEditorLayer.content ||
                            selectedEditorLayer.type
                          : "Select a layer on the canvas"}
                      </p>
                    </div>

                    {/* Quick features */}
                    <div className="rounded-xl border border-slate-100 bg-white p-2.5">
                      <span className="mb-2 block text-[11px] font-semibold text-slate-700">
                        Quick Features
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {quickLayerActions.map((action) => (
                          <button
                            key={action.id}
                            type="button"
                            onClick={action.onClick}
                            disabled={action.disabled}
                            className={`flex items-center gap-1 rounded-lg border px-2 py-2 text-[10px] font-medium transition ${
                              action.tone === "danger"
                                ? "border-red-100 text-red-500 active:bg-red-50"
                                : "border-slate-100 text-slate-600 active:bg-slate-50"
                            } disabled:opacity-30`}
                          >
                            <action.icon className="h-3 w-3" />
                            <span className="truncate">{action.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Text layers list */}
                    {dielineEditorTextLayers.length > 0 && (
                      <div className="rounded-xl border border-slate-100 bg-white p-2.5">
                        <span className="mb-2 block text-[11px] font-semibold text-slate-700">
                          Text Layers ({dielineEditorTextLayers.length})
                        </span>
                        <div className="space-y-1.5">
                          {dielineEditorTextLayers.map((layer) => (
                            <button
                              key={layer.id}
                              type="button"
                              onClick={() => {
                                setSelectedLayerId(layer.id);
                                setMobileEditorPanelOpen(false);
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[12px] transition-all ${
                                selectedLayerId === layer.id
                                  ? "border-slate-300 bg-slate-50"
                                  : "border-slate-100 active:border-slate-300"
                              }`}
                            >
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-bold text-slate-500">
                                Aa
                              </span>
                              <span className="truncate text-slate-700">
                                {layer.name || layer.content || "Text"}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ── Concepts / AI Tab ── */}
                {editorSidebarTab === "inspirations" && (
                  <div className="flex flex-col gap-3 pt-2">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="mb-1.5 text-[12px] font-semibold text-slate-700">
                        AI Concept Studio
                      </p>
                      <textarea
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        placeholder="Example: luxury minimal black and gold cannabis label"
                        className="h-20 w-full resize-none rounded-xl border border-slate-200 bg-white p-3 text-[12px] text-slate-700 transition outline-none focus:ring-1 focus:ring-slate-300"
                      />
                      {/* Style presets */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {["Luxury", "Vintage", "Bold Neon", "Minimal"].map(
                          (preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setAiPrompt(`${preset} product label design`)
                              }
                              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-500 transition-colors active:bg-slate-50"
                            >
                              {preset}
                            </button>
                          ),
                        )}
                      </div>
                      {/* Generate button */}
                      <button
                        type="button"
                        onClick={handleAiGenerate}
                        disabled={!aiPrompt.trim() || isAiGenerating}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-3 text-[12px] font-semibold text-white transition-colors active:bg-slate-800 disabled:opacity-40"
                      >
                        {isAiGenerating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Wand2 className="h-4 w-4" />
                        )}
                        {isAiGenerating ? "Generating..." : "Generate AI Image"}
                      </button>
                    </div>

                    {/* Latest AI result */}
                    {aiGeneratedImage && (
                      <div className="rounded-xl border border-slate-100 bg-white p-2.5">
                        <p className="mb-2 text-[12px] font-semibold text-slate-700">
                          Latest AI Result
                        </p>
                        <div className="overflow-hidden rounded-xl border border-slate-200">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={aiGeneratedImage}
                            alt="AI inspiration"
                            className="h-32 w-full object-cover"
                          />
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              handleApplyAiImage();
                              setMobileEditorPanelOpen(false);
                            }}
                            className="rounded-xl bg-slate-900 px-3 py-2 text-[12px] font-semibold text-white transition-colors active:bg-slate-800"
                          >
                            Apply to Dieline
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveAiImage}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-700 transition-colors active:bg-slate-50"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Saved concepts */}
                    {savedAiImages.length > 0 && (
                      <div className="rounded-xl border border-slate-100 bg-white p-2.5">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-[12px] font-semibold text-slate-700">
                            Saved Concepts
                          </p>
                          <span className="text-[11px] font-medium text-slate-400">
                            {savedAiImages.length}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {visibleSavedAiImages.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                addImageLayer(item.imageData);
                                setMobileEditorPanelOpen(false);
                              }}
                              className="overflow-hidden rounded-xl border border-slate-200 transition active:scale-[0.97]"
                              title={item.prompt}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.imageData}
                                alt={item.prompt}
                                className="h-16 w-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
