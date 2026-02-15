"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { type ModelCategory, getModels } from "@/app/actions/models";
import type { MeshInfo } from "@/types/customizer";

import {
  type GroupedCategories,
  groupCategories,
} from "@/lib/model-categories";

interface UseModelCategoriesOptions {
  modelUrl: string;
  setModelUrl: (url: string) => void;
  setCurrentCategory: (cat: string) => void;
  deviceTier: string;
  scheduleIdleTask: (task: () => void, timeout?: number) => () => void;
  shopifyTitle: string | null;
  shopifyHandle: string | null;
}

export function useModelCategories({
  modelUrl,
  setModelUrl,
  setCurrentCategory,
  deviceTier,
  scheduleIdleTask,
  shopifyTitle,
  shopifyHandle,
}: UseModelCategoriesOptions) {
  const [modelCategories, setModelCategories] = useState<ModelCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [modelCategoryFilter, setModelCategoryFilter] = useState("13 DRAM GLB");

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
