import type { UvBounds, Vec3 } from "@/types/customizer";

export const vectorsEqual = (a?: Vec3 | null, b?: Vec3 | null): boolean => {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.z === b.z;
};

export const uvBoundsEqual = (
  a?: UvBounds | null,
  b?: UvBounds | null,
): boolean => {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.min[0] === b.min[0] &&
    a.min[1] === b.min[1] &&
    a.max[0] === b.max[0] &&
    a.max[1] === b.max[1] &&
    a.center[0] === b.center[0] &&
    a.center[1] === b.center[1]
  );
};

export const isCapMeshName = (name?: string): boolean => {
  const n = (name ?? "").toLowerCase().trim();
  return (
    n === "circle001" ||
    n === "circle.001" ||
    n === "circle 001" ||
    n === "circle"
  );
};
