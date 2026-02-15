"use server";

import modelsData from "@/lib/models-data.json";

export type ModelCategory = {
  name: string;
  displayName: string;
  models: {
    name: string;
    path: string;
    printAreaMeshName?: string;
    defaultCapColor?: string;
    disableCap?: boolean;
  }[];
};

export async function getModels(): Promise<ModelCategory[]> {
  // Return the static data directly
  return modelsData as ModelCategory[];
}
