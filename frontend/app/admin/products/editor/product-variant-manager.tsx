"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { formatUnverifiedAmount } from "@/lib/currency.mts";
import {
  createProductVariantApi,
  getProductVariantAvailability,
  getProductVariantAvailableStock,
  getProductVariantPageViewState,
  loadProductVariantPage,
  validateProductVariantForm,
  type ProductVariantFormErrors,
  type ProductVariantFormValues,
  type ProductVariantPageData,
  type ProductVariantSummary,
  type ProductSizeType,
} from "@/lib/admin-product-variant-ui.mts";
import type { ProductEditRecord } from "@/lib/admin-product-edit-form.mts";
import ProductImageManager from "./product-image-manager";
import ProductInformationForm from "./product-information-form";

type VariantFieldName = keyof ProductVariantFormValues;
type PendingOperation = { kind: "create" } | { kind: "update" | "delete"; variantId: string } | null;

const emptyVariantForm: ProductVariantFormValues = {
  sizeType: "STANDARD",
  sizeLabel: "",
  sku: "",
  priceOverride: "",
  stockOnHand: "0",
  stockReserved: "0",
  isAvailable: true,
};

function variantToFormValues(variant: ProductVariantSummary): ProductVariantFormValues {
  return {
    sizeType: variant.sizeType,
    sizeLabel: variant.sizeLabel,
    sku: variant.sku,
    priceOverride: variant.priceOverride === null ? "" : String(variant.priceOverride),
    stockOnHand: String(variant.stockOnHand),
    stockReserved: String(variant.stockReserved),
    isAvailable: variant.isAvailable,
  };
}

function formatVariantPrice(value: number | string | null): string {
  if (value === null) return "Use base price";
  return formatUnverifiedAmount(value);
}

function formatStatus(status: ProductVariantPageData["status"]): string {
  return status === "DRAFT" ? "Draft" : status === "ACTIVE" ? "Active" : "Archived";
}

function displaySize(variant: ProductVariantSummary): string {
  return `${variant.sizeType === "STANDARD" ? "Standard" : "Custom"} · ${variant.sizeLabel}`;
}

function VariantFields({
  prefix,
  values,
  errors,
  onTextChange,
  onSizeTypeChange,
  onAvailabilityChange,
}: {
  prefix: string;
  values: ProductVariantFormValues;
  errors: ProductVariantFormErrors;
  onTextChange: (name: Exclude<VariantFieldName, "sizeType" | "isAvailable">, value: string) => void;
  onSizeTypeChange: (value: ProductSizeType) => void;
  onAvailabilityChange: (value: boolean) => void;
}) {
  function errorFor(field: string) {
    const message = errors[field];
    return message ? <span className="admin-variant-form__error" id={`${prefix}-${field}-error`}>{message}</span> : null;
  }

  return (
    <>
      <label className="admin-variant-form__field">
        <span>Size type</span>
        <select value={values.sizeType} onChange={(event) => onSizeTypeChange(event.target.value as ProductSizeType)}>
          <option value="STANDARD">Standard</option>
          <option value="CUSTOM">Custom</option>
        </select>
      </label>
      <label className="admin-variant-form__field">
        <span>Size label</span>
        <input
          value={values.sizeLabel}
          maxLength={50}
          aria-invalid={Boolean(errors.sizeLabel)}
          aria-describedby={errors.sizeLabel ? `${prefix}-sizeLabel-error` : undefined}
          placeholder={values.sizeType === "STANDARD" ? "For example, M" : "For example, Made to measure"}
          onChange={(event) => onTextChange("sizeLabel", event.target.value)}
        />
        {errorFor("sizeLabel")}
      </label>
      <label className="admin-variant-form__field">
        <span>SKU</span>
        <input
          value={values.sku}
          maxLength={100}
          aria-invalid={Boolean(errors.sku)}
          aria-describedby={errors.sku ? `${prefix}-sku-error` : undefined}
          placeholder="FAB-STYLE-M"
          onChange={(event) => onTextChange("sku", event.target.value)}
        />
        {errorFor("sku")}
      </label>
      <label className="admin-variant-form__field">
        <span>Price override (USD) <small>Optional</small></span>
        <div className="admin-variant-form__price-input">
          <span aria-hidden="true">USD</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={values.priceOverride}
            aria-invalid={Boolean(errors.priceOverride)}
            aria-describedby={errors.priceOverride ? `${prefix}-priceOverride-error` : undefined}
            onChange={(event) => onTextChange("priceOverride", event.target.value)}
          />
        </div>
        {errorFor("priceOverride")}
      </label>
      <label className="admin-variant-form__field">
        <span>Stock on hand</span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={values.stockOnHand}
          aria-invalid={Boolean(errors.stockOnHand)}
          aria-describedby={errors.stockOnHand ? `${prefix}-stockOnHand-error` : undefined}
          onChange={(event) => onTextChange("stockOnHand", event.target.value)}
        />
        {errorFor("stockOnHand")}
      </label>
      <label className="admin-variant-form__field">
        <span>Stock reserved</span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={values.stockReserved}
          aria-invalid={Boolean(errors.stockReserved)}
          aria-describedby={errors.stockReserved ? `${prefix}-stockReserved-error` : undefined}
          onChange={(event) => onTextChange("stockReserved", event.target.value)}
        />
        {errorFor("stockReserved")}
      </label>
      <label className="admin-variant-form__availability">
        <input
          type="checkbox"
          checked={values.isAvailable}
          onChange={(event) => onAvailabilityChange(event.target.checked)}
        />
        <span>Available for sale</span>
      </label>
    </>
  );
}

function ProductStatus({ variant }: { variant: ProductVariantSummary }) {
  const label = getProductVariantAvailability(variant);
  const className = !variant.isAvailable
    ? "admin-variant-status--off"
    : getProductVariantAvailableStock(variant) > 0
      ? "admin-variant-status--on"
      : "admin-variant-status--empty";
  return <span className={`admin-variant-status ${className}`}>{label}</span>;
}

function ProductSummary({ product }: { product: ProductVariantPageData }) {
  return (
    <div className="admin-variant-product-summary">
      <div>
        <span className="admin-variant-product-summary__label">Product</span>
        <h2>{product.name}</h2>
        <p>/{product.slug}</p>
      </div>
      <dl>
        <div><dt>Stored base amount</dt><dd>{formatUnverifiedAmount(product.price)}</dd></div>
        <div><dt>Status</dt><dd>{formatStatus(product.status)}</dd></div>
        <div><dt>Variants</dt><dd>{product.variants.length}</dd></div>
      </dl>
    </div>
  );
}

export default function ProductVariantManager({ productId }: { productId: string | null }) {
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [settled, setSettled] = useState<{ key: string; result: Awaited<ReturnType<typeof loadProductVariantPage>> } | null>(null);
  const [createValues, setCreateValues] = useState(emptyVariantForm);
  const [createErrors, setCreateErrors] = useState<ProductVariantFormErrors>({});
  const [editVariantId, setEditVariantId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<ProductVariantFormValues>(emptyVariantForm);
  const [editErrors, setEditErrors] = useState<ProductVariantFormErrors>({});
  const [pendingOperation, setPendingOperation] = useState<PendingOperation>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [variantApi] = useState(() => createProductVariantApi());

  const requestKey = `${productId ?? "missing"}:${refreshVersion}`;
  const loading = settled?.key !== requestKey;
  const result = settled?.key === requestKey ? settled.result : null;
  const product = result?.kind === "loaded" ? result.product : null;
  const loadError = result?.kind === "error" ? result.message : null;
  const pageState = getProductVariantPageViewState(loading, result);

  useEffect(() => {
    const controller = new AbortController();
    void loadProductVariantPage(productId ?? "", fetch, controller.signal).then((pageResult) => {
      if (!controller.signal.aborted) setSettled({ key: requestKey, result: pageResult });
    });
    return () => controller.abort();
  }, [productId, requestKey]);

  function updateForm(
    source: "create" | "edit",
    name: Exclude<VariantFieldName, "sizeType" | "isAvailable">,
    value: string,
  ) {
    if (source === "create") {
      setCreateValues((current) => ({ ...current, [name]: value }));
      setCreateErrors((current) => {
        const next = { ...current };
        delete next[name];
        delete next.stockReserved;
        return next;
      });
    } else {
      setEditValues((current) => ({ ...current, [name]: value }));
      setEditErrors((current) => {
        const next = { ...current };
        delete next[name];
        delete next.stockReserved;
        return next;
      });
    }
    setNotice(null);
  }

  function setFormSizeType(source: "create" | "edit", sizeType: ProductSizeType) {
    if (source === "create") setCreateValues((current) => ({ ...current, sizeType }));
    else setEditValues((current) => ({ ...current, sizeType }));
    setNotice(null);
  }

  function setFormAvailability(source: "create" | "edit", isAvailable: boolean) {
    if (source === "create") setCreateValues((current) => ({ ...current, isAvailable }));
    else setEditValues((current) => ({ ...current, isAvailable }));
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || pendingOperation) return;
    setNotice(null);

    const validation = validateProductVariantForm(createValues, "create");
    if (!validation.success) {
      setCreateErrors(validation.errors);
      return;
    }

    const request = variantApi.create(product.id, validation.data as Parameters<typeof variantApi.create>[1]);
    if (!request) return;
    setPendingOperation({ kind: "create" });

    try {
      const response = await request;
      if (!response) return;
      if (response.kind === "error") {
        setNotice({ kind: "error", text: response.message });
        return;
      }

      setCreateValues(emptyVariantForm);
      setCreateErrors({});
      setNotice({ kind: "success", text: "Variant created." });
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  function beginEdit(variant: ProductVariantSummary) {
    setEditVariantId(variant.id);
    setEditValues(variantToFormValues(variant));
    setEditErrors({});
    setNotice(null);
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>, variantId: string) {
    event.preventDefault();
    if (!product || pendingOperation) return;
    setNotice(null);

    const validation = validateProductVariantForm(editValues, "update");
    if (!validation.success) {
      setEditErrors(validation.errors);
      return;
    }

    const request = variantApi.update(product.id, variantId, validation.data as Parameters<typeof variantApi.update>[2]);
    if (!request) return;
    setPendingOperation({ kind: "update", variantId });

    try {
      const response = await request;
      if (!response) return;
      if (response.kind === "error") {
        setNotice({ kind: "error", text: response.message });
        return;
      }

      setEditVariantId(null);
      setEditErrors({});
      setNotice({ kind: "success", text: "Variant updated." });
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  async function handleDelete(variant: ProductVariantSummary) {
    if (!product || pendingOperation) return;
    setNotice(null);
    const request = variantApi.delete(
      product.id,
      variant.id,
      () => window.confirm(`Delete ${variant.sku} (${displaySize(variant)})? This cannot be undone. Variants used in order history cannot be deleted.`),
    );
    if (!request) return;
    if ("kind" in request) return;
    setPendingOperation({ kind: "delete", variantId: variant.id });

    try {
      const resolvedRequest = await request;
      if (!resolvedRequest) return;
      if (resolvedRequest.kind === "error") {
        setNotice({ kind: "error", text: resolvedRequest.message });
        return;
      }

      if (editVariantId === variant.id) setEditVariantId(null);
      setNotice({ kind: "success", text: "Variant deleted." });
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingOperation(null);
    }
  }

  function retryLoad() {
    setRefreshVersion((version) => version + 1);
  }

  function updateProductInformation(updatedProduct: ProductEditRecord) {
    setSettled((current) => {
      if (!current || current.key !== requestKey || current.result.kind !== "loaded") return current;
      return {
        ...current,
        result: {
          kind: "loaded",
          product: { ...current.result.product, ...updatedProduct },
        },
      };
    });
  }

  return (
    <section className="admin-variant-manager" aria-labelledby="admin-variant-title">
      <div className="admin-variant-manager__topline">
        <Link href="/admin/products" className="admin-variant-manager__back">← Products</Link>
        <span className="admin-page-kicker">Catalog · Product editor</span>
      </div>
      <header className="admin-variant-manager__heading">
        <h1 className="admin-page-title" id="admin-variant-title">Product editor</h1>
        <p className="admin-page-intro">Manage product information, sizing, and imagery.</p>
      </header>

      {pageState === "loading" ? (
        <div className="admin-variant-manager__state" role="status">Loading product and variants…</div>
      ) : pageState === "error" ? (
        <div className="admin-variant-manager__state" role="alert">
          <h2>Product details could not be loaded</h2>
          <p>{loadError}</p>
          <button type="button" className="admin-variant-manager__secondary-button" onClick={retryLoad}>Try again</button>
          <Link className="admin-variant-manager__back" href="/admin/products">Return to products</Link>
        </div>
      ) : product ? (
        <>
          <ProductSummary product={product} />

          <ProductInformationForm
            key={product.id}
            product={product}
            onSaved={updateProductInformation}
          />

          <ProductImageManager key={product.id} productId={product.id} initialImages={product.images} />

          {notice ? (
            <div className={`admin-variant-manager__notice admin-variant-manager__notice--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
              {notice.text}
            </div>
          ) : null}

          <section className="admin-variant-section" aria-labelledby="existing-variants-title">
            <div className="admin-variant-section__heading">
              <div>
                <p className="admin-page-kicker">Inventory</p>
                <h2 id="existing-variants-title">Existing variants</h2>
              </div>
              <span>{product.variants.length} {product.variants.length === 1 ? "variant" : "variants"}</span>
            </div>

          <p className="admin-products__notice" role="note">
            Existing base and variant price amounts may have been entered in PKR. Verify their original currency before treating or replacing them as USD; unchanged values are preserved.
          </p>

            {product.variants.length === 0 ? (
              <div className="admin-variant-manager__empty">
                <h3>No variants have been added.</h3>
                <p>Create the first size and inventory record below.</p>
              </div>
            ) : (
              <div className="admin-variant-table-wrap">
                <table className="admin-variant-table">
                  <thead>
                    <tr>
                      <th scope="col">Size</th>
                      <th scope="col">SKU</th>
                      <th scope="col">Stored override (currency unverified)</th>
                      <th scope="col">On hand</th>
                      <th scope="col">Reserved</th>
                      <th scope="col">Available stock</th>
                      <th scope="col">Availability</th>
                      <th scope="col"><span className="admin-sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.variants.map((variant) => {
                      const editing = editVariantId === variant.id;
                      const busy = pendingOperation !== null;
                      const rowPending = pendingOperation !== null && "variantId" in pendingOperation && pendingOperation.variantId === variant.id;

                      if (editing) {
                        return (
                          <tr key={variant.id} className="admin-variant-table__edit-row">
                            <td colSpan={8}>
                              <form className="admin-variant-edit-form" onSubmit={(event) => handleUpdate(event, variant.id)}>
                                <div className="admin-variant-edit-form__fields">
                                  <VariantFields
                                    prefix={`edit-${variant.id}`}
                                    values={editValues}
                                    errors={editErrors}
                                    onTextChange={(name, value) => updateForm("edit", name, value)}
                                    onSizeTypeChange={(sizeType) => setFormSizeType("edit", sizeType)}
                                    onAvailabilityChange={(available) => setFormAvailability("edit", available)}
                                  />
                                </div>
                                <div className="admin-variant-edit-form__actions">
                                  <button type="button" className="admin-variant-manager__secondary-button" disabled={busy} onClick={() => setEditVariantId(null)}>Cancel</button>
                                  <button type="submit" className="admin-variant-manager__primary-button" disabled={busy}>
                                    {rowPending ? "Saving…" : "Save changes"}
                                  </button>
                                </div>
                              </form>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={variant.id}>
                          <td data-label="Size">{displaySize(variant)}</td>
                          <td className="admin-variant-table__sku" data-label="SKU">{variant.sku}</td>
                          <td data-label="Stored override">{formatVariantPrice(variant.priceOverride)}</td>
                          <td data-label="On hand">{variant.stockOnHand}</td>
                          <td data-label="Reserved">{variant.stockReserved}</td>
                          <td data-label="Available stock">{getProductVariantAvailableStock(variant)}</td>
                          <td data-label="Availability"><ProductStatus variant={variant} /></td>
                          <td className="admin-variant-table__actions" data-label="Actions">
                            <button type="button" disabled={busy} onClick={() => beginEdit(variant)}>Edit</button>
                            <button type="button" className="admin-variant-table__delete" disabled={busy} onClick={() => void handleDelete(variant)}>
                              {rowPending ? "Deleting…" : "Delete"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-variant-section admin-variant-section--create" aria-labelledby="create-variant-title">
            <div className="admin-variant-section__heading">
              <div>
                <p className="admin-page-kicker">New inventory</p>
                <h2 id="create-variant-title">Add a variant</h2>
              </div>
            </div>
            <form className="admin-variant-create-form" onSubmit={handleCreate}>
              <div className="admin-variant-create-form__fields">
                <VariantFields
                  prefix="create"
                  values={createValues}
                  errors={createErrors}
                  onTextChange={(name, value) => updateForm("create", name, value)}
                  onSizeTypeChange={(sizeType) => setFormSizeType("create", sizeType)}
                  onAvailabilityChange={(available) => setFormAvailability("create", available)}
                />
              </div>
              <div className="admin-variant-create-form__footer">
                <p>Reserved stock must not exceed stock on hand.</p>
                <button type="submit" className="admin-variant-manager__primary-button" disabled={pendingOperation !== null}>
                  {pendingOperation?.kind === "create" ? "Adding variant…" : "Add variant"}
                </button>
              </div>
            </form>
          </section>

          <div className="admin-variant-manager__footer">
            <Link href="/admin/products" className="admin-variant-manager__back">Return to products</Link>
            <span>General product details are not editable on this page.</span>
          </div>
        </>
      ) : null}
    </section>
  );
}
