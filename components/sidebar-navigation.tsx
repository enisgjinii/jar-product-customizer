"use client";

import Image from "next/image";

import {
  Bot,
  Box,
  Layers,
  MoreHorizontal,
  Sparkles,
  Video,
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
  { id: "upload", icon: Wand2, label: "Edit" },
  { id: "models", icon: Box, label: "Models" },
  { id: "material", icon: Layers, label: "Layout" },
  { id: "background", icon: Wallpaper, label: "AI Background" },
  { id: "export", icon: Video, label: "Videos" },
  { id: "finish", icon: MoreHorizontal, label: "More" },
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
    <div className="fixed top-20 left-4 z-40 hidden flex-col items-center gap-3 md:flex">
      <aside className="flex w-[88px] flex-col items-center rounded-2xl border border-slate-200 bg-white/90 p-2 shadow-[0_10px_28px_rgba(15,23,42,0.15)] backdrop-blur-sm">
        <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200">
          <Image
            src="/PackTHC Logo - DARK.png"
            alt="PackTHC"
            width={30}
            height={30}
            className="h-7 w-auto object-contain"
          />
        </div>
        <div className="mb-1 h-px w-12 bg-slate-200" />

        <div className="flex w-full flex-col gap-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onStepChange(item.id)}
                className={`group relative flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 transition-all duration-200 ${
                  isActive
                    ? "bg-violet-50 text-violet-700"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] transition-transform duration-200 ${isActive ? "" : "group-hover:scale-110"}`}
                  strokeWidth={isActive ? 2.1 : 1.85}
                />
                <span
                  className={`text-center text-[10px] leading-none font-medium tracking-tight whitespace-nowrap ${
                    isActive
                      ? "text-violet-700"
                      : "text-slate-500 group-hover:text-slate-800"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="my-1 h-px w-10 bg-slate-200" />

        <button
          onClick={() => onStepChange("ai_design")}
          className={`group relative flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 transition-all duration-200 ${
            activeStep === "ai_design"
              ? "bg-violet-50 text-violet-700"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          }`}
        >
          <Bot
            className="h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-110"
            strokeWidth={activeStep === "ai_design" ? 2.1 : 1.85}
          />
          <span
            className={`text-center text-[10px] leading-none font-medium tracking-tight whitespace-nowrap ${
              activeStep === "ai_design"
                ? "text-violet-700"
                : "text-slate-500 group-hover:text-slate-800"
            }`}
          >
            AI Design
          </span>
        </button>
      </aside>

      <button
        onClick={() => onStepChange("ai_design")}
        className="flex h-[62px] w-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-slate-200 bg-white/90 text-slate-600 shadow-[0_8px_20px_rgba(15,23,42,0.12)] transition-colors hover:bg-violet-50 hover:text-violet-700"
      >
        <Sparkles className="h-4 w-4" />
        <span className="text-[10px] font-medium whitespace-nowrap">
          AI Design
        </span>
      </button>
    </div>
  );
}
