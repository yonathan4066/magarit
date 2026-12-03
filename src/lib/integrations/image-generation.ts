import "server-only";
import { envMode } from "./types";

/**
 * ImageGenerationProvider (D-011) — future generative "mood" renders (OpenAI Images / other).
 * The product's visualizations are produced by the deterministic local renderer (Agent C), which keeps exact
 * proportions. A generative model would only ever produce clearly-labelled ILLUSTRATIONS. MOCK until IMAGE_API_KEY.
 */
export interface ImageGenRequest {
  prompt: string;
  size?: "1024x1024" | "1536x1024";
  /** reference image (upload id) for edits */
  referenceUploadId?: string;
}
export type ImageGenResult = { status: "mock"; message: string } | { status: "ok"; uploadId: string; label: "המחשה בלבד" } | { status: "failed"; error: string };

export interface ImageGenerationProvider {
  name: string;
  generate(req: ImageGenRequest): Promise<ImageGenResult>;
}

export function imageGenerationProvider(): ImageGenerationProvider {
  return {
    name: envMode("IMAGE_API_KEY") === "live" ? "image-api (not wired)" : "mock",
    async generate() {
      return { status: "mock", message: "יצירת תמונות גנרטיבית אינה מחוברת. ההדמיה מופקת במנוע הרינדור המקומי המדויק-מידות." };
    },
  };
}
