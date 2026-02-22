"use server";

import fs from "node:fs";
import path from "node:path";

import { normalizeModelUrl } from "@/lib/constants";
import modelsData from "@/lib/models-data.json";

export type ModelCategory = {
  name: string;
  displayName: string;
  models: {
    name: string;
    path: string;
    printAreaMeshName?: string;
    defaultCapColor?: string;
    disableCap?: boolean;
  }[];
};

type ModelFileRecord = {
  urlPath: string;
  folderName: string;
  fileName: string;
  normalizedName: string;
};

type ModelIndex = {
  byUrlPath: Map<string, ModelFileRecord>;
  byFolder: Map<string, ModelFileRecord[]>;
  all: ModelFileRecord[];
};

let cachedNormalizedCatalog: ModelCategory[] | null = null;

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/\.glb$/i, "")
    .replace(/[()_]/g, " ")
    .replace(/-/g, " ")
    .replace(/\bglb\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeFolderKey(value: string) {
  return normalizeText(value).replace(/\s+/g, " ").trim();
}

function formatCategoryDisplayName(folderName: string) {
  const cleaned = folderName.replace(/\s*glb$/i, "").trim();
  return cleaned || "Uncategorized";
}

function formatModelName(fileName: string) {
  return fileName.replace(/\.glb$/i, "").trim();
}

function extractLegacyFileName(modelPath: string) {
  const parts = modelPath.split("/").filter(Boolean);
  return parts.at(-1) ?? modelPath;
}

function scoreCandidateName(targetFileName: string, candidateFileName: string) {
  const targetNorm = normalizeText(targetFileName);
  const candidateNorm = normalizeText(candidateFileName);
  let score = 0;

  const targetTokens = new Set(targetNorm.split(" ").filter(Boolean));
  const candidateTokens = new Set(candidateNorm.split(" ").filter(Boolean));
  for (const token of targetTokens) {
    if (candidateTokens.has(token)) score += 2;
  }

  const sizeMatches = targetNorm.match(/\d+(?:\.\d+)?\s*(?:oz|ml|mm|cc|dram)/g);
  if (sizeMatches) {
    for (const size of sizeMatches) {
      if (candidateNorm.includes(size)) score += 10;
    }
  }

  const phrases = [
    "with black lid",
    "with white lid",
    "with clear lid",
    "black with black",
    "white with white",
    "clear with black",
    "clear with white",
    "clear gold",
    "clear black",
    "black",
    "white",
    "clear",
  ];
  for (const phrase of phrases) {
    if (targetNorm.includes(phrase) && candidateNorm.includes(phrase)) {
      score += phrase.includes("with") ? 6 : 3;
    }
  }

  return score;
}

function walkModelFiles(
  dir: string,
  publicRoot: string,
  out: ModelFileRecord[],
) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkModelFiles(fullPath, publicRoot, out);
      continue;
    }
    if (!entry.isFile() || !/\.glb$/i.test(entry.name)) continue;

    const relative = path
      .relative(publicRoot, fullPath)
      .split(path.sep)
      .join("/");
    const parts = relative.split("/");
    const folderName = parts.length > 1 ? parts[parts.length - 2] : "";
    const urlPath = `/${relative}`;
    out.push({
      urlPath,
      folderName,
      fileName: entry.name,
      normalizedName: normalizeText(entry.name),
    });
  }
}

function buildModelIndex(): ModelIndex {
  const publicModelsRoot = path.join(process.cwd(), "public", "models");
  const all: ModelFileRecord[] = [];
  if (fs.existsSync(publicModelsRoot)) {
    walkModelFiles(publicModelsRoot, path.join(process.cwd(), "public"), all);
  }

  const byUrlPath = new Map<string, ModelFileRecord>();
  const byFolder = new Map<string, ModelFileRecord[]>();

  for (const record of all) {
    byUrlPath.set(record.urlPath.toLowerCase(), record);
    const key = normalizeFolderKey(record.folderName);
    const list = byFolder.get(key);
    if (list) list.push(record);
    else byFolder.set(key, [record]);
  }

  return { byUrlPath, byFolder, all };
}

function resolveModelPathAgainstIndex(
  rawPath: string,
  categoryName: string,
  index: ModelIndex,
) {
  const normalizedRaw = normalizeModelUrl(rawPath) ?? rawPath;
  const direct = index.byUrlPath.get(normalizedRaw.toLowerCase());
  if (direct) {
    return {
      resolvedPath: direct.urlPath,
      repaired: direct.urlPath !== rawPath,
    };
  }

  const fileName = extractLegacyFileName(rawPath);
  const legacyParts = rawPath.split("/").filter(Boolean);
  const legacyFolder =
    legacyParts.length > 1 ? legacyParts[legacyParts.length - 2] : "";
  const folderCandidates = [
    categoryName,
    categoryName.replace(/\s*glb$/i, "").trim(),
    legacyFolder,
    legacyFolder.replace(/\s*glb$/i, "").trim(),
  ]
    .filter(Boolean)
    .map(normalizeFolderKey);

  for (const folderKey of folderCandidates) {
    const folderModels = index.byFolder.get(folderKey);
    if (!folderModels?.length) continue;

    const exact = folderModels.find(
      (record) => record.fileName.toLowerCase() === fileName.toLowerCase(),
    );
    if (exact) {
      return { resolvedPath: exact.urlPath, repaired: true };
    }

    let best: ModelFileRecord | null = null;
    let bestScore = -1;
    for (const candidate of folderModels) {
      const score = scoreCandidateName(fileName, candidate.fileName);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (best && bestScore >= 12) {
      return { resolvedPath: best.urlPath, repaired: true };
    }
  }

  return { resolvedPath: null as string | null, repaired: false };
}

export async function getModels(): Promise<ModelCategory[]> {
  if (cachedNormalizedCatalog) return cachedNormalizedCatalog;

  const index = buildModelIndex();
  const canVerifyAgainstFilesystem = index.all.length > 0;
  let dropped = 0;
  let repaired = 0;
  let deduped = 0;
  let appendedUnlisted = 0;

  const normalizedCatalog = (modelsData as ModelCategory[])
    .map((category) => {
      const resolvedModels = category.models
        .map((model) => {
          if (!canVerifyAgainstFilesystem) {
            const normalizedPath = normalizeModelUrl(model.path) ?? model.path;
            if (normalizedPath !== model.path) repaired++;
            return {
              ...model,
              path: normalizedPath,
            };
          }

          const { resolvedPath, repaired: wasRepaired } =
            resolveModelPathAgainstIndex(model.path, category.name, index);
          if (!resolvedPath) {
            dropped++;
            return null;
          }
          if (wasRepaired) repaired++;
          return {
            ...model,
            path: resolvedPath,
          };
        })
        .filter(Boolean) as ModelCategory["models"];

      const modelsByPath = new Map<string, ModelCategory["models"][number]>();
      for (const model of resolvedModels) {
        const key = model.path.toLowerCase();
        const existing = modelsByPath.get(key);
        if (!existing) {
          modelsByPath.set(key, model);
          continue;
        }
        deduped++;
        modelsByPath.set(key, {
          ...existing,
          printAreaMeshName:
            existing.printAreaMeshName || model.printAreaMeshName,
          defaultCapColor: existing.defaultCapColor || model.defaultCapColor,
          disableCap: existing.disableCap ?? model.disableCap,
        });
      }
      const models = Array.from(modelsByPath.values());

      return {
        ...category,
        models,
      };
    })
    .filter((category) => category.models.length > 0);

  if (canVerifyAgainstFilesystem) {
    const knownModelPaths = new Set<string>();
    for (const category of normalizedCatalog) {
      for (const model of category.models) {
        knownModelPaths.add(model.path.toLowerCase());
      }
    }

    const categoriesByFolderKey = new Map<string, ModelCategory>();
    for (const category of normalizedCatalog) {
      categoriesByFolderKey.set(normalizeFolderKey(category.name), category);
      categoriesByFolderKey.set(
        normalizeFolderKey(category.displayName),
        category,
      );
    }

    for (const record of index.all) {
      const pathKey = record.urlPath.toLowerCase();
      if (knownModelPaths.has(pathKey)) continue;

      const fallbackCategoryName =
        record.folderName?.trim() || "Uncategorized Models";
      const folderKey = normalizeFolderKey(fallbackCategoryName);
      let category = categoriesByFolderKey.get(folderKey);

      if (!category) {
        category = {
          name: fallbackCategoryName,
          displayName: formatCategoryDisplayName(fallbackCategoryName),
          models: [],
        };
        normalizedCatalog.push(category);
        categoriesByFolderKey.set(folderKey, category);
        categoriesByFolderKey.set(
          normalizeFolderKey(category.displayName),
          category,
        );
      }

      category.models.push({
        name: formatModelName(record.fileName),
        path: record.urlPath,
      });
      knownModelPaths.add(pathKey);
      appendedUnlisted++;
    }

    for (const category of normalizedCatalog) {
      category.models.sort((a, b) => a.name.localeCompare(b.name));
    }
    normalizedCatalog.sort((a, b) =>
      (a.displayName || a.name).localeCompare(b.displayName || b.name),
    );
  }

  console.log("[models] Catalog normalized", {
    categories: normalizedCatalog.length,
    totalModels: normalizedCatalog.reduce((sum, c) => sum + c.models.length, 0),
    repaired,
    dropped,
    deduped,
    appendedUnlisted,
    filesystemVerified: canVerifyAgainstFilesystem,
  });

  cachedNormalizedCatalog = normalizedCatalog;
  return cachedNormalizedCatalog;
}
