"use client";

import { ChevronRight, Image as ImageIcon, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";

interface UploadSettingsPanelProps {
  onUpload?: (file: File) => void;
  modelId?: string;
}

export function UploadSettingsPanel({
  onUpload,
  modelId = "507140",
}: UploadSettingsPanelProps) {
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onUpload) {
      onUpload(file);
    }
  };

  return (
    <div className="h-full w-80 border-r border-gray-200 bg-white p-4">
      {/* Upload Section */}
      <div className="mb-4">
        <h3 className="mb-3 text-sm font-semibold text-gray-900">
          Upload images
        </h3>

        <label className="group relative block cursor-pointer">
          <input
            type="file"
            className="hidden"
            accept="image/*"
            onChange={handleFileSelect}
          />

          <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-purple-300 bg-purple-50 p-6 transition-colors hover:border-purple-400 hover:bg-purple-100">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-white">
              <ImageIcon className="h-6 w-6 text-purple-600" />
            </div>

            <Button
              variant="default"
              size="sm"
              className="mb-2 bg-purple-600 hover:bg-purple-700"
              type="button"
            >
              <Upload className="mr-2 h-4 w-4" />
              Upload
            </Button>

            <p className="text-xs text-purple-600">944 x 729 px</p>
          </div>
        </label>
      </div>

      {/* Custom Material */}
      <button className="mb-3 flex w-full items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-left transition-colors hover:bg-gray-50">
        <div>
          <p className="text-xs text-gray-500">Custom material</p>
          <p className="text-sm font-medium text-gray-900">Plastic glossy</p>
        </div>
        <ChevronRight className="h-4 w-4 text-gray-400" />
      </button>

      {/* Find Similar with AI */}
      <button className="mb-4 flex w-full items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-left transition-colors hover:bg-gray-50">
        <p className="text-sm font-medium text-gray-900">
          Find similar with AI
        </p>
        <ChevronRight className="h-4 w-4 text-gray-400" />
      </button>

      {/* Model ID */}
      <div className="text-xs text-gray-400">
        <span className="opacity-50">⊚</span> Model ID: {modelId}
      </div>
    </div>
  );
}
