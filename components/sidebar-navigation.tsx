"use client";

import Image from "next/image";

import { motion } from "framer-motion";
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
    <motion.div
      initial={{ x: -60, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 28, delay: 0.1 }}
      className="fixed top-20 left-4 z-40 hidden flex-col items-center gap-3 md:flex"
    >
      <aside className="flex w-[88px] flex-col items-center rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-[0_10px_28px_rgba(15,23,42,0.12)] backdrop-blur-sm">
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
          {sidebarItems.map((item, index) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <motion.button
                key={item.id}
                onClick={() => onStepChange(item.id)}
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{
                  type: "spring",
                  stiffness: 400,
                  damping: 28,
                  delay: 0.05 * index + 0.15,
                }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                className={`group relative flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 transition-colors duration-200 ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <motion.div
                  animate={isActive ? { scale: 1.1 } : { scale: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 25 }}
                >
                  <Icon
                    className={`h-[18px] w-[18px] ${isActive ? "" : ""}`}
                    strokeWidth={isActive ? 2.1 : 1.85}
                  />
                </motion.div>
                <span
                  className={`text-center text-[10px] leading-none font-medium tracking-tight whitespace-nowrap ${
                    isActive
                      ? "text-white"
                      : "text-slate-500 group-hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </span>
              </motion.button>
            );
          })}
        </div>

        <div className="my-1 h-px w-10 bg-slate-200" />

        <button
          onClick={() => onStepChange("ai_design")}
          className={`group relative flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 transition-all duration-200 ${
            activeStep === "ai_design"
              ? "bg-slate-900 text-white"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          <Bot
            className="h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-110"
            strokeWidth={activeStep === "ai_design" ? 2.1 : 1.85}
          />
          <span
            className={`text-center text-[10px] leading-none font-medium tracking-tight whitespace-nowrap ${
              activeStep === "ai_design"
                ? "text-white"
                : "text-slate-500 group-hover:text-slate-900"
            }`}
          >
            AI Design
          </span>
        </button>
      </aside>

      <motion.button
        onClick={() => onStepChange("ai_design")}
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 25, delay: 0.5 }}
        whileHover={{ scale: 1.05, y: -2 }}
        whileTap={{ scale: 0.95 }}
        className="flex h-[62px] w-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-slate-200 bg-white/90 text-slate-700 shadow-[0_8px_20px_rgba(15,23,42,0.12)] transition-colors hover:bg-slate-900 hover:text-white"
      >
        <Sparkles className="h-4 w-4" />
        <span className="text-[10px] font-medium whitespace-nowrap">
          AI Design
        </span>
      </motion.button>
    </motion.div>
  );
}
