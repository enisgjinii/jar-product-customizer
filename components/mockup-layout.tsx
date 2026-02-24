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

  // Track viewport size so 3D viewer shift only happens on mobile
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Auto-open panel when step changes on mobile
  useEffect(() => {
    if (!leftPanel) return;
    setIsPanelOpen(Boolean(activeStep));
  }, [activeStep, leftPanel]);

  const handleStepChange = (id: string) => {
    onStepChange(id);
    if (!leftPanel) return;
    setIsPanelOpen(Boolean(id));
  };

  // Close panel on swipe down (mobile)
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
        background: "#f5f5f5",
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
          background: "#f5f5f5",
        };
    }
  };

  return (
    <div className="flex h-[100dvh] min-h-[100svh] w-screen overflow-hidden bg-[#f5f5f5]">
      {/* Desktop Sidebar */}
      {!hideChrome && (
        <SidebarNavigation
          activeStep={activeStep}
          onStepChange={onStepChange}
        />
      )}

      {/* Mobile Bottom Navigation - with panel toggle */}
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

      <div className="relative flex flex-1 flex-col">
        {/* Mobile Header - Logo centered */}
        {!hideChrome && (
          <motion.div
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 400, damping: 30 }
            }
            className="flex h-10 items-center justify-center border-b border-gray-100 bg-white/95 backdrop-blur-sm md:hidden"
          >
            <Image
              src={logoSrc ?? "/PackTHC Logo - DARK.png"}
              alt="PackTHC"
              width={24}
              height={24}
              className="h-5 w-auto object-contain"
            />
          </motion.div>
        )}
        <div className="relative flex flex-1 overflow-hidden">
          {/* Main 3D Viewer Area */}
          <motion.div
            animate={{
              y: isMobile && isPanelOpen ? "-9vh" : "0vh",
            }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 280, damping: 30 }
            }
            className="relative flex flex-1 items-center justify-center overflow-hidden will-change-transform"
            style={getBackgroundStyle()}
          >
            {children}
          </motion.div>

          {/* Desktop Floating Left Panel */}
          {leftPanel && !hideChrome && (
            <motion.div
              initial={{ x: -40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 28,
                delay: 0.1,
              }}
              className="pointer-events-none absolute top-20 left-[108px] z-20 hidden h-auto max-h-[calc(100vh-5rem)] w-[260px] max-w-[calc(100vw-7.5rem)] flex-col md:flex"
            >
              <div className="pointer-events-auto flex h-fit max-h-[calc(100vh-5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-[0_8px_18px_rgba(15,23,42,0.12)] backdrop-blur-sm">
                {/* Panel scrollable content */}
                <div className="flex-1 overflow-y-auto p-3 pt-3">
                  {leftPanel}
                </div>
              </div>
            </motion.div>
          )}

          {/* Mobile Sliding Panel */}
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
                    prefersReducedMotion ? { duration: 0 } : { duration: 0.16 }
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
                      : { type: "spring", stiffness: 350, damping: 32 }
                  }
                  className="fixed inset-x-0 bottom-0 z-50 md:hidden"
                  role="dialog"
                  aria-label={`${activeStep.replace("_", " ")} panel`}
                >
                  {/* Handle bar - swipe-to-dismiss only on the handle to avoid accidental closes while scrolling */}
                  <div
                    className="flex touch-pan-y items-center justify-center rounded-t-2xl bg-white pt-2.5 pb-1 shadow-[0_-8px_30px_rgba(0,0,0,0.08)]"
                    onTouchStart={handlePanelTouchStart}
                    onTouchEnd={handlePanelTouchEnd}
                  >
                    <div className="h-1.5 w-12 rounded-full bg-gray-300" />
                  </div>

                  <div
                    ref={mobilePanelScrollRef}
                    className="max-h-[min(64svh,560px)] overflow-y-auto overscroll-y-contain bg-white px-3 pb-4 sm:max-h-[68svh] sm:px-4"
                    style={{ paddingBottom: mobilePanelBottomPadding }}
                  >
                    {/* Header */}
                    <div className="sticky top-0 z-10 -mx-3 mb-2.5 flex items-center justify-between border-b border-gray-100 bg-white/95 px-3 py-2 backdrop-blur-sm sm:-mx-4 sm:px-4">
                      <motion.h3
                        key={activeStep}
                        initial={{ x: -10, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.18 }
                        }
                        className="truncate pr-2 text-sm font-semibold text-gray-900"
                      >
                        {activeStep.charAt(0).toUpperCase() +
                          activeStep.slice(1).replace("_", " ")}
                      </motion.h3>
                      <motion.button
                        type="button"
                        whileTap={
                          prefersReducedMotion
                            ? undefined
                            : { scale: 0.9, rotate: 60 }
                        }
                        onClick={() => setIsPanelOpen(false)}
                        className="rounded-full p-1.5 hover:bg-gray-100 active:bg-gray-200"
                      >
                        <X className="h-[18px] w-[18px] text-gray-500" />
                      </motion.button>
                    </div>

                    {/* Content */}
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { delay: 0.06, duration: 0.2 }
                      }
                    >
                      {leftPanel}
                    </motion.div>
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
