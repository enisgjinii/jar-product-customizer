/**
 * Model Category Organization System
 * Groups 47 raw categories into logical product line groups for the UI.
 * All 631 models remain accessible — this only controls display organization.
 */

export interface ProductLineGroup {
  id: string;
  label: string;
  icon: string; // emoji
  description: string;
  /** Raw category names (from models-data.json) that belong in this group */
  categories: string[];
}

/**
 * Maps raw folder-based category names → clean display names.
 * If a category isn't listed here it gets auto-cleaned (remove "GLB"/"glb", fix "sprial"→"Spiral", title case).
 */
export const CATEGORY_DISPLAY_NAMES: Record<string, string> = {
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

  // Legacy (DRAM)
  "6 DRAM GLB": "6 Dram",
  "13 DRAM GLB": "13 Dram",
  "19 DRAM GLB": "19 Dram",
  "30 DRAM GLB": "30 Dram",
  "60 DRAM GLB": "60 Dram",
  "90 DRAM GLB": "90 Dram",
  dram: "Dram (Assorted)",

  // Aviator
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

  // Unicorn
  "unicorn bottles glb": "Unicorn Bottles",
  "Unicorn Bottle Reducer glb": "Unicorn Bottle Reducers",

  // Spiral (folder name has "sprial" typo)
  "sprial bottles glb": "Spiral Bottles",
  "sprial cartridge containers glb": "Spiral Cartridge Containers",
  "sprial container glb": "Spiral Containers",
  "sprial thick wall containers glb": "Spiral Thick Wall Containers",
  "sprial tubes": "Spiral Tubes (Small)",
  "sprial tubes glb": "Spiral Tubes",
  "sprial xl containers glb": "Spiral XL Containers",

  // Specialty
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
 * Product line groups — logical families that bundle related categories.
 * The `categories` arrays reference raw folder names from models-data.json.
 */
export const PRODUCT_LINE_GROUPS: ProductLineGroup[] = [
  {
    id: "dram",
    label: "Dram Jars",
    icon: "🫙",
    description: "Classic dram containers in 6–90 dram sizes",
    categories: [
      "6-dram",
      "13-dram",
      "19-dram",
      "30-dram",
      "60-dram",
      "90-dram",
      // Legacy
      "6 DRAM GLB",
      "13 DRAM GLB",
      "19 DRAM GLB",
      "30 DRAM GLB",
      "60 DRAM GLB",
      "90 DRAM GLB",
      "dram",
    ],
  },
  {
    id: "aviator",
    label: "Aviator",
    icon: "✈️",
    description: "Aviator bottles, containers, cartridges & tubes",
    categories: [
      "Aviator Base Bottles glb",
      "Aviator Bottle glb",
      "Aviator Cartridge Containers glb",
      "Aviator Container",
      "Aviator Container 1OZ",
      "Aviator Container 2OZ",
      "Aviator Container 3OZ",
      "Aviator Container 4OZ",
      "Aviator Container 50Z",
      "Aviator Container 6OZ",
      "Aviator Container 8OZ",
      "Aviator shot bottles",
      "Aviator tubes",
      "Aviator Tubes glb",
      "Aviator xl container",
    ],
  },
  {
    id: "unicorn",
    label: "Unicorn",
    icon: "🦄",
    description: "Unicorn squeeze bottles & reducers",
    categories: ["unicorn bottles glb", "Unicorn Bottle Reducer glb"],
  },
  {
    id: "spiral",
    label: "Spiral",
    icon: "🌀",
    description: "Spiral bottles, containers & tubes",
    categories: [
      "sprial bottles glb",
      "sprial cartridge containers glb",
      "sprial container glb",
      "sprial thick wall containers glb",
      "sprial tubes",
      "sprial tubes glb",
      "sprial xl containers glb",
    ],
  },
  {
    id: "glass",
    label: "Glass",
    icon: "🔬",
    description: "Glass jars, tubes & pre-roll containers",
    categories: [
      "preroll-tubes",
      "grinders",
      "dome-jars",
      // Legacy
      "GLASS PREROLL TUBES GLB",
      "GRINDER GLASS JARS",
      "SCREW TOP GLASS JARS",
      "DOUBLE WALL DOME JARS",
    ],
  },
  {
    id: "plastic",
    label: "Plastic Jars & Bottles",
    icon: "🧴",
    description: "PET, wide-mouth, grip jars & CR bottles",
    categories: [
      "pet-jars",
      // Legacy
      "CLEAR PET ROUND WIDE-MOUTH PLASTIC JARS",
      "PLASTIC GRIP JAR",
      "PLASTIC PET JARS",
      "WIDE MOUTH PLASTIC JARS",
      "PUSH AND TURN REVERSE CAP CR BOTTLES",
    ],
  },
  {
    id: "tubes",
    label: "Tubes & Pre-Rolls",
    icon: "📦",
    description: "Pop-top, plastic & king-size tubes",
    categories: [
      "blunt-tubes",
      // Legacy
      "POP-TOP TUBES GLB",
      "PLASTIC PRE ROLL TUBES",
      "PRE-ROLL PET JAR GLB",
      "KING SIZE BLUNT GLB",
    ],
  },
  {
    id: "specialty",
    label: "Specialty",
    icon: "🎁",
    description: "Mylar bags, pouches, hard boxes & more",
    categories: [
      "mylar-bags",
      "acrylic-boxes",
      // Legacy
      "MYLAR BAGS",
      "HARD PLASTIC BOXES",
      "pouch container glb",
    ],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Auto-clean a raw category name for display (fallback when not in CATEGORY_DISPLAY_NAMES).
 */
export function cleanCategoryName(raw: string): string {
  if (CATEGORY_DISPLAY_NAMES[raw]) return CATEGORY_DISPLAY_NAMES[raw];

  return raw
    .replace(/\s*glb\s*/gi, " ")
    .replace(/\bsprial\b/gi, "Spiral")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()); // title case
}

/**
 * Return the group a raw category belongs to, or null if ungrouped.
 */
export function getGroupForCategory(
  rawCategoryName: string,
): ProductLineGroup | null {
  return (
    PRODUCT_LINE_GROUPS.find((g) => g.categories.includes(rawCategoryName)) ??
    null
  );
}

export interface GroupedCategories {
  group: ProductLineGroup;
  categories: { raw: string; display: string; modelCount: number }[];
  totalModels: number;
}

/**
 * Given the full model-category list (from getModels()), return it grouped
 * into product line groups for the UI. Categories not assigned to any group
 * are placed in an "Other" bucket.
 */
export function groupCategories(
  allCategories: { name: string; models: { name: string; path: string }[] }[],
): GroupedCategories[] {
  const grouped: GroupedCategories[] = [];
  const assignedRawNames = new Set<string>();

  for (const group of PRODUCT_LINE_GROUPS) {
    const matching = allCategories.filter((c) =>
      group.categories.includes(c.name),
    );
    if (matching.length === 0) continue;

    const cats = matching.map((c) => ({
      raw: c.name,
      display: cleanCategoryName(c.name),
      modelCount: c.models.length,
    }));

    grouped.push({
      group,
      categories: cats,
      totalModels: cats.reduce((s, c) => s + c.modelCount, 0),
    });

    matching.forEach((c) => assignedRawNames.add(c.name));
  }

  // "Other" bucket for anything not assigned
  const unassigned = allCategories.filter((c) => !assignedRawNames.has(c.name));
  if (unassigned.length > 0) {
    grouped.push({
      group: {
        id: "other",
        label: "Other",
        icon: "📋",
        description: "Additional product categories",
        categories: unassigned.map((c) => c.name),
      },
      categories: unassigned.map((c) => ({
        raw: c.name,
        display: cleanCategoryName(c.name),
        modelCount: c.models.length,
      })),
      totalModels: unassigned.reduce((s, c) => s + c.models.length, 0),
    });
  }

  return grouped;
}
