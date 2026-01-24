"use client";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div className={`animate-pulse rounded-md bg-gray-200 ${className}`} />
  );
}

// Skeleton for the 3D Viewer area
export function ViewerSkeleton() {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-gray-50 to-white">
      {/* Full-area backdrop */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.03),transparent_60%)]" />

      <div className="relative flex h-full w-full flex-col items-center justify-center px-4 py-6">
        {/* Large 3D object placeholder */}
        <div className="relative flex items-center justify-center">
          <Skeleton className="h-[45vw] max-h-[360px] w-[45vw] max-w-[360px] rounded-3xl sm:h-[40vw] sm:w-[40vw] md:h-[340px] md:w-[340px]" />

          {/* Loading indicator */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-gray-300 border-t-gray-700" />
              <span className="text-[11px] font-medium text-gray-600">
                Loading 3D Model
              </span>
            </div>
          </div>
        </div>

        {/* Subtle bottom skeletons to fill space */}
        <div className="mt-6 flex w-full max-w-[420px] flex-col gap-2">
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
    </div>
  );
}

// Skeleton for the sidebar panel
export function PanelSkeleton() {
  return (
    <div className="space-y-3 p-3 md:p-4">
      {/* Header */}
      <Skeleton className="h-3.5 w-20" />

      {/* Options grid */}
      <div className="grid grid-cols-2 gap-2">
        <Skeleton className="h-10 rounded-xl" />
        <Skeleton className="h-10 rounded-xl" />
        <Skeleton className="h-10 rounded-xl" />
        <Skeleton className="h-10 rounded-xl" />
      </div>

      {/* Slider */}
      <div className="space-y-1.5">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-2 w-full rounded-full" />
      </div>

      {/* Color swatches */}
      <div className="space-y-2">
        <Skeleton className="h-3 w-14" />
        <div className="flex gap-1.5">
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-7 w-7 rounded-full" />
        </div>
      </div>
    </div>
  );
}

// Skeleton for mobile bottom nav
export function MobileNavSkeleton() {
  return (
    <div className="pb-safe fixed right-0 bottom-0 left-0 z-50 border-t border-gray-200 bg-white md:hidden">
      <div className="flex items-stretch gap-1 overflow-x-auto px-2 py-1.5">
        {[...Array(8)].map((_, i) => (
          <div
            key={i}
            className="flex min-w-[64px] flex-1 flex-col items-center gap-1"
          >
            <Skeleton className="h-6 w-6 rounded-md" />
            <Skeleton className="h-2 w-9" />
          </div>
        ))}
      </div>
    </div>
  );
}

// Full page skeleton for initial load
export function AppSkeleton() {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white">
      {/* Desktop Sidebar Skeleton */}
      <div className="fixed top-6 left-4 z-40 hidden flex-col items-center gap-3 md:flex">
        <Skeleton className="h-14 w-14 rounded-lg" />
        <div className="flex h-auto w-16 flex-col items-center gap-2 rounded-2xl border border-gray-200 bg-white px-1.5 py-3">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </div>
      </div>

      {/* Mobile Header Skeleton */}
      <div className="flex h-11 items-center justify-center border-b border-gray-100 bg-white md:hidden">
        <Skeleton className="h-5 w-20" />
      </div>

      {/* Main Content */}
      <div className="relative flex flex-1 flex-col">
        <div className="relative flex flex-1 overflow-hidden">
          <ViewerSkeleton />
        </div>
      </div>

      {/* Mobile Nav Skeleton */}
      <MobileNavSkeleton />
    </div>
  );
}
