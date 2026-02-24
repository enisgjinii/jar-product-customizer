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
    <motion.nav
      initial={{ y: 100, opacity: 0 }}
      animate={mounted ? { y: 0, opacity: 1 } : { y: 100, opacity: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { type: "spring", stiffness: 300, damping: 30, delay: 0.12 }
      }
      className="pb-safe fixed right-0 bottom-0 left-0 z-50 md:hidden"
    >
      {/* Cart bar - animated slide-in */}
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
            className="overflow-hidden border-t border-gray-100 bg-white/95 backdrop-blur-lg"
          >
            <div className="px-3 py-2">
              <motion.button
                type="button"
                onClick={handleCartClick}
                disabled={isAddingToCart}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                className={`flex min-h-11 w-full items-center justify-center gap-2.5 rounded-2xl px-3 py-2.5 text-sm font-bold text-white shadow-lg transition-colors duration-300 ${
                  cartAdded && !isAddingToCart
                    ? "bg-emerald-500 shadow-emerald-200"
                    : "bg-gradient-to-r from-gray-900 to-black shadow-gray-300"
                }`}
              >
                <AnimatePresence mode="wait">
                  {isAddingToCart ? (
                    <motion.div
                      key="loading"
                      initial={{ scale: 0, rotate: -180 }}
                      animate={{ scale: 1, rotate: 0 }}
                      exit={{ scale: 0, rotate: 180 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.2 }
                      }
                    >
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </motion.div>
                  ) : cartAdded ? (
                    <motion.div
                      key="check"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      transition={{
                        ...(prefersReducedMotion
                          ? { duration: 0 }
                          : {
                              type: "spring" as const,
                              stiffness: 500,
                              damping: 25,
                            }),
                      }}
                    >
                      <Check className="h-4 w-4" />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="cart"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                    >
                      <ShoppingCart className="h-4 w-4" />
                    </motion.div>
                  )}
                </AnimatePresence>
                <span>
                  {isAddingToCart
                    ? "Adding..."
                    : cartAdded
                      ? "Added!"
                      : "Add to Cart"}
                </span>
                {cartPrice && !cartAdded && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
                    ${cartPrice}
                  </span>
                )}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation tabs - staggered entrance */}
      <div className="border-t border-gray-100 bg-white/95 backdrop-blur-xl">
        <div
          ref={navScrollerRef}
          className="no-scrollbar flex snap-x snap-mandatory items-center gap-1 overflow-x-auto overscroll-x-contain px-1.5 py-1.5"
        >
          {navItems.map((item, index) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;

            return (
              <motion.button
                key={item.id}
                type="button"
                data-step={item.id}
                aria-label={item.label}
                aria-pressed={isActive}
                onClick={() => onStepChange(isActive ? "" : item.id)}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{
                  ...(prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        type: "spring" as const,
                        stiffness: 400,
                        damping: 30,
                        delay: 0.03 * index + 0.2,
                      }),
                }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                className={`group relative flex h-[52px] shrink-0 snap-center flex-col items-center justify-center gap-0.5 rounded-xl border px-2 transition-colors duration-200 ${
                  isActive
                    ? "min-w-[66px] border-gray-900 bg-gray-900 text-white shadow-sm"
                    : "min-w-[54px] border-transparent text-gray-500 active:bg-gray-100"
                }`}
              >
                <motion.div
                  animate={
                    isActive ? { scale: 1.15, y: -1 } : { scale: 1, y: 0 }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 500, damping: 28 }
                  }
                >
                  <Icon
                    className={`h-[18px] w-[18px] ${isActive ? "text-white" : "text-gray-400"}`}
                    strokeWidth={isActive ? 2.3 : 1.7}
                  />
                </motion.div>
                <span
                  className={`text-[9px] font-semibold tracking-wide whitespace-nowrap ${
                    isActive ? "text-white/90" : "text-gray-400"
                  }`}
                >
                  {item.label}
                </span>
                {isActive && (
                  <motion.span
                    layoutId="activeNavIndicator"
                    className="absolute -bottom-0.5 left-1/2 h-0.5 w-5 -translate-x-1/2 rounded-full bg-white/40"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 400, damping: 30 }
                    }
                  />
                )}
              </motion.button>
            );
          })}
        </div>
      </div>
    </motion.nav>
  );
}
