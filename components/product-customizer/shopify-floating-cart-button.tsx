"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, ShoppingCart } from "lucide-react";

interface ShopifyProductCartInfo {
  title: string | null;
  handle: string | null;
  price: string | null;
}

interface ShopifyFloatingCartButtonProps {
  shopifyProduct: ShopifyProductCartInfo;
  isAddingToCart: boolean;
  onAddToCart: () => void | Promise<void>;
}

export function ShopifyFloatingCartButton({
  shopifyProduct,
  isAddingToCart,
  onAddToCart,
}: ShopifyFloatingCartButtonProps) {
  if (!shopifyProduct.title && !shopifyProduct.handle) return null;

  return (
    <motion.div
      initial={{ y: 80, opacity: 0, scale: 0.8 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.5 }}
      className="fixed right-3 bottom-20 z-[60] hidden md:right-6 md:bottom-6 md:block"
    >
      <motion.button
        onClick={onAddToCart}
        disabled={isAddingToCart}
        whileHover={{ scale: 1.07, y: -2 }}
        whileTap={{ scale: 0.93 }}
        className="group relative flex items-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-gray-900 via-black to-gray-900 px-5 py-3 text-sm font-bold text-white shadow-[var(--surface-shadow-lg)] ring-1 ring-white/10 transition-[transform,filter] hover:brightness-105 disabled:opacity-60 md:px-6 md:py-3.5 md:text-base"
      >
        <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />

        <AnimatePresence mode="wait">
          {isAddingToCart ? (
            <motion.div
              key="spin"
              initial={{ rotate: 0 }}
              animate={{ rotate: 360 }}
              transition={{ duration: 0.6, repeat: Infinity, ease: "linear" }}
            >
              <Loader2 className="h-5 w-5" />
            </motion.div>
          ) : (
            <motion.div
              key="icon"
              initial={{ scale: 0.5 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 400, damping: 20 }}
            >
              <ShoppingCart className="h-5 w-5" />
            </motion.div>
          )}
        </AnimatePresence>

        <span className="relative hidden sm:inline">
          {isAddingToCart ? "Adding..." : "Add to Cart"}
        </span>

        {shopifyProduct.price && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7 }}
            className="relative rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-sm"
          >
            ${shopifyProduct.price}
          </motion.span>
        )}
      </motion.button>
    </motion.div>
  );
}
