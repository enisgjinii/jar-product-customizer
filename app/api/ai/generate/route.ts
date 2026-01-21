import { NextRequest, NextResponse } from "next/server";

import { GoogleGenAI } from "@google/genai";

// Initialize Gemini client with new SDK
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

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

    // Enhanced prompt for product texture design
    const enhancedPrompt = `Create a seamless product label/texture design: ${prompt}. 
    The design should be suitable for wrapping around a cylindrical product like a jar or bottle.
    Make it professional, high-quality, and visually appealing. No text unless specifically requested.`;

    // Use the new @google/genai SDK for image generation
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-exp-image-generation",
      contents: enhancedPrompt,
      config: {
        responseModalities: ["Text", "Image"],
      },
    });

    // Extract image data from response
    let imageData = null;

    if (response.candidates && response.candidates.length > 0) {
      const parts = response.candidates[0].content?.parts || [];

      for (const part of parts) {
        if (part.inlineData?.mimeType?.startsWith("image/")) {
          imageData = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }
    }

    if (!imageData) {
      // Check for text response (fallback)
      const textContent = response.text;
      return NextResponse.json(
        {
          error: "Image generation not available",
          message: textContent || "No image returned from model",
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
