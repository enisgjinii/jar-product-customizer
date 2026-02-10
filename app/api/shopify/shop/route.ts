import { NextResponse } from "next/server";

import { getShopInfo } from "@/lib/shopify-client";

/**
 * GET /api/shopify/shop
 * Fetch shop info from PackTHC Shopify store
 */
export async function GET() {
  try {
    const shop = await getShopInfo();
    return NextResponse.json({ shop });
  } catch (error) {
    console.error("Shopify shop API error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to fetch shop info from Shopify",
      },
      { status: 500 },
    );
  }
}
