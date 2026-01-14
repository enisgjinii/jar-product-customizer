import { Suspense } from "react";

import ProductCustomizer from "@/components/product-customizer";

export default function Home() {
  return (
    <main className="min-h-screen">
      <Suspense
        fallback={
          <div className="bg-background flex h-screen w-screen items-center justify-center">
            <div className="border-primary h-8 w-8 animate-spin rounded-full border-b-2"></div>
          </div>
        }
      >
        <ProductCustomizer />
      </Suspense>
    </main>
  );
}
