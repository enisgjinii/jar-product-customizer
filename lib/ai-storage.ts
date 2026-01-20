/**
 * AI Storage Utility
 * Manages AI-generated images in localStorage with 3-day expiry
 */

const STORAGE_KEY = "ai_generated_images";
const EXPIRY_DAYS = 3;

export interface AiGeneratedImage {
  id: string;
  prompt: string;
  imageData: string; // base64
  createdAt: number; // timestamp
  expiresAt: number; // timestamp
}

/**
 * Get all saved AI images (auto-cleans expired ones)
 */
export function getAiImages(): AiGeneratedImage[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];

    const images: AiGeneratedImage[] = JSON.parse(stored);
    const now = Date.now();

    // Filter out expired images
    const validImages = images.filter((img) => img.expiresAt > now);

    // If we removed any, update storage
    if (validImages.length !== images.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(validImages));
    }

    return validImages;
  } catch {
    return [];
  }
}

/**
 * Save a new AI-generated image
 */
export function saveAiImage(
  prompt: string,
  imageData: string,
): AiGeneratedImage {
  const now = Date.now();
  const newImage: AiGeneratedImage = {
    id: `ai-${now}-${Math.random().toString(36).slice(2, 9)}`,
    prompt,
    imageData,
    createdAt: now,
    expiresAt: now + EXPIRY_DAYS * 24 * 60 * 60 * 1000,
  };

  const images = getAiImages();
  images.unshift(newImage); // Add to beginning

  // Limit to 20 images max
  const limited = images.slice(0, 20);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(limited));

  return newImage;
}

/**
 * Delete a specific AI image by ID
 */
export function deleteAiImage(id: string): void {
  const images = getAiImages();
  const filtered = images.filter((img) => img.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
}

/**
 * Clear all AI images
 */
export function clearAllAiImages(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Get remaining time until image expires (in human-readable format)
 */
export function getExpiryTimeLeft(expiresAt: number): string {
  const now = Date.now();
  const diff = expiresAt - now;

  if (diff <= 0) return "Expired";

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;

  if (days > 0) {
    return `${days}d ${remainingHours}h`;
  }
  return `${hours}h`;
}
