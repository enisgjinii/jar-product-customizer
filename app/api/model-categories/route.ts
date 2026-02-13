import { NextRequest, NextResponse } from "next/server";

import modelsData from "@/lib/models-data.json";

/**
 * GET /api/model-categories
 *
 * Returns the list of available 3D model categories with searchable keywords.
 * Used by the Shopify theme to auto-detect if a product has a matching 3D model.
 *
 * Query params:
 *   ?product=<title>   — check if a product title matches any category (returns matched category or null)
 *   (no params)        — returns all categories with keywords
 */

/** Strip common suffixes and noise words to extract meaningful keywords */
function extractKeywords(categoryName: string): string[] {
  const cleaned = categoryName
    .replace(/\bglb\b/gi, "")
    .replace(/\bGLB\b/g, "")
    .trim();

  const keywords: string[] = [];

  // Full cleaned name as a keyword
  const full = cleaned.toLowerCase().trim();
  if (full) keywords.push(full);

  // Individual meaningful words (skip very short/noise words)
  const noiseWords = new Set([
    "and",
    "with",
    "the",
    "a",
    "an",
    "in",
    "of",
    "for",
    "or",
    "to",
  ]);
  const words = cleaned
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !noiseWords.has(w));
  if (words.length >= 2) {
    // Two-word combinations
    for (let i = 0; i < words.length - 1; i++) {
      keywords.push(`${words[i]} ${words[i + 1]}`);
    }
  }

  return [...new Set(keywords)];
}

/** Check if a product title/handle matches any model category */
function findMatch(
  productQuery: string,
  categories: typeof modelsData,
): {
  matched: boolean;
  category: string | null;
  modelCount: number;
} {
  const query = productQuery.toLowerCase().trim();

  // Direct match first — check if query contains category name
  for (const cat of categories) {
    const catName = cat.name
      .replace(/\bglb\b/gi, "")
      .toLowerCase()
      .trim();
    if (catName && query.includes(catName)) {
      return {
        matched: true,
        category: cat.name,
        modelCount: cat.models.length,
      };
    }
  }

  // Keyword match — check two-word combos
  for (const cat of categories) {
    const keywords = extractKeywords(cat.name);
    for (const kw of keywords) {
      // Only match on multi-word keywords or significant single words (5+ chars)
      if ((kw.includes(" ") || kw.length >= 5) && query.includes(kw)) {
        return {
          matched: true,
          category: cat.name,
          modelCount: cat.models.length,
        };
      }
    }
  }

  // Reverse match — check if category name words appear in product name
  for (const cat of categories) {
    const catWords = cat.name
      .replace(/\bglb\b/gi, "")
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    if (catWords.length === 0) continue;

    const matchCount = catWords.filter((w) => query.includes(w)).length;
    const matchRatio = matchCount / catWords.length;

    // If 70%+ of category words appear in product name
    if (matchRatio >= 0.7 && matchCount >= 2) {
      return {
        matched: true,
        category: cat.name,
        modelCount: cat.models.length,
      };
    }
  }

  return { matched: false, category: null, modelCount: 0 };
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=3600, s-maxage=86400",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const productQuery = searchParams.get("product");

  // If ?product=xxx is provided, check for a match
  if (productQuery) {
    const result = findMatch(productQuery, modelsData);
    return NextResponse.json(result, { headers: corsHeaders });
  }

  // Otherwise return all categories with keywords
  const categories = modelsData.map((cat) => ({
    name: cat.name,
    keywords: extractKeywords(cat.name),
    modelCount: cat.models.length,
  }));

  return NextResponse.json(
    { categories, totalCategories: categories.length },
    { headers: corsHeaders },
  );
}
