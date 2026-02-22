"use client";

import { useCallback, useEffect, useRef } from "react";

export function useOwnedModelObjectUrls(modelUrl: string) {
  const ownedModelObjectUrlsRef = useRef<Set<string>>(new Set());
  const modelBlobCleanupTimeoutRef = useRef<number | null>(null);

  const revokeBlobUrl = useCallback((url: string | null) => {
    if (!url || !url.startsWith("blob:")) return;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, []);

  const releaseOwnedModelObjectUrls = useCallback(
    (activeUrl?: string | null) => {
      for (const url of ownedModelObjectUrlsRef.current) {
        if (activeUrl && url === activeUrl) continue;
        revokeBlobUrl(url);
        ownedModelObjectUrlsRef.current.delete(url);
      }
    },
    [revokeBlobUrl],
  );

  const trackOwnedModelObjectUrl = useCallback((url: string | null) => {
    if (!url || !url.startsWith("blob:")) return;
    ownedModelObjectUrlsRef.current.add(url);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (modelBlobCleanupTimeoutRef.current !== null) {
      window.clearTimeout(modelBlobCleanupTimeoutRef.current);
      modelBlobCleanupTimeoutRef.current = null;
    }

    // Delay cleanup so transient model URL resets (retry flow) don't revoke
    // the same blob URL before it's re-applied.
    modelBlobCleanupTimeoutRef.current = window.setTimeout(() => {
      releaseOwnedModelObjectUrls(modelUrl);
      modelBlobCleanupTimeoutRef.current = null;
    }, 1500);

    return () => {
      if (modelBlobCleanupTimeoutRef.current !== null) {
        window.clearTimeout(modelBlobCleanupTimeoutRef.current);
        modelBlobCleanupTimeoutRef.current = null;
      }
    };
  }, [modelUrl, releaseOwnedModelObjectUrls]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    return () => {
      if (modelBlobCleanupTimeoutRef.current !== null) {
        window.clearTimeout(modelBlobCleanupTimeoutRef.current);
        modelBlobCleanupTimeoutRef.current = null;
      }
      releaseOwnedModelObjectUrls(null);
    };
  }, [releaseOwnedModelObjectUrls]);

  return {
    revokeBlobUrl,
    trackOwnedModelObjectUrl,
  };
}
