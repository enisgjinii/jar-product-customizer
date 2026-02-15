"use client";

import { memo, useEffect } from "react";

import { useBounds } from "@react-three/drei";
import { useThree } from "@react-three/fiber";

import { cachedDeviceProfile } from "@/lib/device-profile";

export const CameraController = memo(function CameraController({
  modelUrl,
}: {
  modelUrl: string;
}) {
  const { camera, controls } = useThree();

  useEffect(() => {
    const distance = 5;
    camera.position.set(distance * 0.6, distance * 0.4, distance);
    camera.lookAt(0, 0, 0);

    if (controls && "target" in controls) {
      (controls as any).target.set(0, 0, 0);
      (controls as any).update();
    }

    camera.updateProjectionMatrix();
  }, [camera, controls, modelUrl]);

  return null;
});

export const AutoResize = memo(function AutoResize({ dpr }: { dpr?: number }) {
  const { gl, camera } = useThree();

  useEffect(() => {
    const canvas = gl.domElement as HTMLCanvasElement;
    if (!canvas) return;

    const wrapper = canvas.parentElement as HTMLElement | null;
    const container =
      (wrapper?.parentElement as HTMLElement | null) || wrapper || canvas;
    if (!container) return;

    if (wrapper) {
      wrapper.style.width = "100%";
      wrapper.style.height = "100%";
      wrapper.style.display = "block";
    }

    const resize = (width: number, height: number) => {
      const w = Math.max(1, Math.floor(width));
      const h = Math.max(1, Math.floor(height));
      const maxDpr =
        cachedDeviceProfile.tier === "ultra-low"
          ? 1
          : cachedDeviceProfile.tier === "low"
            ? 1.5
            : 2;
      const effectiveDpr = Math.min(
        dpr ?? (window.devicePixelRatio || 1),
        maxDpr,
      );

      gl.setPixelRatio(effectiveDpr);
      gl.setSize(w, h, false);

      if (wrapper) {
        wrapper.style.width = `${w}px`;
        wrapper.style.height = `${h}px`;
      }

      if ((camera as any).isPerspectiveCamera) {
        (camera as any).aspect = w / h;
        (camera as any).updateProjectionMatrix();
      }
    };

    const observer = new ResizeObserver((entries: ResizeObserverEntry[]) => {
      const entry = entries[0];
      if (!entry) return;
      const cr = entry.contentRect;
      resize(cr.width, cr.height);
    });

    observer.observe(container);

    const handleWindow = () => {
      let rect = container.getBoundingClientRect();

      if (rect.height <= 2) {
        const reserved = 120;
        const fallbackHeight = Math.max(200, window.innerHeight - reserved);
        rect = {
          width: rect.width || Math.max(300, window.innerWidth - 48),
          height: fallbackHeight,
          x: rect.x,
          y: rect.y,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          left: rect.left,
          toJSON: rect.toJSON,
        } as DOMRect;
      }

      resize(rect.width, rect.height);
    };

    window.addEventListener("resize", handleWindow);
    document.addEventListener("visibilitychange", handleWindow);
    handleWindow();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleWindow);
      document.removeEventListener("visibilitychange", handleWindow);
    };
  }, [gl, camera, dpr]);

  return null;
});

export const FitOnMount = memo(function FitOnMount() {
  const bounds = useBounds();
  useEffect(() => {
    bounds.refresh().fit();
  }, [bounds]);
  return null;
});

export function AdaptiveZoomLimits() {
  const controls = useThree((state) => state.controls) as any;
  const bounds = useBounds();

  useEffect(() => {
    if (controls && bounds) {
      bounds.refresh().fit().clip();

      const box = bounds.getSize();
      const maxDim = Math.max(
        box.box.max.x - box.box.min.x,
        box.box.max.y - box.box.min.y,
        box.box.max.z - box.box.min.z,
      );

      if (maxDim < 0.01) return;

      const safeMaxDim = Math.max(maxDim, 1);
      controls.minDistance = safeMaxDim * 0.5;
      controls.maxDistance = safeMaxDim * 5;
      controls.update();
    }
  }, [bounds, controls]);

  return null;
}
