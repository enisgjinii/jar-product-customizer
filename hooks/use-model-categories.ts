"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";

import { type ModelCategory, getModels } from "@/app/actions/models";

import {
  type GroupedCategories,
  groupCategories,
} from "@/lib/model-categories";

type ModelWithCategory = ModelCategory["models"][number] & {
  categoryName: string;
};

function getModelPathKey(path: string) {
  return path.toLowerCase();
}

function dedupeModelsByPath<T extends { path: string }>(models: T[]) {
  const seen = new Set<string>();
  const deduped: T[] = [];

  for (const model of models) {
    const key = getModelPathKey(model.path);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(model);
  }

  return deduped;
}

function indexModelsByPath<T extends { path: string }>(models: T[]) {
  const index = new Map<string, T>();
  for (const model of models) {
    index.set(getModelPathKey(model.path), model);
  }
  return index;
}

function indexModelPositionsByPath<T extends { path: string }>(models: T[]) {
  const index = new Map<string, number>();
  for (let position = 0; position < models.length; position += 1) {
    index.set(getModelPathKey(models[position].path), position);
  }
  return index;
}

function groupModelsByCategory(models: ModelWithCategory[]) {
  const grouped = new Map<string, ModelWithCategory[]>();
  for (const model of models) {
    const existing = grouped.get(model.categoryName);
    if (existing) {
      existing.push(model);
    } else {
      grouped.set(model.categoryName, [model]);
    }
  }
  return grouped;
}

interface UseModelCategoriesOptions {
  modelUrl: string;
  setModelUrl: (url: string) => void;
  setCurrentCategory: (cat: string) => void;
  shopifyTitle: string | null;
  shopifyHandle: string | null;
}

const ALL_CATEGORIES_FILTER = "__all__";

export function useModelCategories({
  modelUrl,
  setModelUrl,
  setCurrentCategory,
  shopifyTitle,
  shopifyHandle,
}: UseModelCategoriesOptions) {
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

  const allModelsWithCategory = useMemo<ModelWithCategory[]>(
    () =>
      modelCategories.flatMap((category) =>
        category.models.map((model) => ({
          ...model,
          categoryName: category.name,
        })),
      ),
    [modelCategories],
  );

  const allModelsByPath = useMemo(
    () => indexModelsByPath(allModelsWithCategory),
    [allModelsWithCategory],
  );

  const modelsByCategory = useMemo(
    () => groupModelsByCategory(allModelsWithCategory),
    [allModelsWithCategory],
  );

  const filteredModelsWithCategory = useMemo<ModelWithCategory[]>(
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
      baseModels = modelsByCategory.get(modelCategoryFilter) ?? [];
    }

    return dedupeModelsByPath(baseModels);
  }, [
    allModelsWithCategory,
    filteredModelsWithCategory,
    hasSearchQuery,
    modelCategoryFilter,
    modelsByCategory,
  ]);

  const displayModelsByPath = useMemo(
    () => indexModelsByPath(displayModels),
    [displayModels],
  );

  const displayModelIndexByPath = useMemo(
    () => indexModelPositionsByPath(displayModels),
    [displayModels],
  );

  const activeModelConfig = useMemo(
    () => allModelsByPath.get(getModelPathKey(modelUrl)) ?? null,
    [allModelsByPath, modelUrl],
  );

  const selectedDisplayModel = useMemo(
    () => displayModelsByPath.get(getModelPathKey(modelUrl)) ?? null,
    [displayModelsByPath, modelUrl],
  );

  const selectedDisplayModelIndex = useMemo(
    () => displayModelIndexByPath.get(getModelPathKey(modelUrl)) ?? -1,
    [displayModelIndexByPath, modelUrl],
  );

  const isCapDisabled = Boolean(activeModelConfig?.disableCap);
  const activePrintAreaMeshName = activeModelConfig?.printAreaMeshName;

  // Fetch models on mount
  const fetchModels = useCallback(() => {
    getModels().then(setModelCategories);
  }, []);

  // Auto-select default category filter (only when available filters change)
  useEffect(() => {
    if (availableCategoryFilters.length === 0) return;

    setModelCategoryFilter((prev) => {
      if (prev === ALL_CATEGORIES_FILTER) return prev;
      if (availableCategoryFilters.includes(prev)) return prev;

      return (
        availableCategoryFilters.find((c) => c.includes("13")) ||
        availableCategoryFilters[0]
      );
    });
  }, [availableCategoryFilters]);

  // Auto-select first model - skip for Shopify
  useEffect(() => {
    if (shopifyTitle || shopifyHandle || searchQuery.trim()) return;
    if (displayModels.length === 0) return;
    if (displayModelsByPath.has(getModelPathKey(modelUrl))) return;

    const firstModel = displayModels[0];
    setModelUrl(firstModel.path);
    setCurrentCategory(firstModel.categoryName);
  }, [
    displayModels,
    displayModelsByPath,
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
    searchQuery,
    setSearchQuery,
    modelCategoryFilter,
    setModelCategoryFilter,
    groupedCategories,
    allModelsWithCategory,
    allModelsByPath,
    modelsByCategory,
    displayModels,
    selectedDisplayModel,
    selectedDisplayModelIndex,
    activeModelConfig,
    isCapDisabled,
    activePrintAreaMeshName,
    fetchModels,
  };
}
