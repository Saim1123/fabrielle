"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SaveIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/button";

import {
  buildCategoryUpdatePayload,
  createAdminCategoryApi,
  getCategoryListViewState,
  loadAdminCategories,
  slugifyCategoryName,
  toCategoryFormValues,
  validateCategoryForm,
  type AdminCategory,
  type AdminCategoryListQuery,
  type CategoryFormErrors,
  type CategoryFormValues,
  type CategoryListResult,
} from "@/lib/admin-category-ui.mts";
import type { CreateCategoryInput, UpdateCategoryInput } from "@/lib/schemas/category.mts";

type PendingAction = "create" | "update" | "delete" | null;
type CategoryField = Exclude<keyof CategoryFormValues, "isActive">;

const initialQuery: AdminCategoryListQuery = {
  page: 1,
  limit: 20,
  search: "",
  status: "ALL",
};

function CategoryImage({ category }: { category: AdminCategory }) {
  const [failed, setFailed] = useState(false);
  const source = category.imageUrl;
  let validSource = false;
  if (source) {
    try {
      const parsed = new URL(source);
      validSource = parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      validSource = false;
    }
  }

  return (
    <div className="admin-category-image" role="img" aria-label={validSource && !failed ? category.name + " category image" : category.name + " image placeholder"}>
      {source && validSource && !failed ? (
        <Image
          src={source}
          alt={category.name}
          fill
          sizes="(max-width: 760px) 58px, 52px"
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{category.name.trim().charAt(0).toUpperCase() || "F"}</span>
      )}
    </div>
  );
}

function CategoryFormFieldError({ errors, name }: { errors: CategoryFormErrors; name: string }) {
  const message = errors[name];
  return message ? <span className="admin-category-form__error" id={name + "-error"}>{message}</span> : null;
}

export default function CategoryManager() {
  const [query, setQuery] = useState(initialQuery);
  const [searchInput, setSearchInput] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [settled, setSettled] = useState<{ key: string; result: CategoryListResult } | null>(null);
  const [values, setValues] = useState<CategoryFormValues>(() => toCategoryFormValues());
  const [errors, setErrors] = useState<CategoryFormErrors>({});
  const [editCategory, setEditCategory] = useState<AdminCategory | null>(null);
  const [slugEdited, setSlugEdited] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [categoryApi] = useState(() => createAdminCategoryApi());

  const requestKey = JSON.stringify(query) + ":" + refreshVersion;
  const loading = settled?.key !== requestKey;
  const result = settled?.key === requestKey ? settled.result : null;
  const data = result?.kind === "loaded" ? result.data : null;
  const loadError = result?.kind === "error" ? result.message : null;
  const viewState = getCategoryListViewState({
    loading,
    error: loadError,
    total: data?.pagination.total ?? 0,
    search: query.search,
    status: query.status,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) => ({ ...current, page: 1, search: searchInput.trim() }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    void loadAdminCategories(query, fetch, controller.signal).then((listResult) => {
      if (controller.signal.aborted) return;
      if (listResult.kind === "loaded" && query.page > Math.max(1, listResult.data.pagination.totalPages)) {
        setQuery((current) => ({ ...current, page: Math.max(1, listResult.data.pagination.totalPages) }));
        return;
      }
      setSettled({ key: requestKey, result: listResult });
    });
    return () => controller.abort();
  }, [query, requestKey]);

  function updateField(name: CategoryField, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
    setNotice(null);
  }

  function handleNameChange(name: string) {
    setValues((current) => ({
      ...current,
      name,
      ...(!editCategory && !slugEdited ? { slug: slugifyCategoryName(name) } : {}),
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next.name;
      if (!slugEdited) delete next.slug;
      return next;
    });
    setNotice(null);
  }

  function startCreate() {
    setEditCategory(null);
    setValues(toCategoryFormValues());
    setErrors({});
    setSlugEdited(false);
    setNotice(null);
  }

  function startEdit(category: AdminCategory) {
    setEditCategory(category);
    setValues(toCategoryFormValues(category));
    setErrors({});
    setSlugEdited(true);
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingAction) return;
    setNotice(null);
    const mode = editCategory ? "update" : "create";
    const validation = validateCategoryForm(values, mode);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    if (editCategory) {
      const payload = buildCategoryUpdatePayload(editCategory, validation.data as UpdateCategoryInput);
      if (!payload) {
        setErrors({});
        setNotice({ kind: "success", text: "There are no category changes to save." });
        return;
      }
      const request = categoryApi.update(editCategory.id, payload);
      if (!request) return;
      setPendingAction("update");
      setBusyCategoryId(editCategory.id);
      try {
        const response = await request;
        if (response.kind === "error") {
          setNotice({ kind: "error", text: response.message });
          return;
        }
        if (response.kind !== "success") return;
        setEditCategory(null);
        setValues(toCategoryFormValues());
        setSlugEdited(false);
        setErrors({});
        setNotice({ kind: "success", text: "Category updated." });
        setRefreshVersion((version) => version + 1);
      } finally {
        setPendingAction(null);
        setBusyCategoryId(null);
      }
      return;
    }

    const request = categoryApi.create(validation.data as CreateCategoryInput);
    if (!request) return;
    setPendingAction("create");
    try {
      const response = await request;
      if (response.kind === "error") {
        setNotice({ kind: "error", text: response.message });
        return;
      }
      if (response.kind !== "success") return;
      setValues(toCategoryFormValues());
      setSlugEdited(false);
      setErrors({});
      setNotice({ kind: "success", text: "Category created." });
      setQuery((current) => ({ ...current, page: 1 }));
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete(category: AdminCategory) {
    if (pendingAction) return;
    const assignmentMessage = category.productCount > 0
      ? " This category is assigned to " + category.productCount + " product" + (category.productCount === 1 ? "" : "s") + "; deletion will be blocked until those references are removed."
      : "";
    const request = categoryApi.delete(
      category.id,
      () => window.confirm("Delete “" + category.name + "”? This cannot be undone." + assignmentMessage),
    );
    if (!request || ("kind" in request && request.kind === "cancelled")) return;
    setNotice(null);
    setPendingAction("delete");
    setBusyCategoryId(category.id);
    try {
      const response = await request;
      if (response.kind === "error") {
        setNotice({ kind: "error", text: response.message });
        return;
      }
      if (response.kind !== "deleted") return;
      if (editCategory?.id === category.id) startCreate();
      setNotice({ kind: "success", text: "Category deleted." });
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingAction(null);
      setBusyCategoryId(null);
    }
  }

  function changeStatus(status: AdminCategoryListQuery["status"]) {
    setQuery((current) => ({ ...current, page: 1, status }));
  }

  function retryList() {
    setRefreshVersion((version) => version + 1);
  }

  const saving = pendingAction !== null;

  return (
    <div className="admin-category-manager">
      <div className="admin-category-manager__topline">
        <p className="admin-page-kicker">Catalog · Organization</p>
        <span>Category management</span>
      </div>
      <header className="admin-category-manager__heading">
        <div>
          <h1 className="admin-page-title">Categories</h1>
          <p className="admin-page-intro">Shape a clear path through the Fabrielle collection.</p>
        </div>
        <Button type="link" href="/admin" text="Return to overview" icon={ArrowLeftIcon} variant="secondary" />
      </header>

      {notice ? (
        <p className={notice.kind === "error" ? "admin-category-notice admin-category-notice--error" : "admin-category-notice admin-category-notice--success"} role={notice.kind === "error" ? "alert" : "status"}>
          {notice.text}
        </p>
      ) : null}

      <section className="admin-category-form-panel" aria-labelledby="category-form-title">
        <div className="admin-category-form-panel__heading">
          <div>
            <p className="admin-page-kicker">{editCategory ? "Category details" : "New category"}</p>
            <h2 id="category-form-title">{editCategory ? "Edit “" + editCategory.name + "”" : "Add a category"}</h2>
          </div>
          {editCategory ? (
            <Button
              type="button"
              disabled={saving}
              onClick={startCreate}
              text="Cancel editing"
              icon={XIcon}
              variant="secondary"
            />
          ) : null}
        </div>
        <form className="admin-category-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
          <div className="admin-category-form__fields">
            <label className="admin-category-form__field">
              <span>Name <b aria-hidden="true">*</b></span>
              <input
                value={values.name}
                maxLength={200}
                disabled={saving}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "name-error" : undefined}
                onChange={(event) => handleNameChange(event.target.value)}
              />
              <CategoryFormFieldError errors={errors} name="name" />
            </label>
            <label className="admin-category-form__field">
              <span>Slug <b aria-hidden="true">*</b></span>
              <input
                value={values.slug}
                maxLength={200}
                disabled={saving}
                aria-invalid={Boolean(errors.slug)}
                aria-describedby={errors.slug ? "slug-error" : "category-slug-hint"}
                onChange={(event) => {
                  setSlugEdited(true);
                  updateField("slug", event.target.value);
                }}
              />
              {!errors.slug ? <span className="admin-category-form__hint" id="category-slug-hint">Lowercase words separated by single hyphens.</span> : null}
              <CategoryFormFieldError errors={errors} name="slug" />
            </label>
            <label className="admin-category-form__field admin-category-form__field--wide">
              <span>Description</span>
              <textarea
                value={values.description}
                maxLength={10_000}
                rows={3}
                disabled={saving}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? "description-error" : undefined}
                onChange={(event) => updateField("description", event.target.value)}
              />
              <CategoryFormFieldError errors={errors} name="description" />
            </label>
            <label className="admin-category-form__field admin-category-form__field--wide">
              <span>Image URL <small>Optional</small></span>
              <input
                type="url"
                value={values.imageUrl}
                placeholder="https://…"
                disabled={saving}
                aria-invalid={Boolean(errors.imageUrl)}
                aria-describedby={errors.imageUrl ? "imageUrl-error" : undefined}
                onChange={(event) => updateField("imageUrl", event.target.value)}
              />
              <CategoryFormFieldError errors={errors} name="imageUrl" />
            </label>
          </div>
          <div className="admin-category-form__footer">
            <label className="admin-category-form__active">
              <input
                type="checkbox"
                checked={values.isActive}
                disabled={saving}
                onChange={(event) => {
                  setValues((current) => ({ ...current, isActive: event.target.checked }));
                  setNotice(null);
                }}
              />
              <span>Category is active</span>
            </label>
            <div className="admin-category-form__actions">
              <Button
                type="submit"
                className="admin-category-save-button"
                disabled={saving}
                text={pendingAction === "create" ? "Creating…" : pendingAction === "update" ? "Saving…" : editCategory ? "Save category" : "Create category"}
                icon={editCategory ? SaveIcon : PlusIcon}
              />
            </div>
          </div>
        </form>
      </section>

      <section className="admin-category-list" aria-labelledby="category-list-title">
        <div className="admin-category-list__heading">
          <div>
            <p className="admin-page-kicker">Browse</p>
            <h2 id="category-list-title">Category directory</h2>
          </div>
          <span>{data?.pagination.total ?? 0} {data?.pagination.total === 1 ? "category" : "categories"}</span>
        </div>
        <div className="admin-category-controls">
          <label className="admin-category-search">
            <span className="admin-sr-only">Search categories by name or slug</span>
            <input
              type="search"
              value={searchInput}
              placeholder="Search categories…"
              onChange={(event) => {
                setSearchInput(event.target.value);
              }}
            />
          </label>
          <label className="admin-category-filter">
            <span>Status</span>
            <select value={query.status} onChange={(event) => changeStatus(event.target.value as AdminCategoryListQuery["status"])}>
              <option value="ALL">All categories</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
        </div>

        {viewState === "loading" ? (
          <div className="admin-category-state" role="status">Loading categories…</div>
        ) : viewState === "error" ? (
          <div className="admin-category-state" role="alert">
            <h3>Categories could not be loaded</h3>
            <p>{loadError}</p>
            <Button type="button" onClick={retryList} text="Try again" icon={RefreshCwIcon} variant="secondary" />
          </div>
        ) : viewState === "empty" ? (
          <div className="admin-category-state">
            <h3>No categories yet</h3>
            <p>Add the first category above to organize the catalog.</p>
          </div>
        ) : viewState === "no-results" ? (
          <div className="admin-category-state">
            <h3>No matching categories</h3>
            <p>Try another search or choose a different status.</p>
          </div>
        ) : (
          <div className="admin-category-table-wrap">
            <table className="admin-category-table">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Description</th>
                  <th scope="col">Products</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="admin-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data?.categories.map((category) => {
                  const rowBusy = busyCategoryId === category.id;
                  return (
                    <tr key={category.id}>
                      <td className="admin-category-table__identity" data-label="Category">
                        <CategoryImage key={category.id + ":" + (category.imageUrl ?? "")} category={category} />
                        <span>
                          <strong>{category.name}</strong>
                          <small>/{category.slug}</small>
                        </span>
                      </td>
                      <td className="admin-category-table__description" data-label="Description">{category.description || "—"}</td>
                      <td data-label="Products">{category.productCount}</td>
                      <td data-label="Status"><span className={"admin-category-status " + (category.isActive ? "admin-category-status--active" : "admin-category-status--inactive")}>{category.isActive ? "Active" : "Inactive"}</span></td>
                      <td className="admin-category-table__actions" data-label="Actions">
                        <Button type="button" disabled={saving} onClick={() => startEdit(category)} text="Edit" icon={PencilIcon} variant="secondary" />
                        <Button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete(category)}
                          text={rowBusy && pendingAction === "delete" ? "Deleting…" : "Delete"}
                          icon={Trash2Icon}
                          variant="danger"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && data.pagination.totalPages > 0 ? (
          <nav className="admin-category-pagination" aria-label="Category pages">
            <span>Page {data.pagination.page} of {data.pagination.totalPages}</span>
            <div>
              <Button type="button" disabled={!data.pagination.hasPreviousPage || loading} onClick={() => setQuery((current) => ({ ...current, page: Math.max(1, current.page - 1) }))} text="Previous" icon={ChevronLeftIcon} variant="secondary" />
              <Button type="button" disabled={!data.pagination.hasNextPage || loading} onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))} text="Next" icon={ChevronRightIcon} variant="secondary" />
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
