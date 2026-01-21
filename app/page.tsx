import { Suspense } from "react";

import ProductCustomizer from "@/components/product-customizer";
import { AppSkeleton } from "@/components/skeleton-loaders";

export default function Home() {
  return (
    <main className="min-h-[100svh]">
      <Suspense fallback={<AppSkeleton />}>
        <ProductCustomizer />
      </Suspense>
    </main>
  );
}
