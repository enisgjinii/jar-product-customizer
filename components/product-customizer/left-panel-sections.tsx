"use client";

import { type CSSProperties, useEffect, useMemo, useState } from "react";

import type {
  CameraViewPresetId,
  CustomizationState,
  CustomizationUpdater,
} from "@/types/customizer";
import {
  Box,
  Camera,
  ChevronRight,
  Download,
  Hand,
  Image as ImageIcon,
  Layers,
  Loader2,
  MousePointer2,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  Video,
  Wand2,
  X,
} from "lucide-react";

import { AdvancedColorPicker } from "@/components/ui/advanced-color-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { BackgroundSettings } from "@/components/mockup-layout";

import { CAMERA_VIEW_PRESETS, MATERIALS, VIDEO_PRESETS } from "@/lib/constants";
import {
  LABEL_FINISH_OPTIONS,
  applyExclusiveExtraFinishSelection,
  applyExclusiveFinishSelection,
} from "@/lib/label-finish";
import { cleanCategoryName } from "@/lib/model-categories";

import type { SavedAiImage } from "@/hooks/use-ai-generation";

const STICKER_MATERIAL_OPTIONS = [
  "Holographic",
  "Silver",
  "White",
  "Vinyl",
  "Clear",
  "Paper",
  "Matte",
] as const;

const BACKGROUND_GRADIENT_PRESETS = [
  "radial-gradient(circle at center, #ffffff 0%, #f3f4f6 100%)",
  "linear-gradient(to top, #e6b980 0%, #eacda3 100%)",
  "linear-gradient(120deg, #fdfbfb 0%, #ebedee 100%)",
  "linear-gradient(to top, #cfd9df 0%, #e2ebf0 100%)",
  "linear-gradient(120deg, #a1c4fd 0%, #c2e9fb 100%)",
  "linear-gradient(120deg, #d4fc79 0%, #96e6a1 100%)",
  "linear-gradient(to top, #30cfd0 0%, #330867 100%)",
  "linear-gradient(to right, #434343 0%, black 100%)",
] as const;

const INITIAL_MODEL_CARD_COUNT = 48;
const MODEL_CARD_PAGE_SIZE = 48;

type GroupedCategory = {
  group: { id: string; icon: string; label: string };
  totalModels: number;
  categories: Array<{
    raw: string;
    display: string;
    modelCount: number;
  }>;
};

type DisplayModel = {
  path: string;
  name: string;
  categoryName: string;
  printAreaMeshName?: string;
  disableCap?: boolean;
};

type DielineDims = {
  width: number;
  height: number;
  label: string;
};

type ModelDims = {
  x: number;
  y: number;
  z: number;
};

interface ColorStepSectionProps {
  customization: CustomizationState;
  updateCustomization: (
    updater: CustomizationUpdater,
    options?: { activateOverride?: boolean },
  ) => void;
}

export function ColorStepSection({
  customization,
  updateCustomization,
}: ColorStepSectionProps) {
  return (
    <div className="space-y-6">
      <AdvancedColorPicker
        value={customization.color}
        onChange={(color) => updateCustomization({ color })}
      />
    </div>
  );
}

interface MaterialStepSectionProps {
  customization: CustomizationState;
  updateCustomization: (
    updater: CustomizationUpdater,
    options?: { activateOverride?: boolean },
  ) => void;
}

export function MaterialStepSection({
  customization,
  updateCustomization,
}: MaterialStepSectionProps) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {MATERIALS.map((mat) => {
        const isActive = customization.material === mat.id;
        const swatchStyle: CSSProperties = (() => {
          switch (mat.id) {
            case "glossy":
              return {
                background:
                  "linear-gradient(135deg, #ffffff 0%, #e8e8e8 35%, #ffffff 50%, #d4d4d4 75%, #ffffff 100%)",
                boxShadow: "inset 0 1px 2px rgba(255,255,255,0.8)",
              };
            case "matte":
              return { background: "#d4d4d4" };
            case "satin":
              return {
                background:
                  "linear-gradient(135deg, #e8e8e8 0%, #d9d9d9 50%, #e4e4e4 100%)",
              };
            case "frosted":
              return {
                background:
                  "linear-gradient(135deg, #e8ecf0 0%, #d1d8e0 50%, #e4eaf0 100%)",
                opacity: 0.85,
              };
            case "translucent":
              return {
                background:
                  "linear-gradient(135deg, rgba(200,220,240,0.4) 0%, rgba(180,200,220,0.3) 50%, rgba(200,220,240,0.4) 100%)",
                border: "1px solid rgba(200,210,230,0.5)",
              };
            case "soft_touch":
              return { background: "#c8c8c8" };
            case "hard_plastic":
              return {
                background:
                  "linear-gradient(135deg, #f5f5f5 0%, #ddd 40%, #f0f0f0 100%)",
                boxShadow: "inset 0 1px 3px rgba(255,255,255,0.6)",
              };
            case "ceramic":
              return {
                background:
                  "linear-gradient(135deg, #fafafa 0%, #e8e4e0 40%, #f5f2ef 100%)",
                boxShadow: "inset 0 1px 2px rgba(255,255,255,0.9)",
              };
            case "rubber":
              return { background: "#3a3a3a" };
            default:
              return {
                background: "linear-gradient(135deg, #f0f0f0 0%, #e0e0e0 100%)",
              };
          }
        })();

        return (
          <button
            key={mat.id}
            onClick={() =>
              updateCustomization({
                material: mat.id,
                roughness: mat.roughness,
                metalness: mat.metalness,
              })
            }
            className={`group relative flex flex-col items-center gap-2.5 rounded-xl border p-3 transition-all duration-200 ${
              isActive
                ? "border-gray-900 bg-gray-50 ring-1 ring-gray-900/10"
                : "border-gray-100 bg-white hover:border-gray-200 hover:shadow-sm"
            }`}
          >
            <div
              className="h-11 w-11 rounded-full ring-1 ring-black/[0.06]"
              style={swatchStyle}
            />
            <span
              className={`text-[10px] font-semibold tracking-wide ${
                isActive
                  ? "text-gray-900"
                  : "text-gray-500 group-hover:text-gray-700"
              }`}
            >
              {mat.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface FinishStepSectionProps {
  customization: CustomizationState;
  updateCustomization: (
    updater: CustomizationUpdater,
    options?: { activateOverride?: boolean },
  ) => void;
  isGlobalMaterialOverrideActive: boolean;
}

export function FinishStepSection({
  customization,
  updateCustomization,
  isGlobalMaterialOverrideActive,
}: FinishStepSectionProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
          Label Finishes
        </h4>
        <div className="rounded-lg border border-gray-100 bg-white p-2">
          <div className="grid grid-cols-2 gap-2">
            {LABEL_FINISH_OPTIONS.map((finish) => (
              <label
                key={finish}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={customization.labelFinish.finishes.includes(finish)}
                  onChange={(e) => {
                    const newFinishes = applyExclusiveFinishSelection(
                      customization.labelFinish.finishes,
                      finish,
                      e.target.checked,
                    );
                    updateCustomization(
                      {
                        labelFinish: {
                          ...customization.labelFinish,
                          finishes: newFinishes,
                        },
                      },
                      { activateOverride: isGlobalMaterialOverrideActive },
                    );
                  }}
                  className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                />
                <span className="text-[11px] text-gray-700">{finish}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
          Extra Finishes
        </h4>
        <div className="rounded-lg border border-gray-100 bg-white p-2">
          <div className="grid grid-cols-2 gap-2">
            {["3D Raised UV", "Spot Foil"].map((finish) => (
              <label
                key={finish}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={customization.labelFinish.extraFinishes.includes(
                    finish,
                  )}
                  onChange={(e) => {
                    const newExtras = applyExclusiveExtraFinishSelection(
                      customization.labelFinish.extraFinishes,
                      finish,
                      e.target.checked,
                    );
                    updateCustomization(
                      {
                        labelFinish: {
                          ...customization.labelFinish,
                          extraFinishes: newExtras,
                        },
                      },
                      { activateOverride: isGlobalMaterialOverrideActive },
                    );
                  }}
                  className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                />
                <span className="text-[11px] text-gray-700">{finish}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-2 pb-2">
        <h4 className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
          Sticker Material
        </h4>
        <div className="rounded-lg border border-gray-100 bg-white p-2">
          <div className="grid grid-cols-3 gap-2">
            {STICKER_MATERIAL_OPTIONS.map((material) => (
              <label
                key={material}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={
                    customization.labelFinish.stickerMaterial === material
                  }
                  onChange={(e) => {
                    updateCustomization(
                      {
                        labelFinish: {
                          ...customization.labelFinish,
                          stickerMaterial: e.target.checked ? material : "",
                        },
                      },
                      { activateOverride: isGlobalMaterialOverrideActive },
                    );
                  }}
                  className="h-3.5 w-3.5 rounded border-gray-300 text-black accent-black focus:ring-black"
                />
                <span className="text-[11px] text-gray-700">{material}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <details className="rounded-lg border border-gray-100 bg-gray-50 p-3">
        <summary className="cursor-pointer text-[11px] font-semibold tracking-wide text-gray-900 uppercase">
          Configuration Summary
        </summary>
        <div className="mt-2 space-y-2">
          {customization.labelFinish.finishes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <span className="text-[9px] font-medium text-gray-500">
                Label Finishes:
              </span>
              {customization.labelFinish.finishes.map((f) => (
                <span
                  key={f}
                  className="inline-flex items-center rounded-sm bg-gray-200 px-1 py-0.5 text-[9px] font-medium text-gray-700"
                >
                  {f}
                </span>
              ))}
            </div>
          )}

          {customization.labelFinish.extraFinishes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <span className="text-[9px] font-medium text-gray-600">
                Text & Image Effects:
              </span>
              {customization.labelFinish.extraFinishes.map((f) => (
                <span
                  key={f}
                  className="inline-flex items-center rounded-sm bg-gray-100 px-1 py-0.5 text-[9px] font-medium text-gray-700"
                >
                  {f
                    .replace(/_/g, " ")
                    .replace(/\b\w/g, (c) => c.toUpperCase())}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 border-t border-gray-100 pt-2">
            <span className="text-[9px] font-medium text-gray-500">
              Material:
            </span>
            <span className="inline-flex items-center rounded-sm bg-green-50 px-1 py-0.5 text-[9px] font-medium text-green-700">
              {customization.labelFinish.stickerMaterial}
            </span>
          </div>
        </div>
      </details>
    </div>
  );
}

interface ModelsStepSectionProps {
  ALL_CATEGORIES_FILTER: string;
  modelCategories: Array<{ models: unknown[] }>;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  modelCategoryFilter: string;
  setModelCategoryFilter: (value: string) => void;
  groupedCategories: GroupedCategory[];
  displayModels: DisplayModel[];
  modelUrl: string;
  setModelUrl: (value: string) => void;
  setCurrentCategory: (value: string) => void;
  activeModelConfig?: {
    name: string;
    path: string;
    printAreaMeshName?: string;
    disableCap?: boolean;
  } | null;
}

export function ModelsStepSection({
  ALL_CATEGORIES_FILTER,
  modelCategories,
  searchQuery,
  setSearchQuery,
  modelCategoryFilter,
  setModelCategoryFilter,
  groupedCategories,
  displayModels,
  modelUrl,
  setModelUrl,
  setCurrentCategory,
  activeModelConfig,
}: ModelsStepSectionProps) {
  const [visibleModelLimit, setVisibleModelLimit] = useState(
    INITIAL_MODEL_CARD_COUNT,
  );
  const totalModels = modelCategories.reduce((s, c) => s + c.models.length, 0);
  const hasSearchQuery = searchQuery.trim().length > 0;
  const selectedModelName =
    activeModelConfig?.name ??
    displayModels.find((m) => m.path === modelUrl)?.name;
  const selectedModelCategory =
    displayModels.find((m) => m.path === modelUrl)?.categoryName ?? null;
  const selectedModelIndex = useMemo(
    () => displayModels.findIndex((m) => m.path === modelUrl),
    [displayModels, modelUrl],
  );
  const effectiveVisibleLimit = Math.max(
    visibleModelLimit,
    selectedModelIndex >= 0 ? selectedModelIndex + 1 : 0,
  );
  const visibleModels = useMemo(
    () => displayModels.slice(0, effectiveVisibleLimit),
    [displayModels, effectiveVisibleLimit],
  );
  const hasMoreModels = visibleModels.length < displayModels.length;

  useEffect(() => {
    setVisibleModelLimit(INITIAL_MODEL_CARD_COUNT);
  }, [searchQuery, modelCategoryFilter]);

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 space-y-2">
        <div>
          <h3 className="text-sm font-bold">Select 3D Model</h3>
          <p className="text-muted-foreground text-[10px]">
            {modelCategories.length} categories &middot; {totalModels} verified
            models
          </p>
        </div>

        <div className="rounded-xl border border-gray-100 bg-gradient-to-b from-white to-gray-50 p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                Current Model
              </p>
              <p className="truncate text-xs font-semibold text-gray-800">
                {selectedModelName ?? "No model selected"}
              </p>
              <p className="truncate text-[10px] text-gray-500">
                {selectedModelCategory
                  ? cleanCategoryName(selectedModelCategory)
                  : "Waiting for model selection"}
              </p>
            </div>
            {activeModelConfig?.disableCap && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] font-semibold text-amber-700">
                No Cap
              </span>
            )}
          </div>
          {activeModelConfig?.path && (
            <div className="mt-2 truncate rounded-md bg-white px-2 py-1 font-mono text-[9px] text-gray-500 ring-1 ring-gray-100">
              {activeModelConfig.path}
            </div>
          )}
        </div>
      </div>

      <div className="flex h-full flex-col gap-2 overflow-hidden">
        <div className="relative px-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search models…"
            className="h-8 pl-8 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 transition-colors hover:text-gray-700"
              title="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="px-1">
          <Select
            value={modelCategoryFilter}
            onValueChange={(val) => {
              setModelCategoryFilter(val);
              setSearchQuery("");
            }}
          >
            <SelectTrigger className="h-8 w-full text-xs">
              <SelectValue placeholder="Select Category">
                {modelCategoryFilter === ALL_CATEGORIES_FILTER
                  ? "All Categories"
                  : cleanCategoryName(modelCategoryFilter)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="max-h-80">
              <SelectItem value={ALL_CATEGORIES_FILTER} className="text-xs">
                All Categories ({totalModels})
              </SelectItem>
              {groupedCategories.map((g) => (
                <SelectGroup key={g.group.id}>
                  <SelectLabel className="text-[10px] font-semibold tracking-wider text-gray-500 uppercase">
                    {g.group.icon} {g.group.label} ({g.totalModels})
                  </SelectLabel>
                  {g.categories.map((cat) => (
                    <SelectItem
                      key={cat.raw}
                      value={cat.raw}
                      className="text-xs"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span>{cat.display}</span>
                        <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] text-gray-500">
                          {cat.modelCount}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between px-1 text-[10px]">
          <span className="text-gray-500">
            {hasSearchQuery
              ? `Search results: ${displayModels.length}`
              : modelCategoryFilter === ALL_CATEGORIES_FILTER
                ? `Showing all models (${displayModels.length})`
                : `Category results: ${displayModels.length}`}
          </span>
          {hasMoreModels && (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[9px] font-medium text-gray-600">
              Showing {visibleModels.length}
            </span>
          )}
          {modelCategoryFilter !== ALL_CATEGORIES_FILTER && !hasSearchQuery && (
            <button
              type="button"
              onClick={() => setModelCategoryFilter(ALL_CATEGORIES_FILTER)}
              className="font-semibold text-gray-600 hover:text-gray-900"
            >
              Show all
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          {displayModels.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Box className="text-muted-foreground mb-2 h-8 w-8 opacity-40" />
              <p className="text-muted-foreground text-xs">No models found</p>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="text-primary mt-1 text-[10px] underline"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pb-4 sm:grid-cols-3">
              {visibleModels.map((m, index) => (
                <button
                  key={`${m.path}::${m.categoryName}::${index}`}
                  type="button"
                  onClick={() => {
                    setModelUrl(m.path);
                    setCurrentCategory(m.categoryName);
                  }}
                  className={`group relative flex flex-col items-center rounded-xl border p-2 transition-all ${
                    modelUrl === m.path
                      ? "border-primary bg-primary/5 ring-primary/20 ring-1"
                      : "border-border/60 hover:border-primary/30 bg-white hover:shadow-sm"
                  }`}
                  title={`${m.name} (${cleanCategoryName(m.categoryName)})`}
                  style={{
                    contentVisibility: "auto",
                    containIntrinsicSize: "76px 86px",
                  }}
                >
                  <div className="absolute top-1 right-1 flex items-center gap-1">
                    {modelUrl === m.path && (
                      <span className="rounded-full bg-black px-1.5 py-0.5 text-[8px] font-semibold text-white">
                        Current
                      </span>
                    )}
                  </div>
                  <div
                    className={`mb-1.5 rounded-full p-1.5 transition-colors ${modelUrl === m.path ? "text-primary bg-white shadow-sm" : "bg-muted/50 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"}`}
                  >
                    <Box className="h-3.5 w-3.5" />
                  </div>
                  <span
                    className={`line-clamp-2 text-center text-[8px] leading-tight font-medium ${modelUrl === m.path ? "text-primary" : "text-muted-foreground group-hover:text-foreground"}`}
                  >
                    {m.name}
                  </span>
                  <span className="mt-1 line-clamp-1 text-center text-[8px] text-gray-400">
                    {cleanCategoryName(m.categoryName)}
                  </span>
                </button>
              ))}
            </div>
          )}
          {hasMoreModels && (
            <div className="sticky bottom-0 mt-2 border-t border-gray-100 bg-white/95 py-2 pr-1 backdrop-blur-sm">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-full text-xs"
                onClick={() =>
                  setVisibleModelLimit((prev) => prev + MODEL_CARD_PAGE_SIZE)
                }
              >
                Load More Models ({displayModels.length - visibleModels.length}{" "}
                left)
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface LayoutStepSectionProps {
  activeTool: "select" | "hand";
  setActiveTool: (value: "select" | "hand") => void;
  autoRotate: boolean;
  setAutoRotate: (value: boolean) => void;
  triggerZoom: (type: "in" | "out" | "reset") => void;
  applyCameraPreset: (preset: CameraViewPresetId) => void;
  activeCameraViewKey: string;
  savedCameraViews: Array<{ id: string; label: string }>;
  applySavedCameraView: (viewId: string) => void;
  handleSaveCameraView: () => void;
}

export function LayoutStepSection({
  activeTool,
  setActiveTool,
  autoRotate,
  setAutoRotate,
  triggerZoom,
  applyCameraPreset,
  activeCameraViewKey,
  savedCameraViews,
  applySavedCameraView,
  handleSaveCameraView,
}: LayoutStepSectionProps) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-gray-100 bg-white p-3">
        <div className="mb-2 flex items-center gap-2">
          <div className="rounded-md bg-gray-900 p-1 text-white">
            <Camera className="h-3.5 w-3.5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-900">3D Layout</p>
            <p className="text-[10px] text-gray-500">
              Control view, camera, and model navigation.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTool("select")}
            className={`flex h-9 items-center justify-center gap-2 rounded-lg border text-[11px] font-semibold transition-colors ${
              activeTool === "select"
                ? "border-gray-900 bg-gray-900 text-white"
                : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            Select
          </button>
          <button
            type="button"
            onClick={() => setActiveTool("hand")}
            className={`flex h-9 items-center justify-center gap-2 rounded-lg border text-[11px] font-semibold transition-colors ${
              activeTool === "hand"
                ? "border-gray-900 bg-gray-900 text-white"
                : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            <Hand className="h-3.5 w-3.5" />
            Pan
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
          <div>
            <p className="text-[11px] font-semibold text-gray-800">
              Auto Rotate
            </p>
            <p className="text-[10px] text-gray-500">
              Spin the model while previewing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAutoRotate(!autoRotate)}
            className={`flex h-8 items-center gap-1 rounded-full px-3 text-[10px] font-semibold transition-colors ${
              autoRotate
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-600 ring-1 ring-gray-200"
            }`}
          >
            <RotateCw className="h-3.5 w-3.5" />
            {autoRotate ? "On" : "Off"}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-3">
        <p className="mb-2 text-[11px] font-bold tracking-wider text-gray-900 uppercase">
          View Presets
        </p>
        <div className="grid grid-cols-2 gap-2">
          {CAMERA_VIEW_PRESETS.map((preset) => {
            const active = activeCameraViewKey === `preset:${preset.id}`;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyCameraPreset(preset.id)}
                className={`flex h-9 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  active
                    ? "border-gray-900 bg-gray-900 text-white"
                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
            Zoom & Reset
          </p>
          <button
            type="button"
            onClick={() => triggerZoom("reset")}
            className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 text-[10px] font-semibold text-gray-700 transition-colors hover:bg-gray-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 text-[11px]"
            onClick={() => triggerZoom("in")}
          >
            Zoom In
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 text-[11px]"
            onClick={() => triggerZoom("out")}
          >
            Zoom Out
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-bold tracking-wider text-gray-900 uppercase">
            Saved Views
          </p>
          <Button
            type="button"
            size="sm"
            className="h-8 bg-black px-2.5 text-[10px] text-white hover:bg-gray-800"
            onClick={handleSaveCameraView}
          >
            <Plus className="mr-1 h-3 w-3" />
            Save View
          </Button>
        </div>
        {savedCameraViews.length > 0 ? (
          <div className="space-y-1.5">
            {savedCameraViews.map((view) => {
              const active = activeCameraViewKey === `saved:${view.id}`;
              return (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => applySavedCameraView(view.id)}
                  className={`flex h-9 w-full items-center justify-between rounded-lg border px-2.5 text-xs transition-colors ${
                    active
                      ? "border-gray-900 bg-gray-900 text-white"
                      : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <span className="truncate font-medium">{view.label}</span>
                  <Box className="h-3.5 w-3.5 shrink-0 opacity-70" />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-4 text-center text-[11px] text-gray-500">
            Save a camera angle to reuse it later.
          </div>
        )}
      </div>
    </div>
  );
}

interface BackgroundStepSectionProps {
  backgroundSettings: BackgroundSettings;
  setBackgroundSettings: (value: BackgroundSettings) => void;
  bgAiPrompt: string;
  setBgAiPrompt: (value: string) => void;
  isBgAiGenerating: boolean;
  handleBgAiGenerate: () => void | Promise<void>;
  handleBgImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function BackgroundStepSection({
  backgroundSettings,
  setBackgroundSettings,
  bgAiPrompt,
  setBgAiPrompt,
  isBgAiGenerating,
  handleBgAiGenerate,
  handleBgImageUpload,
}: BackgroundStepSectionProps) {
  return (
    <div className="space-y-2">
      <Tabs defaultValue="color" className="w-full">
        <TabsList className="grid h-8 w-full grid-cols-3 rounded-md bg-gray-100 p-0.5">
          <TabsTrigger
            value="color"
            className="rounded-[6px] px-2 text-[10px] font-semibold data-[state=active]:bg-white"
          >
            Color
          </TabsTrigger>
          <TabsTrigger
            value="ai"
            className="rounded-[6px] px-2 text-[10px] font-semibold data-[state=active]:bg-white"
          >
            AI
          </TabsTrigger>
          <TabsTrigger
            value="image"
            className="rounded-[6px] px-2 text-[10px] font-semibold data-[state=active]:bg-white"
          >
            Image
          </TabsTrigger>
        </TabsList>

        <TabsContent value="color" className="mt-2 space-y-2">
          <div className="rounded-lg border border-gray-200 bg-white p-2">
            <AdvancedColorPicker
              label="Solid"
              value={
                backgroundSettings.type === "solid"
                  ? backgroundSettings.value
                  : "#ffffff"
              }
              onChange={(c) =>
                setBackgroundSettings({ type: "solid", value: c })
              }
            />
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-2">
            <Label className="mb-1.5 block text-[10px] font-semibold text-gray-600">
              Gradients
            </Label>
            <div className="grid grid-cols-5 gap-1.5">
              {BACKGROUND_GRADIENT_PRESETS.map((grad) => {
                const active =
                  backgroundSettings.type === "gradient" &&
                  backgroundSettings.value === grad;
                return (
                  <button
                    key={grad}
                    onClick={() =>
                      setBackgroundSettings({ type: "gradient", value: grad })
                    }
                    className={`aspect-square rounded-md border transition ${
                      active
                        ? "border-black ring-1 ring-black/20"
                        : "border-black/10 hover:border-black/30"
                    }`}
                    style={{ background: grad }}
                  />
                );
              })}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="ai" className="mt-2 space-y-2">
          <div className="rounded-lg border border-gray-200 bg-white p-2">
            <div className="mb-1 flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-gray-800" />
              <span className="text-[10px] font-semibold text-gray-700">
                AI Prompt
              </span>
            </div>
            <textarea
              className="min-h-[68px] w-full resize-none rounded-md border border-gray-200 bg-gray-50 px-2 py-1.5 text-[11px] text-gray-700 outline-none placeholder:text-gray-400 focus:border-gray-300"
              placeholder="e.g. clean studio gradient"
              value={bgAiPrompt}
              onChange={(e) => setBgAiPrompt(e.target.value)}
            />
            <Button
              className="mt-2 h-8 w-full rounded-md bg-black px-2 text-[11px] font-semibold text-white hover:bg-gray-800"
              onClick={handleBgAiGenerate}
              disabled={isBgAiGenerating || !bgAiPrompt}
            >
              {isBgAiGenerating ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="mr-1.5 h-3.5 w-3.5" />
              )}
              Generate
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="image" className="mt-2 space-y-2">
          <div className="group relative overflow-hidden rounded-lg border border-dashed border-gray-300 bg-gray-50 p-3 text-center transition-colors hover:border-gray-400 hover:bg-gray-100">
            <input
              type="file"
              accept="image/*"
              onChange={handleBgImageUpload}
              className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
            />
            <div className="flex items-center justify-center gap-2">
              <ImageIcon className="h-4 w-4 text-gray-700" />
              <p className="text-[11px] font-semibold text-gray-800">
                Upload image
              </p>
            </div>
          </div>

          {backgroundSettings.type === "image" && (
            <div className="overflow-hidden rounded-lg border border-gray-200 bg-white p-1">
              <div className="relative aspect-video overflow-hidden rounded-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={backgroundSettings.value}
                  className="h-full w-full object-cover"
                  alt="bg preview"
                />
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface AiDesignStepSectionProps {
  aiPrompt: string;
  setAiPrompt: (value: string) => void;
  isAiGenerating: boolean;
  handleAiGenerate: () => void | Promise<void>;
  aiGeneratedImage: string | null;
  setAiGeneratedImage: (value: string | null) => void;
  handleApplyAiImage: () => void | Promise<void>;
  handleSaveAiImage: () => void | Promise<void>;
  handleDownloadAiImage: (imageData: string, prompt: string) => void;
  savedAiImages: SavedAiImage[];
  setDeleteConfirmId: (value: string | null) => void;
  deleteConfirmId: string | null;
  handleDeleteSavedAiImage: (id: string) => void;
}

export function AiDesignStepSection({
  aiPrompt,
  setAiPrompt,
  isAiGenerating,
  handleAiGenerate,
  aiGeneratedImage,
  setAiGeneratedImage,
  handleApplyAiImage,
  handleSaveAiImage,
  handleDownloadAiImage,
  savedAiImages,
  setDeleteConfirmId,
  deleteConfirmId,
  handleDeleteSavedAiImage,
}: AiDesignStepSectionProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <div className="mb-2 flex items-center gap-2">
          <div className="rounded-md bg-black p-1 text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-bold text-black">AI Design Studio</span>
        </div>
        <p className="text-muted-foreground text-[10px] leading-relaxed">
          Generate unique textures and patterns powered by Gemini. Describe what
          you want to see.
        </p>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-medium">Prompt</Label>
        <textarea
          className="border-input placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[80px] w-full resize-none rounded-xl border bg-transparent px-3 py-2 text-xs shadow-sm focus-visible:ring-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          placeholder="e.g. A futuristic geometric pattern with neon blue lines on a dark matte background..."
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
        />
      </div>

      <Button
        className="w-full bg-black text-white shadow-[var(--surface-shadow-sm)] hover:bg-gray-800"
        onClick={handleAiGenerate}
        disabled={isAiGenerating || !aiPrompt}
      >
        {isAiGenerating ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <Wand2 className="mr-2 h-4 w-4" />
            Generate with Gemini
          </>
        )}
      </Button>

      {aiGeneratedImage && (
        <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">
              Generated Image
            </span>
            <button
              onClick={() => setAiGeneratedImage(null)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="aspect-square overflow-hidden rounded-lg border border-gray-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={aiGeneratedImage}
              alt="AI Generated"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              onClick={handleApplyAiImage}
              className="h-8 bg-black text-xs text-white hover:bg-gray-900"
            >
              <Sparkles className="mr-1.5 h-3 w-3" />
              Apply
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleSaveAiImage}
              className="h-8 text-xs"
            >
              <Plus className="mr-1.5 h-3 w-3" />
              Save
            </Button>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleDownloadAiImage(aiGeneratedImage, aiPrompt)}
            className="h-8 w-full text-xs"
          >
            <Download className="mr-1.5 h-3 w-3" />
            Download PNG
          </Button>
        </div>
      )}

      {savedAiImages.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-gray-700">
              Saved Designs ({savedAiImages.length})
            </h4>
            <span className="text-[10px] text-gray-400">
              Auto-expires in 3 days
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {savedAiImages.map((img) => (
              <div
                key={img.id}
                className="group relative overflow-hidden rounded-lg border border-gray-100 bg-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.imageData}
                  alt={img.prompt}
                  className="aspect-square w-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center gap-1 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    onClick={() => {
                      setAiGeneratedImage(img.imageData);
                      setAiPrompt(img.prompt);
                    }}
                    className="rounded-full bg-white p-1.5 text-gray-700 hover:bg-gray-100"
                    title="Use this image"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      handleDownloadAiImage(img.imageData, img.prompt)
                    }
                    className="rounded-full bg-white p-1.5 text-gray-700 hover:bg-gray-100"
                    title="Download"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setDeleteConfirmId(img.id)}
                    className="rounded-full bg-white p-1.5 text-red-500 hover:bg-red-50"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                  <p className="truncate text-[10px] text-white">
                    {img.prompt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-[var(--surface-shadow-lg)]">
            <h3 className="mb-2 text-sm font-semibold text-gray-900">
              Delete Image?
            </h3>
            <p className="mb-4 text-xs text-gray-500">
              This action cannot be undone. The saved image will be permanently
              removed.
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  handleDeleteSavedAiImage(deleteConfirmId);
                  setDeleteConfirmId(null);
                }}
                className="flex-1 bg-red-600 text-white hover:bg-red-700"
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ExportStepSectionProps {
  isRecording: boolean;
  exportFormat: "png" | "jpg" | "webp";
  setExportFormat: (value: "png" | "jpg" | "webp") => void;
  exportResolution: "1k" | "2k" | "4k";
  setExportResolution: (value: "1k" | "2k" | "4k") => void;
  handleExportImage: () => void | Promise<void>;
  videoFormat: "webm" | "mp4" | "gif";
  setVideoFormat: (value: "webm" | "mp4" | "gif") => void;
  handlePreviewVideo: (id: string) => void | Promise<void>;
  handleExportVideo: (id: string) => void | Promise<void>;
  handleAddToCart: () => void | Promise<void>;
  isAddingToCart: boolean;
  isDielinePreviewOpen: boolean;
  setIsDielinePreviewOpen: (value: boolean) => void;
  modelDims: ModelDims | null;
  dielinePreviewUrl: string | null;
  handleDownloadDielinePreview: () => void;
}

export function ExportStepSection({
  isRecording,
  exportFormat,
  setExportFormat,
  exportResolution,
  setExportResolution,
  handleExportImage,
  videoFormat,
  setVideoFormat,
  handlePreviewVideo,
  handleExportVideo,
  isDielinePreviewOpen,
  setIsDielinePreviewOpen,
  modelDims,
  dielinePreviewUrl,
  handleDownloadDielinePreview,
}: ExportStepSectionProps) {
  return (
    <div className="space-y-4">
      {isRecording && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
          <span className="text-xs font-semibold text-red-700">
            Recording in progress…
          </span>
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <ImageIcon className="h-4 w-4 text-gray-700" />
          <span className="text-xs font-semibold text-gray-900">
            Static Image
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-medium text-gray-500">
              Format
            </label>
            <Select
              value={exportFormat}
              onValueChange={(v) =>
                setExportFormat(v as "png" | "jpg" | "webp")
              }
            >
              <SelectTrigger className="h-8 w-full text-xs">
                <SelectValue placeholder="Format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="png">PNG (Lossless)</SelectItem>
                <SelectItem value="jpg">JPG (Small)</SelectItem>
                <SelectItem value="webp">WebP (Modern)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-medium text-gray-500">
              Resolution
            </label>
            <Select
              value={exportResolution}
              onValueChange={(v) =>
                setExportResolution(v as "1k" | "2k" | "4k")
              }
            >
              <SelectTrigger className="h-8 w-full text-xs">
                <SelectValue placeholder="Resolution" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1k">1K (1024px)</SelectItem>
                <SelectItem value="2k">2K (2048px)</SelectItem>
                <SelectItem value="4k">4K (4096px)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button
          onClick={handleExportImage}
          disabled={isRecording}
          className="w-full rounded-lg bg-gray-900 text-xs font-medium text-white hover:bg-gray-800"
        >
          <Download className="mr-2 h-3.5 w-3.5" />
          Download Image
        </Button>
      </div>

      <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 text-gray-700" />
            <span className="text-xs font-semibold text-gray-900">
              Animations
            </span>
          </div>
          <div className="w-[90px]">
            <Select
              value={videoFormat}
              onValueChange={(v) => setVideoFormat(v as "webm" | "mp4" | "gif")}
            >
              <SelectTrigger className="h-7 px-2 text-[10px]">
                <SelectValue placeholder="Format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="webm">WebM</SelectItem>
                <SelectItem value="mp4">MP4</SelectItem>
                <SelectItem value="gif">GIF</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1">
          {VIDEO_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="group flex items-center justify-between rounded-lg border border-transparent bg-gray-50 px-3 py-2 transition-all hover:border-gray-200 hover:bg-gray-100 hover:shadow-sm"
            >
              <div className="flex items-center gap-3">
                <button
                  onClick={() => handlePreviewVideo(preset.id)}
                  disabled={isRecording}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-gray-400 shadow-sm transition-all hover:scale-110 hover:bg-gray-900 hover:text-white disabled:opacity-40 disabled:hover:scale-100 disabled:hover:bg-white disabled:hover:text-gray-400"
                  title="Preview animation"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                </button>
                <div>
                  <p className="text-xs font-medium text-gray-700 group-hover:text-gray-900">
                    {preset.name}
                  </p>
                  <p className="text-[10px] text-gray-400">
                    {preset.duration}s
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 rounded-full p-0 text-gray-400 hover:bg-white hover:text-gray-700 hover:shadow-sm disabled:opacity-40"
                onClick={() => handleExportVideo(preset.id)}
                disabled={isRecording}
                title={`Download as ${videoFormat.toUpperCase()}`}
              >
                <Download className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setIsDielinePreviewOpen(!isDielinePreviewOpen)}
        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 transition-all ${isDielinePreviewOpen ? "border-gray-300 bg-gray-50 ring-1 ring-gray-200" : "border-gray-200 bg-white hover:bg-gray-50"}`}
      >
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${isDielinePreviewOpen ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500"}`}
        >
          <Layers className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 text-left">
          <p className="text-xs font-semibold text-gray-800">Dieline Preview</p>
          <p className="truncate text-[10px] text-gray-400">
            View trim / bleed lines
          </p>
        </div>
        <ChevronRight
          className={`h-4 w-4 text-gray-400 transition-transform ${isDielinePreviewOpen ? "rotate-90" : ""}`}
        />
      </button>

      {isDielinePreviewOpen && (
        <div className="mt-1 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
              Preview
            </p>
            <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-medium text-gray-500">
              {modelDims
                ? `${modelDims.x.toFixed(1)} × ${modelDims.y.toFixed(1)}`
                : "—"}
            </span>
          </div>

          <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-gray-200 bg-white">
            {dielinePreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dielinePreviewUrl}
                alt="Dieline preview"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                <p className="text-[10px] text-gray-400">Generating…</p>
              </div>
            )}
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadDielinePreview}
            disabled={!dielinePreviewUrl}
            className="h-8 w-full text-xs"
          >
            <Download className="mr-2 h-3 w-3" />
            Download PNG
          </Button>
        </div>
      )}
    </div>
  );
}
