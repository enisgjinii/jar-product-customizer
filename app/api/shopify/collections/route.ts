import { NextRequest, NextResponse } from "next/server";

import { getCollectionByHandle, getCollections } from "@/lib/shopify-client";

/**
 * GET /api/shopify/collections
 * Fetch collections from PackTHC Shopify store
 *
 * Query params:
 *   ?handle=<collection-handle>  - Get single collection by handle
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const handle = searchParams.get("handle");

    if (handle) {
      const collection = await getCollectionByHandle(handle);
      if (!collection) {
        return NextResponse.json(
          { error: `Collection "${handle}" not found` },
          { status: 404 },
        );
      }
      return NextResponse.json({ collection });
    }

    const collections = await getCollections();
    return NextResponse.json({ collections });
  } catch (error) {
    console.error("Shopify collections API error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to fetch collections from Shopify",
      },
      { status: 500 },
    );
  }
}
