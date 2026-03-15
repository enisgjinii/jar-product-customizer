"use client";

import { memo } from "react";

import type { DesignLayer, DielineFeatureAction } from "@/types/customizer";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

type SelectedLayerInspectorVariant = "uploads" | "elements";

interface SelectedLayerInspectorProps {
  variant: SelectedLayerInspectorVariant;
  selectedLayerId: string | null;
  selectedEditorLayer: DesignLayer | null;
  compactLayerActions: DielineFeatureAction[];
  compactTextActions: DielineFeatureAction[];
  handleLayerUpdate: (id: string, updates: Partial<DesignLayer>) => void;
  setEditorSidebarTab: (tab: "uploads" | "elements" | "inspirations") => void;
}

function SelectedLayerInspectorComponent({
  variant,
  selectedLayerId,
  selectedEditorLayer,
  compactLayerActions,
  compactTextActions,
  handleLayerUpdate,
  setEditorSidebarTab,
}: SelectedLayerInspectorProps) {
  const sectionClass =
    variant === "uploads"
      ? "mt-3 border-t border-slate-200/80 pt-3"
      : "border-t border-slate-200/80 pt-3";

  if (!selectedEditorLayer) {
    return (
      <div className={sectionClass}>
        <p className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
          Selected Layer
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          {selectedLayerId
            ? "Your image is loading. Controls will appear here as soon as it is ready."
            : "Select any uploaded image or text layer to reveal position, scale, rotation, and fit controls here."}
        </p>
      </div>
    );
  }

  const selectedLayerName =
    selectedEditorLayer.name ||
    (selectedEditorLayer.type === "text"
      ? selectedEditorLayer.content || "Text layer"
      : "Image layer");

  return (
    <div className={`${sectionClass} space-y-3`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
            Selected Layer
          </p>
          <p className="truncate text-[12px] font-semibold text-slate-800">
            {selectedLayerName}
          </p>
          <p className="text-[11px] text-slate-500">
            {selectedEditorLayer.type === "image"
              ? "Image controls are live here."
              : "Text controls are live here."}
          </p>
        </div>
        {variant === "uploads" && (
          <button
            type="button"
            onClick={() => setEditorSidebarTab("elements")}
            className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
          >
            Open Layers
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {compactLayerActions.map((action) => (
          <button
            key={action.id}
            type="button"
            onClick={action.onClick}
            disabled={action.disabled}
            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[10px] font-medium transition-colors ${
              action.tone === "danger"
                ? "border-red-200 text-red-600 hover:bg-red-50"
                : "border-slate-200 text-slate-700 hover:bg-slate-50"
            } disabled:cursor-not-allowed disabled:opacity-45`}
          >
            <action.icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{action.label}</span>
          </button>
        ))}
      </div>

      <div className="space-y-2 border-t border-slate-200/70 pt-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
              Scale
            </Label>
            <span className="text-[10px] font-semibold text-slate-500">
              {(selectedEditorLayer.scale ?? 1).toFixed(2)}x
            </span>
          </div>
          <Slider
            value={[selectedEditorLayer.scale ?? 1]}
            min={0.1}
            max={5}
            step={0.01}
            onValueChange={([value]) =>
              handleLayerUpdate(selectedEditorLayer.id, { scale: value })
            }
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
              Rotation
            </Label>
            <span className="text-[10px] font-semibold text-slate-500">
              {selectedEditorLayer.rotation ?? 0}deg
            </span>
          </div>
          <Slider
            value={[selectedEditorLayer.rotation ?? 0]}
            min={0}
            max={360}
            step={1}
            onValueChange={([value]) =>
              handleLayerUpdate(selectedEditorLayer.id, { rotation: value })
            }
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
              Opacity
            </Label>
            <span className="text-[10px] font-semibold text-slate-500">
              {Math.round((selectedEditorLayer.opacity ?? 1) * 100)}%
            </span>
          </div>
          <Slider
            value={[selectedEditorLayer.opacity ?? 1]}
            min={0.1}
            max={1}
            step={0.01}
            onValueChange={([value]) =>
              handleLayerUpdate(selectedEditorLayer.id, { opacity: value })
            }
          />
        </div>
      </div>

      {selectedEditorLayer.type === "text" && (
        <div className="space-y-2 border-t border-slate-200/70 pt-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
              Text Shortcuts
            </p>
            <span className="text-[10px] text-slate-400">
              {compactTextActions.length}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {compactTextActions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={action.onClick}
                disabled={action.disabled}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-left text-[10px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <action.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{action.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export const SelectedLayerInspector = memo(SelectedLayerInspectorComponent);
SelectedLayerInspector.displayName = "SelectedLayerInspector";
