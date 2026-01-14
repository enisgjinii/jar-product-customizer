import { Suspense } from "react";
import ProductCustomizer from "@/components/product-customizer";

export default function Home() {
  return (
    <main className="min-h-screen">
      <Suspense
        fallback={
          <div className="flex h-screen w-screen items-center justify-center bg-background">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        }
      >
        <ProductCustomizer />
      </Suspense>
    </main>
  );
}
