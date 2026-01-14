"use client";

import { useMemo, useState } from "react";

import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

interface HarmonyColor {
  hex: string;
  name: string;
  type: "primary" | "complementary" | "analogous" | "triadic" | "tetradic";
}

interface ColorHarmonyAnalyzerProps {
  baseColor: string;
  onColorSelect: (color: string) => void;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return { h: 0, s: 0, l: 0 };

  let r = parseInt(result[1], 16) / 255;
  let g = parseInt(result[2], 16) / 255;
  let b = parseInt(result[3], 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function hslToHex(h: number, s: number, l: number): string {
  h = h / 360;
  s = s / 100;
  l = l / 100;

  let r: number, g: number, b: number;

  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }

  const toHex = (x: number) => {
    const hex = Math.round(x * 255).toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  };

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function getColorName(hsl: { h: number; s: number; l: number }): string {
  const { h, s, l } = hsl;

  if (s < 10) {
    if (l < 20) return "Black";
    if (l < 50) return "Dark Gray";
    if (l < 80) return "Light Gray";
    return "Off-White";
  }

  if (h < 15 || h >= 345) return `Red (${l > 50 ? "Light" : "Dark"})`;
  if (h < 45) return `Orange (${l > 50 ? "Light" : "Dark"})`;
  if (h < 65) return `Yellow (${l > 50 ? "Light" : "Dark"})`;
  if (h < 155) return `Green (${l > 50 ? "Light" : "Dark"})`;
  if (h < 260) return `Blue (${l > 50 ? "Light" : "Dark"})`;
  if (h < 290) return `Purple (${l > 50 ? "Light" : "Dark"})`;
  return `Pink (${l > 50 ? "Light" : "Dark"})`;
}

export function ColorHarmonyAnalyzer({
  baseColor,
  onColorSelect,
}: ColorHarmonyAnalyzerProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const [activeHarmony, setActiveHarmony] = useState<
    "complementary" | "analogous" | "triadic" | "tetradic"
  >("complementary");

  const baseHsl = useMemo(() => hexToHsl(baseColor), [baseColor]);

  const harmonies = useMemo(() => {
    const colors: HarmonyColor[] = [
      {
        hex: baseColor,
        name: getColorName(baseHsl),
        type: "primary",
      },
    ];

    // Complementary (opposite on color wheel)
    const complementary = {
      h: (baseHsl.h + 180) % 360,
      s: baseHsl.s,
      l: baseHsl.l,
    };
    colors.push({
      hex: hslToHex(complementary.h, complementary.s, complementary.l),
      name: getColorName(complementary),
      type: "complementary",
    });

    // Analogous (adjacent on color wheel)
    for (let offset of [-30, 30]) {
      const analogous = {
        h: (baseHsl.h + offset + 360) % 360,
        s: Math.max(0, baseHsl.s - 10),
        l: baseHsl.l,
      };
      colors.push({
        hex: hslToHex(analogous.h, analogous.s, analogous.l),
        name: getColorName(analogous),
        type: "analogous",
      });
    }

    // Triadic (120° apart)
    for (let offset of [120, 240]) {
      const triadic = {
        h: (baseHsl.h + offset) % 360,
        s: baseHsl.s,
        l: baseHsl.l,
      };
      colors.push({
        hex: hslToHex(triadic.h, triadic.s, triadic.l),
        name: getColorName(triadic),
        type: "triadic",
      });
    }

    // Tetradic (90° apart)
    for (let offset of [90, 180, 270]) {
      const tetradic = {
        h: (baseHsl.h + offset) % 360,
        s: baseHsl.s,
        l: baseHsl.l,
      };
      colors.push({
        hex: hslToHex(tetradic.h, tetradic.s, tetradic.l),
        name: getColorName(tetradic),
        type: "tetradic",
      });
    }

    return colors;
  }, [baseHsl, baseColor]);

  const handleCopy = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopied(hex);
    setTimeout(() => setCopied(null), 2000);
  };

  const filteredColors =
    activeHarmony === "complementary"
      ? harmonies.filter(
          (c) => c.type === "primary" || c.type === "complementary",
        )
      : activeHarmony === "analogous"
        ? harmonies.filter(
            (c) => c.type === "primary" || c.type === "analogous",
          )
        : activeHarmony === "triadic"
          ? harmonies.filter(
              (c) => c.type === "primary" || c.type === "triadic",
            )
          : harmonies;

  return (
    <Card className="border-primary/20 from-primary/5 space-y-4 bg-gradient-to-br to-transparent p-4">
      <div className="space-y-2">
        <Label className="text-sm font-semibold">Color Harmonies</Label>
        <p className="text-muted-foreground text-xs">
          Generate complementary and harmonious colors based on color theory
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto pb-1">
        {[
          { id: "complementary" as const, label: "Complementary" },
          { id: "analogous" as const, label: "Analogous" },
          { id: "triadic" as const, label: "Triadic" },
          { id: "tetradic" as const, label: "Tetradic" },
        ].map((harmony) => (
          <Button
            key={harmony.id}
            variant={activeHarmony === harmony.id ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveHarmony(harmony.id)}
            className="text-xs whitespace-nowrap"
          >
            {harmony.label}
          </Button>
        ))}
      </div>

      <div className="space-y-2">
        {filteredColors.map((color, idx) => (
          <div
            key={`${color.hex}-${idx}`}
            onClick={() => onColorSelect(color.hex)}
            className="border-border/50 hover:border-primary/50 hover:bg-secondary/50 group flex w-full cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
          >
            <div
              className="border-border ring-primary h-10 w-14 flex-shrink-0 rounded border transition hover:ring-2"
              style={{ backgroundColor: color.hex }}
            />
            <div className="flex-1 text-left">
              <p className="text-sm font-medium">
                {color.type === "primary"
                  ? "Base"
                  : `${color.type.charAt(0).toUpperCase()}${color.type.slice(1)}`}
              </p>
              <p className="text-muted-foreground text-xs">{color.name}</p>
            </div>
            <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
              <code className="bg-secondary/50 rounded px-2 py-1 font-mono text-xs">
                {color.hex}
              </code>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopy(color.hex);
                }}
                className="h-7 w-7 p-0"
              >
                {copied === color.hex ? (
                  <Check className="h-3.5 w-3.5 text-green-500" />
                ) : (
                  <Copy className="text-muted-foreground h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="text-muted-foreground space-y-1 border-t pt-2 text-xs">
        <p>
          <strong>Complementary:</strong> Colors opposite on the color wheel for
          maximum contrast
        </p>
        <p>
          <strong>Analogous:</strong> Colors next to each other for harmonious,
          pleasant combinations
        </p>
        <p>
          <strong>Triadic:</strong> Three colors equally spaced for vibrant,
          balanced designs
        </p>
        <p>
          <strong>Tetradic:</strong> Four colors forming a rectangle for rich,
          varied palettes
        </p>
      </div>
    </Card>
  );
}
