"use client";

import { useEffect, useRef } from "react";

import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

export type AnimationType =
  | "rotation"
  | "rotation2"
  | "drop"
  | "scale"
  | "emphasis"
  | "entrance"
  | "float"
  | "shake"
  | "swing"
  | "heartbeat"
  | "wobble"
  | "none";

// Easing functions moved outside component for better performance (prevents recreation each frame)
const easeOutBounce = (x: number): number => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  else if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  else if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  else return n1 * (x -= 2.625 / d1) * x + 0.984375;
};

const easeOutElastic = (x: number): number => {
  const c4 = (2 * Math.PI) / 3;
  return x === 0
    ? 0
    : x === 1
      ? 1
      : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
};

const easeOutExpo = (x: number): number =>
  x === 1 ? 1 : 1 - Math.pow(2, -10 * x);

interface AnimationControllerProps {
  activeAnimation: AnimationType;
  modelGroup: React.RefObject<THREE.Group | null>;
  onAnimationComplete?: () => void;
  isPlaying: boolean;
}

export function AnimationController({
  activeAnimation,
  modelGroup,
  onAnimationComplete,
  isPlaying,
}: AnimationControllerProps) {
  const { invalidate } = useThree();
  const startTimeRef = useRef<number>(0);
  const initialStateRef = useRef<{
    position: THREE.Vector3;
    rotation: THREE.Euler;
    scale: THREE.Vector3;
  } | null>(null);
  const hasCompletedRef = useRef(false);

  const getDuration = (type: AnimationType) => {
    switch (type) {
      case "rotation":
      case "rotation2":
        return 4;
      case "drop":
      case "entrance":
        return 2;
      case "scale":
      case "float":
      case "heartbeat":
        return 1.5;
      case "emphasis":
      case "shake":
      case "wobble":
        return 1;
      case "swing":
        return 2;
      default:
        return 2;
    }
  };

  // Setup animation on start
  useEffect(() => {
    if (isPlaying && modelGroup.current && activeAnimation !== "none") {
      console.log("[Animation] Starting:", activeAnimation);
      startTimeRef.current = performance.now();
      hasCompletedRef.current = false;

      // Store initial transform
      initialStateRef.current = {
        position: modelGroup.current.position.clone(),
        rotation: modelGroup.current.rotation.clone(),
        scale: modelGroup.current.scale.clone(),
      };

      // Setup for specific animations
      if (activeAnimation === "drop") {
        modelGroup.current.position.y += 5;
      } else if (activeAnimation === "scale") {
        modelGroup.current.scale.set(0.01, 0.01, 0.01);
      } else if (activeAnimation === "entrance") {
        modelGroup.current.position.x -= 5;
      }
    }
  }, [isPlaying, activeAnimation, modelGroup]);

  // Reset on stop
  // Reset on stop with smooth transition check (instant reset for now as animations should loop)
  useEffect(() => {
    if (!isPlaying && initialStateRef.current && modelGroup.current) {
      // Restore initial state to prevent any drift
      const initial = initialStateRef.current;
      modelGroup.current.position.copy(initial.position);
      modelGroup.current.rotation.copy(initial.rotation);
      modelGroup.current.scale.copy(initial.scale);
      invalidate();

      initialStateRef.current = null;
    }
  }, [isPlaying, modelGroup, invalidate]);

  useFrame(() => {
    if (!isPlaying || !modelGroup.current || activeAnimation === "none") return;
    if (!initialStateRef.current) return;

    const elapsed = (performance.now() - startTimeRef.current) / 1000;
    const duration = getDuration(activeAnimation);
    const progress = Math.min(elapsed / duration, 1);

    const initial = initialStateRef.current;

    switch (activeAnimation) {
      case "rotation":
        modelGroup.current.rotation.y =
          initial.rotation.y + Math.PI * 2 * progress;
        break;

      case "rotation2":
        modelGroup.current.rotation.y =
          initial.rotation.y + Math.PI * 2 * progress;
        modelGroup.current.rotation.x =
          initial.rotation.x + Math.sin(progress * Math.PI * 2) * 0.3;
        break;

      case "drop":
        const dropY = 5 * (1 - easeOutBounce(progress));
        modelGroup.current.position.y = initial.position.y + dropY;
        break;

      case "scale":
        const scaleVal = easeOutElastic(progress);
        modelGroup.current.scale.set(
          initial.scale.x * scaleVal,
          initial.scale.y * scaleVal,
          initial.scale.z * scaleVal,
        );
        break;

      case "emphasis":
        const pulse = 1 + Math.sin(progress * Math.PI) * 0.15;
        modelGroup.current.scale.set(
          initial.scale.x * pulse,
          initial.scale.y * pulse,
          initial.scale.z * pulse,
        );
        break;

      case "entrance":
        const slideX = -5 * (1 - easeOutExpo(progress));
        modelGroup.current.position.x = initial.position.x + slideX + 5;
        break;

      case "float":
        // Gentle up and down
        modelGroup.current.position.y =
          initial.position.y + Math.sin(progress * Math.PI * 2) * 0.5;
        break;

      case "shake":
        // Rapid left-right
        const shake = Math.sin(progress * Math.PI * 16) * 0.1 * (1 - progress);
        modelGroup.current.position.x = initial.position.x + shake;
        break;

      case "swing":
        // Pendulum
        const swing = Math.sin(progress * Math.PI * 2) * 0.2;
        modelGroup.current.rotation.z = initial.rotation.z + swing;
        break;

      case "heartbeat":
        // Double pulse
        const hb =
          1 +
          (Math.sin(progress * Math.PI * 4 - Math.PI / 2) * 0.1 + 0.1) *
            (1 - progress);
        modelGroup.current.scale.set(
          initial.scale.x * hb,
          initial.scale.y * hb,
          initial.scale.z * hb,
        );
        break;

      case "wobble":
        // Complex rotation
        modelGroup.current.rotation.z =
          initial.rotation.z + Math.sin(progress * Math.PI * 4) * 0.1;
        modelGroup.current.rotation.x =
          initial.rotation.x + Math.cos(progress * Math.PI * 4) * 0.1;
        break;
    }

    // Note: invalidate() removed - animations use frameloop="always" which renders continuously

    if (progress >= 1 && !hasCompletedRef.current) {
      hasCompletedRef.current = true;
      console.log("[Animation] Complete:", activeAnimation);
      if (onAnimationComplete) onAnimationComplete();
    }
  });

  return null;
}
