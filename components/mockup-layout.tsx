"use client";

import { cn } from "@/lib/utils";

import { SidebarNavigation } from "./sidebar-navigation";

interface MockupLayoutProps {
  activeStep: string;
  onStepChange: (id: string) => void;
  children: React.ReactNode;
  leftPanel?: React.ReactNode;
}

export function MockupLayout({
  activeStep,
  onStepChange,
  children,
  leftPanel,
}: MockupLayoutProps) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-50">
      <SidebarNavigation activeStep={activeStep} onStepChange={onStepChange} />

      <div className="relative ml-20 flex flex-1 flex-col">
        <div className="relative flex flex-1 overflow-hidden">
          {/* Main 3D Viewer Area */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#E5E5E5]">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />
            {children}
          </div>

          {/* Floating Left Panel */}
          {leftPanel && (
            <div className="pointer-events-none absolute top-6 left-6 z-20 flex h-auto max-h-[calc(100vh-48px)] w-80 flex-col">
              <div className="animate-in slide-in-from-left-2 fade-in-20 pointer-events-auto h-fit overflow-y-auto rounded-2xl border border-white/20 bg-white/95 p-5 shadow-xl shadow-black/5 backdrop-blur-sm transition-all duration-300">
                {leftPanel}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
