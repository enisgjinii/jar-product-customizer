"use client";

import Image from "next/image";

import { Menu, Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";

export function TopHeaderBar() {
  return (
    <header className="fixed top-0 right-0 left-16 z-30 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4">
      <div className="flex items-center gap-3">
        <button className="flex h-8 w-8 items-center justify-center rounded hover:bg-gray-100">
          <Menu className="h-5 w-5 text-gray-700" />
        </button>
        <div className="flex items-center gap-2">
          <Image
            src="/PackTHC Logo (1).png"
            alt="PackTHC Logo"
            width={32}
            height={32}
            className="h-8 w-auto object-contain"
          />
          <span className="text-sm font-semibold text-gray-900">
            Mockup Generator
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          className="h-9 border-gray-300 text-sm font-medium"
        >
          3D Design ↗
        </Button>
        <div className="h-6 w-px bg-gray-300" />
        <button className="flex h-8 w-8 items-center justify-center rounded hover:bg-gray-100">
          <Share2 className="h-4 w-4 text-gray-700" />
        </button>
        <Button className="h-9 bg-black text-sm font-medium text-white hover:bg-gray-900">
          Super export
        </Button>
      </div>
    </header>
  );
}
