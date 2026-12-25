import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { mediaContentTypes, mediaDirectory } from "@/lib/product-media";

export async function GET(_request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp|avif)$/.test(filename)) return new Response(null, { status: 404 });
  try {
    const bytes = await readFile(join(mediaDirectory, filename));
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": mediaContentTypes[filename.split(".").pop()!],
      "Cache-Control": "public, max-age=31536000, immutable",
    } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
