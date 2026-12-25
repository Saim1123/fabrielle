"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ChevronUpIcon, ChevronDownIcon } from "lucide-react";
import { useConfirmAction } from "@/components/ui/confirm-action";
import { ProductImageUpload } from "@/components/ui/product-image-upload";

import {
  createProductImageApi,
  getNextProductImageSortOrder,
  getProductImagePageViewState,
  getProductImagePreviewState,
  loadProductImagePage,
  validateProductImageForm,
  type ProductImageFormErrors,
  type ProductImageFormValues,
  type ProductImageSummary,
} from "@/lib/admin-product-image-ui.mts";
import type { ProductImageInput, UpdateProductImageInput } from "@/lib/schemas/product.mts";

type PendingOperation = { kind: "add" } | { kind: "update" | "delete" | "primary"; imageId: string } | null;
type ImageFormField = keyof ProductImageFormValues;

const emptyImageForm: ProductImageFormValues = {
  url: "",
  altText: "",
  sortOrder: "0",
  isPrimary: false,
};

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

function ImageFormFields({
  prefix,
  values,
  errors,
  disabled,
  onChange,
}: {
  prefix: string;
  values: ProductImageFormValues;
  errors: ProductImageFormErrors;
  disabled: boolean;
  onChange: (field: ImageFormField, value: string | boolean) => void;
}) {
  function errorFor(field: string) {
    const message = errors[field];
    return message ? (
      <span className="admin-product-image-form__error" id={prefix + "-" + field + "-error"}>{message}</span>
    ) : null;
  }

  return (
    <>
      <label className="admin-product-image-form__field admin-product-image-form__field--wide">
        <span>Image URL</span>
        <input
          type="url"
          value={values.url}
          autoComplete="url"
          placeholder="https://…"
          aria-invalid={Boolean(errors.url)}
          aria-describedby={errors.url ? prefix + "-url-error" : undefined}
          disabled={disabled}
          onChange={(event) => onChange("url", event.target.value)}
        />
        {errorFor("url")}
      </label>
      <label className="admin-product-image-form__field">
        <span>Alt text <small>Optional</small></span>
        <input
          value={values.altText}
          maxLength={500}
          aria-invalid={Boolean(errors.altText)}
          aria-describedby={errors.altText ? prefix + "-altText-error" : undefined}
          disabled={disabled}
          onChange={(event) => onChange("altText", event.target.value)}
        />
        {errorFor("altText")}
      </label>
      <label className="admin-product-image-form__field">
        <span>Display order</span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={values.sortOrder}
          aria-invalid={Boolean(errors.sortOrder)}
          aria-describedby={errors.sortOrder ? prefix + "-sortOrder-error" : undefined}
          disabled={disabled}
          onChange={(event) => onChange("sortOrder", event.target.value)}
        />
        {errorFor("sortOrder")}
      </label>
      <label className="admin-product-image-form__primary-toggle">
        <input
          type="checkbox"
          checked={values.isPrimary}
          disabled={disabled}
          onChange={(event) => onChange("isPrimary", event.target.checked)}
        />
        <span>Set as primary image</span>
      </label>
    </>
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
  const [createValues, setCreateValues] = useState(emptyImageForm);
  const [createErrors, setCreateErrors] = useState<ProductImageFormErrors>({});
  const [editImageId, setEditImageId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<ProductImageFormValues>(emptyImageForm);
  const [editErrors, setEditErrors] = useState<ProductImageFormErrors>({});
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
      if (!controller.signal.aborted) {
        setSettled({ key: requestKey, result: pageResult });
        if (pageResult.kind === "loaded") {
          setCreateValues((current) => ({
            ...current,
            sortOrder: current.url.trim() ? current.sortOrder : String(getNextProductImageSortOrder(pageResult.images)),
          }));
        }
      }
    });
    return () => controller.abort();
  }, [productId, refreshVersion, requestKey]);

  function updateForm(source: "create" | "edit", field: ImageFormField, value: string | boolean) {
    if (source === "create") {
      setCreateValues((current) => ({ ...current, [field]: value }));
      setCreateErrors((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });
    } else {
      setEditValues((current) => ({ ...current, [field]: value }));
      setEditErrors((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });
    }
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingOperation) return;
    const validation = validateProductImageForm(createValues, "create");
    if (!validation.success) {
      setCreateErrors(validation.errors);
      return;
    }

    const request = imageApi.add(productId, validation.data as ProductImageInput);
    if (!request) return;
    setPendingOperation({ kind: "add" });
    try {
      const response = await request;
      if (response.kind === "error") {
        toast.error(response.message);
        return;
      }
      setCreateValues({ ...emptyImageForm, sortOrder: String(getNextProductImageSortOrder(images)) });
      setCreateErrors({});
      toast.success("Image added to the product.");
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  function beginEdit(image: ProductImageSummary) {
    setEditImageId(image.id);
    setEditValues({
      url: image.url,
      altText: image.altText ?? "",
      sortOrder: String(image.sortOrder),
      isPrimary: image.isPrimary,
    });
    setEditErrors({});
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>, imageId: string) {
    event.preventDefault();
    if (pendingOperation) return;
    const validation = validateProductImageForm(editValues, "update");
    if (!validation.success) {
      setEditErrors(validation.errors);
      return;
    }

    const request = imageApi.update(productId, imageId, validation.data as UpdateProductImageInput);
    if (!request) return;
    setPendingOperation({ kind: "update", imageId });
    try {
      const response = await request;
      if (response.kind === "error") {
        toast.error(response.message);
        return;
      }
      setEditImageId(null);
      setEditErrors({});
      toast.success("Image details updated.");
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
    if (!await confirm(`Delete ${image.altText || "this product image"}?`, "This removes the image from the product.")) return;
    const request = imageApi.delete(
      productId,
      image.id,
      () => true,
    );
    if (!request || ("kind" in request && request.kind === "cancelled")) return;
    setPendingOperation({ kind: "delete", imageId: image.id });
    try {
      const response = await request;
      if (response.kind === "error") {
        toast.error(response.message);
        return;
      }
      if (editImageId === image.id) setEditImageId(null);
      toast.success("Image deleted.");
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
      if (results.some((result) => !result || result.kind === "error")) toast.error("Image order could not be fully saved.");
      else toast.success("Image order saved.");
      setRefreshVersion((version) => version + 1);
    } finally { setPendingOperation(null); }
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
            <p>Add a URL below to begin the gallery. The first image can be set as primary.</p>
          </div>
        ) : (
          images.map((image, index) => {
            const editing = editImageId === image.id;
            const busy = pendingOperation !== null;
            const imagePending = pendingOperation !== null && "imageId" in pendingOperation && pendingOperation.imageId === image.id;

            return (
              <article className="admin-product-image-card" key={image.id}>
                <div className="admin-product-image-card__media">
                  <ImagePreview key={image.id + ":" + image.url} image={image} />
                  {image.isPrimary ? <span className="admin-product-image-card__primary-badge">Primary</span> : null}
                </div>
                {editing ? (
                  <form className="admin-product-image-form admin-product-image-form--edit" onSubmit={(event) => void handleUpdate(event, image.id)}>
                    <div className="admin-product-image-form__fields">
                      <ImageFormFields
                        prefix={"edit-image-" + image.id}
                        values={editValues}
                        errors={editErrors}
                        disabled={busy}
                        onChange={(field, value) => updateForm("edit", field, value)}
                      />
                    </div>
                    <div className="admin-product-image-card__actions">
                      <button type="button" disabled={busy || index === 0} aria-label="Move image earlier" onClick={() => void moveImage(index, -1)}><ChevronUpIcon size={14} /></button>
                      <button type="button" disabled={busy || index === images.length - 1} aria-label="Move image later" onClick={() => void moveImage(index, 1)}><ChevronDownIcon size={14} /></button>
                      <button type="button" className="admin-variant-manager__secondary-button" disabled={busy} onClick={() => setEditImageId(null)}>Cancel</button>
                      <button type="submit" className="admin-variant-manager__primary-button" disabled={busy}>
                        {imagePending ? "Saving…" : "Save changes"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="admin-product-image-card__details">
                    <p className="admin-product-image-card__alt">{image.altText?.trim() || "No alt text"}</p>
                    <p className="admin-product-image-card__order">Display order {image.sortOrder}</p>
                    <div className="admin-product-image-card__actions">
                      {!image.isPrimary ? (
                        <button type="button" disabled={busy} onClick={() => void handlePrimary(image)}>
                          {imagePending && pendingOperation?.kind === "primary" ? "Setting…" : "Make primary"}
                        </button>
                      ) : null}
                      <button type="button" disabled={busy} onClick={() => beginEdit(image)}>Edit details</button>
                      <button type="button" className="admin-product-image-card__delete" disabled={busy} onClick={() => void handleDelete(image)}>
                        {imagePending && pendingOperation?.kind === "delete" ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      <div>
        <ProductImageUpload disabled={pendingOperation !== null} onUploaded={(url) => {
          updateForm("create", "url", url);
          toast.success("Image uploaded. Add it to the gallery below.");
        }} />
        <form className="admin-product-image-form" onSubmit={(event) => void handleAdd(event)}>
          <div className="admin-product-image-form__fields">
            <ImageFormFields
              prefix="create-image"
              values={createValues}
              errors={createErrors}
              disabled={pendingOperation !== null}
              onChange={(field, value) => updateForm("create", field, value)}
            />
          </div>
          <div className="admin-product-image-form__footer">
            <button type="submit" className="admin-variant-manager__primary-button" disabled={pendingOperation !== null}>
              {pendingOperation?.kind === "add" ? "Adding image…" : "Add image"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
