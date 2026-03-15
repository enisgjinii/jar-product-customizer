import type { CameraViewPresetId } from "@/types/customizer";

// ─── Font Families ───
export const FONT_FAMILIES = [
  "Poppins, sans-serif",
  "Inter, sans-serif",
  "Roboto, sans-serif",
  "Outfit, sans-serif",
  "Playfair Display, serif",
  "Montserrat, sans-serif",
];

// ─── Video Export Animation Presets ───
export const VIDEO_PRESETS = [
  { id: "rotation", name: "360° Rotation", duration: 8 },
  { id: "rotation2", name: "Multi-Axis Spin", duration: 10 },
  { id: "float", name: "Gentle Float", duration: 8 },
  { id: "heartbeat", name: "Heartbeat Pulse", duration: 7 },
  { id: "scale", name: "Zoom In / Scale", duration: 7 },
  { id: "drop", name: "Drop In", duration: 7 },
  { id: "entrance", name: "Side Entrance", duration: 7 },
  { id: "shake", name: "Shake", duration: 7 },
  { id: "swing", name: "Swing", duration: 8 },
  { id: "wobble", name: "Wobble", duration: 7 },
  { id: "emphasis", name: "Emphasis", duration: 7 },
];

// ─── Camera View Presets ───
export const CAMERA_VIEW_PRESETS: Array<{
  id: CameraViewPresetId;
  label: string;
  polar: number;
  azimuth: number;
  iconClassName?: string;
}> = [
  {
    id: "front-right",
    label: "Front Right",
    polar: Math.PI * 0.52,
    azimuth: -Math.PI * 0.26,
    iconClassName: "rotate-[18deg]",
  },
  {
    id: "front-left",
    label: "Front Left",
    polar: Math.PI * 0.52,
    azimuth: Math.PI * 0.26,
    iconClassName: "-rotate-[18deg]",
  },
  {
    id: "front",
    label: "Front",
    polar: Math.PI * 0.52,
    azimuth: 0,
  },
  {
    id: "top-left",
    label: "Top Left",
    polar: Math.PI * 0.3,
    azimuth: Math.PI * 0.2,
    iconClassName: "-rotate-[22deg]",
  },
  {
    id: "top-right",
    label: "Top Right",
    polar: Math.PI * 0.3,
    azimuth: -Math.PI * 0.2,
    iconClassName: "rotate-[22deg]",
  },
  {
    id: "top",
    label: "Top",
    polar: Math.PI * 0.18,
    azimuth: 0,
    iconClassName: "rotate-90",
  },
];

// ─── Material Presets ───
export const MATERIAL_PRESETS = [
  { id: "standard", name: "Standard", roughness: 0.5, metalness: 0 },
  { id: "glossy", name: "Glossy", roughness: 0.1, metalness: 0 },
  { id: "matte", name: "Matte", roughness: 0.8, metalness: 0 },
  { id: "satin", name: "Satin", roughness: 0.3, metalness: 0 },
  { id: "frosted", name: "Frosted", roughness: 0.6, metalness: 0 },
  { id: "translucent", name: "Translucent", roughness: 0.2, metalness: 0 },
  { id: "soft_touch", name: "Soft Touch", roughness: 0.85, metalness: 0 },
  {
    id: "hard_plastic",
    name: "Hard Plastic",
    roughness: 0.4,
    metalness: 0.05,
  },
];

// ─── Color Options ───
export const COLOR_OPTIONS = [
  { name: "Stone", hex: "#d1d5db" },
  { name: "White", hex: "#f8fafc" },
  { name: "Black", hex: "#0f172a" },
  { name: "Charcoal", hex: "#1f2937" },
  { name: "Gray", hex: "#6b7280" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Sky", hex: "#0ea5e9" },
  { name: "Cyan", hex: "#06b6d4" },
  { name: "Emerald", hex: "#059669" },
  { name: "Green", hex: "#10b981" },
  { name: "Mint", hex: "#6ee7b7" },
  { name: "Red", hex: "#dc2626" },
  { name: "Crimson", hex: "#e11d48" },
  { name: "Rose", hex: "#f472b6" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Orange", hex: "#f97316" },
  { name: "Yellow", hex: "#eab308" },
  { name: "Purple", hex: "#9333ea" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Pink", hex: "#ec4899" },
];

// ─── Materials ───
export const MATERIALS = [
  { id: "standard", label: "Standard", roughness: 0.5, metalness: 0.0 },
  { id: "matte", label: "Matte", roughness: 1.0, metalness: 0.0 },
  { id: "glossy", label: "Glossy", roughness: 0.1, metalness: 0.0 },
  { id: "satin", label: "Satin", roughness: 0.3, metalness: 0.0 },
  { id: "frosted", label: "Frosted", roughness: 0.6, metalness: 0.0 },
  { id: "translucent", label: "Translucent", roughness: 0.2, metalness: 0.0 },
  { id: "soft_touch", label: "Soft Touch", roughness: 0.85, metalness: 0.0 },
  {
    id: "hard_plastic",
    label: "Hard Plastic",
    roughness: 0.4,
    metalness: 0.05,
  },
  { id: "ceramic", label: "Ceramic", roughness: 0.1, metalness: 0.05 },
  { id: "rubber", label: "Rubber", roughness: 0.9, metalness: 0.0 },
];

export const SUPPORTED_MATERIAL_IDS = new Set(MATERIALS.map((mat) => mat.id));

export const normalizeMaterialId = (material?: string) => {
  if (!material) return "standard";
  if (material === "metallic") return "glossy";
  if (SUPPORTED_MATERIAL_IDS.has(material)) return material;
  return "standard";
};

// ─── Model Presets ───
export const MODEL_PRESETS: Record<
  string,
  { intensity: number; cameraPos: [number, number, number]; env: string }
> = {
  default: { intensity: 0.5, cameraPos: [3, 2, 5], env: "city" },
  "13 TRIANGLE GLB": {
    intensity: 0.7,
    cameraPos: [2, 1.5, 3],
    env: "apartment",
  },
  "19 TRIANGLE GLB": {
    intensity: 0.6,
    cameraPos: [2.5, 1.8, 4],
    env: "studio",
  },
  "30 TRIANGLE GLB": { intensity: 0.8, cameraPos: [3, 2, 5], env: "lobby" },
  "60 TRIANGLE GLB": { intensity: 0.9, cameraPos: [4, 3, 7], env: "warehouse" },
  "90 TRIANGLE GLB": { intensity: 1.0, cameraPos: [5, 4, 8], env: "park" },
  "sprial bottles": {
    intensity: 0.6,
    cameraPos: [0.15, 0.1, 0.25],
    env: "city",
  },
};

// ─── Model URL Normalizer ───
export const normalizeModelUrl = (url?: string) => {
  if (!url) return url;
  let normalized = url.replace(
    /\/DRAM(?:%20| )Download(?:%20| )Dec(?:%20| )27(?:%20| )2025\//g,
    "/models/",
  );

  // Legacy catalog paths from archived folders. Convert to current public/models layout
  // by keeping the leaf folder + filename (e.g. ".../sprial xl containers glb/<file>"
  // -> "/models/sprial xl containers/<file>").
  if (/\/Website 3D Models \(1\)\//i.test(normalized)) {
    const parts = normalized.split("/").filter(Boolean);
    const fileName = parts.at(-1);
    const folderName = parts.at(-2);
    if (fileName && folderName) {
      normalized = `/models/${folderName.replace(/\s*glb$/i, "").trim()}/${fileName}`;
    }
  }

  return normalized.startsWith("/") ? normalized : `/${normalized}`;
};

// ─── Dieline Dimensions ───
export const DIELINE_DIMENSIONS: Record<
  string,
  { width: number; height: number; label: string }
> = {
  "6 DRAM GLB": { width: 125, height: 32, label: "6 DRAM" },
  "13 DRAM GLB": { width: 175, height: 37, label: "13 DRAM" },
  "13 DRAM GLB NEW": { width: 175, height: 37, label: "13 DRAM" },
  "19 DRAM GLB": { width: 210, height: 40, label: "19 DRAM" },
  "30 DRAM GLB": { width: 285, height: 42, label: "30 DRAM" },
  "60 DRAM GLB": { width: 330, height: 55, label: "60 DRAM" },
  "sprial bottles": { width: 132, height: 92, label: "Spiral Bottle" },
  "sprial cartridge containers": {
    width: 95,
    height: 65,
    label: "Spiral Cartridge",
  },
  "sprial container": { width: 120, height: 80, label: "Spiral Container" },
  "sprial thick wall containers": {
    width: 130,
    height: 75,
    label: "Spiral Thick Wall",
  },
  "sprial tubes": { width: 80, height: 110, label: "Spiral Tube" },
  "sprial xl containers": {
    width: 160,
    height: 90,
    label: "Spiral XL Container",
  },
  "aviator bottle": { width: 110, height: 85, label: "Aviator Bottle" },
  "aviator base bottles": {
    width: 110,
    height: 85,
    label: "Aviator Base Bottle",
  },
  "aviator shot bottles": {
    width: 90,
    height: 70,
    label: "Aviator Shot Bottle",
  },
  "aviator cartridge containers": {
    width: 95,
    height: 65,
    label: "Aviator Cartridge",
  },
  "aviator container": { width: 120, height: 80, label: "Aviator Container" },
  "aviator tubes": { width: 80, height: 110, label: "Aviator Tube" },
  "aviator xl container": {
    width: 160,
    height: 90,
    label: "Aviator XL Container",
  },
  "unicorn bottles": { width: 75, height: 100, label: "Unicorn Bottle" },
  "unicorn bottle reducer": {
    width: 75,
    height: 100,
    label: "Unicorn Reducer",
  },
  "dome-jars": { width: 150, height: 60, label: "Dome Jar" },
  "pet-jars": { width: 150, height: 65, label: "PET Jar" },
  "pre-roll pet jar": { width: 100, height: 70, label: "Pre-Roll PET Jar" },
  "pop-top tubes": { width: 65, height: 100, label: "Pop-Top Tube" },
  "preroll-tubes": { width: 60, height: 110, label: "Pre-Roll Tube" },
  "blunt-tubes": { width: 65, height: 120, label: "Blunt Tube" },
  "mylar-bags": { width: 140, height: 200, label: "Mylar Bag" },
  "pouch container": { width: 130, height: 180, label: "Pouch Container" },
  "acrylic-boxes": { width: 100, height: 100, label: "Acrylic Box" },
  grinders: { width: 150, height: 50, label: "Grinder" },
  default: { width: 285, height: 42, label: "Standard" },
};

// ─── Customizer Step Definitions ───
export const STEPS = [
  { id: "upload", label: "Upload" },
  { id: "color", label: "Color" },
  { id: "material", label: "Material" },
  { id: "layout", label: "Layout" },
  { id: "finish", label: "Finish" },
  { id: "models", label: "Models" },
  { id: "background", label: "Background" },
  { id: "export", label: "Export" },
  { id: "ai_design", label: "AI Design" },
];
