"use client";

import { memo, useEffect, useRef } from "react";

import { useThree } from "@react-three/fiber";
import * as THREE from "three";

import type { BackgroundSettings } from "@/components/mockup-layout";

export const ThemeBackground = memo(function ThemeBackground({
  backgroundSettings,
  isRecording,
}: {
  backgroundSettings: BackgroundSettings;
  isRecording: boolean;
}) {
  const { scene } = useThree();
  const backgroundTextureRef = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    let cancelled = false;

    const disposeBackgroundTexture = () => {
      const tex = backgroundTextureRef.current;
      if (!tex) return;
      backgroundTextureRef.current = null;
      tex.dispose();
    };

    disposeBackgroundTexture();

    if (backgroundSettings.type === "solid") {
      scene.background = new THREE.Color(backgroundSettings.value);
      return () => {
        cancelled = true;
        disposeBackgroundTexture();
      };
    }

    // Force background into scene only during recording
    if (isRecording) {
      if (backgroundSettings.type === "image") {
        const loader = new THREE.TextureLoader();
        loader.load(backgroundSettings.value, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          if (cancelled) {
            texture.dispose();
            return;
          }
          backgroundTextureRef.current = texture;
          scene.background = texture;
        });
      } else if (backgroundSettings.type === "gradient") {
        const canvas = document.createElement("canvas");
        canvas.width = 1024;
        canvas.height = 1024;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const gradient = ctx.createLinearGradient(0, 0, 0, 1024);
          const matches = backgroundSettings.value.match(/#[a-fA-F0-9]{3,6}/g);
          if (matches && matches.length >= 2) {
            gradient.addColorStop(0, matches[0]);
            gradient.addColorStop(1, matches[matches.length - 1]);
          } else {
            gradient.addColorStop(0, "#f9fafb");
            gradient.addColorStop(1, "#e5e7eb");
          }
          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, 1024, 1024);
          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          backgroundTextureRef.current = texture;
          scene.background = texture;
        }
      }
    } else {
      scene.background = null;
    }

    return () => {
      cancelled = true;
      disposeBackgroundTexture();
    };
  }, [scene, backgroundSettings, isRecording]);

  return null;
});
