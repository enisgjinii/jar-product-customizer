// Color utility functions for recommendations and analysis

interface ColorMatch {
  color: string;
  name: string;
  harmony: "primary" | "complementary" | "analogous" | "triadic";
}

interface ColorRecommendation {
  season: string;
  colors: string[];
  description: string;
}

// Color name database
export const COLOR_NAMES: Record<string, string> = {
  // Reds
  "#FF0000": "Pure Red",
  "#DC2626": "Crimson",
  "#EF4444": "Red",
  "#F87171": "Light Red",
  "#FCA5A5": "Rose",

  // Blues
  "#0000FF": "Pure Blue",
  "#1E40AF": "Dark Blue",
  "#1E3A8A": "Navy",
  "#3B82F6": "Bright Blue",
  "#60A5FA": "Sky Blue",
  "#93C5FD": "Light Blue",

  // Greens
  "#00FF00": "Lime Green",
  "#059669": "Emerald",
  "#10B981": "Green",
  "#34D399": "Mint",
  "#6EE7B7": "Light Green",

  // Yellows
  "#FFFF00": "Yellow",
  "#F59E0B": "Amber",
  "#FBBF24": "Gold",
  "#FCD34D": "Light Gold",

  // Purples
  "#800080": "Purple",
  "#7C3AED": "Violet",
  "#A78BFA": "Light Purple",

  // Neutral
  "#FFFFFF": "White",
  "#F5F5F5": "Off-White",
  "#E5E7EB": "Light Gray",
  "#D1D5DB": "Stone",
  "#808080": "Gray",
  "#4B5563": "Dark Gray",
  "#2D3748": "Charcoal",
  "#000000": "Black",
};

// Season-based color recommendations
export const SEASONAL_PALETTES: ColorRecommendation[] = [
  {
    season: "Spring",
    colors: [
      "#FFB3BA", // Pastel Pink
      "#BAE1FF", // Pastel Blue
      "#BAFFC9", // Pastel Green
      "#FFFFBA", // Pastel Yellow
      "#FFD1DC", // Light Pink
    ],
    description: "Fresh, light, and airy colors perfect for spring collections",
  },
  {
    season: "Summer",
    colors: [
      "#FF6B6B", // Vibrant Red
      "#0496FF", // Bright Blue
      "#00D4FF", // Cyan
      "#FFE66D", // Bright Yellow
      "#95E1D3", // Turquoise
    ],
    description: "Bold and vibrant colors for summer energy",
  },
  {
    season: "Autumn",
    colors: [
      "#D2691E", // Chocolate
      "#CD853F", // Peru
      "#FF8C00", // Dark Orange
      "#8B4513", // Saddle Brown
      "#FF6347", // Tomato
    ],
    description: "Warm earthy tones for autumn fashion",
  },
  {
    season: "Winter",
    colors: [
      "#264653", // Dark Green
      "#457B9D", // Steel Blue
      "#E76F51", // Burnt Sienna
      "#F4A261", // Sandy Brown
      "#2A9D8F", // Teal
    ],
    description: "Cool sophisticated tones for winter elegance",
  },
];

// Material-specific color recommendations
export const MATERIAL_COLOR_RECOMMENDATIONS: Record<string, string[]> = {
  standard: [
    "#D1D5DB", // Stone
    "#F8FAFC", // White
    "#6B7280", // Gray
    "#3B82F6", // Blue
    "#10B981", // Green
  ],
  matte: [
    "#2D3748", // Charcoal
    "#4A5568", // Slate
    "#1A202C", // Almost Black
    "#2B3E50", // Navy
    "#34495E", // Dark Gray-Blue
  ],
  glossy: [
    "#FF1493", // Deep Pink
    "#00CED1", // Dark Turquoise
    "#1E90FF", // Dodger Blue
    "#FF4500", // Orange Red
    "#32CD32", // Lime Green
  ],
  satin: ["#CBD5E1", "#A3AED0", "#64748B", "#60A5FA", "#93C5FD"],
  frosted: ["#F8FAFC", "#E2E8F0", "#CBD5E1", "#B6CCDA", "#D9EEF8"],
  translucent: ["#E0F2FE", "#F5F3FF", "#DCFCE7", "#FCE7F3", "#FEF3C7"],
  soft_touch: ["#111827", "#1F2937", "#374151", "#4B5563", "#52525B"],
  hard_plastic: ["#0F172A", "#1D4ED8", "#059669", "#B91C1C", "#CA8A04"],
  ceramic: ["#F8FAFC", "#E5E7EB", "#D1D5DB", "#C084FC", "#60A5FA"],
  rubber: ["#111827", "#27272A", "#3F3F46", "#1F2937", "#334155"],
};

// Brand color palettes
export const BRAND_PALETTES: Record<string, string[]> = {
  apple: ["#000000", "#A2AAAD", "#FFFFFF", "#555555"],
  google: ["#4285F4", "#EA4335", "#FBBC04", "#34A853"],
  adobe: ["#FF0000", "#FFFFFF", "#000000"],
  microsoft: ["#0078D4", "#50E6FF", "#00B4EF", "#107C10"],
  tesla: ["#E82127", "#000000", "#FFFFFF"],
  premium: ["#FFD700", "#C0C0C0", "#000000", "#FFFFFF"],
  luxury: ["#2D1810", "#8B7355", "#D4AF37", "#FFFFFF"],
};

// Accessibility contrast checker
export function getContrastRatio(hex1: string, hex2: string): number {
  const getLuminance = (hex: string) => {
    const rgb = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!rgb) return 0;

    const [, r, g, b] = rgb;
    const [rs, gs, bs] = [r, g, b].map((x) => {
      const n = parseInt(x, 16) / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });

    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  };

  const l1 = getLuminance(hex1);
  const l2 = getLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  return (lighter + 0.05) / (darker + 0.05);
}

// Check WCAG compliance
export function checkWCAGCompliance(
  foreground: string,
  background: string,
): { level: "AAA" | "AA" | "FAIL"; ratio: number } {
  const ratio = getContrastRatio(foreground, background);

  if (ratio >= 7) return { level: "AAA", ratio };
  if (ratio >= 4.5) return { level: "AA", ratio };
  return { level: "FAIL", ratio };
}

// Get recommended text color for background
export function getTextColorForBackground(backgroundColor: string): string {
  const aRatio = getContrastRatio(backgroundColor, "#FFFFFF");
  const bRatio = getContrastRatio(backgroundColor, "#000000");

  return bRatio > aRatio ? "#000000" : "#FFFFFF";
}

// Generate color shades
export function generateShades(hex: string, steps: number = 5): string[] {
  const shades: string[] = [];
  const rgb = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!rgb) return shades;

  const [, r, g, b] = rgb.map((x) => parseInt(x, 16));

  for (let i = 1; i <= steps; i++) {
    const factor = i / steps;
    const shade = {
      r: Math.round(r + (0 - r) * factor),
      g: Math.round(g + (0 - g) * factor),
      b: Math.round(b + (0 - b) * factor),
    };
    const hex =
      "#" +
      [shade.r, shade.g, shade.b]
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
    shades.push(hex);
  }

  return shades;
}

// Generate tints
export function generateTints(hex: string, steps: number = 5): string[] {
  const tints: string[] = [];
  const rgb = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!rgb) return tints;

  const [, r, g, b] = rgb.map((x) => parseInt(x, 16));

  for (let i = 1; i <= steps; i++) {
    const factor = i / steps;
    const tint = {
      r: Math.round(r + (255 - r) * factor),
      g: Math.round(g + (255 - g) * factor),
      b: Math.round(b + (255 - b) * factor),
    };
    const hex =
      "#" +
      [tint.r, tint.g, tint.b]
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
    tints.push(hex);
  }

  return tints;
}

// Determine if color is light or dark
export function isLightColor(hex: string): boolean {
  const rgb = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!rgb) return false;

  const [, r, g, b] = rgb.map((x) => parseInt(x, 16));
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;

  return brightness > 128;
}

// Get color recommendations based on base color
export function getColorRecommendations(baseColor: string): {
  palette: string[];
  description: string;
} {
  const isLight = isLightColor(baseColor);
  const shades = generateShades(baseColor, 3);
  const tints = generateTints(baseColor, 3);

  // Deduplicate colors while preserving order
  const uniqueColors = Array.from(new Set([baseColor, ...shades, ...tints]));

  return {
    palette: uniqueColors.slice(0, 8),
    description: isLight
      ? "Light base - pairs well with darker accents"
      : "Dark base - pairs well with lighter accents",
  };
}
