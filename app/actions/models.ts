"use server";

import fs from "fs";
import path from "path";

const MODELS_DIR = path.join(process.cwd(), "public/DRAM Download Dec 27 2025");

export type ModelCategory = {
  name: string;
  models: {
    name: string;
    path: string;
  }[];
};

export async function getModels(): Promise<ModelCategory[]> {
  try {
    const entries = await fs.promises.readdir(MODELS_DIR, {
      withFileTypes: true,
    });
    const categories: ModelCategory[] = [];

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const categoryName = entry.name;
        const categoryPath = path.join(MODELS_DIR, categoryName);

        try {
          const files = await fs.promises.readdir(categoryPath);
          const models = files
            .filter(
              (file) =>
                file.toLowerCase().endsWith(".glb") ||
                file.toLowerCase().endsWith(".gltf"),
            )
            .map((file) => ({
              name: file.replace(/\.(glb|gltf)$/i, ""),
              path: `/DRAM Download Dec 27 2025/${categoryName}/${file}`,
            }));

          if (models.length > 0) {
            categories.push({
              name: categoryName,
              models,
            });
          }
        } catch (err) {
          console.error(`Error reading category ${categoryName}:`, err);
        }
      }
    }

    // Sort categories by name
    return categories.sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    console.error("Error fetching models:", error);
    return [];
  }
}
