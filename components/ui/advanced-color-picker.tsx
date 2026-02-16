"use client";

import { useEffect, useMemo, useState } from "react";

import { Check, Copy, Heart, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  label?: string;
  onColorHistoryChange?: (colors: string[]) => void;
}

interface ColorConversion {
  hex: string;
  rgb: { r: number; g: number; b: number };
  hsl: { h: number; s: number; l: number };
}

const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 0, g: 0, b: 0 };
};

const rgbToHex = (r: number, g: number, b: number): string => {
  return (
    "#" +
    [r, g, b]
      .map((x) => {
        const hex = x.toString(16);
        return hex.length === 1 ? "0" + hex : hex;
      })
      .join("")
      .toUpperCase()
  );
};

const rgbToHsl = (
  r: number,
  g: number,
  b: number,
): { h: number; s: number; l: number } => {
  r /= 255;
  g /= 255;
  b /= 255;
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
};

const hslToRgb = (
  h: number,
  s: number,
  l: number,
): { r: number; g: number; b: number } => {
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

  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(b * 255),
  };
};

const getColorName = (hex: string): string => {
  const colorNames: Record<string, string> = {
    "#FF0000": "Red",
    "#00FF00": "Green",
    "#0000FF": "Blue",
    "#FFFF00": "Yellow",
    "#FF00FF": "Magenta",
    "#00FFFF": "Cyan",
    "#FFFFFF": "White",
    "#000000": "Black",
    "#FFA500": "Orange",
    "#800080": "Purple",
    "#FFC0CB": "Pink",
    "#A52A2A": "Brown",
    "#808080": "Gray",
    "#FFD700": "Gold",
    "#D1D5DB": "Stone",
    "#1E3A8A": "Navy",
    "#DC2626": "Crimson",
    "#059669": "Emerald",
    "#F59E0B": "Amber",
    "#F8FAFC": "Slate",
    "#0F172A": "Ink",
  };

  return colorNames[hex.toUpperCase()] || "Custom Color";
};

const generateComplementary = (hex: string): string => {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const complementaryHsl = {
    h: (hsl.h + 180) % 360,
    s: hsl.s,
    l: hsl.l,
  };
  const complementaryRgb = hslToRgb(
    complementaryHsl.h,
    complementaryHsl.s,
    complementaryHsl.l,
  );
  return rgbToHex(complementaryRgb.r, complementaryRgb.g, complementaryRgb.b);
};

const generateAnalogous = (hex: string): string[] => {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

  const colors = [];
  for (let offset of [-30, 30]) {
    const analogousHsl = {
      h: (hsl.h + offset + 360) % 360,
      s: hsl.s,
      l: hsl.l,
    };
    const analogousRgb = hslToRgb(
      analogousHsl.h,
      analogousHsl.s,
      analogousHsl.l,
    );
    colors.push(rgbToHex(analogousRgb.r, analogousRgb.g, analogousRgb.b));
  }

  return colors;
};

export function AdvancedColorPicker({
  value,
  onChange,
  label = "Advanced Color Picker",
  onColorHistoryChange,
}: ColorPickerProps) {
  const [colorHistory, setColorHistory] = useState<string[]>([]);
  const [savedColors, setSavedColors] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"picker" | "presets" | "saved">("picker");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const rgb = useMemo(() => hexToRgb(value), [value]);
  const hsl = useMemo(() => rgbToHsl(rgb.r, rgb.g, rgb.b), [rgb]);
  const complementary = useMemo(() => generateComplementary(value), [value]);
  const analogous = useMemo(() => generateAnalogous(value), [value]);

  // Load saved colors from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("savedColors");
    if (saved) {
      setSavedColors(JSON.parse(saved));
    }
  }, []);

  // Load color history from localStorage
  useEffect(() => {
    const history = localStorage.getItem("colorHistory");
    if (history) {
      setColorHistory(JSON.parse(history));
    }
  }, []);

  // Update color history
  useEffect(() => {
    if (value && !colorHistory.includes(value)) {
      const newHistory = [value, ...colorHistory].slice(0, 12);
      setColorHistory(newHistory);
      localStorage.setItem("colorHistory", JSON.stringify(newHistory));
      onColorHistoryChange?.(newHistory);
    }
  }, [value, colorHistory, onColorHistoryChange]);

  const handleRgbChange = (channel: "r" | "g" | "b", val: number) => {
    const newRgb = { ...rgb, [channel]: Math.max(0, Math.min(255, val)) };
    const newHex = rgbToHex(newRgb.r, newRgb.g, newRgb.b);
    onChange(newHex);
  };

  const handleHslChange = (channel: "h" | "s" | "l", val: number) => {
    const limits = { h: 360, s: 100, l: 100 };
    const newHsl = {
      ...hsl,
      [channel]: Math.max(0, Math.min(limits[channel], val)),
    };
    const newRgb = hslToRgb(newHsl.h, newHsl.s, newHsl.l);
    const newHex = rgbToHex(newRgb.r, newRgb.g, newRgb.b);
    onChange(newHex);
  };

  const handleSaveColor = () => {
    if (!savedColors.includes(value)) {
      const newSavedColors = [...savedColors, value].slice(-12);
      setSavedColors(newSavedColors);
      localStorage.setItem("savedColors", JSON.stringify(newSavedColors));
    }
  };

  const handleRemoveSavedColor = (color: string) => {
    const newSavedColors = savedColors.filter((c) => c !== color);
    setSavedColors(newSavedColors);
    localStorage.setItem("savedColors", JSON.stringify(newSavedColors));
  };

  const handleCopyColor = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const colorPresets = {
    pastels: [
      "#FFB3BA",
      "#FFCCCB",
      "#FFDFBA",
      "#FFFFBA",
      "#BAFFC9",
      "#BAE1FF",
      "#E0BBE4",
      "#FFE4F5",
    ],
    vibrant: [
      "#FF006E",
      "#FB5607",
      "#FFBE0B",
      "#8338EC",
      "#3A86FF",
      "#06FFA5",
      "#C1121F",
    ],
    earth: [
      "#8B4513",
      "#D2691E",
      "#CD853F",
      "#DEB887",
      "#F5DEB3",
      "#D2B48C",
      "#A0826D",
      "#6B5344",
    ],
    cool: [
      "#264653",
      "#2A9D8F",
      "#E9C46A",
      "#F4A261",
      "#E76F51",
      "#457B9D",
      "#A8DADC",
      "#F1FAEE",
    ],
    warm: [
      "#D62828",
      "#F77F00",
      "#FCBF49",
      "#EAE2B7",
      "#003049",
      "#669BBC",
      "#780000",
      "#C9ADA7",
    ],
    monochrome: [
      "#000000",
      "#2D2D2D",
      "#555555",
      "#808080",
      "#AAAAAA",
      "#CCCCCC",
      "#DDDDDD",
      "#F5F5F5",
    ],
  };

  return (
    <div className="space-y-4">
      {/* Compact Mode Tabs */}
      <div className="bg-muted/50 flex rounded-xl p-1">
        {["picker", "presets", "saved"].map((m) => (
          <button
            key={m}
            onClick={() => setMode(m as any)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-all ${
              mode === m
                ? "text-primary bg-white shadow-sm ring-1 ring-black/10"
                : "text-muted-foreground hover:text-foreground hover:bg-white/50"
            }`}
          >
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </button>
        ))}
      </div>

      {/* Picker Mode */}
      {mode === "picker" && (
        <div className="space-y-4">
          <div className="flex items-start gap-4">
            {/* Main Color Swatch */}
            <div className="group relative shrink-0">
              <button
                type="button"
                onClick={() => setShowAdvanced((prev) => !prev)}
                className="ring-border h-14 w-14 overflow-hidden rounded-full border-4 border-white shadow-lg ring-1 transition-transform group-hover:scale-105"
                style={{ backgroundColor: value }}
                aria-label="Toggle advanced color controls"
              />
            </div>

            {/* Color Info & Actions */}
            <div className="flex-1 space-y-2">
              <div>
                <p className="text-foreground text-xs font-semibold">
                  {getColorName(value)}
                </p>
                <p className="text-muted-foreground text-[10px]">
                  Selected Color
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    value={value.toUpperCase()}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (/^#[0-9A-F]*$/i.test(v)) onChange(v);
                    }}
                    className="h-8 pr-8 font-mono text-xs uppercase"
                    maxLength={7}
                  />
                  <div
                    className="absolute top-1/2 right-2 h-4 w-4 -translate-y-1/2 rounded-full border border-black/10"
                    style={{ backgroundColor: value }}
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 px-2 text-[10px]"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                >
                  {showAdvanced ? "Hide" : "Adjust"}
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  className="h-8 w-8 shrink-0"
                  onClick={handleCopyColor}
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-green-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  className={`h-8 w-8 shrink-0 ${savedColors.includes(value) ? "bg-red-50 text-red-500 hover:text-red-600" : ""}`}
                  onClick={handleSaveColor}
                >
                  <Heart
                    className={`h-3 w-3 ${savedColors.includes(value) ? "fill-current" : ""}`}
                  />
                </Button>
              </div>
            </div>
          </div>

          {showAdvanced ? (
            <div className="space-y-2">
              <p className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
                RGB
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "r", label: "R", value: rgb.r },
                    { key: "g", label: "G", value: rgb.g },
                    { key: "b", label: "B", value: rgb.b },
                  ] as const
                ).map((channel) => (
                  <div key={channel.key} className="space-y-1">
                    <Label className="text-[10px] font-medium">
                      {channel.label}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={255}
                      value={channel.value}
                      onChange={(e) =>
                        handleRgbChange(
                          channel.key,
                          Number(e.target.value || 0),
                        )
                      }
                      className="h-8 px-2 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Compact Harmony */}
          <div className="pt-2">
            <p className="text-muted-foreground mb-2 text-center text-[10px] font-medium tracking-widest uppercase">
              Harmonies
            </p>
            <div className="flex justify-center gap-1.5">
              <button
                onClick={() => onChange(complementary)}
                className="h-8 w-8 rounded-full border border-black/10 shadow-sm transition hover:scale-110 disabled:opacity-50"
                style={{ backgroundColor: complementary }}
                title="Complementary"
              />
              {analogous.map((c, i) => (
                <button
                  key={i}
                  onClick={() => onChange(c)}
                  className="h-8 w-8 rounded-full border border-black/10 shadow-sm transition hover:scale-110"
                  style={{ backgroundColor: c }}
                  title="Analogous"
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Presets Mode */}
      {mode === "presets" && (
        <div className="max-h-[300px] space-y-4 overflow-y-auto pr-1">
          {Object.entries(colorPresets).map(([name, colors]) => (
            <div key={name}>
              <p className="text-muted-foreground mb-2 text-[10px] font-bold tracking-wider uppercase">
                {name}
              </p>
              <div className="grid grid-cols-5 gap-2">
                {colors.map((c) => (
                  <button
                    key={c}
                    onClick={() => onChange(c)}
                    className="focus:ring-primary aspect-square rounded-full border border-black/10 shadow-sm transition hover:scale-110 hover:shadow-md focus:ring-2 focus:ring-offset-1 focus:outline-hidden"
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Saved & Recent Mode */}
      {mode === "saved" && (
        <div className="space-y-4">
          {savedColors.length > 0 && (
            <div>
              <p className="text-muted-foreground mb-2 text-[10px] font-bold tracking-wider uppercase">
                Saved
              </p>
              <div className="grid grid-cols-5 gap-2">
                {savedColors.map((c) => (
                  <div key={c} className="group relative">
                    <button
                      onClick={() => onChange(c)}
                      className="aspect-square w-full rounded-lg border border-black/5 shadow-sm transition hover:scale-105"
                      style={{ backgroundColor: c }}
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveSavedColor(c);
                      }}
                      className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white opacity-0 shadow-sm transition group-hover:opacity-100 hover:bg-red-600"
                    >
                      <Trash2 className="h-2 w-2" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {colorHistory.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-muted-foreground text-[10px] font-bold tracking-wider uppercase">
                  Recent
                </p>
                <button
                  onClick={() => {
                    setColorHistory([]);
                    localStorage.removeItem("colorHistory");
                  }}
                  className="text-muted-foreground flex items-center gap-1 text-[9px] hover:text-red-500"
                >
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {colorHistory.slice(0, 12).map((c) => (
                  <button
                    key={c}
                    onClick={() => onChange(c)}
                    className="aspect-square rounded-md border border-black/5 shadow-xs transition hover:scale-110"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}

          {savedColors.length === 0 && colorHistory.length === 0 && (
            <div className="py-8 text-center">
              <p className="text-muted-foreground text-xs">
                No saved or recent colors.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
