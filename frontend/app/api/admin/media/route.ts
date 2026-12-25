import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { requireAdmin } from "@/lib/authorization";
import { mediaDirectory, mediaTypes } from "@/lib/product-media";

export async function POST(request: Request) {
  const access = await requireAdmin();
  if (!access.ok) return access.response;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !mediaTypes[file.type] || file.size > 8 * 1024 * 1024 || file.size === 0) {
      return Response.json({ error: "Choose a JPEG, PNG, WebP or AVIF image up to 8 MB." }, { status: 400 });
    }
    const filename = `${randomUUID()}.${mediaTypes[file.type]}`;
    await mkdir(mediaDirectory, { recursive: true });
    await writeFile(join(mediaDirectory, filename), Buffer.from(await file.arrayBuffer()));
    const origin = process.env.FABRIELLE_PUBLIC_ORIGIN || new URL(request.url).origin;
    return Response.json({ url: new URL(`/api/media/${filename}`, origin).toString() }, { status: 201 });
  } catch {
    return Response.json({ error: "Image upload failed. Please try again." }, { status: 500 });
  }
}
