const fs = require("fs");
const path = require("path");

const MODELS_DIR = path.join(process.cwd(), "public/models");
const OUTPUT_FILE = path.join(process.cwd(), "lib/models-data.json");

async function generateModelsJson() {
  try {
    if (!fs.existsSync(MODELS_DIR)) {
      console.warn("Models directory not found:", MODELS_DIR);
      fs.writeFileSync(OUTPUT_FILE, JSON.stringify([]));
      return;
    }

    const entries = await fs.promises.readdir(MODELS_DIR, {
      withFileTypes: true,
    });
    const categories = [];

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
              path: `/models/${categoryName}/${file}`,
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
    categories.sort((a, b) => a.name.localeCompare(b.name));

    // Ensure lib directory exists
    const libDir = path.dirname(OUTPUT_FILE);
    if (!fs.existsSync(libDir)) {
      fs.mkdirSync(libDir, { recursive: true });
    }

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(categories, null, 2));
    console.log(`Successfully generated models manifest at ${OUTPUT_FILE}`);
    console.log(`Found ${categories.length} categories.`);
  } catch (error) {
    console.error("Error generating models JSON:", error);
    process.exit(1);
  }
}

generateModelsJson();
