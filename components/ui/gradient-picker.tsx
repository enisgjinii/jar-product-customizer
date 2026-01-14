"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Trash2, Plus } from "lucide-react";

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
    <div className="space-y-4 p-4 bg-gradient-to-br from-background to-secondary/30 rounded-xl border border-border/50">
      <Label className="text-base font-bold">{label}</Label>

      {/* Gradient Preview */}
      <div
        className="w-full h-24 rounded-lg border border-border/50 shadow-sm"
        style={{ background: gradientString }}
      />

      {/* Angle Control */}
      <div>
        <div className="flex justify-between items-center mb-2">
          <Label className="text-xs font-medium">Angle</Label>
          <span className="text-xs font-mono bg-muted px-2 py-0.5 rounded">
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
      <div className="border-t pt-4 space-y-3">
        <div className="flex justify-between items-center">
          <Label className="text-xs font-medium">Color Stops</Label>
          <Button size="sm" variant="outline" onClick={addStop} className="h-7">
            <Plus className="w-3 h-3 mr-1" />
            Add
          </Button>
        </div>

        <div className="space-y-2">
          {value.stops.map((stop, idx) => (
            <div
              key={idx}
              onClick={() => setSelectedStopIndex(idx)}
              className={`p-3 rounded-lg border-2 cursor-pointer transition ${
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
                  className="w-10 h-10 rounded border border-border cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-mono">{stop.color}</span>
                    <span className="text-xs font-mono">{stop.position}%</span>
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
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Preset Gradients */}
      <div className="border-t pt-4 space-y-2">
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
              className="p-3 rounded-lg border border-border hover:border-primary/50 text-left transition"
            >
              <div
                className="w-full h-8 rounded mb-2"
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
