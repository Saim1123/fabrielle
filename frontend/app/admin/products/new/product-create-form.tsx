"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/button";
import { useAdminHeaderAction } from "@/app/admin/admin-header-action";
import CollectionPicker from "@/app/admin/products/components/collection-picker";

import {
  createProductSubmitter,
  loadProductLookups,
  slugifyProductName,
  validateProductCreateForm,
  type ProductCreateFormErrors,
  type ProductCreateFormValues,
  type ProductLookupOption,
  type ProductLookupState,
  type ProductLookups,
} from "@/lib/admin-product-form.mts";

type LookupLoadingState = { status: "loading"; options: [] };
type LookupViewState = ProductLookupState | LookupLoadingState;
type ProductLookupsView = { categories: LookupViewState; collections: LookupViewState };
type TextField = Exclude<keyof ProductCreateFormValues, "status" | "isFeatured" | "collectionIds" | "name" | "slug">;

const initialValues: ProductCreateFormValues = {
  name: "",
  slug: "",
  shortDescription: "",
  description: "",
  price: "",
  compareAtPrice: "",
  status: "DRAFT",
  isFeatured: false,
  categoryId: "",
  collectionIds: [],
  seoTitle: "",
  seoDescription: "",
};

const loadingLookups: ProductLookupsView = {
  categories: { status: "loading", options: [] },
  collections: { status: "loading", options: [] },
};

function fieldError(errors: ProductCreateFormErrors, name: string) {
  const message = errors[name];
  return message ? <span className="text-sm leading-5 text-red-800" id={`${name}-error`}>{message}</span> : null;
}

function lookupErrorText(name: string): string {
  return `${name} could not be loaded. You can retry or continue without selecting one.`;
}

function LookupRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      className="min-h-8 shrink-0 rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
      type="button"
      onClick={onRetry}
    >
      Retry
    </button>
  );
}

const cardClass = "grid min-w-0 content-start gap-4 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5";
const fieldClass = "grid min-w-0 content-start gap-1.5 text-sm text-neutral-900";
const fieldLabelClass = "text-[13px] font-medium text-neutral-800";
const inputClass = "w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm leading-5 text-neutral-900 outline-none transition focus:border-neutral-500 focus:ring-2 focus:ring-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-500";

export default function ProductCreateForm() {
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState<ProductCreateFormErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [lookupRetry, setLookupRetry] = useState(0);
  const [lookupResult, setLookupResult] = useState<{ version: number; value: ProductLookups } | null>(null);
  const [submitter] = useState(() => createProductSubmitter());
  const setHeaderAction = useAdminHeaderAction();
  const lookups: ProductLookupsView = lookupResult?.version === lookupRetry
    ? lookupResult.value
    : loadingLookups;

  useEffect(() => {
    setHeaderAction({
      text: saving ? "Creating product…" : "Create product",
      icon: PlusIcon,
      form: "product-create-form",
      disabled: saving,
      title: "New product",
    });
    return () => setHeaderAction(null);
  }, [saving, setHeaderAction]);

  useEffect(() => {
    const controller = new AbortController();

    void loadProductLookups(fetch, controller.signal).then((result) => {
      if (!controller.signal.aborted) setLookupResult({ version: lookupRetry, value: result });
    });

    return () => controller.abort();
  }, [lookupRetry]);

  function clearErrors(names: string[]) {
    setFieldErrors((current) => {
      const next = { ...current };
      for (const name of names) delete next[name];
      return next;
    });
    setFormError("");
  }

  function updateTextField(name: TextField, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    clearErrors([name]);
  }

  function handleNameChange(name: string) {
    setValues((current) => ({
      ...current,
      name,
      slug: slugifyProductName(name),
    }));
    clearErrors(["name", "slug"]);
  }

  function toggleCollection(id: string) {
    setValues((current) => ({
      ...current,
      collectionIds: current.collectionIds.includes(id)
        ? current.collectionIds.filter((collectionId) => collectionId !== id)
        : [...current.collectionIds, id],
    }));
    clearErrors(["collectionIds"]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const validation = validateProductCreateForm(values);
    if (!validation.success) {
      setFieldErrors(validation.errors);
      setFormError("Please review the highlighted fields before saving.");
      return;
    }

    setFieldErrors({});
    const request = submitter.submit(validation.data);
    if (!request) return;

    setSaving(true);
    try {
      const result = await request;
      if (result.kind === "error") {
        setFormError(result.message);
        return;
      }

      router.replace("/admin/products");
    } finally {
      setSaving(false);
    }
  }

  function retryLookups() {
    setLookupRetry((retry) => retry + 1);
  }

  function setStatus(status: ProductCreateFormValues["status"]) {
    setValues((current) => ({ ...current, status }));
    clearErrors(["status"]);
  }

  function setCategory(categoryId: string) {
    setValues((current) => ({ ...current, categoryId }));
    clearErrors(["categoryId"]);
  }

  function setFeatured(isFeatured: boolean) {
    setValues((current) => ({ ...current, isFeatured }));
    clearErrors(["isFeatured"]);
  }

  function fieldProps(name: TextField) {
    return {
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        updateTextField(name, event.target.value),
      value: values[name],
      disabled: saving,
      "aria-invalid": Boolean(fieldErrors[name]),
      "aria-describedby": fieldErrors[name] ? `${name}-error` : undefined,
    };
  }

  const categories = lookups.categories;
  const collections = lookups.collections;

  return (
    <div className="mx-auto w-full max-w-6xl">
      {formError ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-800" role="alert">
          {formError}
        </p>
      ) : null}

      <form
        id="product-create-form"
        className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="grid min-w-0 content-start gap-4">
          <section className={cardClass} aria-labelledby="product-information-title">
            <div>
              <h2 className="m-0 text-base font-semibold text-neutral-900" id="product-information-title">Product</h2>
              <p className="mb-0 mt-1 text-sm leading-5 text-neutral-600">Add the details customers will see.</p>
            </div>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Product title <b className="text-red-700">*</b></span>
              <input
                className={inputClass}
                autoComplete="off"
                maxLength={200}
                name="name"
                placeholder="Add a product title"
                value={values.name}
                disabled={saving}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "name-error" : undefined}
                onChange={(event) => handleNameChange(event.target.value)}
              />
              {fieldError(fieldErrors, "name")}
            </label>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Short description</span>
              <textarea
                className={`${inputClass} min-h-24 resize-y`}
                maxLength={500}
                name="shortDescription"
                rows={3}
                {...fieldProps("shortDescription")}
              />
              {fieldError(fieldErrors, "shortDescription")}
            </label>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Description</span>
              <textarea
                className={`${inputClass} min-h-48 resize-y`}
                maxLength={10_000}
                name="description"
                rows={7}
                {...fieldProps("description")}
              />
              {fieldError(fieldErrors, "description")}
            </label>
          </section>

          <section className={cardClass} aria-labelledby="product-pricing-title">
            <div>
              <h2 className="m-0 text-base font-semibold text-neutral-900" id="product-pricing-title">Pricing</h2>
              <p className="mb-0 mt-1 text-sm leading-5 text-neutral-600">Set the current selling price and optional comparison price.</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={fieldClass}>
                <span className={fieldLabelClass}>Base price (USD) <b className="text-red-700">*</b></span>
                <div className="flex min-h-11 items-center rounded-lg border border-neutral-300 bg-white focus-within:border-neutral-500 focus-within:ring-2 focus-within:ring-neutral-200">
                  <span className="shrink-0 pl-3 text-xs font-medium tracking-wide text-neutral-500" aria-hidden="true">USD</span>
                  <input
                    className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 text-sm text-neutral-900 outline-none"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    name="price"
                    value={values.price}
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.price)}
                    aria-describedby={fieldErrors.price ? "price-error" : undefined}
                    onChange={(event) => updateTextField("price", event.target.value)}
                  />
                </div>
                {fieldError(fieldErrors, "price")}
              </label>
              <label className={fieldClass}>
                <span className={fieldLabelClass}>Compare-at price (USD)</span>
                <div className="flex min-h-11 items-center rounded-lg border border-neutral-300 bg-white focus-within:border-neutral-500 focus-within:ring-2 focus-within:ring-neutral-200">
                  <span className="shrink-0 pl-3 text-xs font-medium tracking-wide text-neutral-500" aria-hidden="true">USD</span>
                  <input
                    className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 text-sm text-neutral-900 outline-none"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    name="compareAtPrice"
                    value={values.compareAtPrice}
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.compareAtPrice)}
                    aria-describedby={fieldErrors.compareAtPrice ? "compareAtPrice-error" : undefined}
                    onChange={(event) => updateTextField("compareAtPrice", event.target.value)}
                  />
                </div>
                <span className="text-xs leading-5 text-neutral-500">Leave blank when no comparison price applies.</span>
                {fieldError(fieldErrors, "compareAtPrice")}
              </label>
            </div>
          </section>

          <section className={cardClass} aria-labelledby="product-seo-title">
            <div>
              <h2 className="m-0 text-base font-semibold text-neutral-900" id="product-seo-title">Search engine listing</h2>
              <p className="mb-0 mt-1 text-sm leading-5 text-neutral-600">Optional details for search results.</p>
            </div>
            <label className={fieldClass}>
              <span className={fieldLabelClass}>SEO title</span>
              <input maxLength={70} className={inputClass} {...fieldProps("seoTitle")} />
              <span className="text-xs leading-5 text-neutral-500">Up to 70 characters.</span>
              {fieldError(fieldErrors, "seoTitle")}
            </label>
            <label className={fieldClass}>
              <span className={fieldLabelClass}>SEO description</span>
              <textarea maxLength={160} rows={3} className={`${inputClass} min-h-20 resize-y`} {...fieldProps("seoDescription")} />
              <span className="text-xs leading-5 text-neutral-500">Up to 160 characters.</span>
              {fieldError(fieldErrors, "seoDescription")}
            </label>
          </section>
        </div>

        <aside className="grid min-w-0 content-start gap-4">
          <section className={cardClass} aria-labelledby="product-status-title">
            <h2 className="m-0 text-base font-semibold text-neutral-900" id="product-status-title">Status</h2>
            <label className={fieldClass}>
              <span className={fieldLabelClass}>Product status</span>
              <select
                className={inputClass}
                name="status"
                value={values.status}
                disabled={saving}
                aria-invalid={Boolean(fieldErrors.status)}
                aria-describedby={fieldErrors.status ? "status-error" : undefined}
                onChange={(event) => setStatus(event.target.value as ProductCreateFormValues["status"])}
              >
                <option value="DRAFT">Draft</option>
                <option value="ACTIVE">Active</option>
              </select>
              {fieldError(fieldErrors, "status")}
            </label>
          </section>

          <section className={cardClass} aria-labelledby="product-organization-title">
            <h2 className="m-0 text-base font-semibold text-neutral-900" id="product-organization-title">Product organization</h2>
            <label className={fieldClass}>
              <span className={fieldLabelClass}>Category</span>
              {categories.status === "loading" ? (
                <span className="py-2 text-sm text-neutral-500" role="status">Loading categories…</span>
              ) : categories.status === "error" ? (
                <span className="flex flex-wrap items-center justify-between gap-3 text-sm leading-5 text-red-800" role="alert">
                  <span>{lookupErrorText("Categories")}</span>
                  <LookupRetry onRetry={retryLookups} />
                </span>
              ) : categories.options.length === 0 ? (
                <span className="py-2 text-sm text-neutral-500">No categories are available yet.</span>
              ) : (
                <select
                  className={inputClass}
                  name="categoryId"
                  value={values.categoryId}
                  disabled={saving}
                  onChange={(event) => setCategory(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.categoryId)}
                  aria-describedby={fieldErrors.categoryId ? "categoryId-error" : undefined}
                >
                  <option value="">No category</option>
                  {categories.options.map((category: ProductLookupOption) => (
                    <option value={category.id} key={category.id}>{category.name}</option>
                  ))}
                </select>
              )}
              {fieldError(fieldErrors, "categoryId")}
            </label>

            <div className="border-t border-neutral-200 pt-4">
              <CollectionPicker
                state={collections}
                selected={values.collectionIds}
                disabled={saving}
                onToggle={toggleCollection}
                onRetry={retryLookups}
              />
              {fieldError(fieldErrors, "collectionIds")}
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-neutral-200 pt-4">
              <span className="grid gap-1">
                <span className="text-sm font-medium text-neutral-900">Featured product</span>
                <span className="text-xs leading-5 text-neutral-500">Give it a prominent place in the catalog.</span>
              </span>
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-neutral-900"
                checked={values.isFeatured}
                disabled={saving}
                onChange={(event) => setFeatured(event.target.checked)}
              />
            </label>
          </section>
        </aside>

        <footer className="col-span-full flex flex-col gap-3 border-t border-neutral-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0 text-sm leading-5 text-neutral-600">Variants and images can be added after the product is created.</p>
          <Button
            type="link"
            href="/admin/products"
            className="self-start sm:self-auto"
            text="Cancel"
            icon={XIcon}
            variant="secondary"
          />
        </footer>
      </form>
    </div>
  );
}
