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
import { type LucideIcon } from "lucide-react";

interface SidebarItem {
  id: string;
  icon: LucideIcon;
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
    <div className="fixed top-0 left-0 z-40 hidden h-screen w-[68px] flex-col items-center md:flex">
      {/* Glass background */}
      <div className="absolute inset-0 border-r border-gray-200/60 bg-white/80 backdrop-blur-xl" />

      {/* Content */}
      <div className="relative z-10 flex h-full flex-col items-center py-4">
        {/* Logo */}
        <div className="mb-6 flex flex-col items-center px-2">
          <Image
            src={logoSrc ?? "/PackTHC Logo - DARK.png"}
            alt="PackTHC Logo"
            width={40}
            height={40}
            className="h-9 w-auto object-contain"
          />
        </div>

        {/* Divider */}
        <div className="mx-auto mb-3 h-px w-8 bg-gray-200" />

        {/* Navigation Items */}
        <div className="flex w-full flex-1 flex-col gap-0.5 overflow-y-auto px-1.5">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onStepChange(item.id)}
                className={`group relative flex w-full flex-col items-center justify-center gap-0.5 rounded-xl py-2.5 transition-all duration-200 ${
                  isActive
                    ? "bg-gray-900 text-white shadow-sm"
                    : "text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] transition-transform duration-200 ${isActive ? "" : "group-hover:scale-110"}`}
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
                <span
                  className={`text-[9px] leading-tight font-medium tracking-wide ${isActive ? "text-white/90" : "text-gray-400 group-hover:text-gray-600"}`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
