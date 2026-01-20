"use client";

import { Box, Download, Layers, Palette, Sparkles, Upload } from "lucide-react";

interface SidebarItem {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}

const sidebarItems: SidebarItem[] = [
  { id: "color", icon: Palette, label: "Color" },
  { id: "material", icon: Layers, label: "Material" },
  { id: "models", icon: Box, label: "Models" },
  { id: "decor", icon: Sparkles, label: "Decor" },
  { id: "export", icon: Download, label: "Export" },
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
    <aside className="fixed top-0 left-0 z-40 flex h-full w-20 flex-col items-center border-r border-gray-100 bg-white py-8 shadow-sm">
      <div className="flex flex-col gap-6">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeStep === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onStepChange(item.id)}
              className={`group relative flex flex-col items-center justify-center gap-1 rounded-xl p-3 transition-all ${
                isActive
                  ? "bg-purple-50 text-purple-600 shadow-sm ring-1 ring-purple-100"
                  : "text-gray-400 hover:bg-gray-50 hover:text-gray-600"
              }`}
            >
              <div className="relative">
                <Icon
                  className={`h-6 w-6 transition-transform duration-300 ${isActive ? "scale-110" : "group-hover:scale-110"}`}
                  strokeWidth={1.5}
                />
                {isActive && (
                  <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-purple-600 ring-2 ring-white" />
                )}
              </div>
              <span
                className={`text-[10px] font-medium transition-colors ${isActive ? "text-purple-700" : "text-gray-400 group-hover:text-gray-600"}`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
