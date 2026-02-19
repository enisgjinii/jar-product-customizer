const fs = require("fs");
const path = require("path");

const MODELS_DIR = path.join(process.cwd(), "public/models");
const OUTPUT_FILE = path.join(process.cwd(), "lib/models-data.json");

/**
 * Display name overrides for raw folder names.
 * Keeps paths intact while giving the UI clean labels.
 */
const DISPLAY_NAME_MAP = {
  // Dram sizes
  "6-dram": "6 Dram",
  "13-dram": "13 Dram",
  "19-dram": "19 Dram",
  "30-dram": "30 Dram",
  "60-dram": "60 Dram",
  "90-dram": "90 Dram",
  "6 DRAM GLB": "6 Dram",
  "13 DRAM GLB": "13 Dram",
  "13 dram glb": "13 Dram",
  "19 DRAM GLB": "19 Dram",
  "30 DRAM GLB": "30 Dram",
  "60 DRAM GLB": "60 Dram",
  "90 DRAM GLB": "90 Dram",
  DRAM: "Dram (Assorted)",
  dram: "Dram (Assorted)",

  // Product categories
  "pet-jars": "PET Jars",
  "dome-jars": "Dome Jars",
  "preroll-tubes": "Pre-Roll Tubes",
  grinders: "Grinders",
  "acrylic-boxes": "Acrylic Boxes",
  "blunt-tubes": "Blunt Tubes",
  "mylar-bags": "Mylar Bags",

  // Chubby Gorilla / Aviator
  "Aviator Base Bottles glb": "Aviator Base Bottles",
  "Aviator Bottle glb": "Aviator Bottles",
  "Aviator Cartridge Containers glb": "Aviator Cartridge Containers",
  "Aviator Container glb": "Aviator Containers",
  "Aviator Container": "Aviator Containers",
  "Aviator shot bottles": "Aviator Shot Bottles",
  "Aviator tubes": "Aviator Tubes (Small)",
  "Aviator Tubes glb": "Aviator Tubes",
  "Aviator xl Container": "Aviator XL Containers",
  "Aviator xl container": "Aviator XL Containers",

  // Unicorn
  "unicorn bottles glb": "Unicorn Bottles",
  "Unicorn Bottle Reducer glb": "Unicorn Bottle Reducers",

  // Spiral
  "sprial bottles glb": "Spiral Bottles",
  "sprial cartridge containers glb": "Spiral Cartridge Containers",
  "sprial container glb": "Spiral Containers",
  "sprial thick wall containers glb": "Spiral Thick Wall Containers",
  "sprial tubes": "Spiral Tubes (Small)",
  "sprial tubes glb": "Spiral Tubes",
  "sprial xl containers glb": "Spiral XL Containers",

  // Jars & Bottles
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

/**
 * Folders that are just structural containers and should NOT become categories.
 * We skip them and look at their children instead.
 */
const STRUCTURAL_FOLDERS = new Set([
  "GLB",
  "glb",
  "DRAM",
  "dram",
  "modeled glbs",
  "chubby gorilla glb",
  "aviator glbs",
  "sprial glbs",
  "unicorn glb",
  "uv correction",
]);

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
 * Returns paths relative to MODELS_DIR.
 */
async function collectGlbFiles(dirPath) {
  const models = [];
  let entries;
  try {
    entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  } catch {
    return models;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = await collectGlbFiles(fullPath);
      models.push(...nested);
    } else if (/\.(glb|gltf)$/i.test(entry.name)) {
      const relativePath = path.relative(MODELS_DIR, fullPath);
      models.push({
        name: entry.name.replace(/\.(glb|gltf)$/i, "").trim(),
        path: `/models/${relativePath}`,
      });
    }
  }
  return models;
}

/**
 * Normalize a category key so that duplicates from different source trees merge.
 * E.g. "6 DRAM GLB" and "6-dram" both become "6-dram".
 */
function normalizeCategoryKey(folderName) {
  let key = folderName.toLowerCase().trim();
  // "6 DRAM GLB" → "6-dram"
  const dramMatch = key.match(/^(\d+)\s*dram/);
  if (dramMatch) return `${dramMatch[1]}-dram`;
  // strip trailing "glb"
  key = key.replace(/\s*glb$/i, "").trim();
  return key;
}

/**
 * Walk a directory tree. When we hit a "leaf" folder (one that contains .glb
 * files or only contains sub-folders named with sizes like "1OZ", "78 MM"),
 * treat it as a category. When we hit a "structural" folder, descend into it
 * and treat its children as potential categories.
 */
async function discoverCategories(dirPath) {
  const results = []; // { folderName, dirPath }
  let entries;
  try {
    entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  } catch {
    return results;
  }

  // Check if this directory directly contains .glb files
  const hasGlbFiles = entries.some(
    (e) => !e.isDirectory() && /\.(glb|gltf)$/i.test(e.name),
  );

  if (hasGlbFiles) {
    // This directory IS a leaf category
    results.push({ folderName: path.basename(dirPath), dirPath });
    return results;
  }

  // No direct GLB files — look at subdirectories
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const childPath = path.join(dirPath, entry.name);

    if (STRUCTURAL_FOLDERS.has(entry.name)) {
      // Structural folder — descend transparently
      const nested = await discoverCategories(childPath);
      results.push(...nested);
    } else {
      // This subfolder is potentially a category
      const models = await collectGlbFiles(childPath);
      if (models.length > 0) {
        results.push({ folderName: entry.name, dirPath: childPath });
      } else {
        // Could be another structural layer — try deeper
        const nested = await discoverCategories(childPath);
        results.push(...nested);
      }
    }
  }

  return results;
}

async function generateModelsJson() {
  try {
    if (!fs.existsSync(MODELS_DIR)) {
      console.warn("Models directory not found:", MODELS_DIR);
      fs.writeFileSync(OUTPUT_FILE, JSON.stringify([]));
      return;
    }

    // Map from normalized key → { displayName, models[] }
    const categoryMap = new Map();

    const addToCategory = (folderName, models) => {
      if (models.length === 0) return;
      const key = normalizeCategoryKey(folderName);
      const display = DISPLAY_NAME_MAP[folderName] || autoCleanName(folderName);

      if (categoryMap.has(key)) {
        const existing = categoryMap.get(key);
        // Merge models, avoiding duplicate names (keep the shorter path)
        const existingNames = new Map(
          existing.models.map((m) => [m.name.toLowerCase(), m]),
        );
        for (const model of models) {
          const lowerName = model.name.toLowerCase();
          if (existingNames.has(lowerName)) {
            // Keep the one with the shorter path
            const prev = existingNames.get(lowerName);
            if (model.path.length < prev.path.length) {
              const idx = existing.models.indexOf(prev);
              if (idx !== -1) existing.models[idx] = model;
              existingNames.set(lowerName, model);
            }
          } else {
            existing.models.push(model);
            existingNames.set(lowerName, model);
          }
        }
      } else {
        // Deduplicate within the initial batch too
        const seen = new Map();
        const deduped = [];
        for (const model of models) {
          const lowerName = model.name.toLowerCase();
          if (seen.has(lowerName)) {
            const prev = seen.get(lowerName);
            if (model.path.length < prev.path.length) {
              const idx = deduped.indexOf(prev);
              if (idx !== -1) deduped[idx] = model;
              seen.set(lowerName, model);
            }
          } else {
            deduped.push(model);
            seen.set(lowerName, model);
          }
        }
        categoryMap.set(key, {
          name: key,
          displayName: display,
          models: deduped,
        });
      }
    };

    // 1. Process "drams" container (organized subcategories)
    const dramsDir = path.join(MODELS_DIR, "drams");
    if (fs.existsSync(dramsDir)) {
      const dramEntries = await fs.promises.readdir(dramsDir, {
        withFileTypes: true,
      });
      for (const dramEntry of dramEntries) {
        if (!dramEntry.isDirectory()) continue;
        const models = await collectGlbFiles(
          path.join(dramsDir, dramEntry.name),
        );
        if (models.length > 0) {
          addToCategory(dramEntry.name, models);
        }
      }
    }

    // 2. Process simple top-level category folders (pet-jars, dome-jars, etc.)
    const topEntries = await fs.promises.readdir(MODELS_DIR, {
      withFileTypes: true,
    });
    const skipTopLevel = new Set([
      "drams",
      "Website 3D Models",
      "Website 3D Models (1)",
    ]);

    for (const entry of topEntries) {
      if (!entry.isDirectory()) continue;
      if (skipTopLevel.has(entry.name)) continue;
      const models = await collectGlbFiles(path.join(MODELS_DIR, entry.name));
      if (models.length > 0) {
        addToCategory(entry.name, models);
      }
    }

    // 3. Process "Website 3D Models" and "Website 3D Models (1)" — deep discovery
    for (const websiteDir of ["Website 3D Models", "Website 3D Models (1)"]) {
      const websitePath = path.join(MODELS_DIR, websiteDir);
      if (!fs.existsSync(websitePath)) continue;

      const discovered = await discoverCategories(websitePath);
      for (const { folderName, dirPath: catDir } of discovered) {
        const models = await collectGlbFiles(catDir);
        addToCategory(folderName, models);
      }
    }

    // Convert map to sorted array
    const categories = Array.from(categoryMap.values())
      .map((cat) => ({
        ...cat,
        models: cat.models.sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    // Ensure lib directory exists
    const libDir = path.dirname(OUTPUT_FILE);
    if (!fs.existsSync(libDir)) {
      fs.mkdirSync(libDir, { recursive: true });
    }

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(categories, null, 2));
    const totalModels = categories.reduce((sum, c) => sum + c.models.length, 0);
    console.log(`Successfully generated models manifest at ${OUTPUT_FILE}`);
    console.log(
      `Found ${categories.length} categories with ${totalModels} total models.`,
    );

    // Print summary
    console.log("\nCategories:");
    for (const cat of categories) {
      console.log(`  ${cat.displayName} (${cat.models.length} models)`);
    }
  } catch (error) {
    console.error("Error generating models JSON:", error);
    process.exit(1);
  }
}

generateModelsJson();
