"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Copy, Check, Star } from "lucide-react";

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
            <Plus className="w-3 h-3" />
            Add Color
          </Button>
        )}
      </div>

      {/* Add Color Form */}
      {showAddForm && (
        <Card className="p-3 space-y-3 bg-secondary/50">
          <div className="space-y-2">
            <Label className="text-xs">Color Name</Label>
            <Input
              placeholder="e.g., Midnight Blue"
              value={newColorName}
              onChange={(e) => setNewColorName(e.target.value)}
              className="text-sm h-9"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Color Value</Label>
            <div className="flex gap-2">
              <input
                type="color"
                value={newColorHex}
                onChange={(e) => setNewColorHex(e.target.value)}
                className="h-9 w-14 rounded border border-border cursor-pointer"
              />
              <Input
                value={newColorHex}
                onChange={(e) => setNewColorHex(e.target.value)}
                className="text-sm h-9 font-mono"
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
          <p className="text-xs font-semibold text-muted-foreground">
            Favorites
          </p>
          <div className="grid grid-cols-4 gap-2">
            {favoriteColors.map((color) => (
              <div key={color.hex} className="group">
                <button
                  onClick={() => onSelectColor(color.hex)}
                  className="w-full aspect-square rounded-lg border-2 border-yellow-400/50 hover:border-yellow-400 transition group-hover:ring-2 ring-yellow-400/30"
                  style={{ backgroundColor: color.hex }}
                  title={color.name}
                >
                  <Star className="w-3 h-3 text-yellow-400 mx-auto opacity-0 group-hover:opacity-100 transition" />
                </button>
                <p className="text-xs mt-1 text-center truncate font-medium">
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
            <p className="text-xs font-semibold text-muted-foreground">
              Palette
            </p>
          )}
          <div className="space-y-2">
            {regularColors.map((color) => (
              <div
                key={color.hex}
                className="flex items-center gap-2 p-2 rounded-lg border border-border/50 hover:bg-secondary/50 transition group"
              >
                <button
                  onClick={() => onSelectColor(color.hex)}
                  className="flex-shrink-0 h-8 w-12 rounded border border-border/50 hover:ring-2 ring-primary transition cursor-pointer"
                  style={{ backgroundColor: color.hex }}
                  title={color.name}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{color.name}</p>
                  <p className="text-xs font-mono text-muted-foreground">
                    {color.hex}
                  </p>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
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
                        className={`w-3.5 h-3.5 ${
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
                      <Check className="w-3.5 h-3.5 text-green-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                    )}
                  </Button>
                  {onRemoveColor && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemoveColor(color.hex)}
                      className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {colors.length === 0 && (
        <div className="text-center py-6 text-muted-foreground">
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
