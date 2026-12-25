"use client";

import { useEffect, useId, useRef, useState } from "react";
import { PlusIcon, SearchIcon, XIcon } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import type {
  ProductLookupOption,
  ProductLookupState,
} from "@/lib/admin-product-form.mts";

type CollectionLookupView =
  | ProductLookupState
  | { status: "loading"; options: [] };

type CollectionPickerProps = {
  state: CollectionLookupView;
  selected: string[];
  disabled?: boolean;
  options?: ProductLookupOption[];
  onToggle: (id: string) => void;
  onRetry: () => void;
};

export default function CollectionPicker({
  state,
  selected,
  disabled = false,
  options,
  onToggle,
  onRetry,
}: CollectionPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const pickerId = useId();
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const collectionOptions = options ?? (state.status === "success" ? state.options : []);
  const selectedOptions = selected
    .map((id) => collectionOptions.find((collection) => collection.id === id))
    .filter((collection): collection is ProductLookupOption => Boolean(collection));
  const filteredOptions = collectionOptions.filter((collection) =>
    collection.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  useEffect(() => {
    if (!open) return;

    searchRef.current?.focus();

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function toggleOpen() {
    setSearch("");
    setOpen((current) => !current);
  }

  return (
    <div ref={pickerRef} className="relative min-w-0">
      <div className="mb-1 flex items-center justify-between gap-3">
        <p className="m-0 text-xs font-medium text-neutral-900">Collections</p>
        <button
          ref={triggerRef}
          type="button"
          className={`inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-background text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${open ? "bg-accent text-accent-foreground" : "hover:bg-accent hover:text-accent-foreground"}`}
          style={{ backgroundColor: open ? "var(--accent)" : "var(--background)", color: open ? "var(--accent-foreground)" : "var(--foreground)" }}
          aria-label={open ? "Close collection picker" : "Add collections"}
          aria-expanded={open}
          aria-controls={pickerId}
          disabled={disabled}
          onClick={toggleOpen}
        >
          <PlusIcon size={20} strokeWidth={1.8} />
        </button>
      </div>

      <div className="flex min-h-7 flex-wrap items-center gap-1.5">
        {selectedOptions.length > 0 ? (
          selectedOptions.map((collection) => (
            <span
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2.5 py-1 text-sm leading-5"
              style={{ backgroundColor: "var(--muted)", color: "var(--foreground)" }}
              key={collection.id}
            >
              <span className="truncate">{collection.name}</span>
              <button
                type="button"
                className="grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                aria-label={`Remove ${collection.name} collection`}
                disabled={disabled}
                onClick={() => onToggle(collection.id)}
              >
                <XIcon size={13} aria-hidden="true" />
              </button>
            </span>
          ))
        ) : (
          <span className="text-sm text-neutral-500">No collections selected</span>
        )}
      </div>

      {open ? (
        <div
          id={pickerId}
          role="dialog"
          aria-label="Collections"
          className="absolute right-0 top-full z-30 mt-2 w-full max-w-sm overflow-hidden rounded-xl border border-border shadow-xl"
          style={{ backgroundColor: "var(--popover)", color: "var(--popover-foreground)" }}
        >
          <div className="border-b border-border px-3 py-2.5">
            <p className="mb-2 text-sm font-medium text-foreground">Collections</p>
            <label className="flex items-center gap-2 rounded-lg border border-input bg-background px-2.5 focus-within:border-ring">
              <SearchIcon size={17} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={search}
                autoComplete="off"
                placeholder="Search or add collections"
                aria-label="Search collections"
                className="min-w-0 flex-1 border-0 bg-transparent py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
              />
            </label>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5">
            {state.status === "loading" ? (
              <p className="px-3 py-4 text-sm text-neutral-500" role="status">
                Loading collections…
              </p>
            ) : (
              <>
                {state.status === "error" ? (
                  <div className="mb-1 flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
                    <span>Collections could not be loaded.</span>
                    <button
                      type="button"
                      className="shrink-0 font-medium underline underline-offset-2"
                      onClick={onRetry}
                    >
                      Retry
                    </button>
                  </div>
                ) : null}

                {filteredOptions.length > 0 ? (
                  filteredOptions.map((collection) => {
                    const checked = selected.includes(collection.id);

                    return (
                      <label
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors ${checked ? "font-semibold" : "hover:bg-muted"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
                        style={{
                          backgroundColor: checked ? "var(--accent)" : undefined,
                          color: checked ? "var(--accent-foreground)" : "var(--foreground)",
                        }}
                        key={collection.id}
                      >
                        <Checkbox
                          className="size-5 border-input bg-background data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground"
                          style={{
                            backgroundColor: checked ? "var(--primary)" : "var(--background)",
                            color: "var(--primary-foreground)",
                          }}
                          checked={checked}
                          disabled={disabled}
                          onCheckedChange={() => onToggle(collection.id)}
                        />
                        <span>{collection.name}</span>
                      </label>
                    );
                  })
                ) : (
                  <p className="px-3 py-4 text-sm text-neutral-500">
                    {collectionOptions.length === 0
                      ? "No collections are available yet."
                      : "No collections match your search."}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
