/**
 * Shopify Cart Integration System
 * Captures and transmits customization data to Shopify
 */

export interface CustomizationData {
  // Material customization
  color: string;
  material: MaterialType;
  roughness: number;
  metalness: number;

  // Mesh-specific colors
  meshColors?: Record<string, string>;

  // Decals (text and images)
  decals?: Array<{
    type: "text" | "image";
    content: string;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
    color?: string;
    font?: string;
  }>;

  // Export data
  exports?: {
    imageUrl?: string;
    videoUrl?: string;
    timestamp: number;
  };

  labelFinish?: {
    finishes: string[];
    extraFinishes: string[];
    stickerMaterial: string;
  };
}

export const SUPPORTED_MATERIAL_TYPES = [
  "standard",
  "matte",
  "glossy",
  "satin",
  "frosted",
  "translucent",
  "soft_touch",
  "hard_plastic",
  "ceramic",
  "rubber",
] as const;

export type MaterialType = (typeof SUPPORTED_MATERIAL_TYPES)[number];

export interface CartItemData {
  productId: string;
  variantId: string;
  quantity: number;
  title: string;
  customization: CustomizationData;
  modelCategory: string;
  modelName: string;
  basePrice: number;
  currency: string;
}

/**
 * Format customization data for Shopify cart attributes
 */
export function formatCustomizationForShopify(
  data: CustomizationData,
): Array<{ key: string; value: string }> {
  const attributes: Array<{ key: string; value: string }> = [
    { key: "primary_color", value: data.color },
    { key: "material_type", value: data.material },
    { key: "roughness", value: data.roughness.toString() },
    { key: "metalness", value: data.metalness.toString() },
  ];

  // Add mesh-specific colors
  if (data.meshColors && Object.keys(data.meshColors).length > 0) {
    attributes.push({
      key: "mesh_customizations",
      value: JSON.stringify(data.meshColors),
    });
  }

  // Add decal information
  if (data.decals && data.decals.length > 0) {
    attributes.push({
      key: "decals",
      value: JSON.stringify(data.decals),
    });
  }

  // Add export URLs if available
  if (data.exports) {
    if (data.exports.imageUrl) {
      attributes.push({
        key: "preview_image_url",
        value: data.exports.imageUrl,
      });
    }
    if (data.exports.videoUrl) {
      attributes.push({
        key: "preview_video_url",
        value: data.exports.videoUrl,
      });
    }
  }

  // Add label finish options
  if (data.labelFinish) {
    if (data.labelFinish.finishes.length > 0) {
      attributes.push({
        key: "label_finishes",
        value: data.labelFinish.finishes.join(", "),
      });
    }
    if (data.labelFinish.extraFinishes.length > 0) {
      attributes.push({
        key: "label_extra_finishes",
        value: data.labelFinish.extraFinishes.join(", "),
      });
    }
    if (data.labelFinish.stickerMaterial) {
      attributes.push({
        key: "sticker_material",
        value: data.labelFinish.stickerMaterial,
      });
    }
  }

  return attributes;
}

/**
 * Validate customization data
 */
export function validateCustomizationData(data: CustomizationData): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!data.color || !/^#[0-9A-F]{6}$/i.test(data.color)) {
    errors.push("Invalid color format");
  }

  if (
    !(SUPPORTED_MATERIAL_TYPES as readonly string[]).includes(data.material)
  ) {
    errors.push("Invalid material type");
  }

  if (data.roughness < 0 || data.roughness > 1) {
    errors.push("Roughness must be between 0 and 1");
  }

  if (data.metalness < 0 || data.metalness > 1) {
    errors.push("Metalness must be between 0 and 1");
  }

  if (data.decals && data.decals.length > 20) {
    errors.push("Maximum 20 decals allowed");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Calculate total price with customization surcharges
 */
export function calculateCustomizationPrice(
  basePrice: number,
  customization: CustomizationData,
): number {
  let totalPrice = basePrice;

  // Premium material surcharge
  const surchargeByMaterial: Record<MaterialType, number> = {
    standard: 0,
    matte: 0.08,
    glossy: 0.1,
    satin: 0.09,
    frosted: 0.12,
    translucent: 0.11,
    soft_touch: 0.13,
    hard_plastic: 0.07,
    ceramic: 0.14,
    rubber: 0.06,
  };

  totalPrice += basePrice * (surchargeByMaterial[customization.material] ?? 0);

  // Decal charges
  const textDecals = (customization.decals || []).filter(
    (d) => d.type === "text",
  ).length;
  const imageDecals = (customization.decals || []).filter(
    (d) => d.type === "image",
  ).length;

  totalPrice += textDecals * 5; // $5 per text decal
  totalPrice += imageDecals * 10; // $10 per image decal

  return totalPrice;
}
