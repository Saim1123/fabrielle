import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/authorization";
import { mediaTypes } from "@/lib/product-media";

const imageKitUploadUrl = "https://upload.imagekit.io/api/v1/files/upload";
const imageKitProductFolder = "/fabrielle";

export async function POST(request: Request) {
  const access = await requireAdmin();
  if (!access.ok) return access.response;

  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY?.trim();
  if (!privateKey) {
    return Response.json(
      { error: "ImageKit is not configured. Add IMAGEKIT_PRIVATE_KEY to the server environment." },
      { status: 503 },
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !mediaTypes[file.type] || file.size > 8 * 1024 * 1024 || file.size === 0) {
      return Response.json({ error: "Choose a JPEG, PNG, WebP or AVIF image up to 8 MB." }, { status: 400 });
    }

    const fileName = `${randomUUID()}.${mediaTypes[file.type]}`;
    const upload = new FormData();
    upload.set("file", file, fileName);
    upload.set("fileName", fileName);
    upload.set("folder", imageKitProductFolder);
    upload.set("useUniqueFileName", "true");

    const response = await fetch(imageKitUploadUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${privateKey}:`, "utf8").toString("base64")}`,
      },
      body: upload,
      cache: "no-store",
    });

    if (!response.ok) {
      console.error("ImageKit rejected a product image upload.", { status: response.status });
      return Response.json(
        { error: "ImageKit rejected the upload. Check the server key and try again." },
        { status: 502 },
      );
    }

    const result: unknown = await response.json();
    if (!result || typeof result !== "object" || !("url" in result) || typeof result.url !== "string") {
      return Response.json({ error: "ImageKit returned an invalid upload response." }, { status: 502 });
    }

    return Response.json({ url: result.url }, { status: 201 });
  } catch {
    return Response.json({ error: "Image upload failed. Please try again." }, { status: 502 });
  }
}
