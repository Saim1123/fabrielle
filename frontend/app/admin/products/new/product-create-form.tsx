"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/button";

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
type TextField = Exclude<keyof ProductCreateFormValues, "status" | "isFeatured" | "collectionIds">;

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
  return message ? <span className="admin-product-form__error" id={`${name}-error`}>{message}</span> : null;
}

function lookupErrorText(name: string): string {
  return `${name} could not be loaded. You can retry or continue without selecting one.`;
}

function LookupRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <button className="admin-product-form__retry" type="button" onClick={onRetry}>
      Retry
    </button>
  );
}

function CollectionOptions({
  state,
  selected,
  onToggle,
  onRetry,
}: {
  state: LookupViewState;
  selected: string[];
  onToggle: (id: string) => void;
  onRetry: () => void;
}) {
  if (state.status === "loading") {
    return <p className="admin-product-form__lookup-note" role="status">Loading collections…</p>;
  }
  if (state.status === "error") {
    return (
      <div className="admin-product-form__lookup-error" role="alert">
        <span>{lookupErrorText("Collections")}</span>
        <LookupRetry onRetry={onRetry} />
      </div>
    );
  }
  if (state.options.length === 0) {
    return <p className="admin-product-form__lookup-note">No collections are available yet. You can still create this product.</p>;
  }

  return (
    <div className="admin-product-form__collection-list">
      {state.options.map((collection) => (
        <label className="admin-product-form__collection-option" key={collection.id}>
          <input
            type="checkbox"
            checked={selected.includes(collection.id)}
            onChange={() => onToggle(collection.id)}
          />
          <span>{collection.name}</span>
        </label>
      ))}
    </div>
  );
}

export default function ProductCreateForm() {
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [slugEdited, setSlugEdited] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ProductCreateFormErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [lookupRetry, setLookupRetry] = useState(0);
  const [lookupResult, setLookupResult] = useState<{ version: number; value: ProductLookups } | null>(null);
  const [submitter] = useState(() => createProductSubmitter());
  const lookups: ProductLookupsView = lookupResult?.version === lookupRetry
    ? lookupResult.value
    : loadingLookups;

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
      ...(slugEdited ? {} : { slug: slugifyProductName(name) }),
    }));
    clearErrors(["name", "slug"]);
  }

  function handleSlugChange(slug: string) {
    setSlugEdited(true);
    updateTextField("slug", slug);
  }

  function regenerateSlug() {
    setSlugEdited(false);
    setValues((current) => ({ ...current, slug: slugifyProductName(current.name) }));
    clearErrors(["slug"]);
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

  function setFeatured(isFeatured: boolean) {
    setValues((current) => ({ ...current, isFeatured }));
    clearErrors(["isFeatured"]);
  }

  function setCategory(categoryId: string) {
    setValues((current) => ({ ...current, categoryId }));
    clearErrors(["categoryId"]);
  }

  function fieldProps(name: TextField) {
    return {
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        updateTextField(name, event.target.value),
      value: values[name],
      "aria-invalid": Boolean(fieldErrors[name]),
      "aria-describedby": fieldErrors[name] ? `${name}-error` : undefined,
    };
  }

  const categories = lookups.categories;
  const collections = lookups.collections;

  return (
    <div className="admin-product-create">
      <div className="admin-product-create__topline">
        <Link href="/admin/products" className="admin-product-create__back">← Products</Link>
        <p className="admin-page-kicker">Catalog · New product</p>
      </div>
      <header className="admin-product-create__heading">
        <h2 className="admin-page-title">Add a product</h2>
        <p className="admin-page-intro">Give each piece a clear place in the Fabrielle collection.</p>
      </header>

      {formError ? <p className="admin-product-create__alert" role="alert">{formError}</p> : null}

      <form className="admin-product-form" noValidate onSubmit={handleSubmit}>
        <section className="admin-product-form__section admin-product-form__information" aria-labelledby="product-information-title">
          <div className="admin-product-form__section-heading">
            <span>01</span>
            <div>
              <h3 id="product-information-title">Product information</h3>
              <p>Set the name and details customers will see.</p>
            </div>
          </div>

          <div className="admin-product-form__fields">
            <label className="admin-product-form__field">
              <span>Product name <b aria-hidden="true">*</b></span>
              <input
                autoComplete="off"
                maxLength={200}
                name="name"
                value={values.name}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "name-error" : undefined}
                onChange={(event) => handleNameChange(event.target.value)}
              />
              {fieldError(fieldErrors, "name")}
            </label>

            <label className="admin-product-form__field">
              <span>Slug <b aria-hidden="true">*</b></span>
              <div className="admin-product-form__slug-control">
                <input
                  autoComplete="off"
                  maxLength={200}
                  name="slug"
                  value={values.slug}
                  aria-invalid={Boolean(fieldErrors.slug)}
                  aria-describedby={fieldErrors.slug ? "slug-error" : "slug-hint"}
                  onChange={(event) => handleSlugChange(event.target.value)}
                />
                <button type="button" onClick={regenerateSlug}>Generate</button>
              </div>
              {!fieldErrors.slug ? <span className="admin-product-form__hint" id="slug-hint">Lowercase letters and hyphens, for example: embroidered-lawn-suit</span> : null}
              {fieldError(fieldErrors, "slug")}
            </label>

            <label className="admin-product-form__field admin-product-form__field--wide">
              <span>Short description</span>
              <textarea
                maxLength={500}
                name="shortDescription"
                rows={3}
                {...fieldProps("shortDescription")}
              />
              <span className="admin-product-form__hint">A concise introduction for catalog and product previews.</span>
              {fieldError(fieldErrors, "shortDescription")}
            </label>

            <label className="admin-product-form__field admin-product-form__field--wide">
              <span>Full description</span>
              <textarea
                maxLength={10_000}
                name="description"
                rows={6}
                {...fieldProps("description")}
              />
              {fieldError(fieldErrors, "description")}
            </label>

            <label className="admin-product-form__field">
              <span>Category</span>
              {categories.status === "loading" ? (
                <span className="admin-product-form__lookup-note" role="status">Loading categories…</span>
              ) : categories.status === "error" ? (
                <span className="admin-product-form__lookup-error" role="alert">
                  <span>{lookupErrorText("Categories")}</span>
                  <LookupRetry onRetry={retryLookups} />
                </span>
              ) : categories.options.length === 0 ? (
                <span className="admin-product-form__lookup-note">No categories are available yet. You can still create this product.</span>
              ) : (
                <select
                  value={values.categoryId}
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

            <fieldset className="admin-product-form__field admin-product-form__field--wide admin-product-form__collections">
              <legend>Collections</legend>
              <p className="admin-product-form__hint">Choose any seasonal or editorial collections for this piece.</p>
              <CollectionOptions
                state={collections}
                selected={values.collectionIds}
                onToggle={toggleCollection}
                onRetry={retryLookups}
              />
              {fieldError(fieldErrors, "collectionIds")}
            </fieldset>
          </div>
        </section>

        <section className="admin-product-form__section" aria-labelledby="product-pricing-title">
          <div className="admin-product-form__section-heading">
            <span>02</span>
            <div>
              <h3 id="product-pricing-title">Pricing</h3>
              <p>Enter the current selling price and optional comparison price.</p>
            </div>
          </div>
          <div className="admin-product-form__fields admin-product-form__fields--two">
            <label className="admin-product-form__field">
              <span>Base price (USD) <b aria-hidden="true">*</b></span>
              <div className="admin-product-form__price-input">
                <span aria-hidden="true">USD</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  name="price"
                  value={values.price}
                  aria-invalid={Boolean(fieldErrors.price)}
                  aria-describedby={fieldErrors.price ? "price-error" : undefined}
                  onChange={(event) => updateTextField("price", event.target.value)}
                />
              </div>
              {fieldError(fieldErrors, "price")}
            </label>
            <label className="admin-product-form__field">
              <span>Compare-at price (USD)</span>
              <div className="admin-product-form__price-input">
                <span aria-hidden="true">USD</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  name="compareAtPrice"
                  value={values.compareAtPrice}
                  aria-invalid={Boolean(fieldErrors.compareAtPrice)}
                  aria-describedby={fieldErrors.compareAtPrice ? "compareAtPrice-error" : undefined}
                  onChange={(event) => updateTextField("compareAtPrice", event.target.value)}
                />
              </div>
              <span className="admin-product-form__hint">Leave blank when no comparison price applies.</span>
              {fieldError(fieldErrors, "compareAtPrice")}
            </label>
          </div>
        </section>

        <section className="admin-product-form__section" aria-labelledby="product-settings-title">
          <div className="admin-product-form__section-heading">
            <span>03</span>
            <div>
              <h3 id="product-settings-title">Product settings</h3>
              <p>Choose how the product is prepared for the storefront.</p>
            </div>
          </div>

          <fieldset className="admin-product-form__field admin-product-form__status">
            <legend>Status</legend>
            <div className="admin-product-form__status-options">
              {(["DRAFT", "ACTIVE"] as const).map((status) => (
                <label key={status}>
                  <input
                    type="radio"
                    name="status"
                    value={status}
                    checked={values.status === status}
                    onChange={() => setStatus(status)}
                  />
                  <span>{status === "DRAFT" ? "Draft" : "Active"}</span>
                </label>
              ))}
            </div>
            {fieldError(fieldErrors, "status")}
          </fieldset>

          <label className="admin-product-form__featured">
            <span>
              <strong>Feature this product</strong>
              <small>Give it a prominent place in the catalog.</small>
            </span>
            <input
              type="checkbox"
              checked={values.isFeatured}
              onChange={(event) => setFeatured(event.target.checked)}
            />
          </label>

          <div className="admin-product-form__fields admin-product-form__fields--two admin-product-form__seo">
            <label className="admin-product-form__field">
              <span>SEO title</span>
              <input maxLength={70} name="seoTitle" {...fieldProps("seoTitle")} />
              <span className="admin-product-form__hint">Up to 70 characters.</span>
              {fieldError(fieldErrors, "seoTitle")}
            </label>
            <label className="admin-product-form__field">
              <span>SEO description</span>
              <textarea maxLength={160} name="seoDescription" rows={3} {...fieldProps("seoDescription")} />
              <span className="admin-product-form__hint">Up to 160 characters.</span>
              {fieldError(fieldErrors, "seoDescription")}
            </label>
          </div>
        </section>

        <div className="admin-product-form__actions">
          <p>Variants and images can be added after the product is created.</p>
          <div>
            <Button
              type="link"
              href="/admin/products"
              className="admin-product-form__cancel-link"
              text="Cancel"
              icon={XIcon}
              variant="secondary"
            />
            <Button
              type="submit"
              className="admin-product-form__submit"
              disabled={saving}
              text={saving ? "Creating product…" : "Create product"}
              icon={PlusIcon}
            />
          </div>
        </div>
      </form>
    </div>
  );
}
