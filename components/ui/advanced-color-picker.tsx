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
  const [mode, setMode] = useState<"picker" | "palettes" | "saved">("picker");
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
    <div className="from-background to-secondary/30 border-border/50 space-y-6 rounded-xl border bg-gradient-to-br p-4">
      {/* Header */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2 text-base font-bold">
          <div
            className="border-border/50 h-8 w-8 rounded-lg border-2"
            style={{ backgroundColor: value }}
          />
          {label}
          <span className="bg-muted rounded px-2 py-0.5 font-mono text-xs">
            {value}
          </span>
        </Label>
        <p className="text-muted-foreground text-xs">{getColorName(value)}</p>
      </div>

      {/* Mode Selector */}
      <div className="flex flex-wrap gap-2">
        {["picker", "palettes", "saved"].map((m) => (
          <Button
            key={m}
            variant={mode === m ? "default" : "outline"}
            size="sm"
            onClick={() => setMode(m as typeof mode)}
            className="text-xs"
          >
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </Button>
        ))}
      </div>

      {/* Color Picker Mode */}
      {mode === "picker" && (
        <div className="space-y-4">
          {/* Native Color Input */}
          <div>
            <Label className="mb-2 block text-xs font-medium">
              Color Picker
            </Label>
            <input
              type="color"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="border-border h-12 w-full cursor-pointer rounded-lg border"
            />
          </div>

          {/* Hex Input */}
          <div>
            <Label
              htmlFor="hex-input"
              className="mb-2 block text-xs font-medium"
            >
              Hex Value
            </Label>
            <div className="flex gap-2">
              <Input
                id="hex-input"
                type="text"
                value={value}
                onChange={(e) => {
                  const hex = e.target.value;
                  if (/^#[0-9A-F]{6}$/i.test(hex)) {
                    onChange(hex);
                  }
                }}
                className="font-mono text-sm"
                placeholder="#000000"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopyColor}
                className="px-3"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-green-500" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {/* RGB Sliders */}
          <div className="space-y-3 border-t pt-4">
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-primary text-xs font-medium hover:underline"
            >
              {showAdvanced ? "Hide" : "Show"} RGB/HSL
            </button>

            {showAdvanced && (
              <div className="space-y-3">
                {/* RGB */}
                <div className="grid grid-cols-3 gap-3">
                  {(["r", "g", "b"] as const).map((channel) => (
                    <div key={channel}>
                      <div className="mb-1 flex items-center justify-between">
                        <Label className="text-xs font-medium uppercase">
                          {channel}
                        </Label>
                        <span className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                          {rgb[channel]}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="255"
                        value={rgb[channel]}
                        onChange={(e) =>
                          handleRgbChange(channel, parseInt(e.target.value))
                        }
                        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gradient-to-r from-black to-white"
                      />
                    </div>
                  ))}
                </div>

                {/* HSL */}
                <div className="grid grid-cols-3 gap-3 border-t pt-3">
                  {(["h", "s", "l"] as const).map((channel) => (
                    <div key={channel}>
                      <div className="mb-1 flex items-center justify-between">
                        <Label className="text-xs font-medium uppercase">
                          {channel}
                        </Label>
                        <span className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                          {hsl[channel]}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max={channel === "h" ? 360 : 100}
                        value={hsl[channel]}
                        onChange={(e) =>
                          handleHslChange(channel, parseInt(e.target.value))
                        }
                        className="h-2 w-full cursor-pointer appearance-none rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Color Harmony */}
          <div className="space-y-2 border-t pt-4">
            <p className="text-xs font-medium">Color Harmony</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => onChange(value)}
                title="Primary"
                className="border-border hover:border-primary h-10 rounded-lg border transition"
                style={{ backgroundColor: value }}
              />
              <button
                onClick={() => onChange(complementary)}
                title="Complementary"
                className="border-border hover:border-primary h-10 rounded-lg border transition"
                style={{ backgroundColor: complementary }}
              />
              {analogous.map((color, idx) => (
                <button
                  key={idx}
                  onClick={() => onChange(color)}
                  title="Analogous"
                  className="border-border hover:border-primary h-10 rounded-lg border transition"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          {/* Save Color */}
          <Button
            onClick={handleSaveColor}
            variant="outline"
            className="w-full text-xs"
          >
            <Heart className="mr-2 h-3 w-3" />
            Save Color
          </Button>
        </div>
      )}

      {/* Palettes Mode */}
      {mode === "palettes" && (
        <div className="space-y-4">
          {Object.entries(colorPresets).map(([paletteName, colors]) => (
            <div key={paletteName}>
              <p className="text-muted-foreground mb-2 text-xs font-medium capitalize">
                {paletteName}
              </p>
              <div className="grid grid-cols-4 gap-2">
                {colors.map((color, idx) => (
                  <button
                    key={`${paletteName}-${color}-${idx}`}
                    onClick={() => onChange(color)}
                    className={`h-10 rounded-lg border-2 transition-all ${
                      value === color
                        ? "border-primary ring-primary/50 ring-2"
                        : "border-border hover:border-primary/50"
                    }`}
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Saved Colors Mode */}
      {mode === "saved" && (
        <div className="space-y-4">
          {savedColors.length > 0 ? (
            <div className="grid grid-cols-4 gap-2">
              {savedColors.map((color) => (
                <div key={color} className="group relative">
                  <button
                    onClick={() => onChange(color)}
                    className={`h-10 w-full rounded-lg border-2 transition-all ${
                      value === color
                        ? "border-primary ring-primary/50 ring-2"
                        : "border-border hover:border-primary/50"
                    }`}
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                  <button
                    onClick={() => handleRemoveSavedColor(color)}
                    className="bg-destructive absolute -top-2 -right-2 rounded-full p-1 text-white opacity-0 transition group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground py-8 text-center text-xs">
              No saved colors yet. Save colors from the picker to see them here.
            </p>
          )}
        </div>
      )}

      {/* Color History */}
      {colorHistory.length > 0 && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-muted-foreground text-xs font-medium">
            Recent Colors
          </p>
          <div className="flex flex-wrap gap-1">
            {colorHistory.slice(0, 6).map((color) => (
              <button
                key={color}
                onClick={() => onChange(color)}
                className="border-border ring-primary h-6 w-6 rounded border transition hover:ring-2"
                style={{ backgroundColor: color }}
                title={color}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
