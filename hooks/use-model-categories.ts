"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { type ModelCategory, getModels } from "@/app/actions/models";
import type { MeshInfo } from "@/types/customizer";

import {
  type GroupedCategories,
  groupCategories,
} from "@/lib/model-categories";
import { preloadWithRetry } from "@/lib/model-loading";

interface UseModelCategoriesOptions {
  modelUrl: string;
  setModelUrl: (url: string) => void;
  setCurrentCategory: (cat: string) => void;
  deviceTier: string;
  modelPreloadCount: number;
  scheduleIdleTask: (task: () => void, timeout?: number) => () => void;
  shopifyTitle: string | null;
  shopifyHandle: string | null;
}

export function useModelCategories({
  modelUrl,
  setModelUrl,
  setCurrentCategory,
  deviceTier,
  modelPreloadCount,
  scheduleIdleTask,
  shopifyTitle,
  shopifyHandle,
}: UseModelCategoriesOptions) {
  const [modelCategories, setModelCategories] = useState<ModelCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [modelCategoryFilter, setModelCategoryFilter] = useState("13 DRAM GLB");
  const preloadedModelUrlsRef = useRef<Set<string>>(new Set());

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return modelCategories;

    const q = searchQuery.toLowerCase();
    return modelCategories
      .map((category) => ({
        ...category,
        models: category.models.filter(
          (model) =>
            model.name.toLowerCase().includes(q) ||
            (category.displayName || category.name).toLowerCase().includes(q),
        ),
      }))
      .filter((category) => category.models.length > 0);
  }, [modelCategories, searchQuery]);

  const groupedCategories = useMemo<GroupedCategories[]>(
    () => groupCategories(filteredCategories),
    [filteredCategories],
  );

  const availableCategoryFilters = useMemo(
    () => modelCategories.map((category) => category.name),
    [modelCategories],
  );

  const allModelsWithCategory = useMemo(
    () =>
      filteredCategories.flatMap((category) =>
        category.models.map((model) => ({
          ...model,
          categoryName: category.name,
        })),
      ),
    [filteredCategories],
  );

  const displayModels = useMemo(() => {
    // When searching, show results across ALL matching categories
    if (searchQuery.trim()) return allModelsWithCategory;
    // Otherwise, filter to the selected category
    return allModelsWithCategory.filter(
      (model) => model.categoryName === modelCategoryFilter,
    );
  }, [allModelsWithCategory, modelCategoryFilter, searchQuery]);

  const activeModelConfig = useMemo(
    () => allModelsWithCategory.find((model) => model.path === modelUrl),
    [allModelsWithCategory, modelUrl],
  );

  const isCapDisabled = Boolean(activeModelConfig?.disableCap);
  const activePrintAreaMeshName = activeModelConfig?.printAreaMeshName;

  // Fetch models on mount
  const fetchModels = useCallback(() => {
    getModels().then(setModelCategories);
  }, []);

  // Auto-select default category filter
  useEffect(() => {
    if (
      availableCategoryFilters.length > 0 &&
      !availableCategoryFilters.includes(modelCategoryFilter)
    ) {
      const defaultCat =
        availableCategoryFilters.find((c) => c.includes("13")) ||
        availableCategoryFilters[0];
      setModelCategoryFilter(defaultCat);
    }
  }, [availableCategoryFilters, modelCategoryFilter]);

  // Auto-select first model - skip for Shopify
  useEffect(() => {
    if (shopifyTitle || shopifyHandle) return;

    if (displayModels.length > 0) {
      const currentModelInList = displayModels.find((m) => m.path === modelUrl);
      if (!currentModelInList) {
        setModelUrl(displayModels[0].path);
        setCurrentCategory(displayModels[0].categoryName);
      }
    }
  }, [
    displayModels,
    modelUrl,
    shopifyTitle,
    shopifyHandle,
    setModelUrl,
    setCurrentCategory,
  ]);

  // Preload models in current category
  useEffect(() => {
    if (displayModels.length === 0) return;
    if (modelPreloadCount <= 0) return;
    if (deviceTier === "ultra-low") return;
    const modelsToPreload = displayModels.slice(0, modelPreloadCount);
    let cancelled = false;
    const cancelIdle = scheduleIdleTask(
      () => {
        if (cancelled) return;
        modelsToPreload.forEach((model) => {
          if (preloadedModelUrlsRef.current.has(model.path)) return;
          preloadedModelUrlsRef.current.add(model.path);
          preloadWithRetry(model.path);
        });
      },
      deviceTier === "low" ? 2600 : 1200,
    );

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [displayModels, modelPreloadCount, deviceTier, scheduleIdleTask]);

  // Smart prefetch adjacent models
  useEffect(() => {
    if (deviceTier === "ultra-low" || deviceTier === "low") return;
    const currentIndex = displayModels.findIndex((m) => m.path === modelUrl);
    if (currentIndex === -1) return;

    const radius = modelPreloadCount <= 2 ? 1 : 2;
    const adjacentIndices = Array.from({ length: radius }, (_, i) => [
      currentIndex - (i + 1),
      currentIndex + (i + 1),
    ])
      .flat()
      .filter((i) => i >= 0 && i < displayModels.length);

    let cancelled = false;
    const cancelIdle = scheduleIdleTask(() => {
      if (cancelled) return;
      adjacentIndices.forEach((index) => {
        const model = displayModels[index];
        if (!model) return;
        if (preloadedModelUrlsRef.current.has(model.path)) return;
        preloadedModelUrlsRef.current.add(model.path);
        preloadWithRetry(model.path);
      });
    }, 1800);

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [
    modelUrl,
    displayModels,
    modelPreloadCount,
    deviceTier,
    scheduleIdleTask,
  ]);

  return {
    modelCategories,
    setModelCategories,
    searchQuery,
    setSearchQuery,
    modelCategoryFilter,
    setModelCategoryFilter,
    filteredCategories,
    groupedCategories,
    availableCategoryFilters,
    allModelsWithCategory,
    displayModels,
    activeModelConfig,
    isCapDisabled,
    activePrintAreaMeshName,
    fetchModels,
  };
}
