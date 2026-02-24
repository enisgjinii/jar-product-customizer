"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";

import { type ModelCategory, getModels } from "@/app/actions/models";
import type { MeshInfo } from "@/types/customizer";

import {
  type GroupedCategories,
  groupCategories,
} from "@/lib/model-categories";

function dedupeModelsByPath<T extends { path: string }>(models: T[]) {
  const seen = new Set<string>();
  const deduped: T[] = [];

  for (const model of models) {
    const key = model.path.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(model);
  }

  return deduped;
}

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
  const ALL_CATEGORIES_FILTER = "__all__";
  const [modelCategories, setModelCategories] = useState<ModelCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [modelCategoryFilter, setModelCategoryFilter] = useState("13 DRAM GLB");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const normalizedSearchQuery = deferredSearchQuery.trim().toLowerCase();
  const hasSearchQuery = normalizedSearchQuery.length > 0;

  const filteredCategories = useMemo(() => {
    if (!hasSearchQuery) return modelCategories;

    return modelCategories
      .map((category) => ({
        ...category,
        models: category.models.filter(
          (model) =>
            model.name.toLowerCase().includes(normalizedSearchQuery) ||
            (category.displayName || category.name)
              .toLowerCase()
              .includes(normalizedSearchQuery),
        ),
      }))
      .filter((category) => category.models.length > 0);
  }, [hasSearchQuery, modelCategories, normalizedSearchQuery]);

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
      modelCategories.flatMap((category) =>
        category.models.map((model) => ({
          ...model,
          categoryName: category.name,
        })),
      ),
    [modelCategories],
  );

  const filteredModelsWithCategory = useMemo(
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
    let baseModels = hasSearchQuery
      ? filteredModelsWithCategory
      : allModelsWithCategory;

    // When searching, show results across ALL matching categories
    if (!hasSearchQuery && modelCategoryFilter !== ALL_CATEGORIES_FILTER) {
      // Otherwise, filter to the selected category
      baseModels = allModelsWithCategory.filter(
        (model) => model.categoryName === modelCategoryFilter,
      );
    }

    return dedupeModelsByPath(baseModels);
  }, [
    allModelsWithCategory,
    filteredModelsWithCategory,
    hasSearchQuery,
    modelCategoryFilter,
  ]);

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
      modelCategoryFilter !== ALL_CATEGORIES_FILTER &&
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
    if (shopifyTitle || shopifyHandle || searchQuery.trim()) return;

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
    searchQuery,
    shopifyTitle,
    shopifyHandle,
    setModelUrl,
    setCurrentCategory,
  ]);

  return {
    ALL_CATEGORIES_FILTER,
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
