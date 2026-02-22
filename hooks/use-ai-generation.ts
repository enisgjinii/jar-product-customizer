"use client";

import { useCallback, useEffect, useState } from "react";

import { toast } from "@/lib/texture-utils";

export interface SavedAiImage {
  id: string;
  prompt: string;
  imageData: string;
  createdAt: number;
  expiresAt: number;
}

interface UseAiGenerationOptions {
  addImageLayer: (url: string) => void;
  optimizeImageSource?: (
    source: string,
    options: { maxDimension: number; quality: number },
  ) => Promise<string>;
  maxLayerImageDimension?: number;
  maxSavedImages?: number;
  maxSavedImageDataUrlLength?: number;
  storageKey?: string;
}

export function useAiGeneration({
  addImageLayer,
  optimizeImageSource,
  maxLayerImageDimension = 2048,
  maxSavedImages = 20,
  maxSavedImageDataUrlLength = Number.POSITIVE_INFINITY,
  storageKey = "ai_generated_images",
}: UseAiGenerationOptions) {
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGeneratedImage, setAiGeneratedImage] = useState<string | null>(null);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [savedAiImages, setSavedAiImages] = useState<SavedAiImage[]>([]);

  const isValidStoredImage = useCallback(
    (img: SavedAiImage, now: number) =>
      img.expiresAt > now &&
      typeof img.imageData === "string" &&
      img.imageData.length > 0 &&
      img.imageData.length <= maxSavedImageDataUrlLength,
    [maxSavedImageDataUrlLength],
  );

  const loadSavedAiImages = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const images = JSON.parse(stored) as SavedAiImage[];
        const now = Date.now();
        const valid = images
          .filter((img) => isValidStoredImage(img, now))
          .slice(0, maxSavedImages);
        if (valid.length !== images.length) {
          localStorage.setItem(storageKey, JSON.stringify(valid));
        }
        setSavedAiImages(valid);
      }
    } catch {
      /* ignore */
    }
  }, [isValidStoredImage, maxSavedImages, storageKey]);

  useEffect(() => {
    loadSavedAiImages();
  }, [loadSavedAiImages]);

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;

    setIsAiGenerating(true);
    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt }),
      });

      const data = await res.json();

      if (data.success && data.imageData) {
        setAiGeneratedImage(data.imageData);
        toast.success("Image generated!");
      } else {
        toast.error(data.error || "Failed to generate image");
      }
    } catch (err) {
      console.error("[AI] Error:", err);
      toast.error("Failed to generate image");
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleApplyAiImage = async () => {
    if (!aiGeneratedImage) return;

    try {
      const normalized = optimizeImageSource
        ? await optimizeImageSource(aiGeneratedImage, {
            maxDimension: maxLayerImageDimension,
            quality: 0.9,
          })
        : aiGeneratedImage;
      addImageLayer(normalized);
      toast.success("AI image applied to design!");
    } catch (error) {
      console.error("[AI] Failed to apply generated image:", error);
      toast.error("Could not apply generated image.");
    }
  };

  const handleSaveAiImage = async () => {
    if (!aiGeneratedImage) return;

    let optimizedImageData = aiGeneratedImage;
    if (optimizeImageSource) {
      try {
        optimizedImageData = await optimizeImageSource(aiGeneratedImage, {
          maxDimension: maxLayerImageDimension,
          quality: 0.86,
        });
      } catch (error) {
        console.warn(
          "[AI] Saving original image because optimization failed:",
          error,
        );
      }
    }

    if (optimizedImageData.length > maxSavedImageDataUrlLength) {
      toast.error(
        "Image is too large to save. Try generating a simpler design.",
      );
      return;
    }

    const now = Date.now();
    const newImage: SavedAiImage = {
      id: `ai-${now}-${Math.random().toString(36).slice(2, 9)}`,
      prompt: aiPrompt,
      imageData: optimizedImageData,
      createdAt: now,
      expiresAt: now + 3 * 24 * 60 * 60 * 1000,
    };

    const updated = [newImage, ...savedAiImages]
      .filter((img) => isValidStoredImage(img, now))
      .slice(0, maxSavedImages);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setSavedAiImages(updated);
    toast.success("Image saved! Expires in 3 days.");
  };

  const handleDeleteSavedAiImage = (id: string) => {
    const filtered = savedAiImages.filter((img) => img.id !== id);
    localStorage.setItem(storageKey, JSON.stringify(filtered));
    setSavedAiImages(filtered);
    toast.success("Image deleted");
  };

  const handleDownloadAiImage = (imageData: string, prompt: string) => {
    const link = document.createElement("a");
    link.download = `ai-design-${prompt.slice(0, 20).replace(/\s+/g, "-")}-${Date.now()}.png`;
    link.href = imageData;
    link.click();
    toast.success("Image downloaded!");
  };

  return {
    aiPrompt,
    setAiPrompt,
    aiGeneratedImage,
    setAiGeneratedImage,
    isAiGenerating,
    savedAiImages,
    deleteConfirmId,
    setDeleteConfirmId,
    handleAiGenerate,
    handleApplyAiImage,
    handleSaveAiImage,
    handleDeleteSavedAiImage,
    handleDownloadAiImage,
    loadSavedAiImages,
  };
}
