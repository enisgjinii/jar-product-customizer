// ─── Label Finish Material Presets ───
export const LABEL_FINISH_MATERIAL_PRESETS: Record<
  string,
  {
    roughness: number;
    metalness: number;
    clearcoat: number;
    clearcoatRoughness: number;
    envMapIntensity: number;
  }
> = {
  "Gloss UV": {
    roughness: 0.15,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.2,
  },
  "Gloss Laminated": {
    roughness: 0.22,
    metalness: 0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.1,
  },
  "Spot Gloss": {
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.0,
  },
  Gloss: {
    roughness: 0.35,
    metalness: 0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.0,
  },
  Satin: {
    roughness: 0.5,
    metalness: 0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
    envMapIntensity: 0.9,
  },
  "Drip Off": {
    roughness: 0.6,
    metalness: 0,
    clearcoat: 0.2,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.8,
  },
  "Softouch Lamination": {
    roughness: 0.85,
    metalness: 0,
    clearcoat: 0.05,
    clearcoatRoughness: 0.6,
    envMapIntensity: 0.7,
  },
  "Matte Lamination": {
    roughness: 0.9,
    metalness: 0,
    clearcoat: 0.02,
    clearcoatRoughness: 0.7,
    envMapIntensity: 0.6,
  },
};

export const DEFAULT_LABEL_FINISH_MATERIAL = {
  roughness: 0.7,
  metalness: 0,
  clearcoat: 0.1,
  clearcoatRoughness: 0.5,
  envMapIntensity: 0.9,
};

export const LABEL_FINISH_PRIORITY = [
  "Gloss UV",
  "Gloss Laminated",
  "Spot Gloss",
  "Gloss",
  "Satin",
  "Drip Off",
  "Softouch Lamination",
  "Matte Lamination",
];

export const LABEL_FINISH_OPTIONS = [
  "Gloss UV",
  "Gloss Laminated",
  "Drip Off",
  "Softouch Lamination",
  "Matte Lamination",
  "Spot Gloss",
  "Gloss",
] as const;

export const LABEL_FINISH_GLOSS_GROUP = [
  "Gloss UV",
  "Gloss Laminated",
  "Spot Gloss",
  "Gloss",
];

export const LABEL_FINISH_MATTE_GROUP = [
  "Drip Off",
  "Softouch Lamination",
  "Matte Lamination",
];

// Extra finishes groups for exclusive selection
export const EXTRA_FINISH_GROUPS: Record<string, string[]> = {
  "3D Raised UV": ["3D Raised UV"],
  "Spot Foil": ["Spot Foil"],
};

export const applyExclusiveFinishSelection = (
  currentFinishes: string[],
  finish: string,
  checked: boolean,
) => {
  if (!checked) return currentFinishes.filter((f) => f !== finish);

  const isGloss = LABEL_FINISH_GLOSS_GROUP.includes(finish);
  const isMatte = LABEL_FINISH_MATTE_GROUP.includes(finish);
  const ownGroup = isGloss
    ? LABEL_FINISH_GLOSS_GROUP
    : isMatte
      ? LABEL_FINISH_MATTE_GROUP
      : [];
  const conflictGroup = isGloss
    ? LABEL_FINISH_MATTE_GROUP
    : isMatte
      ? LABEL_FINISH_GLOSS_GROUP
      : [];
  const toRemove = new Set([...conflictGroup, ...ownGroup]);

  return [...currentFinishes.filter((f) => !toRemove.has(f)), finish];
};

// New function for Extra Finishes exclusive selection
export const applyExclusiveExtraFinishSelection = (
  currentExtras: string[],
  finish: string,
  checked: boolean,
) => {
  if (!checked) return currentExtras.filter((f) => f !== finish);

  // For extra finishes, only allow one at a time (radio-button behavior)
  // Remove all other extra finishes when selecting a new one
  return [finish];
};

export const STICKER_MATERIAL_PRESETS: Record<
  string,
  {
    roughness: number;
    metalness: number;
    clearcoat?: number;
    clearcoatRoughness?: number;
    envMapIntensity?: number;
  }
> = {
  Clear: { roughness: 0.25, metalness: 0, clearcoat: 0.4 },
  White: { roughness: 0.45, metalness: 0, clearcoat: 0.2 },
  Vinyl: { roughness: 0.35, metalness: 0.05, clearcoat: 0.5 },
  Silver: { roughness: 0.2, metalness: 0.85, envMapIntensity: 1.2 },
  Holographic: { roughness: 0.25, metalness: 0.6, envMapIntensity: 1.4 },
  Paper: { roughness: 0.85, metalness: 0 },
  Matte: { roughness: 0.9, metalness: 0 },
};

export const getLabelFinishMaterialProps = (finishes: string[]) => {
  if (!finishes.length) return DEFAULT_LABEL_FINISH_MATERIAL;
  for (const finish of LABEL_FINISH_PRIORITY) {
    if (finishes.includes(finish)) {
      return {
        ...DEFAULT_LABEL_FINISH_MATERIAL,
        ...LABEL_FINISH_MATERIAL_PRESETS[finish],
      };
    }
  }
  return DEFAULT_LABEL_FINISH_MATERIAL;
};
