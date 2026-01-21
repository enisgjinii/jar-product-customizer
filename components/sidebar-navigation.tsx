"use client";

import {
  Bot,
  Box,
  Download,
  Layers,
  Palette,
  Sparkles,
  Upload,
  Wallpaper,
} from "lucide-react";

interface SidebarItem {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}

const sidebarItems: SidebarItem[] = [
  { id: "color", icon: Palette, label: "Color" },
  { id: "material", icon: Layers, label: "Material" },
  { id: "models", icon: Box, label: "Models" },
  { id: "background", icon: Wallpaper, label: "Background" },
  { id: "decor", icon: Sparkles, label: "Decor" },
  { id: "export", icon: Download, label: "Export" },
  { id: "ai_design", icon: Bot, label: "AI" },
];

interface SidebarNavigationProps {
  activeStep: string;
  onStepChange: (id: string) => void;
}

export function SidebarNavigation({
  activeStep,
  onStepChange,
}: SidebarNavigationProps) {
  return (
    <div className="fixed top-6 left-4 z-40 flex flex-col items-center gap-4">
      {/* Logo positioned above sidebar */}
      <div className="flex flex-col items-center">
        <img
          src="/PackTHC Logo.webp"
          alt="PackTHC Logo"
          className="h-12 w-auto object-contain"
        />
      </div>

      {/* Sidebar container */}
      <aside className="flex h-auto w-[4.5rem] flex-col items-center rounded-2xl border border-gray-200 bg-white/95 py-4 shadow-xl backdrop-blur-sm">
        <div className="flex flex-col gap-6">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onStepChange(item.id)}
                className={`group relative flex flex-col items-center justify-center gap-1 rounded-xl p-2.5 transition-all ${
                  isActive
                    ? "bg-black text-white shadow-md ring-1 ring-black"
                    : "text-gray-500 hover:bg-gray-100 hover:text-black"
                }`}
              >
                <div className="relative">
                  <Icon
                    className={`h-6 w-6 transition-transform duration-300 ${isActive ? "scale-110" : "group-hover:scale-110"}`}
                  />
                </div>
                <span
                  className={`text-[10px] font-medium transition-colors ${isActive ? "text-white" : "text-gray-500 group-hover:text-black"}`}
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
