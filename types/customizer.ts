/** Simple 3D vector type used across the app (engine-agnostic) */
export type Vec3 = { x: number; y: number; z: number };

export type DeviceTier = "ultra-low" | "low" | "mid" | "high";

export type DeviceRenderProfile = {
  tier: DeviceTier;
  mainDpr: number;
  minMainDpr: number;
  maxMainDpr: number;
  previewDpr: number;
  preloadCount: number;
  enableBvh: boolean;
  mainAntialias: boolean;
  mainPrecision: "highp" | "mediump";
  preferReducedEffects: boolean;
  textureSize: number;
  maxTextureSize: number;
  enableShadows: boolean;
  maxAnisotropy: number;
  geometryDetail: "low" | "medium" | "high";
  maxLights: number;
  disableEnvironmentMap: boolean;
  simplifyGeometry: boolean;
  disableDamping: boolean;
};

export interface DesignLayer {
  id: string;
  type: "text" | "image";
  content: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  /** Independent per-axis scale used when the image is stretched non-uniformly. */
  scaleX?: number;
  scaleY?: number;
  imageAspect?: number;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  visible?: boolean;
  opacity?: number;
  locked?: boolean;
  name?: string;
}

export type DielineFeatureAction = {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "danger";
};

export interface CustomizationState {
  color: string;
  material: string;
  roughness: number;
  metalness: number;
  useGradient: boolean;
  gradient?: {
    stops: Array<{ color: string; position: number }>;
    angle: number;
  };
  labelFinish: {
    finishes: string[];
    extraFinishes: string[];
    stickerMaterial: string;
  };
}

export type CustomizationUpdater =
  | Partial<CustomizationState>
  | ((prev: CustomizationState) => Partial<CustomizationState>);

export interface MeshInfo {
  id: string;
  name: string;
}

export type ViewerTool = "select" | "hand";

export type CameraPose = {
  position: [number, number, number];
  target: [number, number, number];
};

export type SavedCameraView = {
  id: string;
  label: string;
  pose: CameraPose;
};

export type CameraViewPresetId =
  | "front-right"
  | "front-left"
  | "front"
  | "top-left"
  | "top-right"
  | "top";

export type CameraViewAction =
  | { kind: "preset"; preset: CameraViewPresetId; timestamp: number }
  | { kind: "saved"; pose: CameraPose; timestamp: number };

export type ViewerZoomAction = {
  type: "in" | "out" | "reset";
  timestamp: number;
};

export type UvBounds = {
  min: [number, number];
  max: [number, number];
  center: [number, number];
};

export type TargetFoundData = {
  center: Vec3;
  size: Vec3;
  uvMapUrl?: string;
  uvBounds?: UvBounds;
  modelSize?: Vec3;
  dielineEdgesUrl?: string | null;
  modelUrl?: string;
  meshId?: string;
  meshName?: string;
  meshColor?: string;
};
