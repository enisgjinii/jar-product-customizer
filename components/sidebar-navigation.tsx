"use client";

import Image from "next/image";

import { motion } from "framer-motion";
import {
  Bot,
  Box,
  Download,
  Layers,
  MoreHorizontal,
  Sparkles,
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
  { id: "background", icon: Wallpaper, label: "Background" },
  { id: "export", icon: Download, label: "Export" },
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
    <motion.div
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 400, damping: 30, delay: 0.08 }}
      className="fixed top-20 left-4 z-40 hidden md:flex"
    >
      <aside className="flex w-[88px] flex-col items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-[0_8px_18px_rgba(15,23,42,0.12)] backdrop-blur-sm">
        {/* Logo */}
        <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-white">
          <Image
            src="/PackTHC Logo - WHITE.png"
            alt="PackTHC"
            width={18}
            height={18}
            className="h-4 w-auto object-contain"
          />
        </div>

        {/* Nav items */}
        <nav className="flex flex-col items-center gap-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onStepChange(item.id)}
                className={`group relative flex h-[52px] w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 transition-colors duration-150 ${
                  isActive
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon
                  className="h-[18px] w-[18px]"
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
                <span className="text-center text-[9px] leading-tight font-semibold tracking-wide">
                  {item.label}
                </span>
              </button>
            );
          })}

          <div className="my-1 h-px w-8 bg-slate-200" />

          <button
            onClick={() => onStepChange("ai_design")}
            className={`group relative flex h-[52px] w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 transition-colors duration-150 ${
              activeStep === "ai_design"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Bot
              className="h-[18px] w-[18px]"
              strokeWidth={activeStep === "ai_design" ? 2.2 : 1.8}
            />
            <span className="text-center text-[9px] leading-tight font-semibold tracking-wide">
              AI Design
            </span>
          </button>
        </nav>

        {/* Bottom sparkle */}
        <button
          onClick={() => onStepChange("ai_design")}
          className="mt-1 mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md transition-transform hover:scale-105 active:scale-95"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      </aside>
    </motion.div>
  );
}
