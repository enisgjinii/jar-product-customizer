"use client";

import { useState } from "react";

import type { AnimationType } from "@/components/animation-controller";

import { VIDEO_PRESETS } from "@/lib/constants";
import { toast } from "@/lib/texture-utils";

export function useVideoExport(
  getMainViewerCanvas: () => HTMLCanvasElement | null,
) {
  const [activeAnimation, setActiveAnimation] = useState<AnimationType>("none");
  const [isRecording, setIsRecording] = useState(false);
  const [videoFormat, setVideoFormat] = useState<"webm" | "mp4" | "gif">(
    "webm",
  );
  const [videoPresetTab, setVideoPresetTab] = useState<"basic" | "advanced">(
    "basic",
  );

  const getPresetDuration = (id: string) => {
    const preset = VIDEO_PRESETS.find((p) => p.id === id);
    return (preset?.duration || 4) * 1000;
  };

  const handlePreviewVideo = (presetId: string) => {
    const preset = presetId as AnimationType;
    setActiveAnimation(preset);
    setIsRecording(true);

    const duration = getPresetDuration(presetId);

    setTimeout(() => {
      setActiveAnimation("none");
      setIsRecording(false);
    }, duration + 100);
  };

  const handleExportVideo = async (presetId: string) => {
    const preset = presetId as AnimationType;
    const canvas = getMainViewerCanvas();
    if (!canvas) {
      toast.error("Could not find canvas to record");
      return;
    }
    if (typeof canvas.captureStream !== "function") {
      toast.error("This browser does not support canvas recording.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      toast.error("This browser does not support video recording.");
      return;
    }

    const duration = getPresetDuration(presetId);

    let mimeType = "video/webm;codecs=vp9";
    let extension = "webm";

    if (videoFormat === "mp4") {
      if (MediaRecorder.isTypeSupported("video/mp4")) {
        mimeType = "video/mp4";
        extension = "mp4";
      } else {
        toast("MP4 not supported by this browser, falling back to WebM", {
          icon: "ℹ️",
        });
      }
    } else if (videoFormat === "gif") {
      toast("GIF export uses WebM capture — convert with an online tool", {
        icon: "ℹ️",
      });
    }

    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = "video/webm";
      extension = "webm";
    }

    setActiveAnimation(preset);
    setIsRecording(true);

    await new Promise<void>((resolve) => {
      let frames = 0;
      const tick = () => {
        frames++;
        if (frames >= 3) return resolve();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    toast.loading(
      `Recording ${VIDEO_PRESETS.find((p) => p.id === presetId)?.name || preset}…`,
      { id: "video-export" },
    );

    try {
      const stream = canvas.captureStream(60);
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `packthc-${preset}-${Date.now()}.${extension}`;
        a.click();
        URL.revokeObjectURL(url);

        setActiveAnimation("none");
        setIsRecording(false);
        toast.success("Video exported!", { id: "video-export" });
      };

      mediaRecorder.onerror = () => {
        setActiveAnimation("none");
        setIsRecording(false);
        toast.error("Recording failed.", { id: "video-export" });
      };

      mediaRecorder.start(100);

      setTimeout(() => {
        if (mediaRecorder.state === "recording") {
          mediaRecorder.stop();
        }
        stream.getTracks().forEach((t) => t.stop());
      }, duration + 200);
    } catch (err) {
      console.error("Video export failed:", err);
      toast.error("Video export failed. Browser may not support it.", {
        id: "video-export",
      });
      setActiveAnimation("none");
      setIsRecording(false);
    }
  };

  return {
    activeAnimation,
    setActiveAnimation,
    isRecording,
    setIsRecording,
    videoFormat,
    setVideoFormat,
    videoPresetTab,
    setVideoPresetTab,
    handlePreviewVideo,
    handleExportVideo,
  };
}
