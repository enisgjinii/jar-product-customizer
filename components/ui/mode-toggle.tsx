"use client";

import * as React from "react";

import { useTheme } from "next-themes";

import { Moon, Sun } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";

export function ModeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  const toggleTheme = () => {
    const activeTheme = theme === "system" ? resolvedTheme : theme;
    const newTheme = activeTheme === "dark" ? "light" : "dark";
    setTheme(newTheme);
    toast.success(`Theme switched to ${newTheme} mode`, {
      icon: newTheme === "dark" ? "🌙" : "☀️",
      style: {
        borderRadius: "10px",
        background: newTheme === "dark" ? "#333" : "#fff",
        color: newTheme === "dark" ? "#fff" : "#000",
      },
    });
  };

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={toggleTheme}
      className="bg-background/80 rounded-full shadow-md backdrop-blur-sm"
    >
      <Sun className="h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
      <Moon className="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
      <span className="sr-only">Toggle theme</span>
    </Button>
  );
}
