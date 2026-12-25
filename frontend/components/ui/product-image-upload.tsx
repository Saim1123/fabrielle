"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { UploadIcon } from "lucide-react";
import { FileUpload } from "@/components/ui/file-upload";

export function ProductImageUpload({ onUploaded, disabled }: { onUploaded: (url: string) => void | Promise<void>; disabled?: boolean }) {
  const request = useRef<XMLHttpRequest | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function upload(file?: File) {
    if (!file || disabled || request.current) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 8 * 1024 * 1024 || !file.size) {
      setError("Choose a JPEG, PNG, WebP or AVIF image up to 8 MB.");
      return;
    }
    setPreview(URL.createObjectURL(file));
    setProgress(0);
    const xhr = new XMLHttpRequest();
    request.current = xhr;
    xhr.open("POST", "/api/admin/media");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100));
    };
    xhr.onload = async () => {
      try {
        const body = JSON.parse(xhr.responseText) as { url?: unknown; error?: unknown };
        if (xhr.status < 200 || xhr.status >= 300 || typeof body.url !== "string") {
          throw new Error(typeof body.error === "string" ? body.error : "Upload failed.");
        }
        await onUploaded(body.url);
        setPreview(null);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Upload failed.");
      } finally {
        request.current = null;
        setProgress(null);
      }
    };
    xhr.onerror = () => { request.current = null; setProgress(null); setError("Upload failed. Please try again."); };
    xhr.onabort = () => { request.current = null; setProgress(null); };
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  }
  return (
    <FileUpload className="product-upload" disabled={disabled || progress !== null}
      onChange={(files) => upload(files[0])} onRejected={() => setError("Choose one supported image up to 8 MB.")}>
      {({ open }) => <>
        {preview && <Image src={preview} alt="Selected image preview" width={48} height={48} unoptimized />}
        <div><button type="button" disabled={disabled || progress !== null} onClick={open}>
          <UploadIcon size={16} /> Choose image</button></div>
        {progress !== null && <progress value={progress} max={100} aria-label="Upload progress" />}
        {error && <p role="alert" className="product-upload__error">{error}</p>}
      </>}
    </FileUpload>
  );
}
