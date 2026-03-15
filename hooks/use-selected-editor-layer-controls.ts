"use client";

import { useCallback, useMemo } from "react";

import type { DesignLayer, DielineFeatureAction } from "@/types/customizer";
import {
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Minus,
  Move,
  Palette,
  Plus,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";

interface UseSelectedEditorLayerControlsOptions {
  layers: DesignLayer[];
  selectedLayerId: string | null;
  defaultLayerCenter: { x: number; y: number };
  handleLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  duplicateLayer: (id: string) => void;
  removeLayer: (id: string) => void;
  moveLayer: (id: string, direction: "up" | "down") => void;
  fitLayerToUv: (id: string) => void;
}

function transformTextContent(
  content: string,
  mode: "upper" | "lower" | "title",
) {
  if (mode === "upper") return content.toUpperCase();
  if (mode === "lower") return content.toLowerCase();
  return content.replace(
    /\w\S*/g,
    (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
  );
}

export function useSelectedEditorLayerControls({
  layers,
  selectedLayerId,
  defaultLayerCenter,
  handleLayerUpdate,
  duplicateLayer,
  removeLayer,
  moveLayer,
  fitLayerToUv,
}: UseSelectedEditorLayerControlsOptions) {
  const {
    selectedEditorLayer,
    dielineEditorImageLayers,
    dielineEditorTextLayers,
  } = useMemo(() => {
    let selected: DesignLayer | null = null;
    const imageLayers: DesignLayer[] = [];
    const textLayers: DesignLayer[] = [];

    for (const layer of layers) {
      if (layer.id === selectedLayerId) {
        selected = layer;
      }
      if (layer.type === "image") {
        imageLayers.push(layer);
      } else if (layer.type === "text") {
        textLayers.push(layer);
      }
    }

    return {
      selectedEditorLayer: selected,
      dielineEditorImageLayers: imageLayers,
      dielineEditorTextLayers: textLayers,
    };
  }, [layers, selectedLayerId]);

  const hasSelectedEditorLayer = Boolean(selectedEditorLayer);
  const selectedEditorLayerIsText = selectedEditorLayer?.type === "text";
  const selectedEditorLayerIsImage = selectedEditorLayer?.type === "image";

  const withSelectedEditorLayer = useCallback(
    (handler: (layer: DesignLayer) => void) => {
      if (!selectedEditorLayer) return;
      handler(selectedEditorLayer);
    },
    [selectedEditorLayer],
  );

  const nudgeSelectedEditorLayer = useCallback(
    (dx: number, dy: number) => {
      withSelectedEditorLayer((layer) => {
        handleLayerUpdate(layer.id, { x: layer.x + dx, y: layer.y + dy });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const rotateSelectedEditorLayer = useCallback(
    (delta: number) => {
      withSelectedEditorLayer((layer) => {
        const currentRotation = layer.rotation ?? 0;
        handleLayerUpdate(layer.id, {
          rotation: (currentRotation + delta + 360) % 360,
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const scaleSelectedEditorLayer = useCallback(
    (multiplier: number) => {
      withSelectedEditorLayer((layer) => {
        const currentScale = layer.scale ?? 1;
        handleLayerUpdate(layer.id, {
          scale: Math.max(0.2, Math.min(6, currentScale * multiplier)),
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const setSelectedEditorLayerOpacity = useCallback(
    (opacity: number) => {
      withSelectedEditorLayer((layer) => {
        handleLayerUpdate(layer.id, {
          opacity: Math.max(0.15, Math.min(1, opacity)),
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const centerSelectedEditorLayer = useCallback(
    (axis: "x" | "y" | "both") => {
      withSelectedEditorLayer((layer) => {
        handleLayerUpdate(layer.id, {
          x: axis === "x" || axis === "both" ? defaultLayerCenter.x : layer.x,
          y: axis === "y" || axis === "both" ? defaultLayerCenter.y : layer.y,
        });
      });
    },
    [
      defaultLayerCenter.x,
      defaultLayerCenter.y,
      handleLayerUpdate,
      withSelectedEditorLayer,
    ],
  );

  const toggleSelectedEditorLayerLock = useCallback(() => {
    withSelectedEditorLayer((layer) => {
      handleLayerUpdate(layer.id, { locked: !(layer.locked ?? false) });
    });
  }, [handleLayerUpdate, withSelectedEditorLayer]);

  const toggleSelectedEditorLayerVisibility = useCallback(() => {
    withSelectedEditorLayer((layer) => {
      handleLayerUpdate(layer.id, { visible: layer.visible === false });
    });
  }, [handleLayerUpdate, withSelectedEditorLayer]);

  const transformSelectedEditorText = useCallback(
    (mode: "upper" | "lower" | "title") => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        const content = layer.content ?? "";
        if (!content.trim()) return;
        handleLayerUpdate(layer.id, {
          content: transformTextContent(content, mode),
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const adjustSelectedEditorTextSize = useCallback(
    (delta: number) => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        const currentSize = layer.fontSize ?? 48;
        handleLayerUpdate(layer.id, {
          fontSize: Math.max(10, Math.min(260, currentSize + delta)),
        });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const setSelectedEditorTextFontFamily = useCallback(
    (fontFamily: string) => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        handleLayerUpdate(layer.id, { fontFamily });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const setSelectedEditorTextColor = useCallback(
    (color: string) => {
      withSelectedEditorLayer((layer) => {
        if (layer.type !== "text") return;
        handleLayerUpdate(layer.id, { color });
      });
    },
    [handleLayerUpdate, withSelectedEditorLayer],
  );

  const quickLayerActions = useMemo<DielineFeatureAction[]>(
    () => [
      {
        id: "duplicate",
        label: "Duplicate",
        icon: Copy,
        onClick: () => selectedLayerId && duplicateLayer(selectedLayerId),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "delete",
        label: "Delete",
        icon: Trash2,
        onClick: () => selectedLayerId && removeLayer(selectedLayerId),
        disabled: !hasSelectedEditorLayer,
        tone: "danger",
      },
      {
        id: "bring-forward",
        label: "Bring Forward",
        icon: ChevronUp,
        onClick: () => selectedLayerId && moveLayer(selectedLayerId, "up"),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "send-backward",
        label: "Send Backward",
        icon: ChevronDown,
        onClick: () => selectedLayerId && moveLayer(selectedLayerId, "down"),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "center-x",
        label: "Center X",
        icon: Move,
        onClick: () => centerSelectedEditorLayer("x"),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "center-y",
        label: "Center Y",
        icon: Move,
        onClick: () => centerSelectedEditorLayer("y"),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "center-both",
        label: "Center Both",
        icon: Move,
        onClick: () => centerSelectedEditorLayer("both"),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "nudge-left",
        label: "Nudge Left",
        icon: ChevronLeft,
        onClick: () => nudgeSelectedEditorLayer(-12, 0),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "nudge-right",
        label: "Nudge Right",
        icon: ChevronRight,
        onClick: () => nudgeSelectedEditorLayer(12, 0),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "nudge-up",
        label: "Nudge Up",
        icon: ChevronUp,
        onClick: () => nudgeSelectedEditorLayer(0, -8),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "nudge-down",
        label: "Nudge Down",
        icon: ChevronDown,
        onClick: () => nudgeSelectedEditorLayer(0, 8),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "rotate-left",
        label: "Rotate -15°",
        icon: Undo2,
        onClick: () => rotateSelectedEditorLayer(-15),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "rotate-right",
        label: "Rotate +15°",
        icon: RotateCw,
        onClick: () => rotateSelectedEditorLayer(15),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "rotate-quarter",
        label: "Rotate 90°",
        icon: RefreshCw,
        onClick: () => rotateSelectedEditorLayer(90),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "scale-up",
        label: "Scale +10%",
        icon: Plus,
        onClick: () => scaleSelectedEditorLayer(1.1),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "scale-down",
        label: "Scale -10%",
        icon: Minus,
        onClick: () => scaleSelectedEditorLayer(0.9),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "fit-label",
        label: "Fit to Label",
        icon: Box,
        onClick: () => selectedLayerId && fitLayerToUv(selectedLayerId),
        disabled: !selectedEditorLayerIsImage,
      },
      {
        id: "opacity-100",
        label: "Opacity 100%",
        icon: SlidersHorizontal,
        onClick: () => setSelectedEditorLayerOpacity(1),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "opacity-80",
        label: "Opacity 80%",
        icon: SlidersHorizontal,
        onClick: () => setSelectedEditorLayerOpacity(0.8),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "opacity-60",
        label: "Opacity 60%",
        icon: SlidersHorizontal,
        onClick: () => setSelectedEditorLayerOpacity(0.6),
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "lock-toggle",
        label: selectedEditorLayer?.locked ? "Unlock Layer" : "Lock Layer",
        icon: selectedEditorLayer?.locked ? LockOpen : Lock,
        onClick: toggleSelectedEditorLayerLock,
        disabled: !hasSelectedEditorLayer,
      },
      {
        id: "visibility-toggle",
        label:
          selectedEditorLayer?.visible === false ? "Show Layer" : "Hide Layer",
        icon: selectedEditorLayer?.visible === false ? Eye : EyeOff,
        onClick: toggleSelectedEditorLayerVisibility,
        disabled: !hasSelectedEditorLayer,
      },
    ],
    [
      centerSelectedEditorLayer,
      duplicateLayer,
      fitLayerToUv,
      hasSelectedEditorLayer,
      moveLayer,
      nudgeSelectedEditorLayer,
      removeLayer,
      rotateSelectedEditorLayer,
      scaleSelectedEditorLayer,
      selectedEditorLayer?.locked,
      selectedEditorLayer?.visible,
      selectedEditorLayerIsImage,
      selectedLayerId,
      setSelectedEditorLayerOpacity,
      toggleSelectedEditorLayerLock,
      toggleSelectedEditorLayerVisibility,
    ],
  );

  const textFeatureActions = useMemo<DielineFeatureAction[]>(
    () => [
      {
        id: "text-upper",
        label: "UPPERCASE",
        icon: Type,
        onClick: () => transformSelectedEditorText("upper"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "text-lower",
        label: "lowercase",
        icon: Type,
        onClick: () => transformSelectedEditorText("lower"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "text-title",
        label: "Title Case",
        icon: Type,
        onClick: () => transformSelectedEditorText("title"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "font-plus",
        label: "Font +2",
        icon: Plus,
        onClick: () => adjustSelectedEditorTextSize(2),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "font-minus",
        label: "Font -2",
        icon: Minus,
        onClick: () => adjustSelectedEditorTextSize(-2),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "font-bold",
        label: "Bold",
        icon: Type,
        onClick: () =>
          setSelectedEditorTextFontFamily("Arial Black, sans-serif"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "font-serif",
        label: "Serif",
        icon: Type,
        onClick: () => setSelectedEditorTextFontFamily("Georgia, serif"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "font-mono",
        label: "Mono",
        icon: Type,
        onClick: () =>
          setSelectedEditorTextFontFamily(
            "SFMono-Regular, Menlo, Monaco, monospace",
          ),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "font-script",
        label: "Script",
        icon: Type,
        onClick: () => setSelectedEditorTextFontFamily("cursive"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "color-black",
        label: "Text Black",
        icon: Palette,
        onClick: () => setSelectedEditorTextColor("#111827"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "color-white",
        label: "Text White",
        icon: Palette,
        onClick: () => setSelectedEditorTextColor("#ffffff"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "color-gold",
        label: "Text Gold",
        icon: Palette,
        onClick: () => setSelectedEditorTextColor("#d4a017"),
        disabled: !selectedEditorLayerIsText,
      },
      {
        id: "color-navy",
        label: "Text Navy",
        icon: Palette,
        onClick: () => setSelectedEditorTextColor("#0f172a"),
        disabled: !selectedEditorLayerIsText,
      },
    ],
    [
      adjustSelectedEditorTextSize,
      selectedEditorLayerIsText,
      setSelectedEditorTextColor,
      setSelectedEditorTextFontFamily,
      transformSelectedEditorText,
    ],
  );

  return {
    selectedEditorLayer,
    hasSelectedEditorLayer,
    selectedEditorLayerIsText,
    selectedEditorLayerIsImage,
    dielineEditorImageLayers,
    dielineEditorTextLayers,
    quickLayerActions,
    textFeatureActions,
  };
}
