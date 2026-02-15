"use client";

import { useCallback, useRef, useState } from "react";

import type {
  CameraPose,
  CameraViewAction,
  CameraViewPresetId,
} from "@/types/customizer";

export function useCameraViews() {
  const [isCameraDockOpen, setIsCameraDockOpen] = useState(false);
  const [cameraViewAction, setCameraViewAction] =
    useState<CameraViewAction | null>(null);
  const [activeCameraViewKey, setActiveCameraViewKey] =
    useState<string>("preset:front");
  const [savedCameraViews, setSavedCameraViews] = useState<
    Array<{ id: string; label: string; pose: CameraPose }>
  >([]);
  const latestCameraPoseRef = useRef<CameraPose | null>(null);

  const handleCameraPoseChange = useCallback((pose: CameraPose) => {
    latestCameraPoseRef.current = pose;
  }, []);

  const applyCameraPreset = useCallback((preset: CameraViewPresetId) => {
    setActiveCameraViewKey(`preset:${preset}`);
    setCameraViewAction({
      kind: "preset",
      preset,
      timestamp: Date.now(),
    });
  }, []);

  const applySavedCameraView = useCallback(
    (viewId: string) => {
      const entry = savedCameraViews.find((view) => view.id === viewId);
      if (!entry) return;
      setActiveCameraViewKey(`saved:${entry.id}`);
      setCameraViewAction({
        kind: "saved",
        pose: entry.pose,
        timestamp: Date.now(),
      });
    },
    [savedCameraViews],
  );

  const handleSaveCameraView = useCallback(() => {
    const pose = latestCameraPoseRef.current;
    if (!pose) return;

    const newView = {
      id: crypto.randomUUID(),
      label: "",
      pose: {
        position: [...pose.position] as [number, number, number],
        target: [...pose.target] as [number, number, number],
      },
    };

    setSavedCameraViews((prev) => {
      const nextNumber = prev.length + 1;
      const normalized = { ...newView, label: `Saved ${nextNumber}` };
      return [...prev.slice(-2), normalized];
    });
    setActiveCameraViewKey(`saved:${newView.id}`);
    setCameraViewAction({
      kind: "saved",
      pose: newView.pose,
      timestamp: Date.now(),
    });
  }, []);

  return {
    isCameraDockOpen,
    setIsCameraDockOpen,
    cameraViewAction,
    setCameraViewAction,
    activeCameraViewKey,
    setActiveCameraViewKey,
    savedCameraViews,
    handleCameraPoseChange,
    applyCameraPreset,
    applySavedCameraView,
    handleSaveCameraView,
  };
}
