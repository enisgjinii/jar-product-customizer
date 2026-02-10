"use client";

import { useEffect, useState } from "react";

import Image from "next/image";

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
}

export function MockupLayout({
  activeStep,
  onStepChange,
  children,
  leftPanel,
  backgroundSettings,
  logoSrc,
  hideChrome,
}: MockupLayoutProps) {
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const hasLeftPanel = Boolean(leftPanel);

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

  const getBackgroundStyle = () => {
    if (!backgroundSettings)
      return {
        background:
          "radial-gradient(ellipse at center, #ffffff 0%, #f8f9fa 40%, #f1f3f5 100%)",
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
          background:
            "radial-gradient(ellipse at center, #ffffff 0%, #f8f9fa 40%, #f1f3f5 100%)",
        };
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white">
      {/* Desktop Sidebar */}
      {!hideChrome && (
        <SidebarNavigation
          activeStep={activeStep}
          onStepChange={onStepChange}
          logoSrc={logoSrc}
        />
      )}

      {/* Mobile Bottom Navigation - with panel toggle */}
      {!hideChrome && (
        <MobileBottomNav
          activeStep={activeStep}
          onStepChange={handleStepChange}
        />
      )}

      <div className="relative flex flex-1 flex-col">
        {/* Mobile Header - Logo centered */}
        {!hideChrome && (
          <div className="flex h-11 items-center justify-center border-b border-gray-100 bg-white md:hidden">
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
          {/* Main 3D Viewer Area */}
          <div
            className={`relative flex flex-1 items-center justify-center overflow-hidden transition-transform duration-500 ease-in-out will-change-transform md:translate-y-0 md:transform-none ${
              isPanelOpen ? "-translate-y-[20vh]" : ""
            } ${hasLeftPanel ? "md:pl-[19rem] lg:pl-[22rem]" : ""}`}
            style={getBackgroundStyle()}
          >
            {children}
          </div>

          {/* Desktop Floating Left Panel */}
          {leftPanel && !hideChrome && (
            <div className="pointer-events-none absolute top-3 left-[72px] z-20 hidden h-auto max-h-[calc(100vh-1.5rem)] w-[17.5rem] max-w-[calc(100vw-7rem)] flex-col md:flex lg:w-[20rem] xl:w-[22rem]">
              <div className="pointer-events-auto flex h-fit max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_4px_24px_rgba(0,0,0,0.06)]">
                {/* Panel scrollable content */}
                <div className="flex-1 overflow-y-auto p-4">{leftPanel}</div>
              </div>
            </div>
          )}

          {/* Mobile Sliding Panel */}
          {leftPanel && !hideChrome && (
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
