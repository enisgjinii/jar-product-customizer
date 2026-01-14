"use client";

import { useState } from "react";

import { Check, Copy, Plus, Star, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PaletteColor {
  name: string;
  hex: string;
  isFavorite?: boolean;
}

interface ColorPaletteManagerProps {
  colors: PaletteColor[];
  onAddColor?: (color: PaletteColor) => void;
  onRemoveColor?: (hex: string) => void;
  onToggleFavorite?: (hex: string) => void;
  onSelectColor: (color: string) => void;
  title?: string;
  showFavorites?: boolean;
}

export function ColorPaletteManager({
  colors,
  onAddColor,
  onRemoveColor,
  onToggleFavorite,
  onSelectColor,
  title = "Custom Palette",
  showFavorites = true,
}: ColorPaletteManagerProps) {
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#ffffff");
  const [copied, setCopied] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const handleAddColor = () => {
    if (newColorName.trim() && newColorHex) {
      onAddColor?.({
        name: newColorName.trim(),
        hex: newColorHex,
        isFavorite: false,
      });
      setNewColorName("");
      setNewColorHex("#ffffff");
      setShowAddForm(false);
    }
  };

  const handleCopy = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopied(hex);
    setTimeout(() => setCopied(null), 2000);
  };

  const favoriteColors = colors.filter((c) => c.isFavorite);
  const regularColors = colors.filter((c) => !c.isFavorite);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="text-base font-bold">{title}</Label>
        {onAddColor && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAddForm(!showAddForm)}
            className="gap-1"
          >
            <Plus className="h-3 w-3" />
            Add Color
          </Button>
        )}
      </div>

      {/* Add Color Form */}
      {showAddForm && (
        <Card className="bg-secondary/50 space-y-3 p-3">
          <div className="space-y-2">
            <Label className="text-xs">Color Name</Label>
            <Input
              placeholder="e.g., Midnight Blue"
              value={newColorName}
              onChange={(e) => setNewColorName(e.target.value)}
              className="h-9 text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Color Value</Label>
            <div className="flex gap-2">
              <input
                type="color"
                value={newColorHex}
                onChange={(e) => setNewColorHex(e.target.value)}
                className="border-border h-9 w-14 cursor-pointer rounded border"
              />
              <Input
                value={newColorHex}
                onChange={(e) => setNewColorHex(e.target.value)}
                className="h-9 font-mono text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={handleAddColor} className="flex-1">
              Save Color
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowAddForm(false)}
              className="flex-1"
            >
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {/* Favorite Colors Section */}
      {showFavorites && favoriteColors.length > 0 && (
        <div className="space-y-2">
          <p className="text-muted-foreground text-xs font-semibold">
            Favorites
          </p>
          <div className="grid grid-cols-4 gap-2">
            {favoriteColors.map((color) => (
              <div key={color.hex} className="group">
                <button
                  onClick={() => onSelectColor(color.hex)}
                  className="aspect-square w-full rounded-lg border-2 border-yellow-400/50 ring-yellow-400/30 transition group-hover:ring-2 hover:border-yellow-400"
                  style={{ backgroundColor: color.hex }}
                  title={color.name}
                >
                  <Star className="mx-auto h-3 w-3 text-yellow-400 opacity-0 transition group-hover:opacity-100" />
                </button>
                <p className="mt-1 truncate text-center text-xs font-medium">
                  {color.name}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Regular Colors */}
      {regularColors.length > 0 && (
        <div className="space-y-2">
          {showFavorites && favoriteColors.length > 0 && (
            <p className="text-muted-foreground text-xs font-semibold">
              Palette
            </p>
          )}
          <div className="space-y-2">
            {regularColors.map((color) => (
              <div
                key={color.hex}
                className="border-border/50 hover:bg-secondary/50 group flex items-center gap-2 rounded-lg border p-2 transition"
              >
                <button
                  onClick={() => onSelectColor(color.hex)}
                  className="border-border/50 ring-primary h-8 w-12 flex-shrink-0 cursor-pointer rounded border transition hover:ring-2"
                  style={{ backgroundColor: color.hex }}
                  title={color.name}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{color.name}</p>
                  <p className="text-muted-foreground font-mono text-xs">
                    {color.hex}
                  </p>
                </div>
                <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                  {onToggleFavorite && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onToggleFavorite(color.hex)}
                      className="h-7 w-7 p-0"
                      title={
                        color.isFavorite ? "Remove favorite" : "Add favorite"
                      }
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          color.isFavorite
                            ? "fill-yellow-400 text-yellow-400"
                            : "text-muted-foreground"
                        }`}
                      />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCopy(color.hex)}
                    className="h-7 w-7 p-0"
                  >
                    {copied === color.hex ? (
                      <Check className="h-3.5 w-3.5 text-green-500" />
                    ) : (
                      <Copy className="text-muted-foreground h-3.5 w-3.5" />
                    )}
                  </Button>
                  {onRemoveColor && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemoveColor(color.hex)}
                      className="text-destructive hover:text-destructive h-7 w-7 p-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {colors.length === 0 && (
        <div className="text-muted-foreground py-6 text-center">
          <p className="text-sm">
            {onAddColor
              ? "No colors yet. Add one to get started!"
              : "No colors available"}
          </p>
        </div>
      )}
    </div>
  );
}
