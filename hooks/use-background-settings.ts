"use client";

import { useState } from "react";

import type { BackgroundSettings } from "@/components/mockup-layout";

import { toast } from "@/lib/texture-utils";

export function useBackgroundSettings() {
  const [backgroundSettings, setBackgroundSettings] =
    useState<BackgroundSettings>({
      type: "solid",
      value: "#ffffff",
    });

  const [bgAiPrompt, setBgAiPrompt] = useState("");
  const [isBgAiGenerating, setIsBgAiGenerating] = useState(false);

  const handleBgAiGenerate = async () => {
    if (!bgAiPrompt.trim()) return;
    setIsBgAiGenerating(true);
    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt:
            bgAiPrompt +
            " generic background texture wallpaper, high quality, seamless, soft lighting",
        }),
      });
      const data = await res.json();
      if (data.success && data.imageData) {
        setBackgroundSettings({ type: "image", value: data.imageData });
        toast.success("Background generated!");
      } else {
        toast.error("Failed to generate background");
      }
    } catch {
      toast.error("Error generating background");
    } finally {
      setIsBgAiGenerating(false);
    }
  };

  const handleBgImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : null;
      if (result) {
        setBackgroundSettings({ type: "image", value: result });
      }
    };
    reader.readAsDataURL(file);
  };

  return {
    backgroundSettings,
    setBackgroundSettings,
    bgAiPrompt,
    setBgAiPrompt,
    isBgAiGenerating,
    handleBgAiGenerate,
    handleBgImageUpload,
  };
}
