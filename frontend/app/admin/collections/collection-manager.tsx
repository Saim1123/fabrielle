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
import { useAdminHeaderAction } from "@/app/admin/admin-header-action";

import {
  buildCollectionUpdatePayload,
  createAdminCollectionApi,
  getCollectionListViewState,
  loadAdminCollections,
  slugifyCollectionName,
  toCollectionFormValues,
  validateCollectionForm,
  type AdminCollection,
  type AdminCollectionListQuery,
  type CollectionFormErrors,
  type CollectionFormValues,
  type CollectionListResult,
} from "@/lib/admin-collection-ui.mts";
import type { CreateCollectionInput, UpdateCollectionInput } from "@/lib/schemas/collection.mts";

type PendingAction = "create" | "update" | "delete" | null;
type CollectionField = Exclude<keyof CollectionFormValues, "isActive" | "name">;

const initialQuery: AdminCollectionListQuery = {
  page: 1,
  limit: 20,
  search: "",
  status: "ALL",
};

function CollectionImage({ collection }: { collection: AdminCollection }) {
  const [failed, setFailed] = useState(false);
  const source = collection.imageUrl;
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
    <div className="admin-collection-image" role="img" aria-label={validSource && !failed ? collection.name + " collection image" : collection.name + " image placeholder"}>
      {source && validSource && !failed ? (
        <Image
          src={source}
          alt={collection.name}
          fill
          sizes="(max-width: 760px) 58px, 52px"
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{collection.name.trim().charAt(0).toUpperCase() || "F"}</span>
      )}
    </div>
  );
}

function CollectionFormFieldError({ errors, name }: { errors: CollectionFormErrors; name: string }) {
  const message = errors[name];
  return message ? <span className="admin-collection-form__error" id={"collection-" + name + "-error"}>{message}</span> : null;
}

export default function CollectionManager() {
  const [query, setQuery] = useState(initialQuery);
  const [searchInput, setSearchInput] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [settled, setSettled] = useState<{ key: string; result: CollectionListResult } | null>(null);
  const [values, setValues] = useState<CollectionFormValues>(() => toCollectionFormValues());
  const [errors, setErrors] = useState<CollectionFormErrors>({});
  const [editCollection, setEditCollection] = useState<AdminCollection | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [busyCollectionId, setBusyCollectionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [collectionApi] = useState(() => createAdminCollectionApi());
  const setHeaderAction = useAdminHeaderAction();

  const requestKey = JSON.stringify(query) + ":" + refreshVersion;
  const loading = settled?.key !== requestKey;
  const result = settled?.key === requestKey ? settled.result : null;
  const data = result?.kind === "loaded" ? result.data : null;
  const loadError = result?.kind === "error" ? result.message : null;
  const viewState = getCollectionListViewState({
    loading,
    error: loadError,
    total: data?.pagination.total ?? 0,
    search: query.search,
    status: query.status,
  });

  useEffect(() => {
    setHeaderAction({
      text: pendingAction === "create" ? "Creating…" : pendingAction === "update" ? "Saving…" : editCollection ? "Save collection" : "Create collection",
      icon: editCollection ? SaveIcon : PlusIcon,
      form: "collection-form",
      disabled: pendingAction !== null,
    });
    return () => setHeaderAction(null);
  }, [editCollection, pendingAction, setHeaderAction]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) => ({ ...current, page: 1, search: searchInput.trim() }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    void loadAdminCollections(query, fetch, controller.signal).then((listResult) => {
      if (controller.signal.aborted) return;
      if (listResult.kind === "loaded" && query.page > Math.max(1, listResult.data.pagination.totalPages)) {
        setQuery((current) => ({ ...current, page: Math.max(1, listResult.data.pagination.totalPages) }));
        return;
      }
      setSettled({ key: requestKey, result: listResult });
    });
    return () => controller.abort();
  }, [query, requestKey]);

  function updateField(name: CollectionField, value: string) {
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
      ...(!editCollection ? { slug: slugifyCollectionName(name) } : {}),
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next.name;
      delete next.slug;
      return next;
    });
    setNotice(null);
  }

  function startCreate() {
    setEditCollection(null);
    setValues(toCollectionFormValues());
    setErrors({});
    setNotice(null);
  }

  function startEdit(collection: AdminCollection) {
    setEditCollection(collection);
    setValues(toCollectionFormValues(collection));
    setErrors({});
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingAction) return;
    setNotice(null);
    const mode = editCollection ? "update" : "create";
    const validation = validateCollectionForm(values, mode);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    if (editCollection) {
      const payload = buildCollectionUpdatePayload(editCollection, validation.data as UpdateCollectionInput);
      if (!payload) {
        setErrors({});
        setNotice({ kind: "success", text: "There are no collection changes to save." });
        return;
      }
      const request = collectionApi.update(editCollection.id, payload);
      if (!request) return;
      setPendingAction("update");
      setBusyCollectionId(editCollection.id);
      try {
        const response = await request;
        if (response.kind === "error") {
          setNotice({ kind: "error", text: response.message });
          return;
        }
        if (response.kind !== "success") return;
        setEditCollection(null);
        setValues(toCollectionFormValues());
        setErrors({});
        setNotice({ kind: "success", text: "Collection updated." });
        setRefreshVersion((version) => version + 1);
      } finally {
        setPendingAction(null);
        setBusyCollectionId(null);
      }
      return;
    }

    const request = collectionApi.create(validation.data as CreateCollectionInput);
    if (!request) return;
    setPendingAction("create");
    try {
      const response = await request;
      if (response.kind === "error") {
        setNotice({ kind: "error", text: response.message });
        return;
      }
      if (response.kind !== "success") return;
      setValues(toCollectionFormValues());
      setErrors({});
      setNotice({ kind: "success", text: "Collection created." });
      setQuery((current) => ({ ...current, page: 1 }));
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete(collection: AdminCollection) {
    if (pendingAction) return;
    const relationshipNote = collection.productCount > 0
      ? " Deleting this collection will remove its association from " + collection.productCount + " product" + (collection.productCount === 1 ? "" : "s") + ". The products themselves will remain."
      : "";
    const request = collectionApi.delete(
      collection.id,
      () => window.confirm("Delete “" + collection.name + "”? This cannot be undone." + relationshipNote),
    );
    if (!request || ("kind" in request && request.kind === "cancelled")) return;
    setNotice(null);
    setPendingAction("delete");
    setBusyCollectionId(collection.id);
    try {
      const response = await request;
      if (response.kind === "error") {
        setNotice({ kind: "error", text: response.message });
        return;
      }
      if (response.kind !== "deleted") return;
      if (editCollection?.id === collection.id) startCreate();
      setNotice({ kind: "success", text: "Collection deleted. Products and their other collections were preserved." });
      setRefreshVersion((version) => version + 1);
    } finally {
      setPendingAction(null);
      setBusyCollectionId(null);
    }
  }

  function changeStatus(status: AdminCollectionListQuery["status"]) {
    setQuery((current) => ({ ...current, page: 1, status }));
  }

  function retryList() {
    setRefreshVersion((version) => version + 1);
  }

  const saving = pendingAction !== null;

  return (
    <div className="admin-collection-manager">
      <div className="admin-collection-manager__topline">
        <p className="admin-page-kicker">Catalog · Organization</p>
        <span>Collection management</span>
      </div>
      <header className="admin-collection-manager__heading">
        <div>
          <h1 className="admin-page-title">Collections</h1>
          <p className="admin-page-intro">Gather seasonal edits and stories in one considered place.</p>
        </div>
        <Button type="link" href="/admin" text="Return to overview" icon={ArrowLeftIcon} variant="secondary" />
      </header>

      {notice ? (
        <p className={notice.kind === "error" ? "admin-collection-notice admin-collection-notice--error" : "admin-collection-notice admin-collection-notice--success"} role={notice.kind === "error" ? "alert" : "status"}>
          {notice.text}
        </p>
      ) : null}

      <section className="admin-collection-form-panel" aria-labelledby="collection-form-title">
        <div className="admin-collection-form-panel__heading">
          <div>
            <p className="admin-page-kicker">{editCollection ? "Collection details" : "New collection"}</p>
            <h2 id="collection-form-title">{editCollection ? "Edit “" + editCollection.name + "”" : "Add a collection"}</h2>
          </div>
          {editCollection ? (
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
        <form id="collection-form" className="admin-collection-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
          <div className="admin-collection-form__fields">
            <label className="admin-collection-form__field">
              <span>Name <b aria-hidden="true">*</b></span>
              <input
                value={values.name}
                maxLength={200}
                disabled={saving}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "collection-name-error" : undefined}
                onChange={(event) => handleNameChange(event.target.value)}
              />
              <CollectionFormFieldError errors={errors} name="name" />
            </label>
            {editCollection ? (
              <label className="admin-collection-form__field">
                <span>URL handle <b aria-hidden="true">*</b></span>
                <input
                  value={values.slug}
                  maxLength={200}
                  disabled={saving}
                  aria-invalid={Boolean(errors.slug)}
                  aria-describedby={errors.slug ? "collection-slug-error" : "collection-slug-hint"}
                  onChange={(event) => updateField("slug", event.target.value)}
                />
                {!errors.slug ? <span className="admin-collection-form__hint" id="collection-slug-hint">This appears in the collection page address.</span> : null}
                <CollectionFormFieldError errors={errors} name="slug" />
              </label>
            ) : null}
            <label className="admin-collection-form__field admin-collection-form__field--wide">
              <span>Description</span>
              <textarea
                value={values.description}
                maxLength={10_000}
                rows={3}
                disabled={saving}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? "collection-description-error" : undefined}
                onChange={(event) => updateField("description", event.target.value)}
              />
              <CollectionFormFieldError errors={errors} name="description" />
            </label>
            <label className="admin-collection-form__field admin-collection-form__field--wide">
              <span>Image URL <small>Optional</small></span>
              <input
                type="url"
                value={values.imageUrl}
                placeholder="https://…"
                disabled={saving}
                aria-invalid={Boolean(errors.imageUrl)}
                aria-describedby={errors.imageUrl ? "collection-imageUrl-error" : undefined}
                onChange={(event) => updateField("imageUrl", event.target.value)}
              />
              <CollectionFormFieldError errors={errors} name="imageUrl" />
            </label>
          </div>
          <div className="admin-collection-form__footer">
            <label className="admin-collection-form__active">
              <input
                type="checkbox"
                checked={values.isActive}
                disabled={saving}
                onChange={(event) => {
                  setValues((current) => ({ ...current, isActive: event.target.checked }));
                  setNotice(null);
                }}
              />
              <span>Collection is active</span>
            </label>
          </div>
        </form>
      </section>

      <section className="admin-collection-list" aria-labelledby="collection-list-title">
        <div className="admin-collection-list__heading">
          <div>
            <p className="admin-page-kicker">Browse</p>
            <h2 id="collection-list-title">Collection directory</h2>
          </div>
          <span>{data?.pagination.total ?? 0} {data?.pagination.total === 1 ? "collection" : "collections"}</span>
        </div>
        <div className="admin-collection-controls">
          <label className="admin-collection-search">
            <span className="admin-sr-only">Search collections by name</span>
            <input
              type="search"
              value={searchInput}
              placeholder="Search collections…"
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </label>
          <label className="admin-collection-filter">
            <span>Status</span>
            <select value={query.status} onChange={(event) => changeStatus(event.target.value as AdminCollectionListQuery["status"])}>
              <option value="ALL">All collections</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
        </div>

        {viewState === "loading" ? (
          <div className="admin-collection-state" role="status">Loading collections…</div>
        ) : viewState === "error" ? (
          <div className="admin-collection-state" role="alert">
            <h3>Collections could not be loaded</h3>
            <p>{loadError}</p>
            <Button type="button" onClick={retryList} text="Try again" icon={RefreshCwIcon} variant="secondary" />
          </div>
        ) : viewState === "empty" ? (
          <div className="admin-collection-state">
            <h3>No collections yet</h3>
            <p>Add the first collection above to gather related products.</p>
          </div>
        ) : viewState === "no-results" ? (
          <div className="admin-collection-state">
            <h3>No matching collections</h3>
            <p>Try another search or choose a different status.</p>
          </div>
        ) : (
          <div className="admin-collection-table-wrap">
            <table className="admin-collection-table">
              <thead>
                <tr>
                  <th scope="col">Collection</th>
                  <th scope="col">Description</th>
                  <th scope="col">Products</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="admin-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data?.collections.map((collection) => {
                  const rowBusy = busyCollectionId === collection.id;
                  return (
                    <tr key={collection.id}>
                      <td className="admin-collection-table__identity" data-label="Collection">
                        <CollectionImage key={collection.id + ":" + (collection.imageUrl ?? "")} collection={collection} />
                        <span>
                          <strong>{collection.name}</strong>
                          <small>/{collection.slug}</small>
                        </span>
                      </td>
                      <td className="admin-collection-table__description" data-label="Description">{collection.description || "—"}</td>
                      <td data-label="Products">{collection.productCount}</td>
                      <td data-label="Status"><span className={"admin-collection-status " + (collection.isActive ? "admin-collection-status--active" : "admin-collection-status--inactive")}>{collection.isActive ? "Active" : "Inactive"}</span></td>
                      <td className="admin-collection-table__actions" data-label="Actions">
                        <Button type="button" disabled={saving} onClick={() => startEdit(collection)} text="Edit" icon={PencilIcon} variant="secondary" />
                        <Button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete(collection)}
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
          <nav className="admin-collection-pagination" aria-label="Collection pages">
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
