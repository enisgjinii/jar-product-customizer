"use client";

import { useEffect, useRef, useState } from "react";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bot,
  Box,
  Check,
  Download,
  Layers,
  Loader2,
  Palette,
  ShoppingCart,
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
  showCart?: boolean;
  onAddToCart?: () => void;
  isAddingToCart?: boolean;
  cartPrice?: string | null;
}

export function MobileBottomNav({
  activeStep,
  onStepChange,
  showCart = false,
  onAddToCart,
  isAddingToCart = false,
  cartPrice,
}: MobileBottomNavProps) {
  const [cartAdded, setCartAdded] = useState(false);
  const [mounted, setMounted] = useState(false);
  const navScrollerRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isAddingToCart && cartAdded) {
      const timer = setTimeout(() => setCartAdded(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [isAddingToCart, cartAdded]);

  useEffect(() => {
    if (!activeStep) return;
    const scroller = navScrollerRef.current;
    if (!scroller) return;
    const activeButton = scroller.querySelector<HTMLButtonElement>(
      `button[data-step="${activeStep}"]`,
    );
    activeButton?.scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [activeStep, prefersReducedMotion]);

  const handleCartClick = () => {
    if (onAddToCart) {
      onAddToCart();
      setCartAdded(true);
    }
  };

  return (
    <nav
      className={`pb-safe fixed right-0 bottom-0 left-0 z-50 transition-transform duration-300 md:hidden ${
        mounted ? "translate-y-0" : "translate-y-full"
      }`}
    >
      {/* Cart bar */}
      <AnimatePresence>
        {showCart && onAddToCart && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 400, damping: 35 }
            }
            className="overflow-hidden border-t border-neutral-100 bg-white"
          >
            <div className="px-3 py-2">
              <button
                type="button"
                onClick={handleCartClick}
                disabled={isAddingToCart}
                className={`flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-white transition-colors ${
                  cartAdded && !isAddingToCart
                    ? "bg-emerald-500"
                    : "bg-neutral-900 active:bg-neutral-800"
                }`}
              >
                {isAddingToCart ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : cartAdded ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <ShoppingCart className="h-4 w-4" />
                )}
                <span>
                  {isAddingToCart
                    ? "Adding..."
                    : cartAdded
                      ? "Added!"
                      : "Add to Cart"}
                </span>
                {cartPrice && !cartAdded && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs">
                    ${cartPrice}
                  </span>
                )}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation tabs */}
      <div className="border-t border-neutral-200/60 bg-white/[0.97] backdrop-blur-xl">
        <div
          ref={navScrollerRef}
          className="no-scrollbar flex snap-x snap-mandatory items-center gap-0.5 overflow-x-auto overscroll-x-contain px-1 py-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <button
                key={item.id}
                type="button"
                data-step={item.id}
                aria-label={item.label}
                aria-pressed={isActive}
                onClick={() => onStepChange(isActive ? "" : item.id)}
                className={`relative flex h-12 shrink-0 snap-center flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 transition-colors ${
                  isActive
                    ? "min-w-[60px] bg-neutral-900 text-white"
                    : "min-w-[50px] text-neutral-400 active:bg-neutral-100"
                }`}
              >
                <Icon
                  className="h-[17px] w-[17px]"
                  strokeWidth={isActive ? 2.2 : 1.6}
                />
                <span
                  className={`text-[9px] font-medium tracking-wide whitespace-nowrap ${
                    isActive ? "text-white/85" : "text-neutral-400"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
