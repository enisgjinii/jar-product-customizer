/**
 * Smart matching of Shopify product titles/SKUs to 3D model files.
 *
 * The matcher works by:
 *  1. Extracting structured tokens from the Shopify product text
 *     (size, type, brand/line, color, cap-color).
 *  2. Scoring every model in models-data.json against those tokens.
 *  3. Returning the best match (or a fallback).
 */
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

export interface MatchResult {
  modelPath: string;
  modelName: string;
  categoryName: string;
  score: number;
  debug: {
    productText: string;
    extractedTokens: ExtractedTokens;
    topCandidates: { name: string; path: string; score: number }[];
  };
}

interface ExtractedTokens {
  sizeMM: string | null; // e.g. "118", "100", "120"
  sizeOZ: string | null; // e.g. "1", "2", "8"
  sizeML: string | null; // e.g. "100", "250"
  dramSize: string | null; // e.g. "30", "60"
  type: string | null; // e.g. "tube", "bottle", "container", "jar", "pouch"
  brand: string | null; // e.g. "aviator", "spiral", "unicorn", "chubby gorilla"
  color: string | null; // e.g. "black", "clear", "white", "matte black"
  capColor: string | null; // e.g. "black", "white"
  crType: boolean; // child-resistant
  keywords: string[]; // additional keywords: "xl", "thick", "shot", "base", "cartridge", "reducer", "bubble"
}

// ─── Token extraction ──────────────────────────────────────────────

function extractTokens(text: string): ExtractedTokens {
  const t = text.toLowerCase();

  // Size in mm
  const mmMatch = t.match(/(\d+)\s*mm/);
  const sizeMM = mmMatch ? mmMatch[1] : null;

  // Size in oz
  const ozMatch = t.match(/(\d+)\s*oz/);
  const sizeOZ = ozMatch ? ozMatch[1] : null;

  // Size in ml
  const mlMatch = t.match(/(\d+)\s*ml/);
  const sizeML = mlMatch ? mlMatch[1] : null;

  // DRAM size
  const dramMatch = t.match(/(\d+)\s*dram/);
  const dramSize = dramMatch ? dramMatch[1] : null;

  // Product type
  let type: string | null = null;
  if (/tube/i.test(t)) type = "tube";
  else if (/bottle/i.test(t)) type = "bottle";
  else if (/container/i.test(t)) type = "container";
  else if (/jar/i.test(t)) type = "jar";
  else if (/pouch/i.test(t)) type = "pouch";
  else if (/vial/i.test(t)) type = "vial";
  else if (/dram/i.test(t)) type = "dram";

  // Brand / line
  let brand: string | null = null;
  if (/aviator/i.test(t)) brand = "aviator";
  else if (/spir[ai]l/i.test(t)) brand = "spiral";
  else if (/unicorn/i.test(t)) brand = "unicorn";
  else if (/chubby\s*gorilla/i.test(t)) brand = "chubby gorilla";

  // Colors — try to detect body color + cap color
  const colorWords = [
    "matte black",
    "clear black",
    "clear gold",
    "aqua blue",
    "aqua",
    "black",
    "white",
    "clear",
    "green",
    "blue",
    "red",
    "gray",
    "grey",
    "golden",
    "gold",
    "pink",
    "purple",
    "smoke",
  ];

  // Try to get cap color from "with <color> cap" or "with <color> lid" or "with <color>"
  let capColor: string | null = null;
  const capMatch = t.match(/with\s+(black|white|clear)\s*(cap|lid)?/i);
  if (capMatch) {
    capColor = capMatch[1].toLowerCase();
  }

  // Body color — first color mention that isn't part of cap
  let color: string | null = null;
  for (const c of colorWords) {
    const idx = t.indexOf(c);
    if (idx !== -1) {
      // Make sure it's not the cap color portion
      const capIdx = t.indexOf("with");
      if (capIdx === -1 || idx < capIdx) {
        color = c;
        // Normalize
        if (color === "grey") color = "gray";
        if (color === "gold") color = "golden";
        if (color === "matte black") color = "black";
        break;
      }
    }
  }

  // If no body color found, also check after "with" if no cap was detected
  if (!color && !capColor) {
    for (const c of colorWords) {
      if (t.includes(c)) {
        color = c;
        if (color === "grey") color = "gray";
        if (color === "gold") color = "golden";
        if (color === "matte black") color = "black";
        break;
      }
    }
  }

  // CR (child resistant)
  const crType = /\bcr\b|child.?resist/i.test(t);

  // Extra keywords
  const keywords: string[] = [];
  if (/\bxl\b/i.test(t)) keywords.push("xl");
  if (/thick/i.test(t)) keywords.push("thick");
  if (/shot/i.test(t)) keywords.push("shot");
  if (/base/i.test(t)) keywords.push("base");
  if (/cartridge/i.test(t)) keywords.push("cartridge");
  if (/reducer/i.test(t)) keywords.push("reducer");
  if (/bubble/i.test(t)) keywords.push("bubble");
  if (/stubby/i.test(t)) keywords.push("stubby");
  if (/preroll|pre.?roll/i.test(t)) keywords.push("preroll");
  if (/glass/i.test(t)) keywords.push("glass");
  if (/pet\b/i.test(t)) keywords.push("pet");
  if (/dual/i.test(t)) keywords.push("dual");
  if (/mini/i.test(t)) keywords.push("mini");

  return {
    sizeMM,
    sizeOZ,
    sizeML,
    dramSize,
    type,
    brand,
    color,
    capColor,
    crType,
    keywords,
  };
}

// ─── Scoring ────────────────────────────────────────────────────────

function scoreModel(
  tokens: ExtractedTokens,
  modelName: string,
  categoryName: string,
): number {
  const mn = modelName.toLowerCase();
  const cn = categoryName.toLowerCase();
  let score = 0;

  // ── DRAM matching (highest priority for DRAM products) ───
  if (tokens.dramSize) {
    if (cn.includes(`${tokens.dramSize} dram`)) {
      score += 100; // category matches DRAM size
    }
    if (mn.includes(`${tokens.dramSize} dram`)) {
      score += 50;
    }
    // Color match within DRAM
    if (tokens.color && mn.includes(tokens.color)) {
      score += 30;
    }
    return score; // For DRAM products, don't mix with other scoring
  }

  // ── Type matching ────────────────────────────────────────
  if (tokens.type) {
    const typeMap: Record<string, string[]> = {
      tube: ["tube"],
      bottle: ["bottle"],
      container: ["container"],
      jar: ["dram", "container"], // jars map to DRAM or containers
      pouch: ["pouch"],
      vial: ["container", "tube"], // vials map to containers or tubes
    };
    const typeAliases = typeMap[tokens.type] || [tokens.type];
    for (const alias of typeAliases) {
      if (mn.includes(alias) || cn.includes(alias)) {
        score += 40;
        break;
      }
    }
  }

  // ── Brand matching ───────────────────────────────────────
  if (tokens.brand) {
    const brandMap: Record<string, string> = {
      aviator: "aviator",
      spiral: "sprial", // Note: typo in folder names
      unicorn: "unicorn",
      "chubby gorilla": "chubby gorilla",
    };
    const brandKey = brandMap[tokens.brand] || tokens.brand;
    if (mn.includes(brandKey) || cn.includes(brandKey)) {
      score += 50;
    }
  }

  // ── Size matching (mm) ───────────────────────────────────
  if (tokens.sizeMM) {
    const sz = tokens.sizeMM;
    if (mn.includes(`${sz}mm`)) {
      score += 35; // exact size match
    } else {
      // Check for close size (e.g. 118mm → 120mm or 115mm)
      const modelSizeMatch = mn.match(/(\d+)mm/);
      if (modelSizeMatch) {
        const modelSize = parseInt(modelSizeMatch[1]);
        const productSize = parseInt(sz);
        const diff = Math.abs(modelSize - productSize);
        if (diff <= 5) {
          score += 25; // close size
        } else if (diff <= 10) {
          score += 15; // nearby size
        }
      }
    }
  }

  // ── Size matching (oz) ───────────────────────────────────
  if (tokens.sizeOZ) {
    if (
      mn.includes(`${tokens.sizeOZ}oz`) ||
      cn.includes(`${tokens.sizeOZ}oz`)
    ) {
      score += 35;
    }
  }

  // ── Size matching (ml) ───────────────────────────────────
  if (tokens.sizeML) {
    if (mn.includes(`${tokens.sizeML}ml`)) {
      score += 35;
    }
  }

  // ── Color matching ───────────────────────────────────────
  if (tokens.color) {
    if (mn.includes(tokens.color)) {
      score += 20;
    }
  }

  // ── Cap color matching ───────────────────────────────────
  if (tokens.capColor) {
    // Model names use "with black" or "with white" patterns
    if (mn.includes(`with ${tokens.capColor}`)) {
      score += 15;
    }
  }

  // ── CR type matching ─────────────────────────────────────
  if (tokens.crType) {
    if (mn.includes(" cr ")) {
      score += 10;
    }
  } else {
    // Slight preference for non-CR if product doesn't mention CR
    if (!mn.includes(" cr ")) {
      score += 2;
    }
  }

  // ── Keyword matching ─────────────────────────────────────
  for (const kw of tokens.keywords) {
    if (kw === "preroll" || kw === "glass") {
      // These are Shopify product descriptors that don't appear in model names
      // but help narrow type — tube is the closest match for preroll tubes
      if (mn.includes("tube")) {
        score += 5;
      }
    } else {
      if (mn.includes(kw) || cn.includes(kw)) {
        score += 10;
      }
    }
  }

  return score;
}

// ─── Main matcher ───────────────────────────────────────────────────

const MIN_SCORE_THRESHOLD = 20;

export function matchShopifyProductToModel(
  productTitle: string | null,
  productHandle: string | null,
  productSku: string | null,
): MatchResult | null {
  const catalog = modelsData as ModelCategory[];
  const productText = (productTitle || productHandle || "").trim();

  if (!productText) return null;

  const tokens = extractTokens(productText);

  // Also extract from SKU for additional matching hints
  const skuTokens = productSku ? extractTokens(productSku) : null;

  // Score every model
  const scored: {
    name: string;
    path: string;
    category: string;
    score: number;
  }[] = [];

  for (const cat of catalog) {
    for (const model of cat.models) {
      let score = scoreModel(tokens, model.name, cat.name);

      // Bonus from SKU matching
      if (skuTokens) {
        const skuScore = scoreModel(skuTokens, model.name, cat.name);
        score += skuScore * 0.3; // SKU contributes 30% weight
      }

      scored.push({
        name: model.name,
        path: model.path,
        category: cat.name,
        score,
      });
    }
  }

  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);

  const topCandidates = scored.slice(0, 5).map((c) => ({
    name: c.name,
    path: normalizeModelUrl(c.path) || c.path,
    score: c.score,
  }));

  const best = scored[0];

  if (!best || best.score < MIN_SCORE_THRESHOLD) {
    // No good match — return null (caller can use default)
    return {
      modelPath: "/models/30 DRAM GLB/30 DRAM CLEAR.glb",
      modelName: "30 DRAM CLEAR (fallback)",
      categoryName: "30 DRAM GLB",
      score: 0,
      debug: {
        productText,
        extractedTokens: tokens,
        topCandidates,
      },
    };
  }

  return {
    modelPath: normalizeModelUrl(best.path) || best.path,
    modelName: best.name,
    categoryName: best.category,
    score: best.score,
    debug: {
      productText,
      extractedTokens: tokens,
      topCandidates,
    },
  };
}

/**
 * Get the category name (without "glb"/"GLB" suffix) for display.
 */
export function getCategoryDisplayName(categoryName: string): string {
  return categoryName
    .replace(/\s*glb\s*/gi, "")
    .replace(/\s*GLB\s*/gi, "")
    .trim();
}
