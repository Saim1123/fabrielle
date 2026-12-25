"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronDownIcon, ChevronUpIcon, XIcon } from "lucide-react";
import { useConfirmAction } from "@/components/ui/confirm-action";
import { ProductImageUpload } from "@/components/ui/product-image-upload";
import {
  createProductImageApi,
  getNextProductImageSortOrder,
  getProductImagePageViewState,
  getProductImagePreviewState,
  loadProductImagePage,
  type ProductImageSummary,
} from "@/lib/admin-product-image-ui.mts";
import type { ProductImageInput } from "@/lib/schemas/product.mts";

type PendingOperation = { kind: "add" } | { kind: "update" | "delete" | "primary"; imageId: string } | null;

function ImagePreview({ image }: { image: ProductImageSummary }) {
  const [failed, setFailed] = useState(false);
  const previewState = getProductImagePreviewState(image.url, failed);

  return (
    <div
      className="admin-product-image-gallery__preview"
      role="img"
      aria-label={previewState === "image" ? image.altText || "Product image" : "Image preview unavailable"}
    >
      {previewState === "image" ? (
        <Image
          src={image.url}
          alt={image.altText || "Product image"}
          fill
          sizes="(max-width: 520px) 100vw, (max-width: 900px) 50vw, 25vw"
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">Preview unavailable</span>
      )}
    </div>
  );
}

export default function ProductImageManager({
  productId,
  initialImages,
}: {
  productId: string;
  initialImages: ProductImageSummary[];
}) {
  const { confirm, dialog } = useConfirmAction();
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [settled, setSettled] = useState<{
    key: string;
    result: Awaited<ReturnType<typeof loadProductImagePage>>;
  }>(() => ({ key: productId + ":0", result: { kind: "loaded", images: initialImages } }));
  const [pendingOperation, setPendingOperation] = useState<PendingOperation>(null);
  const [imageApi] = useState(() => createProductImageApi());

  const requestKey = productId + ":" + refreshVersion;
  const loading = settled?.key !== requestKey;
  const result = settled?.key === requestKey ? settled.result : null;
  const images = result?.kind === "loaded" ? result.images : [];
  const loadError = result?.kind === "error" ? result.message : null;
  const pageState = getProductImagePageViewState(loading, result);

  useEffect(() => {
    if (refreshVersion === 0) return;
    const controller = new AbortController();
    void loadProductImagePage(productId, fetch, controller.signal).then((pageResult) => {
      if (!controller.signal.aborted) setSettled({ key: requestKey, result: pageResult });
    });
    return () => controller.abort();
  }, [productId, refreshVersion, requestKey]);

  async function handleUploaded(url: string) {
    if (pendingOperation) throw new Error("Wait for the current image change to finish.");

    const payload: ProductImageInput = {
      url,
      sortOrder: getNextProductImageSortOrder(images),
      isPrimary: images.length === 0,
    };
    const request = imageApi.add(productId, payload);
    if (!request) throw new Error("Wait for the current image change to finish.");

    setPendingOperation({ kind: "add" });
    try {
      const response = await request;
      if (response.kind === "error") {
        toast.error(response.message);
        throw new Error(response.message);
      }
      toast.success("Image added to the product.");
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  async function handlePrimary(image: ProductImageSummary) {
    if (pendingOperation || image.isPrimary) return;
    const request = imageApi.update(productId, image.id, { isPrimary: true });
    if (!request) return;
    setPendingOperation({ kind: "primary", imageId: image.id });
    try {
      const response = await request;
      if (response.kind === "error") {
        toast.error(response.message);
        return;
      }
      toast.success("Primary image updated.");
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  async function handleDelete(image: ProductImageSummary) {
    if (pendingOperation) return;
    if (!await confirm("Remove this image?", "This removes the image from the product.")) return;
    const request = imageApi.delete(productId, image.id, () => true);
    if (!request || ("kind" in request && request.kind === "cancelled")) return;
    setPendingOperation({ kind: "delete", imageId: image.id });
    try {
      const response = await request;
      if (response.kind === "error") {
        toast.error(response.message);
        return;
      }
      toast.success("Image removed from the product.");
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  async function moveImage(index: number, direction: -1 | 1) {
    if (pendingOperation) return;
    const reordered = [...images];
    const target = index + direction;
    if (target < 0 || target >= reordered.length) return;
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setPendingOperation({ kind: "update", imageId: images[index].id });
    try {
      const results = await Promise.all(reordered.map(async (image, sortOrder) => {
        const request = imageApi.update(productId, image.id, { sortOrder });
        return request ? await request : null;
      }));
      if (results.some((response) => !response || response.kind === "error")) toast.error("Image order could not be fully saved.");
      else toast.success("Image order saved.");
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  function retryLoad() {
    setRefreshVersion((version) => version + 1);
  }

  return (
    <section className="admin-product-image-section" aria-labelledby="product-images-title">
      {dialog}
      <div className="admin-product-image-gallery" aria-live="polite">
        {pageState === "loading" ? (
          <div className="admin-product-image-gallery__state" role="status">Loading product images…</div>
        ) : pageState === "error" ? (
          <div className="admin-product-image-gallery__state" role="alert">
            <h3>Images could not be loaded</h3>
            <p>{loadError}</p>
            <button type="button" className="admin-variant-manager__secondary-button" onClick={retryLoad}>Try again</button>
          </div>
        ) : pageState === "empty" ? (
          <div className="admin-product-image-gallery__state">
            <h3>No product images yet</h3>
            <p>Choose an image below to add it to this product.</p>
          </div>
        ) : (
          images.map((image, index) => {
            const busy = pendingOperation !== null;
            const imagePending = pendingOperation !== null && "imageId" in pendingOperation && pendingOperation.imageId === image.id;

            return (
              <article className="admin-product-image-card" key={image.id}>
                <div className="admin-product-image-card__media">
                  <ImagePreview key={image.id + ":" + image.url} image={image} />
                  {image.isPrimary ? <span className="admin-product-image-card__primary-badge">Primary</span> : null}
                  <button
                    type="button"
                    className="admin-product-image-card__remove"
                    disabled={busy}
                    aria-label={`Remove ${image.altText || "product image"}`}
                    title={imagePending && pendingOperation?.kind === "delete" ? "Removing image…" : "Remove image"}
                    onClick={() => void handleDelete(image)}
                  >
                    <XIcon size={18} aria-hidden="true" />
                  </button>
                </div>
                <div className="admin-product-image-card__details">
                  <div className="admin-product-image-card__actions">
                    <button type="button" className="admin-product-image-card__move" disabled={busy || index === 0} aria-label="Move image earlier" onClick={() => void moveImage(index, -1)}>
                      <ChevronUpIcon size={16} aria-hidden="true" />
                    </button>
                    <button type="button" className="admin-product-image-card__move" disabled={busy || index === images.length - 1} aria-label="Move image later" onClick={() => void moveImage(index, 1)}>
                      <ChevronDownIcon size={16} aria-hidden="true" />
                    </button>
                    {!image.isPrimary ? (
                      <button type="button" disabled={busy} onClick={() => void handlePrimary(image)}>
                        {imagePending && pendingOperation?.kind === "primary" ? "Setting…" : "Make primary"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      <ProductImageUpload
        disabled={pendingOperation !== null || pageState === "loading" || pageState === "error"}
        onUploaded={handleUploaded}
      />
    </section>
  );
}
