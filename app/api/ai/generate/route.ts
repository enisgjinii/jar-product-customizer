import { NextRequest, NextResponse } from "next/server";

import { GoogleGenerativeAI } from "@google/generative-ai";

// Initialize Gemini client
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json();

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json(
        { error: "Prompt is required" },
        { status: 400 },
      );
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY not configured" },
        { status: 500 },
      );
    }

    // Use Gemini 2.0 Flash for image generation via Imagen
    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash-exp-image-generation",
    });

    // Enhanced prompt for product texture design
    const enhancedPrompt = `Create a seamless product label/texture design: ${prompt}. 
    The design should be suitable for wrapping around a cylindrical product like a jar or bottle.
    Make it professional, high-quality, and visually appealing. No text unless specifically requested.`;

    const result = await model.generateContent([
      {
        text: enhancedPrompt,
      },
    ]);

    const response = result.response;
    const candidates = response.candidates;

    if (!candidates || candidates.length === 0) {
      return NextResponse.json(
        { error: "No image generated" },
        { status: 500 },
      );
    }

    // Extract image data from response
    const parts = candidates[0].content?.parts || [];
    let imageData = null;

    for (const part of parts) {
      if (part.inlineData?.mimeType?.startsWith("image/")) {
        imageData = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageData) {
      // If no image in response, return text response for debugging
      const textPart = parts.find((p: { text?: string }) => p.text);
      return NextResponse.json(
        {
          error: "Image generation not available for this model",
          message: textPart?.text || "No response content",
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      imageData,
      prompt,
    });
  } catch (error: unknown) {
    console.error("[AI Generate] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to generate image", details: errorMessage },
      { status: 500 },
    );
  }
}
