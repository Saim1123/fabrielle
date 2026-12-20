"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowLeftIcon, SaveIcon } from "lucide-react";
import { Button } from "@/components/button";
import { useAdminHeaderAction } from "@/app/admin/admin-header-action";

import {
  buildProductEditPayload,
  createProductEditSubmitter,
  loadProductLookups,
  toProductEditFormValues,
  validateProductEditForm,
  type ProductEditFormErrors,
  type ProductEditFormValues,
  type ProductEditRecord,
} from "@/lib/admin-product-edit-form.mts";
import type { ProductLookupOption, ProductLookupState } from "@/lib/admin-product-form.mts";
import type { ProductStatusInput, UpdateProductInput } from "@/lib/schemas/product.mts";

type LookupViewState = ProductLookupState | { status: "loading"; options: [] };
type TextField = Exclude<keyof ProductEditFormValues, "status" | "isFeatured" | "categoryId" | "collectionIds">;

const loadingLookup: LookupViewState = { status: "loading", options: [] };

function fieldError(errors: ProductEditFormErrors, name: string) {
  const message = errors[name];
  return message ? <span className="admin-product-form__error" id={name + "-error"}>{message}</span> : null;
}

function mergedOptions(
  state: LookupViewState,
  current: ProductLookupOption[],
): ProductLookupOption[] {
  if (state.status !== "success") return current;
  const options = new Map(state.options.map((option) => [option.id, option]));
  for (const option of current) options.set(option.id, options.get(option.id) ?? option);
  return [...options.values()].sort((left, right) => left.name.localeCompare(right.name));
}

function CollectionOptions({
  state,
  options,
  selected,
  disabled,
  onToggle,
  onRetry,
}: {
  state: LookupViewState;
  options: ProductLookupOption[];
  selected: string[];
  disabled: boolean;
  onToggle: (id: string) => void;
  onRetry: () => void;
}) {
  if (state.status === "loading") {
    return <p className="admin-product-form__lookup-note" role="status">Loading collections…</p>;
  }
  if (state.status === "error") {
    return (
      <div className="admin-product-form__lookup-error" role="alert">
        <span>Collections could not be loaded. Existing selections are preserved.</span>
        <button className="admin-product-form__retry" type="button" onClick={onRetry}>Retry</button>
      </div>
    );
  }
  if (options.length === 0) {
    return <p className="admin-product-form__lookup-note">No collections are available.</p>;
  }

  return (
    <div className="admin-product-form__collection-list">
      {options.map((collection) => (
        <label className="admin-product-form__collection-option" key={collection.id}>
          <input
            type="checkbox"
            checked={selected.includes(collection.id)}
            disabled={disabled}
            onChange={() => onToggle(collection.id)}
          />
          <span>{collection.name}</span>
        </label>
      ))}
    </div>
  );
}

export default function ProductInformationForm({
  product,
  onSaved,
}: {
  product: ProductEditRecord;
  onSaved: (updatedProduct: ProductEditRecord) => void;
}) {
  const [original, setOriginal] = useState(product);
  const [values, setValues] = useState(() => toProductEditFormValues(product));
  const [errors, setErrors] = useState<ProductEditFormErrors>({});
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [lookupRetry, setLookupRetry] = useState(0);
  const [lookupResult, setLookupResult] = useState<{ version: number; result: Awaited<ReturnType<typeof loadProductLookups>> } | null>(null);
  const [submitter] = useState(() => createProductEditSubmitter());
  const setHeaderAction = useAdminHeaderAction();

  const lookups = lookupResult?.version === lookupRetry
    ? lookupResult.result
    : { categories: loadingLookup, collections: loadingLookup };

  useEffect(() => {
    setHeaderAction({
      text: saving ? "Saving changes…" : "Save product information",
      icon: SaveIcon,
      form: "product-information-form",
      disabled: saving,
    });
    return () => setHeaderAction(null);
  }, [saving, setHeaderAction]);

  useEffect(() => {
    const controller = new AbortController();
    void loadProductLookups(fetch, controller.signal).then((result) => {
      if (!controller.signal.aborted) setLookupResult({ version: lookupRetry, result });
    });
    return () => controller.abort();
  }, [lookupRetry]);

  const categoryOptions = mergedOptions(lookups.categories, product.category ? [product.category] : []);
  const collectionOptions = mergedOptions(lookups.collections, product.collections);

  function clearErrors(names: string[]) {
    setErrors((current) => {
      const next = { ...current };
      for (const name of names) delete next[name];
      return next;
    });
    setNotice(null);
  }

  function updateText(name: TextField, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    clearErrors([name, ...(name === "price" || name === "compareAtPrice" ? ["compareAtPrice"] : [])]);
  }

  function updateStatus(status: ProductStatusInput) {
    setValues((current) => ({ ...current, status }));
    clearErrors(["status"]);
  }

  function updateCategory(categoryId: string) {
    setValues((current) => ({ ...current, categoryId }));
    clearErrors(["categoryId"]);
  }

  function toggleCollection(collectionId: string) {
    setValues((current) => ({
      ...current,
      collectionIds: current.collectionIds.includes(collectionId)
        ? current.collectionIds.filter((id) => id !== collectionId)
        : [...current.collectionIds, collectionId],
    }));
    clearErrors(["collectionIds"]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setNotice(null);
    const validation = validateProductEditForm(values);
    if (!validation.success) {
      setErrors(validation.errors);
      setNotice({ kind: "error", text: "Please review the highlighted product fields." });
      return;
    }

    const payload = buildProductEditPayload(original, validation.data);
    if (!payload) {
      setErrors({});
      setNotice({ kind: "success", text: "There are no product information changes to save." });
      return;
    }

    setErrors({});
    const request = submitter.submit(product.id, payload as UpdateProductInput);
    if (!request) return;
    setSaving(true);
    try {
      const result = await request;
      if (result.kind === "error") {
        setNotice({ kind: "error", text: result.message });
        return;
      }

      setOriginal(result.product);
      setValues(toProductEditFormValues(result.product));
      setErrors({});
      setNotice({ kind: "success", text: "Product information saved." });
      onSaved(result.product);
    } finally {
      setSaving(false);
    }
  }

  function retryLookups() {
    setLookupRetry((retry) => retry + 1);
  }

  function fieldProps(name: TextField) {
    return {
      value: values[name],
      disabled: saving,
      "aria-invalid": Boolean(errors[name]),
      "aria-describedby": errors[name] ? name + "-error" : undefined,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => updateText(name, event.target.value),
    };
  }

  const currentCategoryMissing = values.categoryId && !categoryOptions.some((option) => option.id === values.categoryId);
  const currentCategoryFallback = currentCategoryMissing
    ? { id: values.categoryId, name: "Current category", slug: "" }
    : null;

  return (
    <section className="admin-product-form__section admin-product-edit-information" aria-labelledby="edit-product-information-title">
      <div className="admin-product-form__section-heading">
        <span>01</span>
        <div>
          <h2 id="edit-product-information-title">Product information</h2>
          <p>Edit catalog details, pricing, status, and search metadata.</p>
        </div>
      </div>

      {notice ? (
        <p className={notice.kind === "error" ? "admin-product-create__alert" : "admin-product-edit__success"} role={notice.kind === "error" ? "alert" : "status"}>
          {notice.text}
        </p>
      ) : null}

      <form id="product-information-form" className="admin-product-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <div className="admin-product-form__fields">
          <label className="admin-product-form__field">
            <span>Product name <b aria-hidden="true">*</b></span>
            <input autoComplete="off" maxLength={200} {...fieldProps("name")} />
            {fieldError(errors, "name")}
          </label>
          <label className="admin-product-form__field">
            <span>URL handle <b aria-hidden="true">*</b></span>
            <input autoComplete="off" maxLength={200} {...fieldProps("slug")} />
            {!errors.slug ? <span className="admin-product-form__hint">This appears in the product page address.</span> : null}
            {fieldError(errors, "slug")}
          </label>
          <label className="admin-product-form__field admin-product-form__field--wide">
            <span>Short description</span>
            <textarea maxLength={500} rows={3} {...fieldProps("shortDescription")} />
            <span className="admin-product-form__hint">Up to 500 characters.</span>
            {fieldError(errors, "shortDescription")}
          </label>
          <label className="admin-product-form__field admin-product-form__field--wide">
            <span>Full description</span>
            <textarea maxLength={10_000} rows={5} {...fieldProps("description")} />
            {fieldError(errors, "description")}
          </label>
          <label className="admin-product-form__field">
            <span>Category</span>
            {lookups.categories.status === "loading" ? (
              <span className="admin-product-form__lookup-note" role="status">Loading categories…</span>
            ) : lookups.categories.status === "error" ? (
              <span className="admin-product-form__lookup-error" role="alert">
                <span>Categories could not be loaded. The current category is preserved.</span>
                <button className="admin-product-form__retry" type="button" onClick={retryLookups}>Retry</button>
              </span>
            ) : (
              <select
                value={values.categoryId}
                disabled={saving}
                aria-invalid={Boolean(errors.categoryId)}
                aria-describedby={errors.categoryId ? "categoryId-error" : undefined}
                onChange={(event) => updateCategory(event.target.value)}
              >
                <option value="">No category</option>
                {currentCategoryFallback ? <option value={currentCategoryFallback.id}>{currentCategoryFallback.name}</option> : null}
                {categoryOptions.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
              </select>
            )}
            {fieldError(errors, "categoryId")}
          </label>
          <fieldset className="admin-product-form__field admin-product-form__field--wide admin-product-form__collections">
            <legend>Collections</legend>
            <p className="admin-product-form__hint">Choose the editorial and seasonal collections for this piece.</p>
            <CollectionOptions
              state={lookups.collections}
              options={collectionOptions}
              selected={values.collectionIds}
              disabled={saving}
              onToggle={toggleCollection}
              onRetry={retryLookups}
            />
            {fieldError(errors, "collectionIds")}
          </fieldset>
        </div>

        <section className="admin-product-edit-subsection" aria-labelledby="edit-product-pricing-title">
          <div className="admin-product-form__section-heading">
            <span>02</span>
            <div>
              <h3 id="edit-product-pricing-title">Pricing</h3>
              <p>Set the base price and optional comparison price.</p>
            </div>
          </div>
          <p className="admin-products__notice" role="note">
            This product’s existing stored amounts have not been verified against the earlier PKR labels. Confirm their source currency before changing a price; unchanged values are preserved.
          </p>
          <div className="admin-product-form__fields admin-product-form__fields--two">
            <label className="admin-product-form__field">
              <span>Base price (USD) <b aria-hidden="true">*</b></span>
              <div className="admin-product-form__price-input">
                <span aria-hidden="true">USD</span>
                <input type="number" inputMode="decimal" min="0" step="0.01" {...fieldProps("price")} />
              </div>
              {fieldError(errors, "price")}
            </label>
            <label className="admin-product-form__field">
              <span>Compare-at price (USD)</span>
              <div className="admin-product-form__price-input">
                <span aria-hidden="true">USD</span>
                <input type="number" inputMode="decimal" min="0" step="0.01" {...fieldProps("compareAtPrice")} />
              </div>
              <span className="admin-product-form__hint">Must be higher than the base price.</span>
              {fieldError(errors, "compareAtPrice")}
            </label>
          </div>
        </section>

        <section className="admin-product-edit-subsection" aria-labelledby="edit-product-settings-title">
          <div className="admin-product-form__section-heading">
            <span>03</span>
            <div>
              <h3 id="edit-product-settings-title">Product settings</h3>
              <p>Set the catalog status and search details.</p>
            </div>
          </div>
          <fieldset className="admin-product-form__field admin-product-form__status">
            <legend>Status</legend>
            <div className="admin-product-form__status-options">
              {(["DRAFT", "ACTIVE", "ARCHIVED"] as const).map((status) => (
                <label key={status}>
                  <input type="radio" name="product-status" value={status} checked={values.status === status} disabled={saving} onChange={() => updateStatus(status)} />
                  <span>{status === "DRAFT" ? "Draft" : status === "ACTIVE" ? "Active" : "Archived"}</span>
                </label>
              ))}
            </div>
            {fieldError(errors, "status")}
          </fieldset>
          <label className="admin-product-form__featured">
            <span>
              <strong>Feature this product</strong>
              <small>Give it a prominent place in the catalog.</small>
            </span>
            <input type="checkbox" checked={values.isFeatured} disabled={saving} onChange={(event) => {
              setValues((current) => ({ ...current, isFeatured: event.target.checked }));
              clearErrors(["isFeatured"]);
            }} />
          </label>
          <div className="admin-product-form__fields admin-product-form__fields--two admin-product-form__seo">
            <label className="admin-product-form__field">
              <span>SEO title</span>
              <input maxLength={70} {...fieldProps("seoTitle")} />
              <span className="admin-product-form__hint">Up to 70 characters.</span>
              {fieldError(errors, "seoTitle")}
            </label>
            <label className="admin-product-form__field">
              <span>SEO description</span>
              <textarea maxLength={160} rows={3} {...fieldProps("seoDescription")} />
              <span className="admin-product-form__hint">Up to 160 characters.</span>
              {fieldError(errors, "seoDescription")}
            </label>
          </div>
        </section>

        <div className="admin-product-form__actions">
          <p>Variant inventory and product imagery are managed in their own sections below.</p>
          <div>
            <Button
              type="link"
              href="/admin/products"
              className="admin-product-form__cancel-link"
              text="Return to products"
              icon={ArrowLeftIcon}
              variant="secondary"
            />
          </div>
        </div>
      </form>
    </section>
  );
}
