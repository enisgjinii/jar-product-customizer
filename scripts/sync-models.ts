import fs from "fs";
import path from "path";

const MODELS_DATA_PATH = path.join(
  import.meta.dirname,
  "../lib/models-data.json",
);
const PUBLIC_DIR = path.join(import.meta.dirname, "../public");
const MODELS_BASE_DIR = path.join(PUBLIC_DIR, "models");

function toDisplayName(str: string): string {
  // Convert "aviator base bottles" -> "Aviator Base Bottles"
  return str
    .split("-")
    .join(" ")
    .split("_")
    .join(" ")
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

function getModelName(filename: string): string {
  // "13 DRAM AQUA BLUE.glb" -> "13 DRAM AQUA BLUE"
  return path.basename(filename, ".glb");
}

async function run() {
  console.log("Reading current models data...");
  const existingData = JSON.parse(fs.readFileSync(MODELS_DATA_PATH, "utf-8"));

  // Create a map for quick lookup
  const categoryMap = new Map<string, any>();
  for (const cat of existingData) {
    categoryMap.set(cat.name, cat);
    // ensure models array exists
    if (!cat.models) cat.models = [];
  }

  let addedFiles = 0;
  let addedCategories = 0;

  // Scan directories in public/models
  const categories = fs.readdirSync(MODELS_BASE_DIR, { withFileTypes: true });

  for (const dirent of categories) {
    if (!dirent.isDirectory()) continue;

    const categoryName = dirent.name;
    const categoryPath = path.join(MODELS_BASE_DIR, categoryName);

    // Get or create category
    let categoryObj = categoryMap.get(categoryName);
    if (!categoryObj) {
      categoryObj = {
        name: categoryName,
        displayName: toDisplayName(categoryName),
        models: [],
      };
      categoryMap.set(categoryName, categoryObj);
      existingData.push(categoryObj);
      addedCategories++;
      console.log(`+ Added new category: ${categoryName}`);
    }

    // Scan for .glb files
    const files = fs.readdirSync(categoryPath);
    for (const file of files) {
      if (file.toLowerCase().endsWith(".glb")) {
        const expectedPath = `/models/${categoryName}/${file}`;

        // Check if model already exists in this category
        const exists = categoryObj.models.some(
          (m: any) => m.path === expectedPath,
        );

        if (!exists) {
          categoryObj.models.push({
            name: getModelName(file),
            path: expectedPath,
          });
          addedFiles++;
          console.log(`  + Added missing model: ${file} to ${categoryName}`);
        }
      }
    }

    // Sort models alphabetically for cleanliness
    categoryObj.models.sort((a: any, b: any) => a.name.localeCompare(b.name));
  }

  // Sort categories alphabetically
  existingData.sort((a: any, b: any) =>
    a.displayName.localeCompare(b.displayName),
  );

  console.log(
    `\nSync complete! Added ${addedCategories} new categories and ${addedFiles} missing models.`,
  );
  fs.writeFileSync(MODELS_DATA_PATH, JSON.stringify(existingData, null, 2));
}

run().catch(console.error);
