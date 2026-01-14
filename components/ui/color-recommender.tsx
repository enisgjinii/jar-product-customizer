"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  getColorRecommendations,
  SEASONAL_PALETTES,
  BRAND_PALETTES,
  MATERIAL_COLOR_RECOMMENDATIONS,
  COLOR_NAMES,
  checkWCAGCompliance,
  generateShades,
  generateTints,
  isLightColor,
} from "@/lib/color-utils";
import { Copy, Lightbulb, Check } from "lucide-react";

interface ColorRecommenderProps {
  currentColor: string;
  onColorSelect: (color: string) => void;
  material?: "standard" | "metallic" | "matte" | "glossy";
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
    <div className="space-y-4 p-4 bg-gradient-to-br from-background to-secondary/30 rounded-xl border border-border/50">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Lightbulb className="w-5 h-5 text-yellow-500" />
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
          <p className="text-xs text-muted-foreground">
            {recommendations.description}
          </p>
          <div className="space-y-2">
            {recommendations.palette.map((color, idx) => (
              <button
                key={`rec-${idx}`}
                onClick={() => handleColorSelect(color)}
                className="w-full flex items-center gap-3 p-3 rounded-lg border border-border hover:border-primary/50 transition"
              >
                <div
                  className="w-10 h-10 rounded border border-border/50"
                  style={{ backgroundColor: color }}
                />
                <div className="flex-1 text-left">
                  <p className="text-sm font-medium">
                    {COLOR_NAMES[color] || color}
                  </p>
                  <p className="text-xs font-mono text-muted-foreground">
                    {color}
                  </p>
                </div>
                {copied === color ? (
                  <Check className="w-4 h-4 text-green-500" />
                ) : (
                  <Copy className="w-4 h-4 text-muted-foreground" />
                )}
              </button>
            ))}
          </div>
          <div className="text-xs text-muted-foreground">
            Material: {material} colors recommended
          </div>
          {materialColors.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium">
                Best for {material} materials:
              </p>
              <div className="flex gap-2 flex-wrap">
                {materialColors.map((color, idx) => (
                  <button
                    key={`mat-${idx}`}
                    onClick={() => handleColorSelect(color)}
                    className="h-8 w-12 rounded border border-border hover:ring-2 ring-primary transition"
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
            <Card key={palette.season} className="p-3 space-y-2">
              <p className="text-sm font-semibold">{palette.season}</p>
              <p className="text-xs text-muted-foreground">
                {palette.description}
              </p>
              <div className="grid grid-cols-5 gap-2">
                {palette.colors.map((color, idx) => (
                  <button
                    key={`${palette.season}-${idx}`}
                    onClick={() => handleColorSelect(color)}
                    className="aspect-square rounded-lg border border-border hover:ring-2 ring-primary transition"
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
            <Card key={brandName} className="p-3 space-y-2">
              <p className="text-sm font-semibold capitalize">{brandName}</p>
              <div className="flex gap-2">
                {colors.map((color, idx) => (
                  <button
                    key={`${brandName}-${idx}`}
                    onClick={() => handleColorSelect(color)}
                    className="flex-1 h-8 rounded border border-border hover:ring-2 ring-primary transition"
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
          <Card className="p-3 space-y-2">
            <p className="text-sm font-semibold">Shades (Darker)</p>
            <div className="flex gap-2">
              {shades.map((color, idx) => (
                <button
                  key={`shade-${idx}`}
                  onClick={() => handleColorSelect(color)}
                  className="flex-1 h-8 rounded border border-border hover:ring-2 ring-primary transition"
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
            </div>
          </Card>

          <Card className="p-3 space-y-2">
            <p className="text-sm font-semibold">Tints (Lighter)</p>
            <div className="flex gap-2">
              {tints.map((color, idx) => (
                <button
                  key={`tint-${idx}`}
                  onClick={() => handleColorSelect(color)}
                  className="flex-1 h-8 rounded border border-border hover:ring-2 ring-primary transition"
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
          <Card className="p-3 space-y-2">
            <p className="text-sm font-semibold">Contrast Check</p>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div
                  className="flex-1 h-12 rounded border border-border flex items-center justify-center text-black"
                  style={{ backgroundColor: currentColor }}
                >
                  <span className="font-semibold">Black Text</span>
                </div>
                <span className="text-xs font-mono">
                  {wcagCheck.ratio.toFixed(2)}:1
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div
                  className="flex-1 h-12 rounded border border-border flex items-center justify-center text-white"
                  style={{ backgroundColor: currentColor }}
                >
                  <span className="font-semibold">White Text</span>
                </div>
                <span className="text-xs font-mono">
                  {wcagCheck.ratio.toFixed(2)}:1
                </span>
              </div>
            </div>
            <div
              className={`text-xs p-2 rounded ${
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

          <Card className="p-3 space-y-2">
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
                  className="w-full flex items-center gap-3 p-3 rounded-lg border border-border hover:border-primary/50 transition"
                >
                  <div
                    className="w-10 h-10 rounded border border-border/50"
                    style={{ backgroundColor: alt.color }}
                  />
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium">{alt.label}</p>
                    <p className="text-xs font-mono text-muted-foreground">
                      {alt.color}
                    </p>
                  </div>
                  <Copy className="w-4 h-4 text-muted-foreground" />
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
