import { Suspense } from "react";

import ProductCustomizer from "@/components/product-customizer";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <ProductCustomizer />
    </Suspense>
  );
}
