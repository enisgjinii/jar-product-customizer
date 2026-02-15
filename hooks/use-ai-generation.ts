"use client";

import { useCallback, useEffect, useState } from "react";

import { toast } from "@/lib/texture-utils";

export function useAiGeneration(addImageLayer: (url: string) => void) {
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGeneratedImage, setAiGeneratedImage] = useState<string | null>(null);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [savedAiImages, setSavedAiImages] = useState<
    Array<{
      id: string;
      prompt: string;
      imageData: string;
      createdAt: number;
      expiresAt: number;
    }>
  >([]);

  const loadSavedAiImages = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = localStorage.getItem("ai_generated_images");
      if (stored) {
        const images = JSON.parse(stored);
        const now = Date.now();
        const valid = images.filter(
          (img: { expiresAt: number }) => img.expiresAt > now,
        );
        if (valid.length !== images.length) {
          localStorage.setItem("ai_generated_images", JSON.stringify(valid));
        }
        setSavedAiImages(valid);
      }
    } catch {
      /* ignore */
    }
  }, []);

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

  const handleApplyAiImage = () => {
    if (!aiGeneratedImage) return;
    addImageLayer(aiGeneratedImage);
    toast.success("AI image applied to design!");
  };

  const handleSaveAiImage = () => {
    if (!aiGeneratedImage) return;

    const now = Date.now();
    const newImage = {
      id: `ai-${now}-${Math.random().toString(36).slice(2, 9)}`,
      prompt: aiPrompt,
      imageData: aiGeneratedImage,
      createdAt: now,
      expiresAt: now + 3 * 24 * 60 * 60 * 1000,
    };

    const updated = [newImage, ...savedAiImages].slice(0, 20);
    localStorage.setItem("ai_generated_images", JSON.stringify(updated));
    setSavedAiImages(updated);
    toast.success("Image saved! Expires in 3 days.");
  };

  const handleDeleteSavedAiImage = (id: string) => {
    const filtered = savedAiImages.filter((img) => img.id !== id);
    localStorage.setItem("ai_generated_images", JSON.stringify(filtered));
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
  };
}
