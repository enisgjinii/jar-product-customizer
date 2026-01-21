"use client";

import {
  Bot,
  Box,
  Download,
  Layers,
  Palette,
  Sparkles,
  Wallpaper,
  Wand2,
} from "lucide-react";

interface BottomNavItem {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}

const navItems: BottomNavItem[] = [
  { id: "color", icon: Palette, label: "Color" },
  { id: "material", icon: Layers, label: "Material" },
  { id: "finish", icon: Wand2, label: "Finish" },
  { id: "models", icon: Box, label: "Models" },
  { id: "background", icon: Wallpaper, label: "BG" },
  { id: "decor", icon: Sparkles, label: "Decor" },
  { id: "export", icon: Download, label: "Export" },
  { id: "ai_design", icon: Bot, label: "AI" },
];

interface MobileBottomNavProps {
  activeStep: string;
  onStepChange: (id: string) => void;
}

export function MobileBottomNav({
  activeStep,
  onStepChange,
}: MobileBottomNavProps) {
  return (
    <nav className="pb-safe fixed right-0 bottom-0 left-0 z-50 border-t border-gray-200 bg-white md:hidden">
      <div className="flex items-stretch justify-between px-2 py-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeStep === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onStepChange(item.id)}
              className="flex flex-1 flex-col items-center justify-center py-1"
            >
              <div
                className={`mb-0.5 flex h-7 w-7 items-center justify-center rounded-lg transition-all ${
                  isActive ? "bg-black text-white" : "text-gray-400"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span
                className={`text-[8px] font-medium ${
                  isActive ? "text-black" : "text-gray-400"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
