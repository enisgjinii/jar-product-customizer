"use client";

import Image from "next/image";

import { EyeOff, Menu, PlusCircle, Share2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

interface TopHeaderBarProps {
  logoSrc?: string;
}

export function TopHeaderBar({ logoSrc }: TopHeaderBarProps) {
  return (
    <header className="fixed inset-x-0 top-0 z-50 hidden h-16 items-center justify-between border-b border-slate-300/80 bg-white/95 px-5 backdrop-blur-sm md:flex">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-950 text-white">
            <Image
              src={logoSrc ?? "/PackTHC Logo - WHITE.png"}
              alt="PackTHC"
              width={18}
              height={18}
              className="h-4 w-auto object-contain"
            />
          </div>
          <span className="text-xl leading-none font-semibold tracking-tight text-slate-900">
            Mockup Generator
          </span>
        </div>
        <button className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
          <Menu className="h-4 w-4" />
        </button>
        <button className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
          <EyeOff className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        <Button
          variant="outline"
          className="h-10 rounded-xl border-slate-300 px-4 text-sm font-medium text-slate-800"
        >
          <Sparkles className="mr-1.5 h-4 w-4 text-amber-500" />
          50 credits
          <PlusCircle className="ml-2 h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          className="h-10 rounded-xl border-slate-300 px-4 text-sm font-medium text-slate-800"
        >
          3D Design
          <span className="ml-1.5 text-sm">↗</span>
        </Button>
        <div className="mx-1 h-6 w-px bg-slate-300" />
        <button className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
          <Share2 className="h-4 w-4" />
        </button>
        <Button className="h-10 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-700">
          Super export
        </Button>
      </div>
    </header>
  );
}
