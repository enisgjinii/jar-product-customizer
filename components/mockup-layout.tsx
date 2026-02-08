"use client";

import { useEffect, useState } from "react";

import Image from "next/image";

import { ChevronUp, X } from "lucide-react";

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
}

export function MockupLayout({
  activeStep,
  onStepChange,
  children,
  leftPanel,
  backgroundSettings,
  logoSrc,
}: MockupLayoutProps) {
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const hasLeftPanel = Boolean(leftPanel);

  // Auto-open panel when step changes on mobile
  useEffect(() => {
    if (leftPanel) {
      setIsPanelOpen(true);
    }
  }, [activeStep, leftPanel]);

  const handleStepChange = (id: string) => {
    onStepChange(id);
    // Open panel when changing steps on mobile
    if (leftPanel) {
      setIsPanelOpen(true);
    }
  };

  const getBackgroundStyle = () => {
    if (!backgroundSettings)
      return {
        background: "linear-gradient(to bottom, #f9fafb 0%, #e5e7eb 100%)",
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
          background: "linear-gradient(to bottom, #f9fafb 0%, #e5e7eb 100%)",
        };
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white">
      {/* Desktop Sidebar */}
      <SidebarNavigation
        activeStep={activeStep}
        onStepChange={onStepChange}
        logoSrc={logoSrc}
      />

      {/* Mobile Bottom Navigation - with panel toggle */}
      <MobileBottomNav
        activeStep={activeStep}
        onStepChange={handleStepChange}
      />

      <div className="relative flex flex-1 flex-col">
        {/* Mobile Header - Logo centered */}
        <div className="flex h-11 items-center justify-center border-b border-gray-100 bg-white md:hidden">
          <Image
            src={logoSrc ?? "/PackTHC Logo - DARK.png"}
            alt="PackTHC"
            width={24}
            height={24}
            className="h-5 w-auto object-contain"
          />
        </div>

        <div className="relative flex flex-1 overflow-hidden">
          {/* Main 3D Viewer Area */}
          <div
            className={`relative flex flex-1 items-center justify-center overflow-hidden transition-transform duration-500 ease-in-out will-change-transform md:translate-y-0 md:transform-none ${
              isPanelOpen ? "-translate-y-[20vh]" : ""
            } ${hasLeftPanel ? "md:pl-[18.5rem] lg:pl-[22rem]" : ""}`}
            style={getBackgroundStyle()}
          >
            {children}
          </div>

          {/* Desktop Floating Left Panel */}
          {leftPanel && (
            <div className="pointer-events-none absolute top-[5.75rem] left-[5.5rem] z-20 hidden h-auto max-h-[calc(100vh-6rem)] w-[18rem] max-w-[calc(100vw-7rem)] flex-col md:flex lg:left-24 lg:w-[20rem] xl:w-[22rem]">
              <div className="pointer-events-auto h-fit max-h-[calc(100vh-7rem)] overflow-y-auto rounded-xl border border-black/5 bg-white/95 p-3 shadow-xl shadow-black/5 backdrop-blur-sm lg:p-4">
                {leftPanel}
              </div>
            </div>
          )}

          {/* Mobile Sliding Panel */}
          {leftPanel && (
            <>
              {/* Panel */}
              <div
                className={`fixed inset-x-0 bottom-0 z-50 transform transition-transform duration-300 ease-out md:hidden ${
                  isPanelOpen ? "translate-y-0" : "translate-y-full"
                }`}
              >
                {/* Handle bar */}
                <div className="flex items-center justify-center rounded-t-2xl bg-white pt-1.5 pb-1">
                  <div className="h-1 w-9 rounded-full bg-gray-300" />
                </div>

                {/* Panel Content */}
                <div className="max-h-[50vh] overflow-y-auto bg-white px-3 pb-14 sm:max-h-[60vh] sm:pb-16">
                  {/* Header */}
                  <div className="sticky top-0 z-10 -mx-3 mb-3 flex items-center justify-between border-b border-gray-100 bg-white px-3 py-1.5">
                    <h3 className="text-xs font-semibold text-gray-900">
                      {activeStep.charAt(0).toUpperCase() +
                        activeStep.slice(1).replace("_", " ")}
                    </h3>
                    <button
                      onClick={() => setIsPanelOpen(false)}
                      className="rounded-full p-1 hover:bg-gray-100"
                    >
                      <X className="h-4 w-4 text-gray-500" />
                    </button>
                  </div>

                  {/* Content */}
                  {leftPanel}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
