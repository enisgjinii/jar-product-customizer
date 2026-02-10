import { NextRequest, NextResponse } from "next/server";

import {
  getCollections,
  getProductByHandle,
  getProducts,
  getShopInfo,
} from "@/lib/shopify-client";

/**
 * GET /api/shopify/products
 * Fetch products from PackTHC Shopify store
 *
 * Query params:
 *   ?handle=<product-handle>  - Get single product by handle
 *   ?cursor=<cursor>          - Pagination cursor
 *   ?limit=<number>           - Number of products (default 50)
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const handle = searchParams.get("handle");
    const cursor = searchParams.get("cursor") || undefined;
    const limit = parseInt(searchParams.get("limit") || "50", 10);

    // Single product by handle
    if (handle) {
      const product = await getProductByHandle(handle);
      if (!product) {
        return NextResponse.json(
          { error: `Product "${handle}" not found` },
          { status: 404 },
        );
      }
      return NextResponse.json({ product });
    }

    // Product listing
    const result = await getProducts(limit, cursor);
    return NextResponse.json({
      products: result.products,
      hasNextPage: result.hasNextPage,
      endCursor: result.endCursor,
    });
  } catch (error) {
    console.error("Shopify products API error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to fetch products from Shopify",
      },
      { status: 500 },
    );
  }
}
