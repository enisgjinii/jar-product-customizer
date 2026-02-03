import { NextRequest, NextResponse } from "next/server";

// In-memory storage for preview images (in production, use a proper storage like S3, Cloudinary, etc.)
// For now, we'll use a simple Map with expiration
const previewStore = new Map<
  string,
  { image: string; timestamp: number; metadata?: Record<string, string> }
>();

// Clean up old previews every hour (keep for 24 hours)
const PREVIEW_EXPIRY = 24 * 60 * 60 * 1000; // 24 hours

function cleanupOldPreviews() {
  const now = Date.now();
  for (const [key, value] of previewStore.entries()) {
    if (now - value.timestamp > PREVIEW_EXPIRY) {
      previewStore.delete(key);
    }
  }
}

// POST - Save a preview image
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { image, metadata } = body;

    if (!image) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    // Generate a unique ID for this preview
    const previewId = `preview_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    // Store the preview
    previewStore.set(previewId, {
      image,
      timestamp: Date.now(),
      metadata,
    });

    // Cleanup old previews occasionally
    if (Math.random() < 0.1) {
      cleanupOldPreviews();
    }

    // Return the URL to access this preview
    const baseUrl =
      process.env.NEXT_PUBLIC_BASE_URL ||
      process.env.VERCEL_URL ||
      "https://dram-product-customizer.vercel.app";

    const previewUrl = `${baseUrl.startsWith("http") ? baseUrl : `https://${baseUrl}`}/api/preview?id=${previewId}`;

    return NextResponse.json({
      success: true,
      previewId,
      previewUrl,
    });
  } catch (error) {
    console.error("Error saving preview:", error);
    return NextResponse.json(
      { error: "Failed to save preview" },
      { status: 500 },
    );
  }
}

// GET - Retrieve a preview image
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const previewId = searchParams.get("id");

    if (!previewId) {
      return NextResponse.json(
        { error: "No preview ID provided" },
        { status: 400 },
      );
    }

    const preview = previewStore.get(previewId);

    if (!preview) {
      // Return a placeholder or 404
      return NextResponse.json({ error: "Preview not found" }, { status: 404 });
    }

    // If the image is base64, convert it to a proper image response
    if (preview.image.startsWith("data:image")) {
      const base64Data = preview.image.split(",")[1];
      const imageBuffer = Buffer.from(base64Data, "base64");

      // Convert Buffer to Uint8Array for NextResponse compatibility
      const uint8Array = new Uint8Array(imageBuffer);

      return new NextResponse(uint8Array, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    // Return as JSON if not base64
    return NextResponse.json(preview);
  } catch (error) {
    console.error("Error retrieving preview:", error);
    return NextResponse.json(
      { error: "Failed to retrieve preview" },
      { status: 500 },
    );
  }
}
