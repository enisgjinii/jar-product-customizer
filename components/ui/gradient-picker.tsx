"use client";

import { useState } from "react";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface GradientStop {
  color: string;
  position: number;
}

interface GradientPickerProps {
  value: { stops: GradientStop[]; angle: number };
  onChange: (gradient: { stops: GradientStop[]; angle: number }) => void;
  label?: string;
}

export function GradientPicker({
  value,
  onChange,
  label = "Gradient Picker",
}: GradientPickerProps) {
  const [selectedStopIndex, setSelectedStopIndex] = useState(0);

  const gradientString = `linear-gradient(${value.angle}deg, ${value.stops
    .sort((a, b) => a.position - b.position)
    .map((stop) => `${stop.color} ${stop.position}%`)
    .join(", ")})`;

  const addStop = () => {
    const newStops = [...value.stops];
    newStops.push({ color: "#ffffff", position: 50 });
    newStops.sort((a, b) => a.position - b.position);
    onChange({ ...value, stops: newStops });
  };

  const removeStop = (index: number) => {
    if (value.stops.length <= 2) return;
    const newStops = value.stops.filter((_, i) => i !== index);
    onChange({ ...value, stops: newStops });
    setSelectedStopIndex(Math.max(0, selectedStopIndex - 1));
  };

  const updateStop = (index: number, updates: Partial<GradientStop>) => {
    const newStops = [...value.stops];
    newStops[index] = { ...newStops[index], ...updates };
    newStops.sort((a, b) => a.position - b.position);
    onChange({ ...value, stops: newStops });
  };

  const currentStop = value.stops[selectedStopIndex];

  return (
    <div className="from-background to-secondary/30 border-border/50 space-y-4 rounded-xl border bg-gradient-to-br p-4">
      <Label className="text-base font-bold">{label}</Label>

      {/* Gradient Preview */}
      <div
        className="border-border/50 h-24 w-full rounded-lg border shadow-sm"
        style={{ background: gradientString }}
      />

      {/* Angle Control */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <Label className="text-xs font-medium">Angle</Label>
          <span className="bg-muted rounded px-2 py-0.5 font-mono text-xs">
            {value.angle}°
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="360"
          value={value.angle}
          onChange={(e) =>
            onChange({ ...value, angle: parseInt(e.target.value) })
          }
          className="w-full"
        />
      </div>

      {/* Color Stops */}
      <div className="space-y-3 border-t pt-4">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium">Color Stops</Label>
          <Button size="sm" variant="outline" onClick={addStop} className="h-7">
            <Plus className="mr-1 h-3 w-3" />
            Add
          </Button>
        </div>

        <div className="space-y-2">
          {value.stops.map((stop, idx) => (
            <div
              key={idx}
              onClick={() => setSelectedStopIndex(idx)}
              className={`cursor-pointer rounded-lg border-2 p-3 transition ${
                selectedStopIndex === idx
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50"
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={stop.color}
                  onChange={(e) => updateStop(idx, { color: e.target.value })}
                  className="border-border h-10 w-10 cursor-pointer rounded border"
                />
                <div className="flex-1">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono text-xs">{stop.color}</span>
                    <span className="font-mono text-xs">{stop.position}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={stop.position}
                    onChange={(e) =>
                      updateStop(idx, { position: parseInt(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
                {value.stops.length > 2 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeStop(idx)}
                    className="h-8 px-2"
                  >
                    <Trash2 className="text-destructive h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Preset Gradients */}
      <div className="space-y-2 border-t pt-4">
        <p className="text-xs font-medium">Preset Gradients</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              name: "Sunset",
              stops: [
                { color: "#FF6B6B", position: 0 },
                { color: "#FFE66D", position: 100 },
              ],
              angle: 90,
            },
            {
              name: "Ocean",
              stops: [
                { color: "#006BA6", position: 0 },
                { color: "#0496FF", position: 100 },
              ],
              angle: 90,
            },
            {
              name: "Forest",
              stops: [
                { color: "#134E5E", position: 0 },
                { color: "#71B280", position: 100 },
              ],
              angle: 90,
            },
            {
              name: "Purple",
              stops: [
                { color: "#667eea", position: 0 },
                { color: "#764ba2", position: 100 },
              ],
              angle: 90,
            },
          ].map((preset) => (
            <button
              key={preset.name}
              onClick={() =>
                onChange({ stops: preset.stops, angle: preset.angle })
              }
              className="border-border hover:border-primary/50 rounded-lg border p-3 text-left transition"
            >
              <div
                className="mb-2 h-8 w-full rounded"
                style={{
                  background: `linear-gradient(${preset.angle}deg, ${preset.stops
                    .map((s) => `${s.color} ${s.position}%`)
                    .join(", ")})`,
                }}
              />
              <p className="text-xs font-medium">{preset.name}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
