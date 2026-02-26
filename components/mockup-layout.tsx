"use client";

import { useEffect, useRef, useState } from "react";

import Image from "next/image";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";

import { MobileBottomNav } from "./mobile-bottom-nav";
import { SidebarNavigation } from "./sidebar-navigation";

export type BackgroundSettings = {
  type: "solid" | "gradient" | "image";
  value: string;
};

interface MockupLayoutProps {
  activeStep: string;
  onStepChange: (id: string) => void;
  children: React.ReactNode;
  leftPanel?: React.ReactNode;
  backgroundSettings?: BackgroundSettings;
  logoSrc?: string;
  hideChrome?: boolean;
  showCart?: boolean;
  onAddToCart?: () => void;
  isAddingToCart?: boolean;
  cartPrice?: string | null;
}

export function MockupLayout({
  activeStep,
  onStepChange,
  children,
  leftPanel,
  backgroundSettings,
  logoSrc,
  hideChrome,
  showCart,
  onAddToCart,
  isAddingToCart,
  cartPrice,
}: MockupLayoutProps) {
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const mobilePanelScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (!leftPanel) return;
    setIsPanelOpen(Boolean(activeStep));
  }, [activeStep, leftPanel]);

  const handleStepChange = (id: string) => {
    onStepChange(id);
    if (!leftPanel) return;
    setIsPanelOpen(Boolean(id));
  };

  // Swipe-to-dismiss (mobile)
  const panelTouchStartRef = useRef<number | null>(null);
  const handlePanelTouchStart = (e: React.TouchEvent) => {
    panelTouchStartRef.current = e.touches[0]?.clientY ?? null;
  };
  const handlePanelTouchEnd = (e: React.TouchEvent) => {
    const scrollTop = mobilePanelScrollRef.current?.scrollTop ?? 0;
    const startY = panelTouchStartRef.current;
    const endY = e.changedTouches[0]?.clientY;
    if (
      scrollTop <= 4 &&
      startY !== null &&
      endY !== undefined &&
      endY - startY > 52
    ) {
      setIsPanelOpen(false);
    }
    panelTouchStartRef.current = null;
  };

  const mobilePanelBottomPadding =
    "calc(env(safe-area-inset-bottom, 0px) + 5.25rem)";

  const getBackgroundStyle = () => {
    if (!backgroundSettings)
      return {
        background: "linear-gradient(180deg, #f8f9fb 0%, #eef0f4 100%)",
      };

    switch (backgroundSettings.type) {
      case "solid":
        return { backgroundColor: backgroundSettings.value };
      case "gradient":
        return { background: backgroundSettings.value };
      case "image":
        return {
          backgroundImage: `url(${backgroundSettings.value})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        };
      default:
        return {
          background: "linear-gradient(180deg, #f8f9fb 0%, #eef0f4 100%)",
        };
    }
  };

  return (
    <div className="flex h-[100dvh] min-h-[100svh] w-screen overflow-hidden bg-neutral-100">
      {/* Desktop sidebar rail — docked left */}
      {!hideChrome && (
        <SidebarNavigation
          activeStep={activeStep}
          onStepChange={onStepChange}
        />
      )}

      {/* Mobile bottom nav */}
      {!hideChrome && (
        <MobileBottomNav
          activeStep={activeStep}
          onStepChange={handleStepChange}
          showCart={showCart}
          onAddToCart={onAddToCart}
          isAddingToCart={isAddingToCart}
          cartPrice={cartPrice}
        />
      )}

      {/* Main content */}
      <div className="relative flex flex-1 flex-col">
        {/* Mobile header */}
        {!hideChrome && (
          <div className="flex h-11 items-center justify-center border-b border-neutral-200/60 bg-white md:hidden">
            <Image
              src={logoSrc ?? "/PackTHC Logo - DARK.png"}
              alt="PackTHC"
              width={24}
              height={24}
              className="h-5 w-auto object-contain"
            />
          </div>
        )}

        <div className="relative flex flex-1 overflow-hidden">
          {/* 3D Viewer canvas */}
          <motion.div
            animate={{
              y: isMobile && isPanelOpen ? "-8vh" : "0vh",
            }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 300, damping: 32 }
            }
            className="relative flex flex-1 items-center justify-center overflow-hidden"
            style={getBackgroundStyle()}
          >
            {children}
          </motion.div>

          {/* Desktop floating left panel */}
          {leftPanel && !hideChrome && (
            <motion.div
              initial={{ x: -30, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{
                type: "spring",
                stiffness: 340,
                damping: 30,
                delay: 0.06,
              }}
              className="pointer-events-none absolute top-20 left-[108px] z-20 hidden h-auto max-h-[calc(100vh-5rem)] w-[272px] flex-col md:flex"
            >
              <div className="pointer-events-auto flex h-fit max-h-[calc(100vh-5rem)] flex-col overflow-hidden rounded-2xl border border-neutral-200/70 bg-white/[0.97] shadow-[0_8px_30px_rgba(0,0,0,0.08)] backdrop-blur-xl">
                <div className="flex-1 overflow-y-auto p-3">{leftPanel}</div>
              </div>
            </motion.div>
          )}

          {/* Mobile sliding panel */}
          <AnimatePresence>
            {leftPanel && !hideChrome && isPanelOpen && (
              <>
                <motion.button
                  type="button"
                  aria-label="Close panel"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={
                    prefersReducedMotion ? { duration: 0 } : { duration: 0.15 }
                  }
                  onClick={() => setIsPanelOpen(false)}
                  className="fixed inset-0 z-40 bg-black/10 md:hidden"
                />
                <motion.div
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 360, damping: 34 }
                  }
                  className="fixed inset-x-0 bottom-0 z-50 md:hidden"
                  role="dialog"
                  aria-label={`${activeStep.replace("_", " ")} panel`}
                >
                  {/* Handle bar */}
                  <div
                    className="flex touch-pan-y items-center justify-center rounded-t-2xl bg-white pt-2.5 pb-1 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
                    onTouchStart={handlePanelTouchStart}
                    onTouchEnd={handlePanelTouchEnd}
                  >
                    <div className="h-1 w-10 rounded-full bg-neutral-300" />
                  </div>

                  <div
                    ref={mobilePanelScrollRef}
                    className="max-h-[min(64svh,560px)] overflow-y-auto overscroll-y-contain bg-white px-3 pb-4 sm:max-h-[68svh] sm:px-4"
                    style={{ paddingBottom: mobilePanelBottomPadding }}
                  >
                    {/* Header */}
                    <div className="sticky top-0 z-10 -mx-3 mb-2 flex items-center justify-between border-b border-neutral-100 bg-white/95 px-3 py-2 backdrop-blur-sm sm:-mx-4 sm:px-4">
                      <h3 className="truncate pr-2 text-sm font-semibold text-neutral-900">
                        {activeStep.charAt(0).toUpperCase() +
                          activeStep.slice(1).replace("_", " ")}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsPanelOpen(false)}
                        className="rounded-full p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {leftPanel}
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
