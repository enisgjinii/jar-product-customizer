const fs = require("fs");
const path = require("path");

const MODELS_DIR = path.join(process.cwd(), "public/models");
const OUTPUT_FILE = path.join(process.cwd(), "lib/models-data.json");

/**
 * Display name overrides for raw folder names.
 * Keeps paths intact while giving the UI clean labels.
 */
const DISPLAY_NAME_MAP = {
  // New Categories
  "13-dram": "13 Dram",
  "19-dram": "19 Dram",
  "30-dram": "30 Dram",
  "60-dram": "60 Dram",
  "90-dram": "90 Dram",
  "6-dram": "6 Dram",
  "pet-jars": "PET Jars",
  "dome-jars": "Dome Jars",
  "preroll-tubes": "Pre-Roll Tubes",
  grinders: "Grinders",
  "acrylic-boxes": "Acrylic Boxes",
  "blunt-tubes": "Blunt Tubes",
  "mylar-bags": "Mylar Bags",

  // Legacy mappings (may be removed if unused)
  "6 DRAM GLB": "6 Dram",
  "13 DRAM GLB": "13 Dram",
  "19 DRAM GLB": "19 Dram",
  "30 DRAM GLB": "30 Dram",
  "60 DRAM GLB": "60 Dram",
  "90 DRAM GLB": "90 Dram",
  dram: "Dram (Assorted)",
  "Aviator Base Bottles glb": "Aviator Base Bottles",
  "Aviator Bottle glb": "Aviator Bottles",
  "Aviator Cartridge Containers glb": "Aviator Cartridge Containers",
  "Aviator Container": "Aviator Containers",
  "Aviator Container 1OZ": "Aviator Container 1oz",
  "Aviator Container 2OZ": "Aviator Container 2oz",
  "Aviator Container 3OZ": "Aviator Container 3oz",
  "Aviator Container 4OZ": "Aviator Container 4oz",
  "Aviator Container 50Z": "Aviator Container 5oz",
  "Aviator Container 6OZ": "Aviator Container 6oz",
  "Aviator Container 8OZ": "Aviator Container 8oz",
  "Aviator shot bottles": "Aviator Shot Bottles",
  "Aviator tubes": "Aviator Tubes (Small)",
  "Aviator Tubes glb": "Aviator Tubes",
  "Aviator xl container": "Aviator XL Containers",
  "unicorn bottles glb": "Unicorn Bottles",
  "Unicorn Bottle Reducer glb": "Unicorn Bottle Reducers",
  "sprial bottles glb": "Spiral Bottles",
  "sprial cartridge containers glb": "Spiral Cartridge Containers",
  "sprial container glb": "Spiral Containers",
  "sprial thick wall containers glb": "Spiral Thick Wall Containers",
  "sprial tubes": "Spiral Tubes (Small)",
  "sprial tubes glb": "Spiral Tubes",
  "sprial xl containers glb": "Spiral XL Containers",
  "CLEAR PET ROUND WIDE-MOUTH PLASTIC JARS": "Clear PET Wide-Mouth Jars",
  "DOUBLE WALL DOME JARS": "Double Wall Dome Jars",
  "GLASS PREROLL TUBES GLB": "Glass Pre-Roll Tubes",
  "GRINDER GLASS JARS": "Grinder Glass Jars",
  "HARD PLASTIC BOXES": "Hard Plastic Boxes",
  "KING SIZE BLUNT GLB": "King Size Blunt Tubes",
  "MYLAR BAGS": "Mylar Bags",
  "PLASTIC GRIP JAR": "Plastic Grip Jars",
  "PLASTIC PET JARS": "Plastic PET Jars",
  "PLASTIC PRE ROLL TUBES": "Plastic Pre-Roll Tubes",
  "POP-TOP TUBES GLB": "Pop-Top Tubes",
  "pouch container glb": "Pouch Containers",
  "PRE-ROLL PET JAR GLB": "Pre-Roll PET Jars",
  "PUSH AND TURN REVERSE CAP CR BOTTLES": "Push & Turn CR Bottles",
  "SCREW TOP GLASS JARS": "Screw Top Glass Jars",
  "WIDE MOUTH PLASTIC JARS": "Wide Mouth Plastic Jars",
};

/** Auto-clean display name when not in DISPLAY_NAME_MAP */
function autoCleanName(raw) {
  return raw
    .replace(/\s*glb\s*/gi, " ")
    .replace(/\bsprial\b/gi, "Spiral")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Recursively collect all .glb/.gltf files from a directory tree.
 * Returns paths relative to the given root.
 */
async function collectModelsRecursive(dirPath, rootDir) {
  const models = [];
  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      // Recurse into subdirectories (e.g. "POP-TOP TUBES GLB/78 MM/")
      const nested = await collectModelsRecursive(fullPath, rootDir);
      models.push(...nested);
    } else if (
      entry.name.toLowerCase().endsWith(".glb") ||
      entry.name.toLowerCase().endsWith(".gltf")
    ) {
      const relativePath = path.relative(rootDir, fullPath);
      models.push({
        name: entry.name.replace(/\.(glb|gltf)$/i, "").trim(),
        path: `/models/${relativePath}`,
      });
    }
  }

  return models;
}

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
        // Special handling for 'drams' container directory
        if (entry.name === "drams") {
          const dramsDir = path.join(MODELS_DIR, "drams");
          const dramEntries = await fs.promises.readdir(dramsDir, {
            withFileTypes: true,
          });

          for (const dramEntry of dramEntries) {
            if (dramEntry.isDirectory()) {
              const categoryName = dramEntry.name;
              const categoryPath = path.join(dramsDir, categoryName);

              try {
                const models = await collectModelsRecursive(
                  categoryPath,
                  MODELS_DIR,
                );

                // Fix paths to ensure they start with /models/
                // collectModelsRecursive returns relative to rootDir (MODELS_DIR)
                // so it should already be correct (e.g. "drams/13-dram/file.glb")
                // which maps to /models/drams/13-dram/file.glb

                if (models.length > 0) {
                  categories.push({
                    name: categoryName,
                    displayName:
                      DISPLAY_NAME_MAP[categoryName] ||
                      autoCleanName(categoryName),
                    models: models.sort((a, b) => a.name.localeCompare(b.name)),
                  });
                }
              } catch (err) {
                console.error(
                  `Error reading nested category ${categoryName}:`,
                  err,
                );
              }
            }
          }
          continue;
        }

        const categoryName = entry.name;
        const categoryPath = path.join(MODELS_DIR, categoryName);

        try {
          // Recursively collect all models (handles nested subdirectories)
          const models = await collectModelsRecursive(categoryPath, MODELS_DIR);

          if (models.length > 0) {
            categories.push({
              name: categoryName,
              displayName:
                DISPLAY_NAME_MAP[categoryName] || autoCleanName(categoryName),
              models: models.sort((a, b) => a.name.localeCompare(b.name)),
            });
          }
        } catch (err) {
          console.error(`Error reading category ${categoryName}:`, err);
        }
      }
    }

    // Sort categories by display name
    categories.sort((a, b) => a.displayName.localeCompare(b.displayName));

    // Ensure lib directory exists
    const libDir = path.dirname(OUTPUT_FILE);
    if (!fs.existsSync(libDir)) {
      fs.mkdirSync(libDir, { recursive: true });
    }

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(categories, null, 2));
    console.log(`Successfully generated models manifest at ${OUTPUT_FILE}`);
    console.log(
      `Found ${categories.length} categories with ${categories.reduce((sum, c) => sum + c.models.length, 0)} total models.`,
    );

    // Print summary by group
    console.log("\nOrganized by product line:");
    const groups = {
      "Dram Jars": (n) => n.includes("DRAM") || n === "dram",
      Aviator: (n) => n.toLowerCase().includes("aviator"),
      Unicorn: (n) => n.toLowerCase().includes("unicorn"),
      Spiral: (n) => n.toLowerCase().includes("sprial"),
      "Glass Jars/Tubes": (n) =>
        n.includes("GLASS") || n.includes("DOME") || n.includes("SCREW TOP"),
      "Plastic Jars/Bottles": (n) =>
        n.includes("PLASTIC") ||
        n.includes("PET") ||
        n.includes("WIDE MOUTH") ||
        n.includes("PUSH"),
      "Tubes & Pre-Rolls": (n) =>
        n.includes("TUBE") ||
        n.includes("PRE-ROLL") ||
        n.includes("BLUNT") ||
        n.includes("POP-TOP"),
      Specialty: (n) =>
        n.includes("MYLAR") ||
        n.includes("HARD PLASTIC") ||
        n.includes("pouch"),
    };
    for (const [group, test] of Object.entries(groups)) {
      const cats = categories.filter((c) => test(c.name));
      const total = cats.reduce((s, c) => s + c.models.length, 0);
      console.log(`  ${group}: ${cats.length} categories, ${total} models`);
    }
  } catch (error) {
    console.error("Error generating models JSON:", error);
    process.exit(1);
  }
}

generateModelsJson();
