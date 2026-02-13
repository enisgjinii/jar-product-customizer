#!/usr/bin/env node

/**
 * sync-shopify-products.mjs
 *
 * Fetches all products from the Shopify store via the Admin API,
 * fuzzy-matches them against model categories from models-data.json,
 * and adds the "3d-customizable" tag to matching products.
 *
 * Usage:
 *   SHOPIFY_ADMIN_TOKEN=shpat_xxx node scripts/sync-shopify-products.mjs
 *
 * Environment variables:
 *   SHOPIFY_ADMIN_TOKEN  — Admin API access token (required)
 *   SHOPIFY_STORE        — Store domain (default: packthc.myshopify.com)
 *   DRY_RUN              — Set to "true" to preview without making changes
 *   TAG_NAME             — Tag to add (default: 3d-customizable)
 *
 * To get an Admin API token:
 *   1. Go to https://packthc.myshopify.com/admin/settings/apps/development
 *   2. Create an app → Configure Admin API scopes:
 *      - read_products, write_products
 *   3. Install the app → Copy the Admin API access token
 */

import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODELS_PATH = resolve(__dirname, "../lib/models-data.json");

/* ─── Config ─── */
const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN;
const STORE = process.env.SHOPIFY_STORE || "packthc.myshopify.com";
const DRY_RUN = process.env.DRY_RUN === "true";
const TAG_NAME = process.env.TAG_NAME || "3d-customizable";
const API_VERSION = "2025-01";

if (!ADMIN_TOKEN) {
  console.error("❌ SHOPIFY_ADMIN_TOKEN is required.");
  console.error(
    "   Get one at https://packthc.myshopify.com/admin/settings/apps/development"
  );
  console.error(
    "   Usage: SHOPIFY_ADMIN_TOKEN=shpat_xxx node scripts/sync-shopify-products.mjs"
  );
  process.exit(1);
}

/* ─── Load model categories ─── */
const modelsData = JSON.parse(readFileSync(MODELS_PATH, "utf-8"));
const categories = modelsData.map((c) => ({
  name: c.name,
  keywords: extractKeywords(c.name),
  modelCount: c.models.length,
}));

function extractKeywords(categoryName) {
  const cleaned = categoryName.replace(/\bglb\b/gi, "").trim();
  const keywords = [];

  const full = cleaned.toLowerCase().trim();
  if (full) keywords.push(full);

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
    for (let i = 0; i < words.length - 1; i++) {
      keywords.push(`${words[i]} ${words[i + 1]}`);
    }
  }

  return [...new Set(keywords)];
}

function findMatch(productTitle, productType, productHandle) {
  const query = [productTitle, productHandle.replace(/-/g, " "), productType]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  // Direct match
  for (const cat of categories) {
    const catName = cat.name.replace(/\bglb\b/gi, "").toLowerCase().trim();
    if (catName && query.includes(catName)) {
      return cat.name;
    }
  }

  // Keyword match
  for (const cat of categories) {
    for (const kw of cat.keywords) {
      if ((kw.includes(" ") || kw.length >= 5) && query.includes(kw)) {
        return cat.name;
      }
    }
  }

  // Word overlap match (70%+)
  for (const cat of categories) {
    const catWords = cat.name
      .replace(/\bglb\b/gi, "")
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (catWords.length === 0) continue;

    const matchCount = catWords.filter((w) => query.includes(w)).length;
    if (matchCount / catWords.length >= 0.7 && matchCount >= 2) {
      return cat.name;
    }
  }

  return null;
}

/* ─── Shopify Admin API helpers ─── */
async function shopifyGraphQL(query, variables = {}) {
  const url = `https://${STORE}/admin/api/${API_VERSION}/graphql.json`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": ADMIN_TOKEN,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Shopify API error ${res.status}: ${text}`);
  }

  const json = await res.json();
  if (json.errors) {
    throw new Error(
      `GraphQL errors: ${JSON.stringify(json.errors, null, 2)}`
    );
  }
  return json.data;
}

async function fetchAllProducts() {
  const products = [];
  let cursor = null;

  console.log("📦 Fetching products from Shopify...\n");

  while (true) {
    const afterClause = cursor ? `, after: "${cursor}"` : "";
    const data = await shopifyGraphQL(`
      {
        products(first: 50${afterClause}) {
          edges {
            node {
              id
              title
              handle
              productType
              tags
            }
            cursor
          }
          pageInfo {
            hasNextPage
          }
        }
      }
    `);

    for (const edge of data.products.edges) {
      products.push(edge.node);
      cursor = edge.cursor;
    }

    if (!data.products.pageInfo.hasNextPage) break;
  }

  return products;
}

async function addTagToProduct(productGid, currentTags) {
  const newTags = [...currentTags, TAG_NAME];

  await shopifyGraphQL(
    `
    mutation tagsAdd($id: ID!, $tags: [String!]!) {
      tagsAdd(id: $id, tags: $tags) {
        node { ... on Product { id title } }
        userErrors { field message }
      }
    }
  `,
    { id: productGid, tags: [TAG_NAME] }
  );
}

/* ─── Main ─── */
async function main() {
  console.log("═══════════════════════════════════════════════");
  console.log("  PackTHC — Product ↔ 3D Model Sync");
  console.log("═══════════════════════════════════════════════\n");
  console.log(`Store:      ${STORE}`);
  console.log(`Tag:        ${TAG_NAME}`);
  console.log(`Categories: ${categories.length}`);
  console.log(`Dry Run:    ${DRY_RUN ? "YES (no changes)" : "NO (will update)"}\n`);

  const products = await fetchAllProducts();
  console.log(`Found ${products.length} products.\n`);

  const matched = [];
  const unmatched = [];

  for (const product of products) {
    const category = findMatch(
      product.title,
      product.productType,
      product.handle
    );

    if (category) {
      const alreadyTagged = product.tags.some(
        (t) => t.toLowerCase() === TAG_NAME.toLowerCase()
      );
      matched.push({
        title: product.title,
        handle: product.handle,
        category,
        alreadyTagged,
        id: product.id,
        tags: product.tags,
      });
    } else {
      unmatched.push({ title: product.title, handle: product.handle });
    }
  }

  /* ─── Report ─── */
  console.log("─── MATCHED PRODUCTS ───");
  if (matched.length === 0) {
    console.log("  (none)\n");
  } else {
    for (const m of matched) {
      const status = m.alreadyTagged ? "✅ already tagged" : "🏷️  will tag";
      console.log(`  ${status}  ${m.title}`);
      console.log(`           → category: ${m.category}`);
    }
    console.log();
  }

  console.log("─── UNMATCHED PRODUCTS ───");
  if (unmatched.length === 0) {
    console.log("  (none)\n");
  } else {
    for (const u of unmatched) {
      console.log(`  ❌ ${u.title} (${u.handle})`);
    }
    console.log();
  }

  console.log(`Summary: ${matched.length} matched, ${unmatched.length} unmatched\n`);

  /* ─── Tag products ─── */
  const toTag = matched.filter((m) => !m.alreadyTagged);
  if (toTag.length === 0) {
    console.log("✨ All matched products already have the tag. Nothing to do.\n");
    return;
  }

  if (DRY_RUN) {
    console.log(
      `🔍 DRY RUN: Would tag ${toTag.length} products. Run without DRY_RUN=true to apply.\n`
    );
    return;
  }

  console.log(`🏷️  Tagging ${toTag.length} products with "${TAG_NAME}"...\n`);
  let success = 0;
  for (const product of toTag) {
    try {
      await addTagToProduct(product.id, product.tags);
      console.log(`  ✅ Tagged: ${product.title}`);
      success++;
    } catch (err) {
      console.error(`  ❌ Failed: ${product.title} — ${err.message}`);
    }
  }

  console.log(`\n✨ Done! Tagged ${success}/${toTag.length} products.\n`);
  console.log(
    'TIP: You can now change the detection mode to "tag" in Shopify Theme Settings\n' +
      '     to use these tags instead of auto-detect.\n'
  );
}

main().catch((err) => {
  console.error("\n❌ Fatal error:", err.message);
  process.exit(1);
});
