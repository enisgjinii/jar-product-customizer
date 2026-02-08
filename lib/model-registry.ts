/**
 * Model Registry and Configuration System
 * Manages 250+ GLB models with lighting, camera, and material presets
 */

export interface ModelConfig {
  id: string;
  name: string;
  path: string;
  category: string;
  lighting: LightingPreset;
  camera: CameraPreset;
  materials: MaterialPreset[];
  tags: string[];
}

export interface LightingPreset {
  ambient: {
    intensity: number;
    color: string;
  };
  directional: {
    intensity: number;
    color: string;
    position: [number, number, number];
    castShadow: boolean;
  };
  spotlights?: Array<{
    intensity: number;
    color: string;
    position: [number, number, number];
    target: [number, number, number];
  }>;
  environment?: {
    intensity: number;
    blur: number;
  };
}

export interface CameraPreset {
  fov: number;
  position: [number, number, number];
  target: [number, number, number];
  distance: number;
  autoRotate: boolean;
  autoRotateSpeed: number;
}

export interface MaterialPreset {
  name: string;
  type:
    | "standard"
    | "matte"
    | "glossy"
    | "satin"
    | "frosted"
    | "translucent"
    | "soft_touch"
    | "hard_plastic"
    | "ceramic"
    | "rubber";
  properties: {
    roughness: number;
    metalness: number;
    envMapIntensity?: number;
  };
}

// Default lighting configuration for products
export const DEFAULT_LIGHTING: LightingPreset = {
  ambient: {
    intensity: 0.5,
    color: "#ffffff",
  },
  directional: {
    intensity: 1.2,
    color: "#ffffff",
    position: [10, 15, 10],
    castShadow: true,
  },
  spotlights: [
    {
      intensity: 0.5,
      color: "#ffaa88",
      position: [5, 10, 5],
      target: [0, 0, 0],
    },
  ],
  environment: {
    intensity: 0.8,
    blur: 0.1,
  },
};

// Premium camera presets for different product types
export const CAMERA_PRESETS: Record<string, CameraPreset> = {
  standard: {
    fov: 50,
    position: [0, 0, 3],
    target: [0, 0, 0],
    distance: 3,
    autoRotate: true,
    autoRotateSpeed: 2,
  },
  detailed: {
    fov: 45,
    position: [0, 0, 2.5],
    target: [0, 0, 0],
    distance: 2.5,
    autoRotate: true,
    autoRotateSpeed: 1.5,
  },
  wide: {
    fov: 60,
    position: [0, 0, 4],
    target: [0, 0, 0],
    distance: 4,
    autoRotate: true,
    autoRotateSpeed: 2.5,
  },
};

export const MATERIAL_LIBRARY: Record<string, MaterialPreset> = {
  matte: {
    name: "Matte",
    type: "matte",
    properties: {
      roughness: 0.85,
      metalness: 0,
      envMapIntensity: 0.2,
    },
  },
  glossy: {
    name: "Glossy",
    type: "glossy",
    properties: {
      roughness: 0.1,
      metalness: 0,
      envMapIntensity: 0.8,
    },
  },
  frosted: {
    name: "Frosted",
    type: "standard",
    properties: {
      roughness: 0.6,
      metalness: 0,
      envMapIntensity: 0.4,
    },
  },
  clearPlastic: {
    name: "Clear Plastic",
    type: "standard",
    properties: {
      roughness: 0.15,
      metalness: 0,
      envMapIntensity: 0.9,
    },
  },
};

// Export presets for different resolutions
export const EXPORT_PRESETS = {
  preview: {
    width: 1024,
    height: 1024,
    pixelRatio: 1,
  },
  standard: {
    width: 2048,
    height: 2048,
    pixelRatio: 1,
  },
  hires: {
    width: 4096,
    height: 4096,
    pixelRatio: 1,
  },
  printready: {
    width: 6000,
    height: 6000,
    pixelRatio: 1,
  },
};

export const VIDEO_EXPORT_PRESETS = {
  standard: {
    width: 1920,
    height: 1080,
    fps: 30,
    duration: 6,
    bitrate: "8000k",
  },
  hires: {
    width: 3840,
    height: 2160,
    fps: 30,
    duration: 8,
    bitrate: "15000k",
  },
  social: {
    width: 1080,
    height: 1080,
    fps: 30,
    duration: 5,
    bitrate: "5000k",
  },
};
