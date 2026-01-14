"use client";

import { useEffect, useState } from "react";

import { Check, Clock, Copy, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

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
    <Card className="border-border/50 space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="text-muted-foreground h-4 w-4" />
          <Label className="text-sm font-medium">Recent Colors</Label>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleClear}
          className="text-muted-foreground hover:text-destructive h-7 gap-1 text-xs"
        >
          <Trash2 className="h-3 w-3" />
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
              className="border-border hover:border-primary ring-primary/30 aspect-square w-full rounded-lg border-2 transition group-hover:ring-2"
              style={{ backgroundColor: hex }}
              title={hex}
            />
            <div className="bg-background border-border absolute z-10 mt-1 hidden rounded border p-1 font-mono text-xs whitespace-nowrap group-hover:block">
              {hex}
            </div>
          </div>
        ))}
      </div>

      <div className="grid max-h-24 grid-cols-1 gap-1 overflow-y-auto text-xs">
        {history.slice(0, 3).map(({ hex, timestamp }, idx) => (
          <div
            key={`history-list-${idx}`}
            className="bg-secondary/50 group hover:bg-secondary flex items-center justify-between rounded p-1.5 transition"
          >
            <div className="flex items-center gap-2">
              <div
                className="border-border h-3 w-3 rounded border"
                style={{ backgroundColor: hex }}
              />
              <code className="text-muted-foreground font-mono">{hex}</code>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleCopy(hex)}
              className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100"
            >
              {copied === hex ? (
                <Check className="h-3 w-3 text-green-500" />
              ) : (
                <Copy className="text-muted-foreground h-3 w-3" />
              )}
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
}
