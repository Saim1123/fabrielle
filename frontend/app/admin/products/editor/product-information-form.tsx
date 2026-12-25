"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { ArrowLeftIcon, SaveIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/button";
import { StatefulButton } from "@/components/ui/stateful-button";
import { useUnsavedChanges } from "@/components/ui/unsaved-changes";
import { useAdminHeaderAction } from "@/app/admin/admin-header-action";
import CollectionPicker from "@/app/admin/products/components/collection-picker";
import ProductStatusPicker, { type ProductStatusOption } from "@/app/admin/products/components/product-status-picker";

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
  return message ? <span className="text-sm leading-5 text-red-800" id={name + "-error"}>{message}</span> : null;
}

const cardClass = "grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5";
const fieldClass = "grid min-w-0 content-start gap-1.5 text-sm text-foreground";
const fieldLabelClass = "text-[13px] font-medium text-foreground";
const inputClass = "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm leading-5 text-foreground outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/30 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

const editStatusOptions = [
  { value: "ACTIVE", label: "Active", description: "Available to customers in your store." },
  { value: "DRAFT", label: "Draft", description: "Not visible in your storefront." },
  { value: "ARCHIVED", label: "Archived", description: "Removed from the active product catalog." },
] as const satisfies readonly ProductStatusOption<ProductStatusInput>[];

function mergedOptions(
  state: LookupViewState,
  current: ProductLookupOption[],
): ProductLookupOption[] {
  if (state.status !== "success") return current;
  const options = new Map(state.options.map((option) => [option.id, option]));
  for (const option of current) options.set(option.id, options.get(option.id) ?? option);
  return [...options.values()].sort((left, right) => left.name.localeCompare(right.name));
}

export default function ProductInformationForm({
  product,
  onSaved,
  media,
}: {
  product: ProductEditRecord;
  onSaved: (updatedProduct: ProductEditRecord) => void;
  media: ReactNode;
}) {
  const [original, setOriginal] = useState(product);
  const [values, setValues] = useState(() => toProductEditFormValues(product));
  const [errors, setErrors] = useState<ProductEditFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const unsavedDialog = useUnsavedChanges(!saving && JSON.stringify(values) !== JSON.stringify(toProductEditFormValues(original)));
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 1600);
    return () => window.clearTimeout(timer);
  }, [saved]);
  const [lookupRetry, setLookupRetry] = useState(0);
  const [lookupResult, setLookupResult] = useState<{ version: number; result: Awaited<ReturnType<typeof loadProductLookups>> } | null>(null);
  const [submitter] = useState(() => createProductEditSubmitter());
  const setHeaderAction = useAdminHeaderAction();

  const lookups = lookupResult?.version === lookupRetry
    ? lookupResult.result
    : { categories: loadingLookup, collections: loadingLookup };

  useEffect(() => {
    setHeaderAction({
      text: "Save",
      icon: SaveIcon,
      form: "product-information-form",
      disabled: saving,
      placement: "footer",
      title: product.name,
    });
    return () => setHeaderAction(null);
  }, [product.name, saving, setHeaderAction]);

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
    const validation = validateProductEditForm(values);
    if (!validation.success) {
      setErrors(validation.errors);
      toast.error("Please review the highlighted product fields.");
      return;
    }

    const payload = buildProductEditPayload(original, validation.data);
    if (!payload) {
      setErrors({});
      toast.info("There are no product information changes to save.");
      return;
    }

    setErrors({});
    const request = submitter.submit(product.id, payload as UpdateProductInput);
    if (!request) return;
    setSaving(true);
    try {
      const result = await request;
      if (result.kind === "error") {
        toast.error(result.message);
        return;
      }

      setOriginal(result.product);
      setSaved(true);
      setValues(toProductEditFormValues(result.product));
      setErrors({});
      toast.success("Product information saved.");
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
  const hasUnsavedChanges = JSON.stringify(values) !== JSON.stringify(toProductEditFormValues(original));

  return (
    <div className="product-editor product-edit-layout grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      {unsavedDialog}
      <div className="min-w-0 xl:col-start-1 xl:row-start-1">{media}</div>

      <form
        id="product-information-form"
        className="contents"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
      >
        <div className="grid min-w-0 content-start gap-4 xl:col-start-1 xl:row-start-2">
          <section className={cardClass} aria-labelledby="edit-product-information-title">
            <div>
              <h2 className="m-0 text-base font-semibold text-neutral-900" id="edit-product-information-title">Product</h2>
              <p className="mb-0 mt-1 text-sm leading-5 text-neutral-600">Edit the details customers will see.</p>
            </div>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Product title <b className="text-red-700">*</b></span>
              <input className={inputClass} autoComplete="off" maxLength={200} placeholder="Product title" {...fieldProps("name")} />
              {fieldError(errors, "name")}
            </label>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>URL handle <b className="text-red-700">*</b></span>
              <input className={inputClass} autoComplete="off" maxLength={200} {...fieldProps("slug")} />
              {!errors.slug ? <span className="text-xs leading-5 text-neutral-500">This appears in the product page address.</span> : null}
              {fieldError(errors, "slug")}
            </label>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Short description</span>
              <textarea className={`${inputClass} h-auto min-h-24 resize-y`} maxLength={500} rows={3} {...fieldProps("shortDescription")} />
              <span className="text-xs leading-5 text-muted-foreground">{values.shortDescription.length}/500</span>
              {fieldError(errors, "shortDescription")}
            </label>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Description</span>
              <textarea className={`${inputClass} h-auto min-h-48 max-h-96 resize-y`} maxLength={10_000} rows={7} {...fieldProps("description")} />
              {fieldError(errors, "description")}
            </label>
          </section>

          <section className={cardClass} aria-labelledby="edit-product-seo-title">
            <div>
              <h2 className="m-0 text-base font-semibold text-neutral-900" id="edit-product-seo-title">Search engine listing</h2>
              <p className="mb-0 mt-1 text-sm leading-5 text-neutral-600">Optional details for search results.</p>
            </div>
            <label className={fieldClass}>
              <span className={fieldLabelClass}>SEO title</span>
              <input className={inputClass} maxLength={70} {...fieldProps("seoTitle")} />
              <span className="text-xs leading-5 text-muted-foreground">{values.seoTitle.length}/70</span>
              {fieldError(errors, "seoTitle")}
            </label>
            <label className={fieldClass}>
              <span className={fieldLabelClass}>SEO description</span>
              <textarea className={`${inputClass} h-auto min-h-20 resize-y`} maxLength={160} rows={3} {...fieldProps("seoDescription")} />
              <span className="text-xs leading-5 text-muted-foreground">{values.seoDescription.length}/160</span>
              {fieldError(errors, "seoDescription")}
            </label>
          </section>
        </div>

        <aside className="grid min-w-0 content-start gap-4 xl:col-start-2 xl:row-start-1 xl:row-span-2">
          <section className={`${cardClass} product-pricing-panel`} aria-labelledby="edit-product-pricing-title">
            <div>
              <h2 className="m-0 text-base font-semibold text-neutral-900" id="edit-product-pricing-title">Pricing</h2>
              <p className="mb-0 mt-1 text-sm leading-5 text-neutral-600">Set the base price and optional comparison price.</p>
            </div>
            <p className="m-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm leading-5 text-amber-900" role="note">
              Existing stored amounts have not been verified against the earlier PKR labels. Confirm their source currency before changing a price; unchanged values are preserved.
            </p>
            <div className="product-pricing-fields">
              <label className={fieldClass}>
                <span className={fieldLabelClass}>Base price (USD) <b className="text-red-700">*</b></span>
                <div className="flex min-h-9 items-center rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                  <span className="shrink-0 pl-3 text-xs font-medium tracking-wide text-neutral-500" aria-hidden="true">USD</span>
                  <input className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 text-sm text-neutral-900 outline-none disabled:text-neutral-500" type="number" inputMode="decimal" min="0" step="0.01" {...fieldProps("price")} />
                </div>
                {fieldError(errors, "price")}
              </label>
              <label className={fieldClass}>
                <span className={fieldLabelClass}>Compare-at price (USD)</span>
                <div className="flex min-h-9 items-center rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                  <span className="shrink-0 pl-3 text-xs font-medium tracking-wide text-neutral-500" aria-hidden="true">USD</span>
                  <input className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 text-sm text-neutral-900 outline-none disabled:text-neutral-500" type="number" inputMode="decimal" min="0" step="0.01" {...fieldProps("compareAtPrice")} />
                </div>
                <span className="text-xs leading-5 text-neutral-500">Must be higher than the base price.</span>
                {fieldError(errors, "compareAtPrice")}
              </label>
            </div>
          </section>

          <section className={cardClass} aria-labelledby="edit-product-status-title">
            <ProductStatusPicker
              value={values.status}
              options={editStatusOptions}
              disabled={saving}
              onChange={updateStatus}
            />
            {fieldError(errors, "status")}
          </section>

          <section className={cardClass} aria-labelledby="edit-product-organization-title">
            <label className={fieldClass}>
              <span className={fieldLabelClass}>Category</span>
              {lookups.categories.status === "loading" ? (
                <span className="py-2 text-sm text-neutral-500" role="status">Loading categories…</span>
              ) : lookups.categories.status === "error" ? (
                <span className="flex flex-wrap items-center justify-between gap-3 text-sm leading-5 text-red-800" role="alert">
                  <span>Categories could not be loaded. The current category is preserved.</span>
                  <button className="min-h-8 shrink-0 rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-700 hover:bg-neutral-50" type="button" onClick={retryLookups}>Retry</button>
                </span>
              ) : (
                <select className={inputClass} value={values.categoryId} disabled={saving} aria-invalid={Boolean(errors.categoryId)} aria-describedby={errors.categoryId ? "categoryId-error" : undefined} onChange={(event) => updateCategory(event.target.value)}>
                  <option value="">No category</option>
                  {currentCategoryFallback ? <option value={currentCategoryFallback.id}>{currentCategoryFallback.name}</option> : null}
                  {categoryOptions.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
                </select>
              )}
              {fieldError(errors, "categoryId")}
            </label>

            <div className="border-t border-neutral-200 pt-4">
              <CollectionPicker
                state={lookups.collections}
                options={collectionOptions}
                selected={values.collectionIds}
                disabled={saving}
                onToggle={toggleCollection}
                onRetry={retryLookups}
              />
              {fieldError(errors, "collectionIds")}
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-neutral-200 pt-4">
              <span className="grid gap-1">
                <span className="text-sm font-medium text-neutral-900">Featured product</span>
                <span className="text-xs leading-5 text-neutral-500">Give it a prominent place in the catalog.</span>
              </span>
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-neutral-900" checked={values.isFeatured} disabled={saving} onChange={(event) => {
                setValues((current) => ({ ...current, isFeatured: event.target.checked }));
                clearErrors(["isFeatured"]);
              }} />
            </label>
          </section>
        </aside>

        {hasUnsavedChanges ? (
          <footer className="product-save-bar">
            <p>Unsaved changes</p>
            <Button type="button" text="Discard" icon={ArrowLeftIcon} variant="secondary" disabled={saving} onClick={() => {
              setValues(toProductEditFormValues(original));
              setErrors({});
            }} />
            <StatefulButton type="submit" state={saving ? "loading" : saved ? "success" : "idle"}>Save changes</StatefulButton>
          </footer>
        ) : null}
      </form>
    </div>
  );
}
