"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Copy, Check, Trash2, Clock } from "lucide-react";

interface ColorHistoryProps {
  onColorSelect: (color: string) => void;
  maxItems?: number;
}

export function ColorHistory({
  onColorSelect,
  maxItems = 12,
}: ColorHistoryProps) {
  const [history, setHistory] = useState<
    Array<{ hex: string; timestamp: number }>
  >([]);
  const [copied, setCopied] = useState<string | null>(null);

  // Load history from localStorage
  useEffect(() => {
    const stored = localStorage.getItem("colorHistory");
    if (stored) {
      try {
        setHistory(JSON.parse(stored));
      } catch {
        setHistory([]);
      }
    }
  }, []);

  // Add color to history
  useEffect(() => {
    const handleColorChange = (e: CustomEvent) => {
      const color = e.detail as string;
      if (!color.match(/^#[0-9A-F]{6}$/i)) return;

      setHistory((prev) => {
        const filtered = prev.filter((item) => item.hex !== color);
        const updated = [
          { hex: color, timestamp: Date.now() },
          ...filtered,
        ].slice(0, maxItems);
        localStorage.setItem("colorHistory", JSON.stringify(updated));
        return updated;
      });
    };

    window.addEventListener(
      "colorSelected",
      handleColorChange as EventListener,
    );
    return () =>
      window.removeEventListener(
        "colorSelected",
        handleColorChange as EventListener,
      );
  }, [maxItems]);

  const handleCopy = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopied(hex);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleClear = () => {
    setHistory([]);
    localStorage.removeItem("colorHistory");
  };

  if (history.length === 0) {
    return null;
  }

  return (
    <Card className="p-3 space-y-2 border-border/50">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-muted-foreground" />
          <Label className="text-sm font-medium">Recent Colors</Label>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleClear}
          className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="w-3 h-3" />
          Clear
        </Button>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {history.map(({ hex }, idx) => (
          <div key={`${hex}-${idx}`} className="group">
            <button
              onClick={() => {
                onColorSelect(hex);
                window.dispatchEvent(
                  new CustomEvent("colorSelected", { detail: hex }),
                );
              }}
              className="w-full aspect-square rounded-lg border-2 border-border hover:border-primary transition group-hover:ring-2 ring-primary/30"
              style={{ backgroundColor: hex }}
              title={hex}
            />
            <div className="absolute hidden group-hover:block mt-1 bg-background border border-border rounded p-1 text-xs font-mono whitespace-nowrap z-10">
              {hex}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-1 max-h-24 overflow-y-auto text-xs">
        {history.slice(0, 3).map(({ hex, timestamp }, idx) => (
          <div
            key={`history-list-${idx}`}
            className="flex items-center justify-between p-1.5 rounded bg-secondary/50 group hover:bg-secondary transition"
          >
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded border border-border"
                style={{ backgroundColor: hex }}
              />
              <code className="font-mono text-muted-foreground">{hex}</code>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleCopy(hex)}
              className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100"
            >
              {copied === hex ? (
                <Check className="w-3 h-3 text-green-500" />
              ) : (
                <Copy className="w-3 h-3 text-muted-foreground" />
              )}
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
}
