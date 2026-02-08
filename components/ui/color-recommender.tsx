"use client";

import { useState } from "react";

import { Check, Copy, Lightbulb } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

import {
  BRAND_PALETTES,
  COLOR_NAMES,
  MATERIAL_COLOR_RECOMMENDATIONS,
  SEASONAL_PALETTES,
  checkWCAGCompliance,
  generateShades,
  generateTints,
  getColorRecommendations,
  isLightColor,
} from "@/lib/color-utils";

interface ColorRecommenderProps {
  currentColor: string;
  onColorSelect: (color: string) => void;
  material?:
    | "standard"
    | "matte"
    | "glossy"
    | "satin"
    | "frosted"
    | "translucent"
    | "soft_touch"
    | "hard_plastic"
    | "ceramic"
    | "rubber";
}

export function ColorRecommender({
  currentColor,
  onColorSelect,
  material = "standard",
}: ColorRecommenderProps) {
  const [activeTab, setActiveTab] = useState<
    "recommendations" | "seasonal" | "brand" | "shades" | "accessibility"
  >("recommendations");
  const [copied, setCopied] = useState<string | null>(null);

  const recommendations = getColorRecommendations(currentColor);
  const materialColors = MATERIAL_COLOR_RECOMMENDATIONS[material] || [];
  const wcagCheck = checkWCAGCompliance(currentColor, "#FFFFFF");
  const shades = generateShades(currentColor, 4);
  const tints = generateTints(currentColor, 4);

  const handleCopy = (color: string) => {
    navigator.clipboard.writeText(color);
    setCopied(color);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleColorSelect = (color: string) => {
    onColorSelect(color);
    handleCopy(color);
  };

  return (
    <div className="from-background to-secondary/30 border-border/50 space-y-4 rounded-xl border bg-gradient-to-br p-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Lightbulb className="h-5 w-5 text-yellow-500" />
        <Label className="text-base font-bold">Color Recommendations</Label>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {[
          "recommendations",
          "seasonal",
          "brand",
          "shades",
          "accessibility",
        ].map((tab) => (
          <Button
            key={tab}
            variant={activeTab === tab ? "default" : "outline"}
            size="sm"
            onClick={() =>
              setActiveTab(
                tab as
                  | "recommendations"
                  | "seasonal"
                  | "brand"
                  | "shades"
                  | "accessibility",
              )
            }
            className="text-xs whitespace-nowrap"
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </Button>
        ))}
      </div>

      {/* Recommendations Tab */}
      {activeTab === "recommendations" && (
        <div className="space-y-3">
          <p className="text-muted-foreground text-xs">
            {recommendations.description}
          </p>
          <div className="space-y-2">
            {recommendations.palette.map((color, idx) => (
              <button
                key={`rec-${idx}`}
                onClick={() => handleColorSelect(color)}
                className="border-border hover:border-primary/50 flex w-full items-center gap-3 rounded-lg border p-3 transition"
              >
                <div
                  className="border-border/50 h-10 w-10 rounded border"
                  style={{ backgroundColor: color }}
                />
                <div className="flex-1 text-left">
                  <p className="text-sm font-medium">
                    {COLOR_NAMES[color] || color}
                  </p>
                  <p className="text-muted-foreground font-mono text-xs">
                    {color}
                  </p>
                </div>
                {copied === color ? (
                  <Check className="h-4 w-4 text-green-500" />
                ) : (
                  <Copy className="text-muted-foreground h-4 w-4" />
                )}
              </button>
            ))}
          </div>
          <div className="text-muted-foreground text-xs">
            Material: {material} colors recommended
          </div>
          {materialColors.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium">
                Best for {material} materials:
              </p>
              <div className="flex flex-wrap gap-2">
                {materialColors.map((color, idx) => (
                  <button
                    key={`mat-${idx}`}
                    onClick={() => handleColorSelect(color)}
                    className="border-border ring-primary h-8 w-12 rounded border transition hover:ring-2"
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Seasonal Tab */}
      {activeTab === "seasonal" && (
        <div className="space-y-4">
          {SEASONAL_PALETTES.map((palette) => (
            <Card key={palette.season} className="space-y-2 p-3">
              <p className="text-sm font-semibold">{palette.season}</p>
              <p className="text-muted-foreground text-xs">
                {palette.description}
              </p>
              <div className="grid grid-cols-5 gap-2">
                {palette.colors.map((color, idx) => (
                  <button
                    key={`${palette.season}-${idx}`}
                    onClick={() => handleColorSelect(color)}
                    className="border-border ring-primary aspect-square rounded-lg border transition hover:ring-2"
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Brand Tab */}
      {activeTab === "brand" && (
        <div className="space-y-3">
          {Object.entries(BRAND_PALETTES).map(([brandName, colors]) => (
            <Card key={brandName} className="space-y-2 p-3">
              <p className="text-sm font-semibold capitalize">{brandName}</p>
              <div className="flex gap-2">
                {colors.map((color, idx) => (
                  <button
                    key={`${brandName}-${idx}`}
                    onClick={() => handleColorSelect(color)}
                    className="border-border ring-primary h-8 flex-1 rounded border transition hover:ring-2"
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Shades & Tints Tab */}
      {activeTab === "shades" && (
        <div className="space-y-4">
          <Card className="space-y-2 p-3">
            <p className="text-sm font-semibold">Shades (Darker)</p>
            <div className="flex gap-2">
              {shades.map((color, idx) => (
                <button
                  key={`shade-${idx}`}
                  onClick={() => handleColorSelect(color)}
                  className="border-border ring-primary h-8 flex-1 rounded border transition hover:ring-2"
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
            </div>
          </Card>

          <Card className="space-y-2 p-3">
            <p className="text-sm font-semibold">Tints (Lighter)</p>
            <div className="flex gap-2">
              {tints.map((color, idx) => (
                <button
                  key={`tint-${idx}`}
                  onClick={() => handleColorSelect(color)}
                  className="border-border ring-primary h-8 flex-1 rounded border transition hover:ring-2"
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Accessibility Tab */}
      {activeTab === "accessibility" && (
        <div className="space-y-3">
          <Card className="space-y-2 p-3">
            <p className="text-sm font-semibold">Contrast Check</p>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div
                  className="border-border flex h-12 flex-1 items-center justify-center rounded border text-black"
                  style={{ backgroundColor: currentColor }}
                >
                  <span className="font-semibold">Black Text</span>
                </div>
                <span className="font-mono text-xs">
                  {wcagCheck.ratio.toFixed(2)}:1
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div
                  className="border-border flex h-12 flex-1 items-center justify-center rounded border text-white"
                  style={{ backgroundColor: currentColor }}
                >
                  <span className="font-semibold">White Text</span>
                </div>
                <span className="font-mono text-xs">
                  {wcagCheck.ratio.toFixed(2)}:1
                </span>
              </div>
            </div>
            <div
              className={`rounded p-2 text-xs ${
                wcagCheck.level === "AAA"
                  ? "bg-green-500/20 text-green-700"
                  : wcagCheck.level === "AA"
                    ? "bg-yellow-500/20 text-yellow-700"
                    : "bg-red-500/20 text-red-700"
              }`}
            >
              WCAG {wcagCheck.level} - {wcagCheck.ratio.toFixed(2)}:1 contrast
              ratio
            </div>
          </Card>

          <Card className="space-y-2 p-3">
            <p className="text-sm font-semibold">Accessible Alternatives</p>
            <div className="space-y-2">
              {[
                {
                  color: isLightColor(currentColor) ? "#000000" : "#FFFFFF",
                  label: "High Contrast",
                },
                {
                  color: isLightColor(currentColor) ? "#1F2937" : "#F3F4F6",
                  label: "Safe Contrast",
                },
              ].map((alt, idx) => (
                <button
                  key={`alt-${idx}`}
                  onClick={() => handleColorSelect(alt.color)}
                  className="border-border hover:border-primary/50 flex w-full items-center gap-3 rounded-lg border p-3 transition"
                >
                  <div
                    className="border-border/50 h-10 w-10 rounded border"
                    style={{ backgroundColor: alt.color }}
                  />
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium">{alt.label}</p>
                    <p className="text-muted-foreground font-mono text-xs">
                      {alt.color}
                    </p>
                  </div>
                  <Copy className="text-muted-foreground h-4 w-4" />
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
