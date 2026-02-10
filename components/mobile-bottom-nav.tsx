"use client";

import {
  Bot,
  Box,
  Download,
  Layers,
  Palette,
  Upload,
  Wallpaper,
  Wand2,
} from "lucide-react";
import { type LucideIcon } from "lucide-react";

interface BottomNavItem {
  id: string;
  icon: LucideIcon;
  label: string;
}

const navItems: BottomNavItem[] = [
  { id: "upload", icon: Upload, label: "Upload" },
  { id: "color", icon: Palette, label: "Color" },
  { id: "material", icon: Layers, label: "Material" },
  { id: "finish", icon: Wand2, label: "Finish" },
  { id: "models", icon: Box, label: "Models" },
  { id: "background", icon: Wallpaper, label: "BG" },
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
    <nav className="pb-safe fixed right-0 bottom-0 left-0 z-50 border-t border-gray-100 bg-white/90 shadow-[0_-2px_12px_rgba(0,0,0,0.04)] backdrop-blur-xl md:hidden">
      <div className="no-scrollbar flex items-center gap-1 overflow-x-auto px-3 py-2.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeStep === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onStepChange(isActive ? "" : item.id)}
              className={`group relative flex min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl py-2 transition-all duration-200 ${
                isActive
                  ? "flex-1 bg-gray-900 text-white"
                  : "flex-none text-gray-400 hover:bg-gray-50 hover:text-gray-600"
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] transition-transform duration-200 ${
                  isActive
                    ? "text-white"
                    : "text-gray-400 group-hover:scale-110"
                }`}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span
                className={`text-[9px] font-semibold tracking-wide whitespace-nowrap ${
                  isActive
                    ? "text-white/90"
                    : "text-gray-400 group-hover:text-gray-600"
                }`}
              >
                {item.label}
              </span>
              {isActive && (
                <span className="absolute -bottom-0.5 left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full bg-white/30" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
