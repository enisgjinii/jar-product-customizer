"use client";

import { cn } from "@/lib/utils";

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
}

export function MockupLayout({
  activeStep,
  onStepChange,
  children,
  leftPanel,
  backgroundSettings,
}: MockupLayoutProps) {
  const getBackgroundStyle = () => {
    if (!backgroundSettings)
      return {
        background:
          "radial-gradient(circle at center, #ffffff 0%, #f9fafb 50%, #e5e7eb 100%)",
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
            "radial-gradient(circle at center, #ffffff 0%, #f9fafb 50%, #e5e7eb 100%)",
        };
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-50">
      <SidebarNavigation activeStep={activeStep} onStepChange={onStepChange} />

      <div className="relative flex flex-1 flex-col">
        <div className="relative flex flex-1 overflow-hidden">
          {/* Main 3D Viewer Area */}
          <div
            className="relative flex flex-1 items-center justify-center overflow-hidden transition-all duration-500 ease-in-out"
            style={getBackgroundStyle()}
          >
            {/* <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] opacity-40" /> */}
            {children}
          </div>

          {/* Floating Left Panel */}
          {leftPanel && (
            <div className="pointer-events-none absolute top-[5.5rem] left-[6rem] z-20 flex h-auto max-h-[calc(100vh-7rem)] w-72 flex-col">
              <div className="animate-in slide-in-from-left-2 fade-in-20 pointer-events-auto h-fit overflow-y-auto rounded-xl border border-black/5 bg-white/95 p-4 shadow-xl shadow-black/5 backdrop-blur-sm transition-all duration-300">
                {leftPanel}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
