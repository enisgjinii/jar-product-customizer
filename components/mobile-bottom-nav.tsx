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
import { type LucideIcon } from "lucide-react";

interface BottomNavItem {
  id: string;
  icon: LucideIcon;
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
    <nav className="pb-safe fixed right-0 bottom-0 left-0 z-50 border-t border-white/20 bg-white/80 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] backdrop-blur-xl md:hidden">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeStep === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onStepChange(isActive ? "" : item.id)}
              className={`group relative flex min-w-[60px] flex-col items-center justify-center gap-1.5 rounded-2xl py-2 transition-all duration-300 ${
                isActive
                  ? "flex-1 bg-black text-white"
                  : "text-muted-foreground flex-none hover:bg-black/5"
              }`}
            >
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-300 ${
                  isActive ? "scale-110 bg-white/10" : "group-hover:scale-110"
                }`}
              >
                <Icon
                  className={`h-5 w-5 transition-colors ${
                    isActive ? "text-white" : "text-muted-foreground"
                  }`}
                  strokeWidth={isActive ? 2.5 : 2}
                />
              </div>
              <span
                className={`text-[10px] font-semibold tracking-wide whitespace-nowrap transition-all ${
                  isActive
                    ? "max-w-full px-2 opacity-100"
                    : "max-w-full opacity-100"
                }`}
              >
                {item.label}
              </span>
              {isActive && (
                <span className="absolute -bottom-1 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-white/20" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
