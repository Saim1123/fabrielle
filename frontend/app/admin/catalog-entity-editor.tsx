"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, PlusIcon, SaveIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/button";
import { useAdminHeaderAction } from "@/app/admin/admin-header-action";
import {
  buildCategoryUpdatePayload,
  createAdminCategoryApi,
  slugifyCategoryName,
  toCategoryFormValues,
  validateCategoryForm,
  type AdminCategory,
  type CategoryFormErrors,
  type CategoryFormValues,
} from "@/lib/admin-category-ui.mts";
import {
  buildCollectionUpdatePayload,
  createAdminCollectionApi,
  slugifyCollectionName,
  toCollectionFormValues,
  validateCollectionForm,
  type AdminCollection,
} from "@/lib/admin-collection-ui.mts";
import type { CreateCategoryInput, UpdateCategoryInput } from "@/lib/schemas/category.mts";
import type { CreateCollectionInput, UpdateCollectionInput } from "@/lib/schemas/collection.mts";

type EntityKind = "categories" | "collections";
type CatalogRecord = AdminCategory | AdminCollection;
type Values = CategoryFormValues;

function isCatalogRecord(value: unknown): value is CatalogRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.name === "string" && typeof record.slug === "string" &&
    (typeof record.description === "string" || record.description === null) &&
    (typeof record.imageUrl === "string" || record.imageUrl === null) && typeof record.isActive === "boolean" &&
    typeof record.productCount === "number";
}

function emptyValues(kind: EntityKind): Values {
  return kind === "categories" ? toCategoryFormValues() : toCollectionFormValues();
}

function valuesFrom(kind: EntityKind, record: CatalogRecord): Values {
  return kind === "categories"
    ? toCategoryFormValues(record as AdminCategory)
    : toCollectionFormValues(record as AdminCollection);
}

export default function CatalogEntityEditor({ kind, id }: { kind: EntityKind; id?: string }) {
  const router = useRouter();
  const setHeaderAction = useAdminHeaderAction();
  const noun = kind === "categories" ? "category" : "collection";
  const plural = kind;
  const formId = `${noun}-route-form`;
  const [values, setValues] = useState<Values>(() => emptyValues(kind));
  const [record, setRecord] = useState<CatalogRecord | null>(null);
  const [errors, setErrors] = useState<CategoryFormErrors>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [categoryApi] = useState(() => createAdminCategoryApi());
  const [collectionApi] = useState(() => createAdminCollectionApi());

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/admin/${kind}/${encodeURIComponent(id)}`, { signal: controller.signal });
        let body: unknown = null;
        try { body = await response.json(); } catch { body = null; }
        const item = typeof body === "object" && body !== null
          ? (body as Record<string, unknown>)[kind === "categories" ? "category" : "collection"]
          : null;
        if (!response.ok || !isCatalogRecord(item) || item.id !== id) {
          setLoadError(response.status === 404 ? `${noun[0]?.toUpperCase()}${noun.slice(1)} not found.` : `Unable to load this ${noun}.`);
          return;
        }
        setRecord(item);
        setValues(valuesFrom(kind, item));
      } catch {
        if (!controller.signal.aborted) setLoadError(`Unable to reach the ${noun} service. Please try again.`);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [id, kind, noun]);

  useEffect(() => {
    setHeaderAction({
      text: saving ? (id ? `Saving ${noun}…` : `Creating ${noun}…`) : id ? `Save ${noun}` : `Create ${noun}`,
      icon: id ? SaveIcon : PlusIcon,
      form: formId,
      disabled: saving || loading || Boolean(loadError),
      title: `${id ? "Edit" : "New"} ${noun}`,
    });
    return () => setHeaderAction(null);
  }, [formId, id, loadError, loading, noun, saving, setHeaderAction]);

  function updateField(name: keyof Values, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function updateName(name: string) {
    setValues((current) => ({
      ...current,
      name,
      ...(!id ? { slug: kind === "categories" ? slugifyCategoryName(name) : slugifyCollectionName(name) } : {}),
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next.name;
      delete next.slug;
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading) return;
    const validation = kind === "categories"
      ? validateCategoryForm(values, id ? "update" : "create")
      : validateCollectionForm(values, id ? "update" : "create");
    if (!validation.success) {
      setErrors(validation.errors);
      toast.error(`Please review the highlighted ${noun} fields.`);
      return;
    }

    setSaving(true);
    try {
      if (kind === "categories") {
        if (id && !record) return;
        const payload = id ? buildCategoryUpdatePayload(record as AdminCategory, validation.data as UpdateCategoryInput) : null;
        if (id && !payload) { toast.info("There are no category changes to save."); router.replace(`/admin/${plural}`); return; }
        const result = id ? await categoryApi.update(id, payload as UpdateCategoryInput) : await categoryApi.create(validation.data as CreateCategoryInput);
        if (!result || result.kind === "error") { toast.error(result?.message ?? `Unable to save ${noun}.`); return; }
      } else {
        if (id && !record) return;
        const payload = id ? buildCollectionUpdatePayload(record as AdminCollection, validation.data as UpdateCollectionInput) : null;
        if (id && !payload) { toast.info("There are no collection changes to save."); router.replace(`/admin/${plural}`); return; }
        const result = id ? await collectionApi.update(id, payload as UpdateCollectionInput) : await collectionApi.create(validation.data as CreateCollectionInput);
        if (!result || result.kind === "error") { toast.error(result?.message ?? `Unable to save ${noun}.`); return; }
      }
      toast.success(`${noun[0]?.toUpperCase()}${noun.slice(1)} ${id ? "updated" : "created"}.`);
      router.replace(`/admin/${plural}`);
    } finally {
      setSaving(false);
    }
  }

  const baseClass = kind === "categories" ? "admin-category" : "admin-collection";

  return (
    <div className={`${baseClass}-manager`}>
      <div className={`${baseClass}-manager__heading`}>
        <div>
          <h1 className="admin-page-title">{id ? `Edit ${noun}` : `New ${noun}`}</h1>
          <p className="admin-page-intro">{id ? `Update the ${noun} details.` : `Add a ${noun} to the catalog.`}</p>
        </div>
        <Button type="link" href={`/admin/${plural}`} text={`Back to ${plural}`} icon={ArrowLeftIcon} variant="secondary" />
      </div>

      {loading ? (
        <div className={`${baseClass}-state`} role="status">Loading {noun}…</div>
      ) : loadError ? (
        <div className={`${baseClass}-state`} role="alert"><h3>{loadError}</h3><Button type="link" href={`/admin/${plural}`} text={`Back to ${plural}`} icon={ArrowLeftIcon} variant="secondary" /></div>
      ) : (
        <section className={`${baseClass}-form-panel`} aria-labelledby={`${noun}-form-title`}>
          <div className={`${baseClass}-form-panel__heading`}><h2 id={`${noun}-form-title`}>{id ? `${noun[0]?.toUpperCase()}${noun.slice(1)} details` : `New ${noun}`}</h2></div>
          <form id={formId} className={`${baseClass}-form`} noValidate onSubmit={(event) => void handleSubmit(event)}>
            <div className={`${baseClass}-form__fields`}>
              <label className={`${baseClass}-form__field`}>
                <span>Name <b aria-hidden="true">*</b></span>
                <input value={values.name} maxLength={200} disabled={saving} aria-invalid={Boolean(errors.name)} onChange={(event) => updateName(event.target.value)} />
                {errors.name ? <span className={`${baseClass}-form__error`}>{errors.name}</span> : null}
              </label>
              {id ? <label className={`${baseClass}-form__field`}>
                <span>URL handle <b aria-hidden="true">*</b></span>
                <input value={values.slug} maxLength={200} disabled={saving} aria-invalid={Boolean(errors.slug)} onChange={(event) => updateField("slug", event.target.value)} />
                {!errors.slug ? <span className={`${baseClass}-form__hint`}>This appears in the {noun} page address.</span> : null}
                {errors.slug ? <span className={`${baseClass}-form__error`}>{errors.slug}</span> : null}
              </label> : null}
              <label className={`${baseClass}-form__field ${baseClass}-form__field--wide`}>
                <span>Description</span>
                <textarea value={values.description} maxLength={10_000} rows={3} disabled={saving} aria-invalid={Boolean(errors.description)} onChange={(event) => updateField("description", event.target.value)} />
                {errors.description ? <span className={`${baseClass}-form__error`}>{errors.description}</span> : null}
              </label>
              <label className={`${baseClass}-form__field ${baseClass}-form__field--wide`}>
                <span>Image URL <small>Optional</small></span>
                <input type="url" value={values.imageUrl} placeholder="https://…" disabled={saving} aria-invalid={Boolean(errors.imageUrl)} onChange={(event) => updateField("imageUrl", event.target.value)} />
                {errors.imageUrl ? <span className={`${baseClass}-form__error`}>{errors.imageUrl}</span> : null}
              </label>
            </div>
            <div className={`${baseClass}-form__footer`}>
              <label className={`${baseClass}-form__active`}>
                <input type="checkbox" checked={values.isActive} disabled={saving} onChange={(event) => updateField("isActive", event.target.checked)} />
                <span>{`${noun[0]?.toUpperCase()}${noun.slice(1)} is active`}</span>
              </label>
              <Button type="link" href={`/admin/${plural}`} text="Cancel" icon={ArrowLeftIcon} variant="secondary" />
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
