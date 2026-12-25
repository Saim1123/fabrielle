import { join } from "node:path";

export const mediaDirectory = process.env.FABRIELLE_MEDIA_DIR || join(process.cwd(), ".data", "product-media");
export const mediaTypes: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif",
};
export const mediaContentTypes: Record<string, string> = Object.fromEntries(
  Object.entries(mediaTypes).map(([type, extension]) => [extension, type]),
);
