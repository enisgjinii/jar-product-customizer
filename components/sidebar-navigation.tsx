"use client";

import Image from "next/image";

import {
  Bot,
  Box,
  Download,
  Layers,
  Palette,
  Sparkles,
  Upload,
  Wallpaper,
  Wand2,
} from "lucide-react";

interface SidebarItem {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}

const sidebarItems: SidebarItem[] = [
  { id: "upload", icon: Upload, label: "Upload" },
  { id: "color", icon: Palette, label: "Color" },
  { id: "material", icon: Layers, label: "Material" },
  { id: "finish", icon: Wand2, label: "Finish" },
  { id: "models", icon: Box, label: "Models" },
  { id: "background", icon: Wallpaper, label: "Background" },
  { id: "export", icon: Download, label: "Export" },
  { id: "ai_design", icon: Bot, label: "AI" },
];

interface SidebarNavigationProps {
  activeStep: string;
  onStepChange: (id: string) => void;
  logoSrc?: string;
}

export function SidebarNavigation({
  activeStep,
  onStepChange,
  logoSrc,
}: SidebarNavigationProps) {
  return (
    <div className="fixed top-6 left-2 z-40 hidden flex-col items-center gap-3 md:flex lg:left-4">
      {/* Logo positioned above sidebar */}
      <div className="flex flex-col items-center">
        <Image
          src={logoSrc ?? "/PackTHC Logo - DARK.png"}
          alt="PackTHC Logo"
          width={56}
          height={56}
          className="h-14 w-auto object-contain"
        />
      </div>

      {/* Sidebar container */}
      <aside className="flex h-auto w-16 flex-col items-center rounded-2xl border border-gray-200 bg-white/95 py-3 shadow-xl backdrop-blur-sm">
        <div className="flex w-full flex-col gap-2 px-1.5">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onStepChange(item.id)}
                className={`group relative flex w-full flex-col items-center justify-center gap-0.5 rounded-lg p-2 transition-all ${
                  isActive
                    ? "bg-black text-white shadow-md ring-1 ring-black"
                    : "text-gray-500 hover:bg-gray-100 hover:text-black"
                }`}
              >
                <div className="relative">
                  <Icon
                    className={`h-5 w-5 transition-transform duration-300 ${isActive ? "scale-100" : "group-hover:scale-110"}`}
                  />
                </div>
                <span
                  className={`text-[9px] font-medium transition-colors ${isActive ? "text-white" : "text-gray-500 group-hover:text-black"}`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
